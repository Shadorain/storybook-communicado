/** Git identity of the running checkout, cached for at most 30 s. */

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

export interface GitInfo {
  branch?: string;
  commit?: string;
}

const TTL_MS = 30_000;
let cached: { at: number; info: Promise<GitInfo> } | null = null;
let root = process.cwd();

export function setGitRoot(dir: string): void {
  root = path.resolve(dir);
  cached = null;
  toplevel = undefined;
}

async function git(args: string[]): Promise<string | undefined> {
  try {
    const { stdout } = await promisify(execFile)('git', ['--no-optional-locks', '-C', root, ...args], { timeout: 4000 });
    return stdout.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function gitInfo(): Promise<GitInfo> {
  const now = Date.now();
  if (!cached || now - cached.at > TTL_MS) {
    const info = Promise.all([git(['rev-parse', '--abbrev-ref', 'HEAD']), git(['rev-parse', 'HEAD'])]).then(([branch, commit]) => ({
      branch: branch === 'HEAD' ? undefined : branch,
      commit,
    }));
    cached = { at: now, info };
  }
  return cached.info;
}

let toplevel: string | null | undefined;

/** Repo-relative form of a path for digests; unchanged when outside the repo. */
export function repoRelPath(p: string | undefined): string | undefined {
  if (!p) return p;
  if (toplevel === undefined) {
    try {
      toplevel = execFileSync('git', ['--no-optional-locks', '-C', root, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
    } catch {
      toplevel = null;
    }
  }
  if (!toplevel) return p;
  const abs = path.resolve(process.cwd(), p);
  if (abs !== toplevel && !abs.startsWith(toplevel + path.sep)) return p;
  return path.relative(toplevel, abs).replace(/\\/g, '/');
}
