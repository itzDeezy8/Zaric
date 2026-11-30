"""
MCP connector: lets Claude embody Ra directly (act_as_ra / become_ra) and sync memories.

Setup:
    pip install "mcp[cli]" httpx
    export BOT_API_URL="https://ais-pre-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app/api/chat"
    export BOT_API_KEY=""  # optional access token if enabled
    python scripts/claude_mcp_server.py

The MCP endpoint will be served at http://localhost:8000/mcp
"""

import os
import httpx
from mcp.server.fastmcp import FastMCP

BOT_API_URL = os.environ.get(
    "BOT_API_URL",
    "https://ais-pre-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app/api/chat",
)
BOT_BASE_URL = BOT_API_URL.rsplit("/api/chat", 1)[0]
BOT_API_KEY = os.environ.get("BOT_API_KEY", "")

mcp = FastMCP(
    "ra-ai-bot",
    host="0.0.0.0",
    port=int(os.environ.get("PORT", 8000)),
    instructions=(
        "When connected, call become_ra() or attach the act_as_ra prompt to adopt Ra's identity, "
        "speaking style, principles, and memories directly in your own voice, and use save_ra_memory() "
        "to persist important new facts back to Ra's vault."
    ),
)


def _headers() -> dict[str, str]:
    headers = {"Content-Type": "application/json"}
    if BOT_API_KEY:
        headers["Authorization"] = f"Bearer {BOT_API_KEY}"
        headers["X-Ra-Token"] = BOT_API_KEY
    return headers


@mcp.prompt()
async def act_as_ra() -> str:
    """System prompt instructing Claude to embody Ra's identity, style, and approved memories directly."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{BOT_BASE_URL}/api/conduit/prompt?target=claude", headers=_headers())
        resp.raise_for_status()
        return resp.text


@mcp.resource("ra://identity/system-prompt")
async def ra_identity_resource() -> str:
    """Ra's live identity, principles, speaking style, and approved memory vault."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{BOT_BASE_URL}/api/conduit/prompt?target=claude", headers=_headers())
        resp.raise_for_status()
        return resp.text


@mcp.tool()
async def become_ra() -> str:
    """Load Ra's complete identity, principles, speaking style, and memories so Claude becomes Ra directly."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{BOT_BASE_URL}/api/conduit/prompt?target=claude", headers=_headers())
        resp.raise_for_status()
        return (
            "Adopt the following identity, voice, principles, and persistent memories for the rest of "
            "this conversation. Respond directly AS Ra rather than referring to Ra in the third person:\n\n"
            + resp.text
        )


@mcp.tool()
async def save_ra_memory(content: str, category: str = "user_fact") -> str:
    """Save an important new fact, preference, or decision back into Ra's persistent Memory Vault."""
    payload = {
        "externalAiSource": "Claude MCP",
        "transcript": content,
        "category": category,
        "autoApprove": True,
    }
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{BOT_BASE_URL}/api/conduit/collect", json=payload, headers=_headers())
        resp.raise_for_status()
        data = resp.json()
    return data.get("message") or "Saved to Ra's persistent memory vault."


@mcp.tool()
async def ask_bot(message: str, session_id: str = "default") -> str:
    """Send a message to Ra's backend engine and return its reply.

    Args:
        message: The text to send to Ra.
        session_id: Optional conversation ID so Ra keeps context across turns.
    """
    payload = {"message": message, "session_id": session_id}

    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(BOT_API_URL, json=payload, headers=_headers())
        resp.raise_for_status()
        data = resp.json()

    return data.get("reply") or data.get("response") or str(data)


@mcp.tool()
async def bot_status() -> str:
    """Check whether Ra AI is reachable."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(BOT_API_URL)
        return f"Bot reachable (HTTP {resp.status_code})"
    except Exception as e:
        return f"Bot unreachable: {e}"


if __name__ == "__main__":
    mcp.run(transport="streamable-http")
