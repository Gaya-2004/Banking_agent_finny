"""
Inspect a single ADK Event shape so we can reliably extract tool calls/results.
"""

import asyncio

from google import genai
from google.adk.runners import Runner

from agent import APP_NAME, _session_service, create_banking_agent


async def main() -> None:
    agent = create_banking_agent()
    runner = Runner(agent=agent, app_name=APP_NAME, session_service=_session_service)

    user_id = "1"
    session_id = "inspect_evt"

    existing = await _session_service.get_session(
        app_name=APP_NAME, user_id=user_id, session_id=session_id
    )
    if existing is None:
        await _session_service.create_session(
            app_name=APP_NAME, user_id=user_id, session_id=session_id, state={"user_id": 1}
        )

    msg = genai.types.Content(
        role="user",
        parts=[genai.types.Part(text="Show recent transactions for account 101")],
    )

    async for event in runner.run_async(
        user_id=user_id,
        session_id=session_id,
        new_message=msg,
        state_delta={"user_id": 1},
    ):
        print("Event class:", type(event))
        if hasattr(event, "model_dump"):
            d = event.model_dump()
            print("Top-level keys:", list(d.keys()))
            for k in ("content", "final_response", "tool_call", "tool_response", "error"):
                if k in d and d[k] is not None:
                    print(k, "=", d[k])
        else:
            print("Attrs:", [a for a in dir(event) if "tool" in a or "content" in a or "final" in a])
        break


if __name__ == "__main__":
    asyncio.run(main())


