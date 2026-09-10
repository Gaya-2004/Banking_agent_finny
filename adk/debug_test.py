"""Debug script to test Google ADK agent."""

import asyncio
from agent import create_banking_agent, APP_NAME, _session_service
from google.adk.runners import Runner
from google import genai


async def test_agent():
    # Create agent and runner
    agent = create_banking_agent()
    runner = Runner(
        agent=agent,
        app_name=APP_NAME,
        session_service=_session_service
    )
    
    # Create session
    user_id = "1"
    session_id = "debug_session"
    _session_service.create_session_sync(
        app_name=APP_NAME,
        user_id=user_id,
        session_id=session_id
    )
    
    # Create message
    content = genai.types.Content(
        role='user',
        parts=[genai.types.Part(text='Hello! What can you help me with?')]
    )
    
    print("Running agent...")
    print("=" * 60)
    
    # Run and collect events
    event_count = 0
    async for event in runner.run_async(
        user_id=user_id,
        session_id=session_id,
        new_message=content
    ):
        event_count += 1
        event_type = type(event).__name__
        print(f"\nEvent #{event_count}: {event_type}")
        print(f"  - has final_response: {hasattr(event, 'final_response')}")
        print(f"  - has content: {hasattr(event, 'content')}")
        print(f"  - has tool_call: {hasattr(event, 'tool_call')}")
        print(f"  - has tool_response: {hasattr(event, 'tool_response')}")
        
        # Try to extract text
        if hasattr(event, 'content') and event.content:
            content_obj = event.content
            if hasattr(content_obj, 'parts'):
                for part in content_obj.parts:
                    if hasattr(part, 'text') and part.text:
                        print(f"  - TEXT: {part.text[:100]}")
    
    print("\n" + "=" * 60)
    print(f"Total events: {event_count}")


if __name__ == "__main__":
    asyncio.run(test_agent())

