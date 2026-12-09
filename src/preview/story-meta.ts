/** Story metadata from the dev server's index.json, cached per page. */

import type { StoryRef } from '../shared/types';

interface IndexEntry {
  name?: string;
  title?: string;
  type?: string;
  importPath?: string;
  componentPath?: string;
}

let index: Promise<Record<string, IndexEntry> | null> | null = null;

/** index.json sits next to the served page, which may be under a subpath; try that first, then the origin root. */
async function loadIndex(): Promise<Record<string, IndexEntry> | null> {
  const candidates = new Set([new URL('index.json', document.baseURI).href, new URL('/index.json', window.location.origin).href]);
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const body: unknown = await res.json();
      if (body && typeof body === 'object' && 'entries' in body) return body.entries as Record<string, IndexEntry>;
    } catch {
      /* next candidate */
    }
  }
  return null;
}

/**
 * The StoryRef for a story or docs entry. The deep link is relative to the
 * manager's directory, not the origin root, so it works under a subpath.
 */
export async function buildStoryRef(storyId: string, context: { title?: string; name?: string } = {}): Promise<StoryRef> {
  index ??= loadIndex();
  const entry = (await index)?.[storyId];
  const kind = entry?.type === 'docs' ? 'docs' : 'story';
  return {
    storyId,
    title: context.title ?? entry?.title,
    name: context.name ?? entry?.name,
    url: new URL(`?path=/${kind}/${storyId}`, new URL('.', document.baseURI)).href,
    importPath: entry?.importPath,
    componentPath: entry?.componentPath,
  };
}
