/**
 * storybook-communicado — SQLite thread store at <configDir>/communicado/notes.db.
 *
 * Thread docs live as JSON payloads; the indexed columns exist for filtering
 * and stable ordering. Snapshots sit in their own table so listings stay lean.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { DomSnapshot, Thread, ThreadInput } from '../shared/types';

export interface Store {
  storePath: string;
  listThreads(filter?: { storyId?: string; status?: string }): Thread[];
  getThread(id: string): Thread | null;
  /** Idempotent on `input.id`: an existing id returns the stored thread. */
  createThread(input: ThreadInput, extra: Pick<Thread, 'context' | 'pinned'>): { thread: Thread; replayed: boolean };
  /** Returns null when the thread was deleted concurrently (never resurrects). */
  updateThread(thread: Thread): Thread | null;
  deleteThread(id: string): boolean;
  countThreads(): number;
  putSnapshot(threadId: string, snap: DomSnapshot): void;
  getSnapshot(threadId: string): DomSnapshot | null;
  listSnapshotIds(): Set<string>;
  close(): void;
}

export function newId(): string {
  return `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

const SCHEMA_VERSION = 1;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL,
  story_id TEXT NOT NULL,
  status TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 1,
  branch TEXT,
  commit_sha TEXT,
  updated_at TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_threads_story ON threads(story_id);
CREATE TABLE IF NOT EXISTS counters (
  story_id TEXT PRIMARY KEY,
  next_number INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS snapshots (
  thread_id TEXT PRIMARY KEY,
  payload TEXT NOT NULL
);
`;

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): {
    get(...args: unknown[]): Record<string, unknown> | undefined;
    all(...args: unknown[]): Record<string, unknown>[];
    run(...args: unknown[]): { changes: number | bigint };
  };
  close(): void;
}

function openDb(dbPath: string): SqliteDb {
  // getBuiltinModule keeps the node: prefix intact; bundlers rewrite a plain
  // require('node:sqlite') to a bare specifier Node cannot resolve.
  const sqlite = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule?.('node:sqlite') as
    | { DatabaseSync: new (p: string) => SqliteDb }
    | undefined;
  if (!sqlite?.DatabaseSync) {
    throw new Error('node:sqlite is unavailable — storybook-communicado needs Node >= 22.5');
  }
  return new sqlite.DatabaseSync(dbPath);
}

function sqliteStore(db: SqliteDb, storePath: string): Store {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 3000;');
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0);
  if (version > SCHEMA_VERSION) {
    throw new Error(`${storePath} has schema v${version}; this storybook-communicado understands v${SCHEMA_VERSION}`);
  }
  db.exec(SCHEMA);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);

  const parse = (row: Record<string, unknown>): Thread => JSON.parse(row.payload as string) as Thread;

  const write = (t: Thread, insert: boolean): number => {
    const args = [t.number, t.storyId, t.status, t.pinned ? 1 : 0, t.context?.branch ?? null, t.context?.commit ?? null, t.updatedAt, JSON.stringify(t), t.id];
    const sql = insert
      ? 'INSERT INTO threads (number, story_id, status, pinned, branch, commit_sha, updated_at, payload, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      : 'UPDATE threads SET number = ?, story_id = ?, status = ?, pinned = ?, branch = ?, commit_sha = ?, updated_at = ?, payload = ? WHERE id = ?';
    return Number(db.prepare(sql).run(...args).changes);
  };

  const nextNumber = (storyId: string): number => {
    const row = db.prepare('SELECT next_number FROM counters WHERE story_id = ?').get(storyId);
    const n = row ? Number(row.next_number) : 1;
    db.prepare('INSERT INTO counters (story_id, next_number) VALUES (?, ?) ON CONFLICT(story_id) DO UPDATE SET next_number = excluded.next_number').run(storyId, n + 1);
    return n;
  };

  const getThread = (id: string): Thread | null => {
    const row = db.prepare('SELECT payload FROM threads WHERE id = ?').get(id);
    return row ? parse(row) : null;
  };

  return {
    storePath,
    listThreads(filter) {
      const where: string[] = [];
      const args: unknown[] = [];
      if (filter?.storyId) {
        where.push('story_id = ?');
        args.push(filter.storyId);
      }
      if (filter?.status) {
        where.push('status = ?');
        args.push(filter.status);
      }
      const sql = `SELECT payload FROM threads ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY story_id ASC, number ASC`;
      return db.prepare(sql).all(...args).map(parse);
    },
    getThread,
    createThread(input, extra) {
      const id = input.id ?? newId();
      const existing = getThread(id);
      if (existing) return { thread: existing, replayed: true };
      const ts = nowIso();
      const thread: Thread = {
        id,
        number: nextNumber(input.storyId),
        storyId: input.storyId,
        status: 'open',
        createdAt: ts,
        updatedAt: ts,
        author: input.comments[0]?.author ?? 'anonymous',
        story: { storyId: input.storyId, ...input.story },
        component: input.component ?? null,
        target: input.target,
        pinned: extra.pinned,
        context: extra.context,
        comments: input.comments,
        transient: input.transient === true ? true : undefined,
      };
      write(thread, true);
      return { thread, replayed: false };
    },
    updateThread(thread) {
      const next = { ...thread, updatedAt: nowIso() };
      return write(next, false) > 0 ? next : null;
    },
    deleteThread(id) {
      db.prepare('DELETE FROM snapshots WHERE thread_id = ?').run(id);
      return Number(db.prepare('DELETE FROM threads WHERE id = ?').run(id).changes) > 0;
    },
    countThreads() {
      return Number(db.prepare('SELECT COUNT(*) AS c FROM threads').get()?.c ?? 0);
    },
    putSnapshot(threadId, snap) {
      db.prepare('INSERT INTO snapshots (thread_id, payload) VALUES (?, ?) ON CONFLICT(thread_id) DO UPDATE SET payload = excluded.payload').run(threadId, JSON.stringify(snap));
    },
    getSnapshot(threadId) {
      const row = db.prepare('SELECT payload FROM snapshots WHERE thread_id = ?').get(threadId);
      return row ? (JSON.parse(row.payload as string) as DomSnapshot) : null;
    },
    listSnapshotIds() {
      return new Set(db.prepare('SELECT thread_id FROM snapshots').all().map((r) => String(r.thread_id)));
    },
    close() {
      try {
        db.close();
      } catch {
        /* already closed */
      }
    },
  };
}

let current: Store | null = null;

export function getStore(configDir: string): Store {
  if (current) return current;
  const dir = path.resolve(configDir, 'communicado');
  fs.mkdirSync(dir, { recursive: true });
  const dbPath = path.join(dir, 'notes.db');
  current = sqliteStore(openDb(dbPath), dbPath);
  return current;
}

/** Open a store at an explicit path (tests). */
export function openStore(dbPath: string): Store {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  return sqliteStore(openDb(dbPath), dbPath);
}

export function closeStore(): void {
  current?.close();
  current = null;
}
