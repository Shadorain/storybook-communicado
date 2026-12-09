/**
 * Live capture context: globals and args from Storybook's preview API, the
 * viewport from this iframe. Mirrored to the manager on change so whole-story
 * notes carry the same context as pins.
 */

import { addons } from 'storybook/preview-api';
import { GLOBALS_UPDATED, STORY_ARGS_UPDATED, STORY_RENDERED } from 'storybook/internal/core-events';
import { CONTEXT_STATE, type ContextState } from '../shared/events';
import { buildContext } from '../shared/context';
import type { ThreadContext } from '../shared/types';
import { emit } from './dom';

type Values = Record<string, unknown>;

const live: { storyId: string; globals?: Values; args?: Values; initialArgs?: Values } = { storyId: '' };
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
  emit(CONTEXT_STATE, state);
}

function wire(): void {
  if (wired) return;
  wired = true;
  const ch = addons.getChannel();
  ch.on(GLOBALS_UPDATED, (p: { globals?: Values }) => {
    if (p?.globals) live.globals = p.globals;
    publish();
  });
  ch.on(STORY_ARGS_UPDATED, (p: { storyId?: string; args?: Values }) => {
    if (p?.storyId === live.storyId && p.args) live.args = p.args;
    publish();
  });
  ch.on(STORY_RENDERED, publish);
  window.addEventListener('resize', publish);
}

/** Called by the decorator on every story render. */
export function trackStoryContext(ctx: { id?: string; globals?: Values; args?: Values; initialArgs?: Values }): void {
  wire();
  live.storyId = ctx.id ?? live.storyId;
  live.globals = ctx.globals;
  live.args = ctx.args;
  live.initialArgs = ctx.initialArgs;
  // after the render commits, so the manager sees the settled state
  queueMicrotask(publish);
}

/** A docs page has no args of its own; it keeps the globals its embedded stories report. */
export function trackDocsContext(globals: Values | undefined, docsId?: string): void {
  wire();
  if (docsId) {
    live.storyId = docsId;
    live.args = undefined;
    live.initialArgs = undefined;
  }
  if (globals) live.globals = globals;
  queueMicrotask(publish);
}
