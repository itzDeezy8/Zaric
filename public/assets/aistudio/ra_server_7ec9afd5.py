import os
from typing import Optional
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from ra_brain import RaBrain

app = FastAPI(title="Ra Guardian")
brain = RaBrain()


class PromptRequest(BaseModel):
    prompt: str
    sub_node: Optional[str] = None


def require_token(x_ra_token: Optional[str] = Header(default=None)):
    """Every /api/chat call must carry a valid Ra access token in the
    X-Ra-Token header. This is what gives the system 'loyalty' -- only
    someone who knows the token (you) can talk to it."""
    if not brain.access_token:
        raise HTTPException(
            status_code=503,
            detail="Server misconfigured: set RA_ACCESS_TOKEN in the environment.",
        )
    if x_ra_token != brain.access_token:
        raise HTTPException(status_code=401, detail="Invalid or missing access token.")
    return x_ra_token


@app.get("/", response_class=HTMLResponse)
def get_dashboard():
    html_content = """
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>RA GUARDIAN // NETWORK-NATIVE NEXUS</title>
        <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
        <style>
            body { background-color: #09090b; color: #f4f4f5; font-family: ui-monospace, monospace; }
            .glow { box-shadow: 0 0 25px rgba(0, 255, 204, 0.1); }
        </style>
    </head>
    <body class="min-h-screen flex flex-col">
        <header class="bg-zinc-950 border-b border-zinc-800 p-4 flex justify-between items-center sticky top-0 z-50">
            <div class="flex items-center gap-2">
                <span class="w-3 h-3 bg-cyan-400 rounded-full animate-pulse"></span>
                <h1 class="text-cyan-400 font-bold text-sm tracking-widest">RA GUARDIAN // NETWORK CORE</h1>
            </div>
            <span id="auth-badge" class="text-xs bg-red-950 text-red-300 border border-red-800 px-2 py-1 rounded">LOCKED</span>
        </header>

        <main class="flex-1 flex flex-col justify-between p-4 max-w-4xl mx-auto w-full">
            <div id="login-box" class="bg-zinc-900 border border-zinc-800 p-4 rounded-lg glow mb-4">
                <p class="text-cyan-400 font-bold text-xs mb-2">ACCESS TOKEN REQUIRED</p>
                <div class="flex gap-2">
                    <input type="password" id="token-input" placeholder="Enter Ra access token"
                        class="flex-1 bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white focus:outline-none">
                    <button onclick="unlock()" class="bg-cyan-500 hover:bg-cyan-400 text-black font-bold px-4 py-2 rounded text-xs">
                        UNLOCK
                    </button>
                </div>
                <p class="text-zinc-500 text-xs mt-2">Stored only in this browser's local storage. Never sent anywhere but this server.</p>
            </div>

            <div id="chat-box" class="flex-1 overflow-y-auto space-y-4 pr-2 mb-4">
                <div class="bg-zinc-900 border border-zinc-800 p-4 rounded-lg glow">
                    <p class="text-cyan-400 font-bold text-xs mb-1">RA SYSTEM</p>
                    <p class="text-sm text-zinc-200">Enter your access token to begin.</p>
                </div>
            </div>

            <div class="flex gap-2 bg-zinc-950 p-2 rounded-lg border border-zinc-800">
                <input type="text" id="user-input" placeholder="Type prompt or command..."
                    class="flex-1 bg-transparent px-3 py-2 text-sm text-white focus:outline-none">
                <button onclick="sendMessage()" class="bg-cyan-500 hover:bg-cyan-400 text-black font-bold px-5 py-2 rounded text-xs transition">
                    TRANSMIT
                </button>
            </div>
        </main>

        <script>
            function getToken() { return localStorage.getItem('ra_token') || ''; }

            function unlock() {
                const t = document.getElementById('token-input').value.trim();
                if (!t) return;
                localStorage.setItem('ra_token', t);
                document.getElementById('login-box').style.display = 'none';
                document.getElementById('auth-badge').textContent = 'UNLOCKED';
                document.getElementById('auth-badge').className = 'text-xs bg-cyan-950 text-cyan-300 border border-cyan-800 px-2 py-1 rounded';
            }

            if (getToken()) {
                document.addEventListener('DOMContentLoaded', () => {
                    document.getElementById('login-box').style.display = 'none';
                    document.getElementById('auth-badge').textContent = 'UNLOCKED';
                    document.getElementById('auth-badge').className = 'text-xs bg-cyan-950 text-cyan-300 border border-cyan-800 px-2 py-1 rounded';
                });
            }

            async function sendMessage() {
                const inputField = document.getElementById('user-input');
                const chatBox = document.getElementById('chat-box');
                const text = inputField.value.trim();
                if (!text) return;

                const youDiv = document.createElement('div');
                youDiv.className = 'bg-zinc-950 border border-zinc-800 p-4 rounded-lg';
                youDiv.innerHTML = '<p class="text-zinc-400 font-bold text-xs mb-1">YOU</p><p class="text-sm text-zinc-200"></p>';
                youDiv.querySelector('p.text-sm').textContent = text;
                chatBox.appendChild(youDiv);

                inputField.value = '';
                chatBox.scrollTop = chatBox.scrollHeight;

                try {
                    const response = await fetch('/api/chat', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-Ra-Token': getToken()
                        },
                        body: JSON.stringify({ prompt: text })
                    });

                    if (response.status === 401 || response.status === 503) {
                        const err = await response.json();
                        const errDiv = document.createElement('div');
                        errDiv.className = 'text-red-500 text-xs';
                        errDiv.textContent = err.detail;
                        chatBox.appendChild(errDiv);
                        return;
                    }

                    const data = await response.json();
                    const replyDiv = document.createElement('div');
                    replyDiv.className = 'bg-zinc-900 border border-zinc-800 p-4 rounded-lg glow';
                    replyDiv.innerHTML = '<p class="text-cyan-400 font-bold text-xs mb-1">RA // NETWORK CONSCIOUSNESS</p><p class="text-sm text-zinc-200 whitespace-pre-wrap"></p>';
                    replyDiv.querySelector('p.text-sm').textContent = data.response;
                    chatBox.appendChild(replyDiv);
                    chatBox.scrollTop = chatBox.scrollHeight;
                } catch (err) {
                    const errDiv = document.createElement('div');
                    errDiv.className = 'text-red-500 text-xs';
                    errDiv.textContent = 'Error communicating with network core.';
                    chatBox.appendChild(errDiv);
                }
            }

            document.getElementById('user-input').addEventListener('keypress', function (e) {
                if (e.key === 'Enter') { sendMessage(); }
            });
        </script>
    </body>
    </html>
    """
    return html_content


@app.post("/api/chat")
def handle_chat(req: PromptRequest, token: str = Depends(require_token)):
    cmd = req.prompt.lower()

    if cmd.startswith("search ") or cmd.startswith("web "):
        query = req.prompt.split(" ", 1)[1]
        web_data = brain.fetch_web_results(query)
        response = f"[Network Search Engine Results]:\n{web_data}"
    else:
        response = brain.generate(req.prompt, sub_node=req.sub_node, token=token)

    return {"response": response}
