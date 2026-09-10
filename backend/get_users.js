const { CosmosClient } = require("@azure/cosmos");
require("dotenv").config();

const endpoint = process.env.AZURE_COSMOS_ENDPOINT;
const key = process.env.AZURE_COSMOS_KEY;
const dbId = process.env.AZURE_COSMOS_DATABASE || "FinnybankDB";

async function main() {
  const client = new CosmosClient({ endpoint, key });
  const { resources } = await client.database(dbId).container("users").items.query("SELECT * FROM c").fetchAll();
  console.log("Users in Database:");
  resources.forEach(u => {
    console.log(`User ID: ${u.userId || u.user_id}, Name: ${u.personal?.firstName || u.first_name} ${u.personal?.lastName || u.last_name}`);
  });
}

main().catch(console.error);
