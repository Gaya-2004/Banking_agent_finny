// Set UV_THREADPOOL_SIZE before requiring anything
process.env.UV_THREADPOOL_SIZE = "64";

const { CosmosClient } = require("@azure/cosmos");
const bcrypt = require("bcrypt");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const { decryptField } = require("./utils/encryption");

const endpoint = process.env.AZURE_COSMOS_ENDPOINT;
const key = process.env.AZURE_COSMOS_KEY;
const databaseId = process.env.AZURE_COSMOS_DATABASE || "FinnybankDB";
const CONCURRENCY_LIMIT = 100;

function getPlaintextPassword(rawPassword) {
  if (!rawPassword) return null;
  const decrypted = decryptField(rawPassword);
  if (!decrypted) return null;
  
  if (decrypted.startsWith("$2a$") || decrypted.startsWith("$2b$")) {
    return null; // Already hashed
  }
  
  try {
    const base64Regex = /^[A-Za-z0-9+/=]+$/;
    if (base64Regex.test(decrypted) && decrypted.length % 4 === 0) {
      const decoded = Buffer.from(decrypted, 'base64').toString('utf8');
      const isPrintable = /^[\x20-\x7E]+$/.test(decoded);
      if (isPrintable) {
        return decoded;
      }
    }
  } catch (e) {
    // Ignore error
  }
  
  return decrypted;
}

// Helper to process tasks with concurrency limit
async function parallelLimit(items, limit, fn) {
  const executing = new Set();
  for (const item of items) {
    const p = Promise.resolve().then(() => fn(item));
    executing.add(p);
    const clean = () => executing.delete(p);
    p.then(clean, clean);
    if (executing.size >= limit) {
      await Promise.race(executing);
    }
  }
  return Promise.all(executing);
}

async function migratePasswords() {
  if (!endpoint || !key) {
    console.error("Missing Cosmos DB credentials.");
    process.exit(1);
  }

  const client = new CosmosClient({ endpoint, key });
  const container = client.database(databaseId).container("users");

  console.log("Fetching users from Cosmos DB...");
  try {
    const { resources: users } = await container.items.query("SELECT * FROM c").fetchAll();
    console.log(`Query completed. Found ${users.length} users. Starting migration...`);

    let migratedCount = 0;
    let skippedCount = 0;
    let processedCount = 0;

    const tasks = users.map(user => async () => {
      const userIdStr = user.userId || user.user_id;
      
      // Check auth.passwordHash first
      const authHash = user.auth?.passwordHash;
      if (authHash && (authHash.startsWith("$2a$") || authHash.startsWith("$2b$"))) {
        skippedCount++;
        processedCount++;
        if (processedCount % 1000 === 0) {
          console.log(`  Processed ${processedCount}/${users.length} users... (Migrated: ${migratedCount}, Skipped: ${skippedCount})`);
        }
        return;
      }
      
      // Get decrypted and base64-decoded plaintext password
      const plainPassword = getPlaintextPassword(user.password);
      if (!plainPassword) {
        const dec = decryptField(user.password);
        if (dec && (dec.startsWith("$2a$") || dec.startsWith("$2b$"))) {
          if (!user.auth) user.auth = {};
          if (user.auth.passwordHash !== dec) {
            user.auth.passwordHash = dec;
            await container.items.upsert(user);
            migratedCount++;
          } else {
            skippedCount++;
          }
        } else {
          skippedCount++;
        }
        processedCount++;
        if (processedCount % 1000 === 0) {
          console.log(`  Processed ${processedCount}/${users.length} users... (Migrated: ${migratedCount}, Skipped: ${skippedCount})`);
        }
        return;
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(plainPassword, salt);

      user.password = hashedPassword;
      if (!user.auth) {
        user.auth = {};
      }
      user.auth.passwordHash = hashedPassword;

      try {
        await container.items.upsert(user);
        migratedCount++;
      } catch (err) {
        console.error(`Failed to update user ${userIdStr}:`, err.message);
      }

      processedCount++;
      if (processedCount % 1000 === 0) {
        console.log(`  Processed ${processedCount}/${users.length} users... (Migrated: ${migratedCount}, Skipped: ${skippedCount})`);
      }
    });

    await parallelLimit(tasks, CONCURRENCY_LIMIT, task => task());

    console.log(`Migration complete. Hashed/Updated ${migratedCount} passwords. Skipped ${skippedCount} users.`);
  } catch (e) {
    console.error("Error migrating passwords:", e);
  }
}

migratePasswords().catch(console.error);
