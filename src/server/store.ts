/**
 * SQLite thread store at <configDir>/communicado/notes.db. Threads are JSON
 * payloads; the columns exist for filtering and ordering. Snapshots get their
 * own table so listings stay small.
 */

import { withMentions } from './threads';
import fs from 'node:fs';
import path from 'node:path';
import type { AttachmentMime, Comment, DomSnapshot, Thread, ThreadInput } from '../shared/types';

export interface StoredAttachment {
  id: string;
  mime: AttachmentMime;
  bytes: number;
  width?: number;
  height?: number;
  data: Buffer;
}

export interface Store {
  listThreads(filter?: { storyId?: string; status?: string }): Thread[];
  getThread(id: string): Thread | null;
  /** Idempotent on `input.id`: an existing id returns the stored thread. */
  createThread(input: ThreadInput, extra: Pick<Thread, 'context' | 'pinned'> & { comments: Comment[] }): { thread: Thread; replayed: boolean };
  /** Returns null when the thread was deleted concurrently (never resurrects). */
  updateThread(thread: Thread): Thread | null;
  deleteThread(id: string): boolean;
  countThreads(): number;
  putSnapshot(threadId: string, snap: DomSnapshot): void;
  getSnapshot(threadId: string): DomSnapshot | null;
  listSnapshotIds(): Set<string>;
  putAttachment(a: StoredAttachment): void;
  getAttachment(id: string): StoredAttachment | null;
  /** Records people for @mention suggestions; first spelling of a name wins. */
  addAuthors(names: Iterable<string>): void;
  /** The roster plus every note and comment author, sorted. */
  listAuthors(): string[];
  /** Latest change cursor; every thread write takes the next value. */
  cursor(): number;
  /** Threads written after `cursor`, oldest first. */
  changedSince(cursor: number): Thread[];
  close(): void;
}

function newId(): string {
  return `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

const SCHEMA_VERSION = 2;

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
CREATE TABLE IF NOT EXISTS authors (
  name TEXT PRIMARY KEY COLLATE NOCASE,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  created_at TEXT NOT NULL,
  data BLOB NOT NULL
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
    throw new Error('node:sqlite is unavailable — storybook-communicado needs Node >= 22.13');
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
  const columns = db.prepare('PRAGMA table_info(threads)').all().map((c) => String(c.name));
  if (!columns.includes('seq')) db.exec('ALTER TABLE threads ADD COLUMN seq INTEGER NOT NULL DEFAULT 0; CREATE INDEX IF NOT EXISTS idx_threads_seq ON threads(seq);');
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  let seq = Number(db.prepare('SELECT MAX(seq) AS s FROM threads').get()?.s ?? 0);

  const parse = (row: Record<string, unknown>): Thread => {
    const t = JSON.parse(row.payload as string) as Thread;
    // notes stored before mentions existed get them derived on read
    for (const c of t.comments ?? []) withMentions(c);
    return t;
  };

  const addAuthors = (names: Iterable<string>): void => {
    const ts = nowIso();
    const upsert = db.prepare('INSERT INTO authors (name, first_seen, last_seen) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET last_seen = excluded.last_seen');
    for (const raw of names) {
      const name = authorName(raw);
      if (name) upsert.run(name, ts, ts);
    }
  };

  const write = (t: Thread, insert: boolean): number => {
    const args = [t.number, t.storyId, t.status, t.pinned ? 1 : 0, t.context?.branch ?? null, t.context?.commit ?? null, t.updatedAt, JSON.stringify(t), seq + 1, t.id];
    const sql = insert
      ? 'INSERT INTO threads (number, story_id, status, pinned, branch, commit_sha, updated_at, payload, seq, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      : 'UPDATE threads SET number = ?, story_id = ?, status = ?, pinned = ?, branch = ?, commit_sha = ?, updated_at = ?, payload = ?, seq = ? WHERE id = ?';
    const changed = Number(db.prepare(sql).run(...args).changes);
    if (changed) {
      seq++;
      addAuthors(t.comments.map((c) => c.author));
    }
    return changed;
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
        comments: extra.comments,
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
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM snapshots WHERE thread_id = ?').run(id);
        const gone = Number(db.prepare('DELETE FROM threads WHERE id = ?').run(id).changes) > 0;
        db.exec('COMMIT');
        return gone;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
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
    putAttachment(a) {
      db.prepare('INSERT INTO attachments (id, mime, bytes, width, height, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        a.id,
        a.mime,
        a.bytes,
        a.width ?? null,
        a.height ?? null,
        nowIso(),
        a.data,
      );
    },
    getAttachment(id) {
      const row = db.prepare('SELECT id, mime, bytes, width, height, data FROM attachments WHERE id = ?').get(id);
      if (!row) return null;
      return {
        id: String(row.id),
        mime: row.mime as AttachmentMime,
        bytes: Number(row.bytes),
        ...(row.width != null ? { width: Number(row.width), height: Number(row.height) } : {}),
        data: Buffer.from(row.data as Uint8Array),
      };
    },
    addAuthors,
    listAuthors() {
      // notes written before the roster existed still count
      const fromNotes = db.prepare("SELECT DISTINCT json_extract(c.value, '$.author') AS name FROM threads, json_each(threads.payload, '$.comments') AS c").all();
      const byKey = new Map<string, string>();
      for (const r of [...db.prepare('SELECT name FROM authors').all(), ...fromNotes]) {
        const name = authorName(r.name);
        if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
      }
      return [...byKey.values()].sort((a, b) => a.localeCompare(b));
    },
    cursor() {
      return seq;
    },
    changedSince(cursor) {
      return db.prepare('SELECT payload FROM threads WHERE seq > ? ORDER BY seq ASC').all(cursor).map(parse);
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

/** A usable person name, or null: trimmed, one line, at most 80 chars, not the placeholder `anonymous`. */
export function authorName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  return name && name.length <= 80 && !/[\n\r]/.test(name) && name !== 'anonymous' ? name : null;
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

export function closeStore(): void {
  current?.close();
  current = null;
}
