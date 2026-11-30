import fs from 'fs';
import path from 'path';
import { db } from './db.ts';
import type { ProposedFileChange, WorkspaceProject } from './types.ts';

const WORKSPACE_ROOT = path.resolve(process.cwd(), 'data', 'workspace');
const BACKUPS_ROOT = path.resolve(process.cwd(), 'data', 'backups');

export interface WorkspaceFileNode {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  size?: number;
  updatedAt?: string;
  children?: WorkspaceFileNode[];
}

export class WorkspaceManager {
  constructor() {
    this.ensureDirs();
  }

  private ensureDirs() {
    if (!fs.existsSync(WORKSPACE_ROOT)) {
      fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
    }
    if (!fs.existsSync(BACKUPS_ROOT)) {
      fs.mkdirSync(BACKUPS_ROOT, { recursive: true });
    }

    // Seed initial files if workspace is empty
    const welcomeFile = path.join(WORKSPACE_ROOT, 'welcome.md');
    if (!fs.existsSync(welcomeFile)) {
      fs.writeFileSync(
        welcomeFile,
        `# Ra Sandboxed Project Workspace\n\nAll coding and tool actions by Ra are strictly confined to this directory.\n- Path traversal attempts outside this folder are blocked.\n- File changes require operator review and approval via the Diff Viewer.\n- Automatic backups are retained before any overwrite.\n`,
        'utf-8'
      );
    }
  }

  /**
   * Strictly verifies and resolves a path within the sandboxed workspace.
   * Throws if path traversal (e.g. `../` or `/etc`) is attempted.
   */
  public resolveSafePath(relativePath: string): string {
    // Disallow null bytes
    if (relativePath.includes('\0')) {
      throw new Error('[Security Exception]: Null byte injection detected in path.');
    }

    // Resolve relative to workspace root
    const resolved = path.resolve(WORKSPACE_ROOT, relativePath);

    // Verify boundary containment: resolved must start with WORKSPACE_ROOT
    const rel = path.relative(WORKSPACE_ROOT, resolved);
    if (rel.startsWith('..') || path.isAbsolute(rel) || resolved === path.dirname(WORKSPACE_ROOT)) {
      throw new Error(`[Access Denied]: Path traversal rejected. Path '${relativePath}' escapes the designated workspace sandbox.`);
    }

    return resolved;
  }

  public listFileTree(dirPath: string = WORKSPACE_ROOT): WorkspaceFileNode[] {
    this.ensureDirs();
    const results: WorkspaceFileNode[] = [];

    try {
      const items = fs.readdirSync(dirPath, { withFileTypes: true });

      for (const item of items) {
        if (item.name.startsWith('.')) continue; // skip hidden dotfiles

        const fullPath = path.join(dirPath, item.name);
        const relPath = path.relative(WORKSPACE_ROOT, fullPath);

        if (item.isDirectory()) {
          results.push({
            name: item.name,
            relativePath: relPath,
            isDirectory: true,
            children: this.listFileTree(fullPath),
          });
        } else {
          const stats = fs.statSync(fullPath);
          results.push({
            name: item.name,
            relativePath: relPath,
            isDirectory: false,
            size: stats.size,
            updatedAt: stats.mtime.toISOString(),
          });
        }
      }
    } catch (err: any) {
      console.error('[WorkspaceManager] Error listing file tree:', err.message);
    }

    return results;
  }

  public readFile(relativePath: string): { relativePath: string; content: string; size: number } {
    const fullPath = this.resolveSafePath(relativePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: '${relativePath}'`);
    }

    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      throw new Error(`Target '${relativePath}' is a directory, not a file.`);
    }

    const content = fs.readFileSync(fullPath, 'utf-8');
    return {
      relativePath,
      content,
      size: stat.size,
    };
  }

  /**
   * Generates a proposed diff for operator inspection before writing.
   */
  public proposeFileChange(
    relativePath: string,
    proposedContent: string,
    operation: 'create' | 'modify' | 'delete' = 'modify'
  ): ProposedFileChange {
    const fullPath = this.resolveSafePath(relativePath);
    let originalContent: string | null = null;

    if (fs.existsSync(fullPath)) {
      originalContent = fs.readFileSync(fullPath, 'utf-8');
    } else if (operation === 'modify') {
      operation = 'create';
    }

    // Generate diff summary
    const diffSummary = this.computeUnifiedDiff(
      relativePath,
      originalContent || '',
      operation === 'delete' ? '' : proposedContent
    );

    const change = db.addProposedChange({
      filePath: relativePath,
      operation,
      originalContent,
      proposedContent,
      diffSummary,
    });

    db.logAudit(
      'workspace_action',
      'PROPOSE_FILE_CHANGE',
      `Proposed ${operation} on '${relativePath}' (Pending Approval)`,
      true,
      'ra'
    );

    return change;
  }

  /**
   * Applies an approved file change. Creates a recoverable backup first.
   */
  public applyApprovedChange(changeId: string): { success: boolean; message: string } {
    const change = db.getProposedChanges().find(c => c.id === changeId);
    if (!change) {
      throw new Error(`Change proposal ${changeId} not found.`);
    }

    if (change.status === 'applied') {
      return { success: true, message: 'Change already applied.' };
    }

    const fullPath = this.resolveSafePath(change.filePath);

    // 1. If modifying/overwriting or deleting, create backup
    if (fs.existsSync(fullPath)) {
      const backupDir = path.join(BACKUPS_ROOT, path.dirname(change.filePath));
      fs.mkdirSync(backupDir, { recursive: true });
      const backupFilename = `${path.basename(change.filePath)}.${Date.now()}.bak`;
      fs.copyFileSync(fullPath, path.join(backupDir, backupFilename));
    }

    // 2. Perform write or delete
    if (change.operation === 'delete') {
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } else {
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(fullPath, change.proposedContent, 'utf-8');
    }

    // 3. Mark change as applied
    db.updateProposedChange(changeId, {
      status: 'applied',
      appliedAt: new Date().toISOString(),
    });

    db.logAudit(
      'workspace_action',
      'APPLY_APPROVED_CHANGE',
      `Applied approved ${change.operation} to '${change.filePath}'`,
      true,
      'owner'
    );

    return { success: true, message: `Successfully applied changes to ${change.filePath}` };
  }

  public rejectChange(changeId: string): void {
    db.updateProposedChange(changeId, { status: 'rejected' });
    db.logAudit('workspace_action', 'REJECT_CHANGE', `Rejected change proposal ${changeId}`, true, 'owner');
  }

  /**
   * Creates a text unified diff preview.
   */
  private computeUnifiedDiff(filename: string, original: string, modified: string): string {
    const origLines = original ? original.split('\n') : [];
    const modLines = modified ? modified.split('\n') : [];

    const lines: string[] = [
      `--- a/${filename}`,
      `+++ b/${filename}`,
      `@@ -1,${origLines.length} +1,${modLines.length} @@`,
    ];

    const maxLen = Math.max(origLines.length, modLines.length);
    for (let i = 0; i < maxLen; i++) {
      const oldLine = origLines[i];
      const newLine = modLines[i];

      if (oldLine === newLine && oldLine !== undefined) {
        lines.push(` ${oldLine}`);
      } else {
        if (oldLine !== undefined) {
          lines.push(`-${oldLine}`);
        }
        if (newLine !== undefined) {
          lines.push(`+${newLine}`);
        }
      }
    }

    return lines.join('\n');
  }

  /**
   * Export all workspace files as a single JSON bundle for download.
   */
  public exportWorkspaceBundle(): { projectName: string; exportedAt: string; files: Record<string, string> } {
    const files: Record<string, string> = {};

    const traverse = (dir: string) => {
      const items = fs.readdirSync(dir, { withFileTypes: true });
      for (const item of items) {
        if (item.name.startsWith('.')) continue;
        const full = path.join(dir, item.name);
        const rel = path.relative(WORKSPACE_ROOT, full);
        if (item.isDirectory()) {
          traverse(full);
        } else {
          try {
            files[rel] = fs.readFileSync(full, 'utf-8');
          } catch {
            // skip binary
          }
        }
      }
    };

    traverse(WORKSPACE_ROOT);

    return {
      projectName: 'Ra-Workspace-Export',
      exportedAt: new Date().toISOString(),
      files,
    };
  }
}

export const workspaceManager = new WorkspaceManager();
