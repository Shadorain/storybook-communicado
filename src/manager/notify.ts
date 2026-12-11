/**
 * Opt-in desktop notifications: a note you wrote is ready to check or got a
 * reply from someone else, someone mentions you, or a new note arrives while
 * this tab is hidden.
 */

import { authorStore } from './NameGate';
import { markdownToText } from '../shared/markdown';
import { mentionsName } from '../shared/mentions';
import type { Thread } from '../shared/types';
import { noteLink } from './format';
import { createStore } from './state';

const ENABLED_KEY = 'communicado:notify';

const supported = typeof window !== 'undefined' && 'Notification' in window;

function readEnabled(): boolean {
  try {
    return supported && localStorage.getItem(ENABLED_KEY) === '1' && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

export const notifyEnabled = createStore<boolean>(readEnabled());
export const notifySupported = supported;

/** Ask for permission when turning on; resolves to the resulting state. */
export async function setNotify(on: boolean): Promise<boolean> {
  const granted = on && supported && (Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted');
  try {
    localStorage.setItem(ENABLED_KEY, granted ? '1' : '0');
  } catch {
    /* blocked storage: lasts this session */
  }
  notifyEnabled.set(granted);
  return granted;
}

interface Seen {
  status: Thread['status'];
  comments: number;
}

let seen: Map<string, Seen> | null = null;

function show(t: Thread, title: string, body: string): void {
  const n = new Notification(title, { body: markdownToText(body).slice(0, 180), tag: `communicado-${t.id}` });
  n.onclick = () => {
    window.focus();
    window.location.assign(noteLink(t));
  };
}

/** Compare the full list with the last one and notify on what changed. The
 *  first call only records the baseline. */
export function observeThreads(list: Thread[]): void {
  const next = new Map(list.map((t) => [t.id, { status: t.status, comments: t.comments.length }] as const));
  const prev = seen;
  seen = next;
  if (!prev || !notifyEnabled.get()) return;
  const name = authorStore.get();
  for (const t of list) {
    const before = prev.get(t.id);
    const label = `#${t.number} ${[t.story?.title, t.story?.name].filter(Boolean).join(' › ')}`;
    const mention = t.comments.slice(before?.comments ?? 0).find((c) => c.author !== name && mentionsName(c.mentions, name));
    if (mention) {
      show(t, `${mention.author} mentioned you on ${label}`, mention.body);
      continue;
    }
    if (!before) {
      const author = t.comments[0]?.author;
      if (document.hidden && author !== name) show(t, `New note ${label}`, `${author}: ${t.comments[0]?.body ?? ''}`);
      continue;
    }
    const involved = !!name && t.comments.some((c) => c.author === name);
    if (!involved) continue;
    if (before.status !== 'fixed' && t.status === 'fixed' && t.comments[0]?.author === name) {
      const last = t.comments[t.comments.length - 1];
      show(t, `Ready to check: ${label}`, last ? `${last.author}: ${last.body}` : '');
      continue;
    }
    const fresh = t.comments.slice(before.comments).filter((c) => c.author !== name);
    if (fresh.length) {
      const last = fresh[fresh.length - 1];
      show(t, `Reply on ${label}`, `${last.author}: ${last.body}`);
    }
  }
}
