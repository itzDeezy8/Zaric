import time
import threading
import subprocess
import tkinter as tk
from tkinter import simpledialog, scrolledtext, messagebox
from ra_brain import RaBrain


class RaBackgroundMonitor(threading.Thread):
    def __init__(self, callback_log):
        super().__init__()
        self.daemon = True
        self.running = True
        self.callback_log = callback_log

    def run(self):
        """Autonomous background monitor checking system health and diagnostics."""
        while self.running:
            try:
                mem_stat = subprocess.check_output(
                    "free -m | awk 'NR==2{printf \"Memory Usage: %s/%sMB (%.2f%%)\", $3,$2,$3*100/$2 }'",
                    shell=True, text=True
                ).strip()
                self.callback_log(f"[Background Diagnostics]: System Health OK | {mem_stat}")
            except Exception:
                pass
            time.sleep(60)  # Runs diagnostic check every 60 seconds


class RaGuardianGUI:
    def __init__(self, root):
        self.root = root
        self.root.title("RA GUARDIAN AI — Central Command Nexus")
        self.root.geometry("900x650")
        self.root.configure(bg="#0f0f15")

        self.brain = RaBrain()
        self.chat_history = ""
        self.token = None  # Set by authenticate(); required for privileged commands.

        self.create_widgets()
        self.authenticate()

        self.monitor = RaBackgroundMonitor(self.post_system_log)
        self.monitor.start()

        self.post_system_log("[Ra Core]: Solar core online. Multi-agent GUI & Background Monitor active.")
        if not self.token:
            self.post_system_log(
                "[Ra Core]: Running UNAUTHENTICATED. 'run', 'hack/security/audit', "
                "and 'save code' are locked until you restart with the correct token."
            )

    def authenticate(self):
        """Ask for the access token once at startup and hold it for this session."""
        if not self.brain.access_token:
            messagebox.showwarning(
                "Ra Guardian",
                "RA_ACCESS_TOKEN is not set in the environment.\n"
                "Privileged commands (run, hack/security/audit, save code) will stay locked."
            )
            return
        entered = simpledialog.askstring("Ra Guardian — Authentication", "Enter access token:", show="*")
        if entered and self.brain.verify_access(entered):
            self.token = entered
        else:
            messagebox.showwarning("Ra Guardian", "Incorrect token. Continuing in locked (read-only) mode.")

    def create_widgets(self):
        header = tk.Label(
            self.root,
            text="RA GUARDIAN AI — CENTRAL ORCHESTRATOR",
            font=("Consolas", 14, "bold"),
            bg="#1a1a24",
            fg="#00ffcc",
            pady=10
        )
        header.pack(fill=tk.X)

        self.output_area = scrolledtext.ScrolledText(
            self.root,
            wrap=tk.WORD,
            font=("Consolas", 10),
            bg="#05050a",
            fg="#00ff66",
            insertbackground="#00ff66"
        )
        self.output_area.pack(padx=10, pady=10, fill=tk.BOTH, expand=True)

        input_frame = tk.Frame(self.root, bg="#0f0f15")
        input_frame.pack(padx=10, pady=10, fill=tk.X)

        self.entry_field = tk.Entry(
            input_frame,
            font=("Consolas", 11),
            bg="#1a1a24",
            fg="#ffffff",
            insertbackground="#ffffff"
        )
        self.entry_field.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 10))
        self.entry_field.bind("<Return>", lambda event: self.process_input())

        send_btn = tk.Button(
            input_frame,
            text="EXECUTE",
            font=("Consolas", 10, "bold"),
            bg="#00ffcc",
            fg="#000000",
            command=self.process_input
        )
        send_btn.pack(side=tk.RIGHT)

    def post_system_log(self, text):
        self.output_area.config(state=tk.NORMAL)
        self.output_area.insert(tk.END, text + "\n")
        self.output_area.see(tk.END)
        self.output_area.config(state=tk.DISABLED)

    def process_input(self):
        user_input = self.entry_field.get().strip()
        if not user_input:
            return

        self.entry_field.delete(0, tk.END)
        self.post_system_log(f"\nYou: {user_input}")

        threading.Thread(target=self.execute_logic, args=(user_input,), daemon=True).start()

    def execute_logic(self, user_input):
        cmd = user_input.lower()
        response = ""

        # 1. Idea Vault
        if cmd.startswith("idea "):
            idea_text = user_input.replace("idea", "", 1).strip()
            self.brain.update_memory("ideas", idea_text)
            response = f"[Idea Vault]: Recorded new concept -> '{idea_text}'"

        elif cmd in ["show ideas", "my ideas"]:
            memory = self.brain.load_memory()
            ideas = memory.get("ideas", [])
            response = "[Idea Vault - Stored Concepts]:\n" + "\n".join([f"- {i}" for i in ideas])

        # 2. Live Web Recon
        elif cmd.startswith("search ") or cmd.startswith("web ") or cmd.startswith("predict "):
            query = user_input.split(" ", 1)[1]
            web_data = self.brain.fetch_web_results(query)
            prompt_with_web = f"User Query: {query}\n\nLive Data:\n{web_data}\n\nAnalyze and predict outcomes."
            response = self.brain.generate(
                prompt_with_web, self.chat_history, task_type="default", max_tokens=500, token=self.token
            )

        # 3. Security Analysis Node (requires token; otherwise falls back to defensive-only mode in ra_brain.py)
        elif cmd.startswith("hack ") or cmd.startswith("security ") or cmd.startswith("audit "):
            sec_sys = "You are Ra's Security Architect. Explain vulnerabilities and defenses clearly and responsibly."
            response = self.brain.generate(
                user_input, self.chat_history, task_type="security",
                system_override=sec_sys, max_tokens=500, token=self.token
            )

        # 4. Code Architecture Node
        elif cmd.startswith("code ") or cmd.startswith("build "):
            coding_sys = "You are Ra's Elite Software Architect. Write high-performance production code."
            response = self.brain.generate(
                user_input, self.chat_history, task_type="coder",
                system_override=coding_sys, max_tokens=500, token=self.token
            )

        # 5. File System Generator (requires token)
        elif cmd.startswith("save code "):
            response = self.save_file_module(user_input)

        # 6. Direct OS Shell Execution (requires token + allowlist, enforced in ra_brain.py)
        elif cmd.startswith("run "):
            raw_command = user_input.split(" ", 1)[1]
            response = self.brain.execute_terminal_command(raw_command, token=self.token)

        # 7. Cloud API Force Option (e.g. "cloud openai write a complex engine script")
        elif cmd.startswith("cloud "):
            parts = user_input.split(" ", 2)
            provider = parts[1]
            prompt = parts[2] if len(parts) > 2 else ""
            response = self.brain.generate(prompt, self.chat_history, sub_node=provider, token=self.token)

        # 8. General Conversation & Intelligence
        else:
            response = self.brain.generate(
                user_input, self.chat_history, task_type="default", max_tokens=400, token=self.token
            )

        self.post_system_log(f"\nRa: {response}")
        self.chat_history += f"\nUser: {user_input}\nRa: {response}"

    def save_file_module(self, command: str):
        parts = command.split(" ", 2)
        if len(parts) < 3:
            return "Usage error: Type 'save code <filename.py> <code content>'"
        filename = parts[1]
        code_content = parts[2].replace("```python", "").replace("```bash", "").replace("```", "").strip()
        return self.brain.write_system_file(filename, code_content, token=self.token)


if __name__ == "__main__":
    root = tk.Tk()
    app = RaGuardianGUI(root)
    root.mainloop()
