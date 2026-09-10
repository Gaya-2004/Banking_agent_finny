from dotenv import load_dotenv
import os, sys
sys.path.insert(0, "backend/src/MCP")
load_dotenv(os.path.join(os.path.dirname(__file__), "..", "backend", ".env"), override=True)
from azure.cosmos import CosmosClient

c = CosmosClient(os.getenv("AZURE_COSMOS_ENDPOINT"), os.getenv("AZURE_COSMOS_KEY"))

for db_name in ["FinnybankDB", "DataBase", "TestDB"]:
    try:
        items = list(c.get_database_client(db_name).get_container_client("testdata").query_items(
            "SELECT c.user_id, c.personal.firstName, c.personal.lastName, c.address.city, c.annual_income FROM c",
            enable_cross_partition_query=True
        ))
        print(f"\n=== {db_name}.users ({len(items)} docs) ===")
        for u in sorted(items, key=lambda x: x.get("user_id", 0)):
            personal = u.get("personal", {}) or {}
            address = u.get("address", {}) or {}
            print(f"  user_id={u.get('user_id')} | {personal.get('firstName')} {personal.get('lastName')} | {address.get('city')}")
    except Exception as e:
        print(f"\n=== {db_name}.users ERROR: {e} ===")
