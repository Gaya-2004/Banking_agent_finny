const { CosmosClient } = require("@azure/cosmos");
const bcrypt = require("bcryptjs");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const { decryptField } = require("./utils/encryption");

const endpoint = process.env.AZURE_COSMOS_ENDPOINT;
const key = process.env.AZURE_COSMOS_KEY;
const dbId = process.env.AZURE_COSMOS_DATABASE || "FinnybankDB";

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

async function dryRun() {
  const client = new CosmosClient({ endpoint, key });
  const container = client.database(dbId).container("users");
  
  const { resources: users } = await container.items.query("SELECT * FROM c").fetchAll();
  console.log(`Total users in DB: ${users.length}`);

  let toMigrate = 0;
  let alreadyHashed = 0;
  let noPassword = 0;

  const samplesToMigrate = [];
  const samplesAlreadyHashed = [];

  for (const user of users) {
    const userIdStr = user.userId || user.user_id;
    const authHash = user.auth?.passwordHash;
    
    if (authHash && (authHash.startsWith("$2a$") || authHash.startsWith("$2b$"))) {
      alreadyHashed++;
      if (samplesAlreadyHashed.length < 5) {
        samplesAlreadyHashed.push({ userId: userIdStr, authHash });
      }
      continue;
    }

    const plainPassword = getPlaintextPassword(user.password);
    if (!plainPassword) {
      const dec = decryptField(user.password);
      if (dec && (dec.startsWith("$2a$") || dec.startsWith("$2b$"))) {
        alreadyHashed++;
        if (samplesAlreadyHashed.length < 5) {
          samplesAlreadyHashed.push({ userId: userIdStr, rawPassDecrypted: dec });
        }
      } else {
        noPassword++;
      }
      continue;
    }

    toMigrate++;
    if (samplesToMigrate.length < 10) {
      samplesToMigrate.push({
        userId: userIdStr,
        rawPassword: user.password,
        decryptedPassword: decryptField(user.password),
        plaintextPassword: plainPassword
      });
    }
  }

  console.log(`\nDry Run Summary:`);
  console.log(`  To Migrate: ${toMigrate}`);
  console.log(`  Already Hashed: ${alreadyHashed}`);
  console.log(`  No Password: ${noPassword}`);

  console.log(`\nSamples to Migrate (first 10):`);
  console.log(JSON.stringify(samplesToMigrate, null, 2));

  console.log(`\nSamples Already Hashed (first 5):`);
  console.log(JSON.stringify(samplesAlreadyHashed, null, 2));
}

dryRun().catch(console.error);
