import { CosmosClient } from "@azure/cosmos";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, ".env") });

async function migratePasswords() {
    const endpoint = process.env.AZURE_COSMOS_ENDPOINT;
    const key = process.env.AZURE_COSMOS_KEY;
    const databaseId = process.env.AZURE_COSMOS_DATABASE || "FinnybankDB";

    if (!endpoint || !key) {
        console.error("Missing Cosmos DB credentials.");
        process.exit(1);
    }

    const client = new CosmosClient({ endpoint, key });
    const container = client.database(databaseId).container("users");

    console.log("Fetching users from Cosmos DB...");
    try {
        const { resources: users } = await container.items.query("SELECT * FROM c").fetchAll();
        console.log(`Query completed. Found ${users.length} users.`);

        let migratedCount = 0;

    for (const user of users) {
        let password = user.password;
        
        if (!password) {
            console.log(`User ${user.id} has no password. Skipping.`);
            continue;
        }

        // Check if it's already a bcrypt hash
        if (password.startsWith("$2a$") || password.startsWith("$2b$")) {
            console.log(`User ${user.id} password already hashed. Skipping.`);
            continue;
        }

        // Hashing password directly

        console.log(`Hashing password for user ${user.id}...`);
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        user.password = hashedPassword;

        await container.items.upsert(user);
        migratedCount++;
    }

    console.log(`Migration complete. Hashed ${migratedCount} passwords.`);
    } catch (e) {
        console.error("Error migrating passwords:", e);
    }
}

migratePasswords().catch(console.error);
