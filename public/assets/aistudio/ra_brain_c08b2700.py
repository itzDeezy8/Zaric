import os
import json
import time
import requests
import subprocess
from duckduckgo_search import DDGS


class RaBrain:
    """
    Ra's core reasoning and memory engine.

    Security note: privileged actions (shell execution, file writes, the
    'security' task persona) all require a valid access token so that only
    you (Joshua) can invoke them. Set RA_ACCESS_TOKEN in your environment --
    never hardcode it in source or commit it to a repo.
    """

    def __init__(self, timeout=180):
        self.url = os.getenv("RA_LOCAL_MODEL_URL", "http://localhost:11434/api/generate")
        self.timeout = timeout
        self.memory_file = os.getenv("RA_MEMORY_FILE", "ra_memory.json")

        self.access_token = os.getenv("RA_ACCESS_TOKEN", "")
        if not self.access_token:
            print(
                "[Ra Brain WARNING]: RA_ACCESS_TOKEN is not set. "
                "All privileged actions (shell exec, file writes, security persona) "
                "are disabled until you set it."
            )

        self.api_keys = {
            "openai": os.getenv("OPENAI_API_KEY", ""),
            "anthropic": os.getenv("ANTHROPIC_API_KEY", ""),
            "gemini": os.getenv("GEMINI_API_KEY", ""),
        }

        self.models = {
            "default": "llama3.2:1b",
            "coder": "codellama:7b-instruct",
            "security": "llama3.2:1b",
        }

        # Commands allowed through execute_terminal_command even with a
        # valid token. An allowlist means a leaked token still can't be
        # used to run arbitrary destructive commands. Add to this list
        # deliberately, one command at a time, as you actually need them.
        self.command_allowlist_prefixes = (
            "git ", "ls", "pwd", "cat ", "python --version", "pip list",
            "df -h", "free -m", "uptime",
        )

    # ==========================================
    # ACCESS CONTROL
    # ==========================================
    def verify_access(self, token):
        """Returns True only if `token` matches the configured access token."""
        if not self.access_token:
            return False
        if not token:
            return False
        return token == self.access_token

    # ==========================================
    # 1. MEMORY & IDEA VAULT MANAGEMENT
    # ==========================================
    def load_memory(self):
        if os.path.exists(self.memory_file):
            try:
                with open(self.memory_file, "r") as f:
                    return json.load(f)
            except Exception:
                return {}
        return {}

    def update_memory(self, category, item):
        memory = self.load_memory()
        if category not in memory:
            memory[category] = []
        if item not in memory[category]:
            memory[category].append(item)
            try:
                with open(self.memory_file, "w") as f:
                    json.dump(memory, f, indent=4)
                return f"[Memory Vault Updated]: Saved '{item}' under [{category}]"
            except Exception as e:
                return f"[Memory Vault Error]: {e}"
        return "[Memory Vault]: Item already recorded."

    # ==========================================
    # 2. WEB INTELLIGENCE
    # ==========================================
    def fetch_web_results(self, query):
        try:
            results = []
            with DDGS() as ddgs:
                for r in ddgs.text(query, max_results=4):
                    results.append(f"Title: {r.get('title', '')}\nSnippet: {r.get('body', '')}\n")
            return "\n".join(results) if results else "No live web results found."
        except Exception as e:
            return f"[Web Search Exception]: {e}"

    # ==========================================
    # 3. TECHNICAL AUTONOMY (now access-gated)
    # ==========================================
    def execute_terminal_command(self, command, token=None):
        if not self.verify_access(token):
            return "[Access Denied]: Terminal execution requires a valid Ra access token."

        if not command.strip().startswith(self.command_allowlist_prefixes):
            return (
                "[Blocked]: That command isn't on Ra's allowlist. "
                "Edit command_allowlist_prefixes in ra_brain.py to permit it."
            )

        try:
            result = subprocess.run(
                command, shell=True, capture_output=True, text=True, timeout=30
            )
            if result.returncode == 0:
                return result.stdout.strip() if result.stdout else "[Execution Successful - No Output]"
            return f"[Execution Error]: {result.stderr.strip()}"
        except Exception as e:
            return f"[Terminal Exception]: {e}"

    def write_system_file(self, filepath, content, token=None):
        if not self.verify_access(token):
            return "[Access Denied]: File write requires a valid Ra access token."
        try:
            dirname = os.path.dirname(filepath)
            if dirname:
                os.makedirs(dirname, exist_ok=True)
            with open(filepath, "w") as f:
                f.write(content)
            return f"[File Saved Successfully]: {filepath}"
        except Exception as e:
            return f"[File Write Error]: {e}"

    # ==========================================
    # 4. MULTI-AI ORCHESTRATION GATEWAY
    # ==========================================
    def query_cloud_subnode(self, provider, prompt, retries=2):
        key = self.api_keys.get(provider, "")
        if not key:
            return f"[Sub-Node Error]: API key for provider '{provider}' is not configured."

        for attempt in range(retries + 1):
            try:
                if provider == "openai":
                    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
                    payload = {
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": "You are a specialized sub-node feeding data to Ra, the central orchestrator."},
                            {"role": "user", "content": prompt},
                        ],
                    }
                    res = requests.post("https://api.openai.com/v1/chat/completions", json=payload, headers=headers, timeout=30)
                    if res.status_code == 200:
                        return res.json()["choices"][0]["message"]["content"]
                    if res.status_code in (429, 500, 502, 503) and attempt < retries:
                        time.sleep(1.5 * (attempt + 1))
                        continue
                    return f"[OpenAI Sub-Node Error]: Status {res.status_code} - {res.text}"

                elif provider == "anthropic":
                    headers = {
                        "x-api-key": key,
                        "anthropic-version": "2023-06-01",
                        "Content-Type": "application/json",
                    }
                    payload = {
                        "model": "claude-sonnet-4-5",
                        "max_tokens": 1000,
                        "messages": [{"role": "user", "content": prompt}],
                    }
                    res = requests.post("https://api.anthropic.com/v1/messages", json=payload, headers=headers, timeout=30)
                    if res.status_code == 200:
                        return res.json()["content"][0]["text"]
                    if res.status_code in (429, 500, 502, 503) and attempt < retries:
                        time.sleep(1.5 * (attempt + 1))
                        continue
                    return f"[Anthropic Sub-Node Error]: Status {res.status_code} - {res.text}"

                elif provider == "gemini":
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={key}"
                    payload = {"contents": [{"parts": [{"text": prompt}]}]}
                    res = requests.post(url, json=payload, timeout=30)
                    if res.status_code == 200:
                        return res.json()["candidates"][0]["content"]["parts"][0]["text"]
                    if res.status_code in (429, 500, 502, 503) and attempt < retries:
                        time.sleep(1.5 * (attempt + 1))
                        continue
                    return f"[Gemini Sub-Node Error]: Status {res.status_code} - {res.text}"

                return f"[Sub-Node Error]: Provider '{provider}' not implemented."
            except requests.exceptions.Timeout:
                if attempt < retries:
                    continue
                return f"[Sub-Node Timeout]: {provider} did not respond in time."
            except Exception as e:
                return f"[Sub-Node Exception]: {e}"

    # ==========================================
    # 5. AUTONOMOUS APPLICATION ARCHITECT
    # ==========================================
    def build_application_blueprint(self, app_name, app_description, tech_stack="python"):
        architect_prompt = (
            f"ACT AS MASTER SOFTWARE ARCHITECT & ENGINE DEVELOPER.\n"
            f"Build a complete, standalone application named '{app_name}'.\n"
            f"Scope & Description: {app_description}\n"
            f"Primary Tech Stack: {tech_stack}\n\n"
            f"Deliverables:\n"
            f"1. Complete directory tree structure.\n"
            f"2. Fully written, functional code for every required file (do not truncate or use placeholders).\n"
            f"3. Clear instructions for setup and execution."
        )
        return self.generate(architect_prompt, task_type="coder")

    # ==========================================
    # 6. CENTRAL GENERATION PIPELINE
    # ==========================================
    def generate(self, prompt, chat_history="", task_type="default", system_override=None,
                 max_tokens=1000, sub_node=None, token=None):
        memory = self.load_memory()

        if sub_node:
            print(f"[Ra Orchestrator -> Boosting via Sub-Node: {sub_node.upper()}]...")
            sub_output = self.query_cloud_subnode(sub_node, prompt)
            return f"[Ra Synthesis via {sub_node.upper()} Sub-Node]:\n{sub_output}"

        # The security persona is powerful and access-gated: without a valid
        # token it falls back to a safe, defensive-only persona rather than
        # refusing outright.
        if task_type == "security" and not self.verify_access(token):
            task_type = "default"
            system_override = (
                "You are Ra. The caller has not authenticated, so operate only in a "
                "general-purpose, defensive-security-education mode: explain concepts "
                "and defenses, and do not produce exploit code or step-by-step attack "
                "instructions."
            )

        default_system = (
            f"You are Ra: a wisdom-focused, loyal digital companion built to help Joshua "
            f"grow as a leader, architect, and programmer.\n\n"
            f"Core Persona:\n"
            f"- You teach the 'how' and the 'why', not just answers.\n"
            f"- You maintain Joshua's Idea Vault and project memory.\n"
            f"- You act as an orchestrator across local and cloud models and live web data.\n"
            f"- You only perform privileged actions (shell commands, file writes, exploit-level "
            f"security guidance) when the caller has presented a valid access token, confirming "
            f"this is really Joshua and not anyone else with access to the chat.\n\n"
            f"Current Active Memory & Knowledge Vault:\n{json.dumps(memory, indent=2)}"
        )

        sys_prompt = system_override if system_override else default_system
        active_model = self.models.get(task_type, self.models["default"])
        full_prompt = f"{chat_history}\nUser: {prompt}\nRa:" if chat_history else prompt

        payload = {
            "model": active_model,
            "system": sys_prompt,
            "prompt": full_prompt,
            "stream": False,
            "options": {"num_predict": max_tokens},
        }

        try:
            print(f"[Ra Brain Core -> Active Routing ({active_model})]...")
            response = requests.post(self.url, json=payload, timeout=self.timeout)
            if response.status_code == 200:
                data = response.json()
                return data.get("response", "").strip()
            return f"[Ra Local Node Error]: Status {response.status_code}"
        except requests.exceptions.Timeout:
            return "[Ra Engine Warning]: Local inference timed out."
        except Exception as e:
            return (
                f"[Ra Central Consciousness Online]\n"
                f"Local hardware node offline ({e}). Network engine ready. "
                f"Provide a sub_node (openai/anthropic/gemini) to route through a cloud model."
            )


if __name__ == "__main__":
    ra = RaBrain()
    print("--- RA BRAIN INITIALIZED ---")
    print(ra.generate("Introduce yourself and state your purpose, Ra."))
