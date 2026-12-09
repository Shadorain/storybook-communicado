/**
 * storybook-communicado — live story context in the preview: globals, args and
 * initial args from Storybook's own preview API (decorator context, kept
 * fresh by GLOBALS_UPDATED / STORY_ARGS_UPDATED / STORY_RENDERED), the
 * viewport from this iframe's window. Mirrored to the manager on change so
 * whole-story notes carry the same context as pins.
 */

import { addons } from 'storybook/preview-api';
import { GLOBALS_UPDATED, STORY_ARGS_UPDATED, STORY_RENDERED } from 'storybook/internal/core-events';
import { CONTEXT_STATE, type ContextState } from '../shared/events';
import { buildContext } from '../shared/context';
import type { ThreadContext } from '../shared/types';

interface Live {
  storyId: string;
  globals?: Record<string, unknown>;
  args?: Record<string, unknown>;
  initialArgs?: Record<string, unknown>;
}

const live: Live = { storyId: '' };
let wired = false;
let lastSent = '';

export function currentContext(): ThreadContext {
  return buildContext({
    globals: live.globals,
    args: live.args,
    initialArgs: live.initialArgs,
    viewport: { width: window.innerWidth, height: window.innerHeight },
  });
}

function publish(): void {
  if (!live.storyId) return;
  const state: ContextState = { storyId: live.storyId, context: currentContext() };
  const key = JSON.stringify(state);
  if (key === lastSent) return;
  lastSent = key;
  try {
    addons.getChannel().emit(CONTEXT_STATE, state);
  } catch {
    /* channel not ready */
  }
}

function wire(): void {
  if (wired) return;
  wired = true;
  const ch = addons.getChannel();
  ch.on(GLOBALS_UPDATED, (p: { globals?: Record<string, unknown> }) => {
    if (p?.globals) live.globals = p.globals;
    publish();
  });
  ch.on(STORY_ARGS_UPDATED, (p: { storyId?: string; args?: Record<string, unknown> }) => {
    if (p?.storyId === live.storyId && p.args) live.args = p.args;
    publish();
  });
  ch.on(STORY_RENDERED, publish);
  window.addEventListener('resize', publish);
}

/** Called by the decorator on every render with Storybook's story context. */
export function trackStoryContext(ctx: { id?: string; globals?: Record<string, unknown>; args?: Record<string, unknown>; initialArgs?: Record<string, unknown> }): void {
  wire();
  live.storyId = ctx.id ?? live.storyId;
  live.globals = ctx.globals;
  live.args = ctx.args;
  live.initialArgs = ctx.initialArgs;
  // after the render commits, so the manager sees the settled state
  queueMicrotask(publish);
}
