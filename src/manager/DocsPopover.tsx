import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addons, useStorybookApi } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { PinIcon } from '@storybook/icons';
import { UI_COMMAND, type UiCommand } from '../shared/events';
import { byRecent } from './format';
import { Composer } from './Composer';
import { ConnectionBanner } from './ConnectionBanner';
import { useAuthor, usePreviewUi, useThreads } from './hooks';
import { createStore, meta, useStore } from './state';
import { ThreadList } from './ThreadList';
import { ThreadCard } from './ThreadView';
import { banner, type ManagerTheme } from './ui';

const POPOVER_WIDTH = 420;

export interface DocsPopoverState {
  open: boolean;
  composing: boolean;
  threadId: string | null;
}

/** Storybook hides addon panels on docs pages; this popover is their notes
 *  surface. A store so the toolbar and channel listeners can open it. */
export const docsPopover = createStore<DocsPopoverState>({ open: false, composing: false, threadId: null });

export const openDocsPopover = (patch: Partial<DocsPopoverState>): void => docsPopover.set({ ...docsPopover.get(), open: true, ...patch });

const close = (): void => docsPopover.set({ open: false, composing: false, threadId: null });

/** Anchored under `anchor`, kept inside the viewport; closes on Escape or an
 *  outside click. */
export function DocsPopover(props: { anchor: React.RefObject<HTMLElement | null>; entryId: string }): React.ReactElement | null {
  const state = useStore(docsPopover);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!state.open || !props.anchor.current) return;
    const r = props.anchor.current.getBoundingClientRect();
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_WIDTH - 8)) });
  }, [state.open, props.anchor]);

  useEffect(() => {
    if (!state.open) return undefined;
    const onDown = (e: MouseEvent): void => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !props.anchor.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    // clicks in the preview iframe never reach this document; they blur the window
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
    };
  }, [state.open, props.anchor]);

  if (!state.open || !pos) return null;
  return createPortal(
    <div ref={box} role="dialog" aria-label="Notes on this page" style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 1000 }}>
      <DocsNotes entryId={props.entryId} state={state} />
    </div>,
    document.body,
  );
}

function DocsNotes(props: { entryId: string; state: DocsPopoverState }): React.ReactElement {
  const { entryId, state } = props;
  const theme = useTheme();
  const api = useStorybookApi();
  const { ui } = usePreviewUi();
  const metaInfo = useStore(meta);
  const [author, saveAuthor] = useAuthor();
  const threads = useThreads(entryId, author);
  const list = byRecent(threads.view.threads);
  const [activeId, setActiveId] = useState<string | null>(state.threadId);
  useEffect(() => setActiveId(state.threadId), [state.threadId]);
  // the preview's docs layer reports its entry when it can pin elements
  const canPin = ui?.storyId === entryId;
  const entry = api.getData(entryId) as { title?: string; name?: string; importPath?: string } | undefined;

  return (
    <div
      style={{
        width: POPOVER_WIDTH,
        maxHeight: '70vh',
        overflow: 'auto',
        padding: '8px 10px',
        borderRadius: 8,
        border: `1px solid ${theme.appBorderColor}`,
        background: theme.background.content,
        boxShadow: '0 8px 28px rgba(0,0,0,0.18)',
        color: theme.textColor,
        fontFamily: theme.typography.fonts.base,
        fontSize: 13,
      }}
    >
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` }}>
        <b style={{ fontSize: 12 }}>Notes on {[entry?.title, entry?.name].filter(Boolean).join(' › ') || 'this page'}</b>
        <span style={{ flex: 1 }} />
        {canPin && (
          <button
            style={headerButton(theme)}
            title="Click an element on the page to leave a note on it"
            onClick={() => {
              const cmd: UiCommand = { command: 'pin' };
              addons.getChannel().emit(UI_COMMAND, cmd);
              close();
            }}
          >
            <PinIcon width={11} height={11} /> Pin to element
          </button>
        )}
        <button style={headerButton(theme)} onClick={() => openDocsPopover({ composing: !state.composing })} title="A note on this whole page">
          + Note on page
        </button>
        <button style={headerButton(theme)} aria-label="Close" title="Close (Esc)" onClick={close}>
          ×
        </button>
      </div>
      <ConnectionBanner />
      {threads.error && <div style={banner(theme.color.negative)}>{threads.error}</div>}
      {threads.notice && <div style={banner(theme.color.positive)}>{threads.notice}</div>}
      {state.composing && (
        <Composer
          heading="Note on this whole page"
          placeholder="What's wrong with this page?"
          author={author}
          busy={threads.busy}
          onCancel={() => openDocsPopover({ composing: false })}
          onSubmit={async (body, name) => {
            if (!author.trim()) saveAuthor(name);
            const ok = await threads.create({
              storyId: entryId,
              story: { storyId: entryId, title: entry?.title, name: entry?.name, importPath: entry?.importPath },
              body,
              author: name,
            });
            if (ok) openDocsPopover({ composing: false });
            return ok;
          }}
        />
      )}
      <ThreadList
        threads={list}
        grouped={false}
        empty="No notes on this page yet. Use Note on page to start one."
        renderCard={(t) => (
          <ThreadCard
            key={t.id}
            thread={t}
            active={t.id === activeId}
            unsent={threads.view.unsent.has(t.id)}
            latestFirst
            restorable={false}
            meta={metaInfo}
            actions={threads}
            onClick={() => setActiveId(t.id === activeId ? null : t.id)}
          />
        )}
      />
    </div>
  );
}

const headerButton = (theme: ManagerTheme): React.CSSProperties => ({
  padding: '3px 9px',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  borderRadius: 6,
  border: `1px solid ${theme.appBorderColor}`,
  background: 'transparent',
  color: theme.textColor,
  display: 'inline-flex',
  gap: 4,
  alignItems: 'center',
});
