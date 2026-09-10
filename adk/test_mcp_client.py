"""Quick test — spawns banking_mcp.py over stdio and calls each tool."""
import asyncio
import json
import sys

PYTHON = r"D:\Python312\python.exe"
SCRIPT = r"D:\MOVIES\Banking_agent\backend\src\MCP\banking_mcp.py"

req_id = 0

async def send(proc, method, params):
    global req_id
    req_id += 1
    rid = req_id
    msg = json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}) + "\n"
    proc.stdin.write(msg.encode())
    await proc.stdin.drain()
    while True:
        raw = await asyncio.wait_for(proc.stdout.readline(), timeout=15)
        if not raw:
            raise RuntimeError("EOF")
        text = raw.decode().strip()
        if not text:
            continue
        try:
            obj = json.loads(text)
        except json.JSONDecodeError:
            continue
        if obj.get("id") == rid:
            if "error" in obj:
                return f"ERROR: {obj['error']}"
            return obj.get("result")

async def run():
    proc = await asyncio.create_subprocess_exec(
        PYTHON, SCRIPT,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )

    print("Initializing MCP...")
    await send(proc, "initialize", {
        "protocolVersion": "2024-11-05",
        "capabilities": {},
        "clientInfo": {"name": "test", "version": "1.0"},
    })
    notif = json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}) + "\n"
    proc.stdin.write(notif.encode())
    await proc.stdin.drain()
    print("  MCP initialized ✓\n")

    tests = [
        ("get_user",                    {"user_id": 1}),
        ("get_accounts_by_user",        {"user_id": 1}),
        ("get_transactions_by_account", {"account_internal_id": "101"}),
        ("find_user_by_name",           {"name": "Aadithya"}),
    ]

    for tool_name, args in tests:
        print(f"--- Calling: {tool_name}({args}) ---")
        result = await send(proc, "tools/call", {"name": tool_name, "arguments": args})
        if isinstance(result, dict) and "content" in result:
            for part in result["content"]:
                if part.get("type") == "text":
                    print(part["text"][:400])
        else:
            print(result)
        print()

    proc.terminate()
    print("Done.")

asyncio.run(run())
