/** Channel event names, shared verbatim by the server (CJS) and browser (ESM) bundles. */

import type { Hotkeys } from './hotkeys';
import type { ThreadContext } from './types';

/** Server → all clients after any mutation. */
export const THREADS_CHANGED = 'communicado/threads-changed';

/** Manager → preview: scroll to and highlight a thread's pin. */
export const FOCUS_THREAD = 'communicado/focus-thread';

/** Preview → manager: focus landed. After a story switch the anchors may not be resolved yet, so the manager retries until this ack. */
export const THREAD_FOCUSED = 'communicado/thread-focused';

/** Manager → preview: show/hide the capture layer. */
export const TOGGLE_LAYER = 'communicado/toggle-layer';

/** Manager → preview: re-mount a thread's stored snapshot and show its pin alone. Retried like FOCUS_THREAD. */
export const RECALL_THREAD = 'communicado/recall-thread';

/** Preview → manager: recall landed (or fell back to a live flash); ends the manager's retries. */
export const THREAD_RECALLED = 'communicado/thread-recalled';

/** Preview → manager: capture layer visibility changed. */
export const LAYER_STATE = 'communicado/layer-state';

/** Manager toolbar → preview: run a UI action. */
export const UI_COMMAND = 'communicado/ui-command';

export interface UiCommand {
  command: 'pin' | 'region' | 'layer' | 'help' | 'freeze';
}

/** Preview → manager: toggle the bottom panel on the Communicado tab; only the manager API can do that. */
export const TOGGLE_THREADS_PANEL = 'communicado/toggle-threads-panel';

/** Preview → manager: the reviewer opened or just created this note in the canvas; the manager opens the Notes panel on it. Payload: thread id. */
export const THREAD_SELECTED = 'communicado/thread-selected';

/** Preview → manager: live UI state so toolbar buttons reflect reality. */
export const UI_STATE = 'communicado/ui-state';

export interface UiState {
  /** Entry (story or docs) this state describes. */
  storyId?: string;
  apiOk: boolean | null;
  visible: boolean;
  mode: 'idle' | 'pin' | 'region';
  open: number;
  /** Awaiting the reviewer's verification, so 0 open + N fixed still needs attention. */
  fixed: number;
  rejected: number;
  /** Pinned threads whose element is missing in the live DOM. */
  unanchored: number;
  total: number;
  /** A frozen view (freeze or recall) is mounted. */
  frozen?: boolean;
  unanchoredIds?: string[];
  /** The active hotkey map; null when hotkeys are disabled. */
  hotkeys?: Hotkeys | null;
  /** false when parameters.communicado.frozenView === false. */
  frozenViewEnabled?: boolean;
}

export interface ThreadsChangedPayload {
  storyId?: string;
  threadId?: string;
  /** Informational; listeners key on storyId. */
  reason: 'created' | 'updated' | 'commented' | 'resolved' | 'reopened' | 'fixed' | 'rejected' | 'deleted' | 'snapshot';
}

/** Preview → manager: the current story's capture context, re-sent on change; whole-story notes are created in the manager. */
export const CONTEXT_STATE = 'communicado/context-state';

export interface ContextState {
  storyId: string;
  context: ThreadContext;
}

/** Same-origin API base on the Storybook dev server. */
export const API_BASE = '/communicado/api';
