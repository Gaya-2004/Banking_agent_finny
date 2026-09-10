const { CosmosClient } = require("@azure/cosmos");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const endpoint = process.env.AZURE_COSMOS_ENDPOINT;
const key = process.env.AZURE_COSMOS_KEY;
const dbId = process.env.AZURE_COSMOS_DATABASE || "FinnybankDB";

const containers = [
  "users",
  "accounts",
  "transactions",
  "upi_profiles",
  "upi_transactions",
  "beneficiaries",
  "cards",
  "budgets",
  "assets",
  "investments",
  "loans",
  "loan_applications",
  "loan_documents",
  "insurance_policies",
  "billers",
  "user_billers",
  "user_preferences",
  "user_security",
  "kyc_documents",
  "login_history",
  "activity_logs",
  "support_tickets",
  "money_requests"
];

// Mock investments data
const mockInvestments = [
  {
    id: "inv_1",
    userId: "1",
    name: "Motilal Oswal Midcap Fund",
    type: "mutual_fund",
    category: "Equity - Mid Cap",
    investment: {
      invested: 245678,
      current: 545678
    },
    performance: {
      profitLoss: 300000,
      percentage: 122.1,
      trend: "up"
    },
    history: [
      { month: "2026-01", value: 200000 },
      { month: "2026-02", value: 220000 },
      { month: "2026-03", value: 250000 },
      { month: "2026-04", value: 300000 },
      { month: "2026-05", value: 545678 }
    ],
    lastUpdated: "2026-05-08"
  },
  {
    id: "inv_2",
    userId: "1",
    name: "Parag Parikh Flexi Cap Fund",
    type: "mutual_fund",
    category: "Equity - Flexi Cap",
    investment: {
      invested: 300000,
      current: 280000
    },
    performance: {
      profitLoss: -20000,
      percentage: -6.67,
      trend: "down"
    },
    history: [
      { month: "2026-01", value: 300000 },
      { month: "2026-02", value: 295000 },
      { month: "2026-03", value: 290000 },
      { month: "2026-04", value: 285000 },
      { month: "2026-05", value: 280000 }
    ],
    lastUpdated: "2026-05-08"
  },
  {
    id: "inv_3",
    userId: "1",
    name: "HDFC Top 100 Fund",
    type: "mutual_fund",
    category: "Equity - Large Cap",
    investment: {
      invested: 150000,
      current: 185000
    },
    performance: {
      profitLoss: 35000,
      percentage: 23.33,
      trend: "up"
    },
    history: [
      { month: "2026-01", value: 150000 },
      { month: "2026-02", value: 155000 },
      { month: "2026-03", value: 162000 },
      { month: "2026-04", value: 170000 },
      { month: "2026-05", value: 185000 }
    ],
    lastUpdated: "2026-05-08"
  }
];

// Mock transactions data
const mockTransactions = [
  {
    id: "1",
    accountId: "101",
    userId: "1",
    type: "debit",
    amount: 500,
    currency: "INR",
    description: "Groceries",
    timestamp: "2025-12-01T10:15:00Z",
    docType: "transaction"
  },
  {
    id: "2",
    accountId: "101",
    userId: "1",
    type: "credit",
    amount: 2000,
    currency: "INR",
    description: "Salary",
    timestamp: "2025-12-01T08:00:00Z",
    docType: "transaction"
  },
  {
    id: "3",
    accountId: "102",
    userId: "1",
    type: "credit",
    amount: 10000,
    currency: "INR",
    description: "Savings deposit",
    timestamp: "2025-11-28T12:30:00Z",
    docType: "transaction"
  },
  {
    id: "4",
    accountId: "102",
    userId: "1",
    type: "debit",
    amount: 5000,
    currency: "INR",
    description: "Transfer to account 101",
    timestamp: "2025-12-13T10:50:30.396Z",
    docType: "transaction"
  },
  {
    id: "5",
    accountId: "101",
    userId: "1",
    type: "credit",
    amount: 5000,
    currency: "INR",
    description: "Transfer from account 102",
    timestamp: "2025-12-13T10:50:30.396Z",
    docType: "transaction"
  }
];

async function seedContainerIfEmpty(container, name, mockData) {
  try {
    const { resources: existing } = await container.items.query("SELECT * FROM c").fetchAll();
    if (existing.length === 0) {
      console.log(`Seeding mock ${name}...`);
      for (const item of mockData) {
        await container.items.upsert(item);
      }
      console.log(`Successfully seeded ${mockData.length} ${name}.`);
    } else {
      console.log(`${name} container already has data, skipping seeding.`);
    }
  } catch (err) {
    console.error(`Error checking/seeding ${name}:`, err.message);
  }
}

async function main() {
  if (!endpoint || !key) {
    console.error("CRITICAL ERROR: AZURE_COSMOS_ENDPOINT or AZURE_COSMOS_KEY is missing from environment.");
    process.exit(1);
  }

  console.log(`Connecting to Cosmos DB endpoint: ${endpoint}`);
  const client = new CosmosClient({ endpoint, key });

  console.log(`Ensuring database '${dbId}' exists...`);
  const { database } = await client.databases.createIfNotExists({ id: dbId });
  console.log(`Database '${dbId}' is ready.`);

  const containerInstances = {};

  for (const containerId of containers) {
    console.log(`Ensuring container '${containerId}' exists with partition key '/userId'...`);
    try {
      const { container } = await database.containers.createIfNotExists({
        id: containerId,
        partitionKey: { paths: ["/userId"] }
      });
      containerInstances[containerId] = container;
      console.log(`Container '${containerId}' verified.`);
    } catch (err) {
      console.error(`Error ensuring container '${containerId}':`, err.message);
    }
  }

  console.log("\nStarting data seeding operations...");
  if (containerInstances["investments"]) {
    await seedContainerIfEmpty(containerInstances["investments"], "investments", mockInvestments);
  }
  if (containerInstances["transactions"]) {
    await seedContainerIfEmpty(containerInstances["transactions"], "transactions", mockTransactions);
  }

  console.log("\nDatabase initialization, verification, and seeding complete!");
}

main().catch((err) => {
  console.error("Initialization failed:", err);
  process.exit(1);
});
