import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStorybookApi } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { PinIcon } from '@storybook/icons';
import { authorsOf, byRecent, matchesSearch } from './format';
import { Composer } from './Composer';
import { ConnectionBanner } from './ConnectionBanner';
import { usePreviewUi, useThreads } from './hooks';
import { useAuthorName, withAuthor } from './NameGate';
import { createStore, meta, useStore } from './state';
import { SearchBar, ThreadList, type SearchState } from './ThreadList';
import { ThreadCard } from './ThreadView';
import { Button, banner, sendUiCommand } from './ui';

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
      // the screenshot lightbox renders outside the popover
      if (t instanceof Element && t.closest('[data-communicado-overlay]')) return;
      if (!box.current?.contains(t) && !props.anchor.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    // Clicks in the preview iframe never reach this document; they blur the
    // window and focus the iframe. A file picker or another app also blurs
    // it, and must not drop a draft with screenshots in flight.
    const onBlur = (): void => {
      setTimeout(() => {
        if (document.activeElement instanceof HTMLIFrameElement) close();
      });
    };
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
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
  const author = useAuthorName();
  const threads = useThreads(entryId);
  const [search, setSearch] = useState<SearchState>({ query: '', author: '' });
  const all = threads.view.threads;
  const authors = useMemo(() => authorsOf(all), [all]);
  const list = useMemo(() => byRecent(all).filter((t) => matchesSearch(t, search.query, search.author)), [all, search]);
  const [activeId, setActiveId] = useState<string | null>(state.threadId);
  useEffect(() => setActiveId(state.threadId), [state.threadId]);
  // the preview's docs layer reports its entry when it can pin elements
  const canPin = ui?.storyId === entryId;
  const entry = api.getData(entryId) as { title?: string; name?: string; importPath?: string } | undefined;
  const title = `Notes on ${[entry?.title, entry?.name].filter(Boolean).join(' › ') || 'this page'}`;

  return (
    <div
      style={{
        width: POPOVER_WIDTH,
        maxHeight: '70vh',
        overflow: 'auto',
        boxSizing: 'border-box',
        padding: 16,
        borderRadius: 8,
        border: `1px solid ${theme.appBorderColor}`,
        background: theme.background.content,
        boxShadow: theme.base === 'dark' ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(0,0,0,0.12)',
        color: theme.textColor,
        fontFamily: theme.typography.fonts.base,
        fontSize: 12,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 8, borderBottom: `1px solid ${theme.appBorderColor}` }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <b style={{ flex: 1, fontSize: theme.typography.size.s2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={title}>
            {title}
          </b>
          <Button theme={theme} variant="ghost" aria-label="Close" title="Close (Esc)" onClick={close}>
            ×
          </Button>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button theme={theme} variant="solid" aria-expanded={state.composing} onClick={() => (state.composing ? openDocsPopover({ composing: false }) : withAuthor(() => openDocsPopover({ composing: true })))} title="A note on this whole page">
            + Note on page
          </Button>
          {canPin && (
            <Button
              theme={theme}
              variant="outline"
              title="Click an element on the page to leave a note on it"
              onClick={() =>
                withAuthor(() => {
                  sendUiCommand({ command: 'pin' });
                  close();
                })
              }
            >
              <PinIcon width={12} height={12} /> Pin to element
            </Button>
          )}
        </div>
        {all.length > 2 && <SearchBar theme={theme} value={search} onChange={setSearch} authors={authors} />}
      </div>
      <ConnectionBanner />
      {threads.error && (
        <div role="alert" style={banner(theme.color.negative)}>
          {threads.error}
        </div>
      )}
      {threads.notice && (
        <div role="status" style={banner(theme.color.positive)}>
          {threads.notice}
        </div>
      )}
      {state.composing && (
        <Composer
          heading="Note on this whole page"
          placeholder="What's wrong with this page?"
          busy={threads.busy}
          onCancel={() => openDocsPopover({ composing: false })}
          onSubmit={async ({ body, attachments }) => {
            const ok = await threads.create({
              storyId: entryId,
              story: { storyId: entryId, title: entry?.title, name: entry?.name, importPath: entry?.importPath },
              body,
              attachments,
            });
            if (ok) openDocsPopover({ composing: false });
            return ok;
          }}
        />
      )}
      <ThreadList
        threads={list}
        grouped={false}
        empty={search.query || search.author ? 'No notes match the search.' : 'No notes on this page yet.'}
        renderCard={(t) => (
          <ThreadCard
            key={t.id}
            thread={t}
            active={t.id === activeId}
            unsent={threads.view.unsent.has(t.id)}
            restorable={false}
            meta={metaInfo}
            actions={threads}
            me={author}
            onRepin={
              canPin
                ? () => {
                    withAuthor(() => {
                      sendUiCommand({ command: 'repin', threadId: t.id });
                      close();
                    });
                  }
                : undefined
            }
            onClick={() => setActiveId(t.id === activeId ? null : t.id)}
          />
        )}
      />
    </div>
  );
}

