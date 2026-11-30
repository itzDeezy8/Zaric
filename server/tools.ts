import vm from 'vm';
import { db } from './db.ts';
import { ResearchEngine } from './research.ts';
import { workspaceManager } from './workspace.ts';

export interface ToolDefinition {
  name: string;
  description: string;
  category: 'research' | 'workspace' | 'testing' | 'memory';
  permissionTier: 'read_only' | 'side_effect_requires_approval';
  parametersSchema: {
    type: string;
    properties: Record<string, { type: string; description: string; required?: boolean }>;
    required: string[];
  };
}

export class ToolRegistry {
  private static tools: Map<string, ToolDefinition> = new Map();

  static {
    // 1. Web Search
    ToolRegistry.register({
      name: 'web_search',
      description: 'Search the live web for verified facts, documentation, or recent news.',
      category: 'research',
      permissionTier: 'read_only',
      parametersSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search keywords or inquiry' },
          max_results: { type: 'number', description: 'Number of results to retrieve (1-5)' },
        },
        required: ['query'],
      },
    });

    // 2. Retrieve Webpage
    ToolRegistry.register({
      name: 'retrieve_webpage',
      description: 'Fetch and sanitize text from a specific public webpage.',
      category: 'research',
      permissionTier: 'read_only',
      parametersSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Full HTTP/HTTPS URL to retrieve' },
        },
        required: ['url'],
      },
    });

    // 3. Read Workspace File
    ToolRegistry.register({
      name: 'read_workspace_file',
      description: 'Read the contents of a file inside the designated sandboxed workspace.',
      category: 'workspace',
      permissionTier: 'read_only',
      parametersSchema: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Relative path of file inside workspace' },
        },
        required: ['filePath'],
      },
    });

    // 4. Propose File Change
    ToolRegistry.register({
      name: 'propose_file_change',
      description: 'Stage a file creation, modification, or deletion as a diff for operator review.',
      category: 'workspace',
      permissionTier: 'side_effect_requires_approval',
      parametersSchema: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Target file path in workspace' },
          content: { type: 'string', description: 'New file content' },
          operation: { type: 'string', description: "'create', 'modify', or 'delete'" },
        },
        required: ['filePath', 'content'],
      },
    });

    // 5. Apply Approved File Change
    ToolRegistry.register({
      name: 'apply_approved_change',
      description: 'Apply a previously approved file modification to disk, taking an automatic backup.',
      category: 'workspace',
      permissionTier: 'side_effect_requires_approval',
      parametersSchema: {
        type: 'object',
        properties: {
          changeId: { type: 'string', description: 'ID of the approved proposal' },
        },
        required: ['changeId'],
      },
    });

    // 6. Run Isolated Test
    ToolRegistry.register({
      name: 'run_isolated_test',
      description: 'Execute an automated test suite in an isolated VM sandbox with restricted globals and timeouts.',
      category: 'testing',
      permissionTier: 'side_effect_requires_approval',
      parametersSchema: {
        type: 'object',
        properties: {
          testName: { type: 'string', description: 'Label for the test' },
          testCode: { type: 'string', description: 'Self-contained JavaScript/TypeScript test logic' },
        },
        required: ['testCode'],
      },
    });
  }

  public static register(tool: ToolDefinition) {
    this.tools.set(tool.name, tool);
  }

  public static getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  public static getAllTools(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  public static getToolsSummary(): string {
    return Array.from(this.tools.values())
      .map(
        t =>
          `- ${t.name} [${t.permissionTier === 'read_only' ? 'SAFE' : 'REQUIRES_APPROVAL'}]: ${t.description}`
      )
      .join('\n');
  }

  /**
   * Executes a tool with explicit security boundaries and permission checks.
   */
  public static async executeTool(
    toolName: string,
    params: Record<string, any>,
    userConfirmedApproval: boolean = false
  ): Promise<{ success: boolean; result?: any; error?: string; requiresApproval?: boolean; changeId?: string }> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      return { success: false, error: `Tool '${toolName}' is not registered in the security registry.` };
    }

    // Require operator approval for any side-effect tool
    if (tool.permissionTier === 'side_effect_requires_approval' && !userConfirmedApproval) {
      db.logAudit(
        'tool_execution',
        'TOOL_APPROVAL_REQUIRED',
        `Blocked execution of '${toolName}' awaiting operator approval.`,
        false,
        'ra'
      );
      return {
        success: false,
        requiresApproval: true,
        error: `Action '${toolName}' alters system state and requires operator confirmation.`,
      };
    }

    try {
      let output: any;

      switch (toolName) {
        case 'web_search': {
          output = await ResearchEngine.searchWeb(params.query, params.max_results || 4);
          break;
        }

        case 'retrieve_webpage': {
          output = await ResearchEngine.retrievePage(params.url);
          break;
        }

        case 'read_workspace_file': {
          output = workspaceManager.readFile(params.filePath);
          break;
        }

        case 'propose_file_change': {
          const proposal = workspaceManager.proposeFileChange(
            params.filePath,
            params.content,
            params.operation || 'modify'
          );
          output = {
            message: 'Change proposed successfully. Awaiting operator review in Diff Viewer.',
            proposal,
          };
          break;
        }

        case 'apply_approved_change': {
          output = workspaceManager.applyApprovedChange(params.changeId);
          break;
        }

        case 'run_isolated_test': {
          output = this.runInIsolatedVm(params.testCode, params.testName || 'Isolated Test');
          break;
        }

        default:
          throw new Error(`Unhandled tool implementation: ${toolName}`);
      }

      db.logAudit(
        'tool_execution',
        'TOOL_EXECUTED',
        `Executed tool '${toolName}' successfully.`,
        true,
        'ra'
      );

      return { success: true, result: output };
    } catch (err: any) {
      db.logAudit(
        'tool_execution',
        'TOOL_EXECUTION_FAILED',
        `Tool '${toolName}' failed: ${err.message}`,
        false,
        'ra'
      );
      return { success: false, error: err.message };
    }
  }

  /**
   * Runs test code in a locked-down V8 VM sandbox.
   * Host shell execution is permanently disabled to prevent system compromise.
   */
  private static runInIsolatedVm(testCode: string, testName: string) {
    const logs: string[] = [];
    const startTime = Date.now();

    // Isolated sandbox: zero access to process, require, fs, child_process, network
    const sandbox = {
      console: {
        log: (...args: any[]) => logs.push(args.map(a => String(a)).join(' ')),
        error: (...args: any[]) => logs.push('[ERROR] ' + args.map(a => String(a)).join(' ')),
      },
      assert: {
        equal: (a: any, b: any, msg?: string) => {
          if (a !== b) throw new Error(msg || `Assertion failed: ${a} !== ${b}`);
        },
        ok: (val: any, msg?: string) => {
          if (!val) throw new Error(msg || 'Assertion failed: value is falsy');
        },
      },
      Math,
      JSON,
      Date,
      setTimeout: undefined,
      process: undefined,
      require: undefined,
    };

    const context = vm.createContext(sandbox);

    try {
      const script = new vm.Script(testCode, { filename: 'isolated_test.js' });
      script.runInContext(context, { timeout: 3000 }); // 3s execution timeout

      const durationMs = Date.now() - startTime;
      return {
        testName,
        status: 'PASSED',
        durationMs,
        logs,
        isolationEnvironment: 'Node.js V8 Sandboxed Context (Host Shell Locked)',
      };
    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      return {
        testName,
        status: 'FAILED',
        durationMs,
        error: err.message,
        logs,
        isolationEnvironment: 'Node.js V8 Sandboxed Context (Host Shell Locked)',
      };
    }
  }
}
