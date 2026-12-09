import React, { useEffect, useMemo, useState } from 'react';
import { addons, useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { CommentIcon } from '@storybook/icons';
import { API_BASE, FOCUS_THREAD, RECALL_THREAD, THREAD_FOCUSED, THREAD_RECALLED } from '../shared/events';
import { DEFAULT_HOTKEYS, hotkeyLabel } from '../shared/hotkeys';
import { compactArgs } from '../shared/context';
import type { Thread } from '../shared/types';
import { fetchExport } from './api';
import { Composer } from './Composer';
import { ConnectionBanner } from './ConnectionBanner';
import { byRecent, byStory, isOpen, isWholeEntry, restoreView } from './format';
import { useAuthor, usePreviewUi, useThreads } from './hooks';
import { contextFor, meta, pendingSelect, useStore } from './state';
import { ThreadList } from './ThreadList';
import { ThreadCard } from './ThreadView';
import { MiniButton, Segmented, banner, inputStyle } from './ui';

const SORT_KEY = 'communicado:sort';

type Filter = 'all' | 'open' | 'active' | 'review' | 'rejected';
type Sort = 'story' | 'recent';

const FILTERS: Record<Filter, { label: string; title: string; test: (t: Thread) => boolean; empty: string }> = {
  all: { label: 'all', title: 'Show everything', test: () => true, empty: '' },
  open: { label: 'open', title: 'Only open notes (the agent work queue)', test: isOpen, empty: 'Nothing open: every note is ready to check, rejected or resolved.' },
  active: { label: 'active', title: 'Everything not resolved', test: (t) => t.status !== 'resolved', empty: 'Nothing outstanding: every note is resolved.' },
  review: { label: 'ready to check', title: 'Notes the agent marked fixed, waiting for you', test: (t) => t.status === 'fixed', empty: 'Nothing ready to check.' },
  rejected: { label: 'rejected', title: "Fixes you rejected, waiting for the agent's re-work", test: (t) => t.status === 'rejected', empty: 'Nothing rejected.' },
};

/**
 * Ask the preview to act on a note, re-sending until it acknowledges: after a
 * story switch the preview resolves pins only once the new story loaded.
 */
function emitUntilAck(event: string, ackEvent: string, id: string, onDone: () => void): void {
  const ch = addons.getChannel();
  let attempts = 0;
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    ch.removeListener(ackEvent, ack);
    onDone();
  };
  const ack = (acked: unknown): void => {
    if (acked === id) finish();
  };
  ch.on(ackEvent, ack);
  const tick = (): void => {
    if (done) return;
    if (attempts++ >= 5) return finish();
    ch.emit(event, id);
    window.setTimeout(tick, 400);
  };
  window.setTimeout(tick, 400);
}

const readSort = (): Sort => {
  try {
    return localStorage.getItem(SORT_KEY) === 'story' ? 'story' : 'recent';
  } catch {
    return 'recent';
  }
};

export function NotesPanel(): React.ReactElement {
  const theme = useTheme();
  const api = useStorybookApi();
  const state = useStorybookState();
  const storyId = state.storyId as string | undefined;
  const { ui, hk, hotkeysOn } = usePreviewUi();
  const metaInfo = useStore(meta);
  const pending = useStore(pendingSelect);
  const [author, saveAuthor] = useAuthor();

  const [scope, setScope] = useState<'story' | 'all'>('story');
  const inbox = scope === 'all';
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSortState] = useState<Sort>(readSort);
  const setSort = (s: Sort): void => {
    setSortState(s);
    try {
      localStorage.setItem(SORT_KEY, s);
    } catch {
      /* blocked storage: the choice lasts this session */
    }
  };
  const [activeId, setActiveId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [recallsPending, setRecallsPending] = useState(0);

  const threads = useThreads(inbox ? undefined : storyId, author);
  const all = threads.view.threads;

  const focus = (t: Thread): void => {
    setActiveId(t.id);
    if (t.storyId === storyId) return addons.getChannel().emit(FOCUS_THREAD, t.id);
    api.selectStory(t.storyId);
    emitUntilAck(FOCUS_THREAD, THREAD_FOCUSED, t.id, () => {});
  };

  const recall = (t: Thread): void => {
    setActiveId(t.id);
    if (t.storyId === storyId) return addons.getChannel().emit(RECALL_THREAD, t.id);
    api.selectStory(t.storyId);
    setRecallsPending((n) => n + 1);
    emitUntilAck(RECALL_THREAD, THREAD_RECALLED, t.id, () => setRecallsPending((n) => n - 1));
  };

  const select = (t: Thread): void => (isWholeEntry(t) ? setActiveId(t.id) : focus(t));

  // a note requested by URL or by the canvas: select it once it is listed
  useEffect(() => {
    if (!pending) return;
    const t = all.find((x) => x.id === pending);
    if (!t) return;
    pendingSelect.set(null);
    setScope('story');
    select(t);
  }, [pending, all]);

  const ordered = useMemo(() => (sort === 'recent' && !inbox ? byRecent(all) : byStory(all)), [all, sort, inbox]);
  const shown = useMemo(
    () => ordered.filter(inbox ? (t) => t.status !== 'resolved' && t.status !== 'rejected' : FILTERS[filter].test),
    [ordered, filter, inbox],
  );
  const unpinnedIds = useMemo(() => new Set(inbox ? [] : ui?.unanchoredIds ?? []), [inbox, ui]);
  const fixedCount = ordered.filter((t) => t.status === 'fixed').length;
  const rejectedCount = ordered.filter((t) => t.status === 'rejected').length;
  const summary = all.length
    ? [
        `${ordered.filter(isOpen).length} open`,
        fixedCount && `${fixedCount} ready to check`,
        rejectedCount && `${rejectedCount} rejected`,
        unpinnedIds.size && `${unpinnedIds.size} unpinned`,
      ]
        .filter(Boolean)
        .join(' · ') + ` / ${all.length} notes`
    : 'no notes';

  const exportTo = (format: 'md' | 'json', sink: 'copy' | 'download'): void => {
    void fetchExport(format, inbox ? undefined : storyId)
      .then(async (text) => {
        if (sink === 'download') return download(text, `communicado-review.${format}`);
        try {
          await navigator.clipboard.writeText(text);
          threads.setNotice(`${format === 'md' ? 'Markdown digest' : 'JSON bundle'} copied to clipboard`, 2500);
        } catch {
          threads.setError('Clipboard blocked; use Download instead');
        }
      })
      .catch((e) => threads.setError(e instanceof Error ? e.message : String(e)));
  };

  const context = contextFor(storyId);
  const contextText = context
    ? [context.theme && `theme ${context.theme}`, context.viewport && `${context.viewport.width}×${context.viewport.height}`, compactArgs(context.args)].filter(Boolean).join(' · ') || 'default view'
    : 'context not reported yet';

  const pinKey = hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin);
  const regionKey = hotkeyLabel(hk.region, DEFAULT_HOTKEYS.region);
  const empty = all.length
    ? FILTERS[filter].empty
    : inbox
      ? 'Inbox empty: no open or ready-to-check notes on any story.'
      : hotkeysOn
        ? <>No notes on this story. Click <b>Comment</b> in the toolbar (or press <b>{pinKey}</b>) and click an element, press <b>{regionKey}</b> to mark a region, or use <b>Note on story</b> above.</>
        : <>No notes on this story. Click <b>Comment</b> in the toolbar and click an element, or use <b>Note on story</b> above.</>;

  return (
    <div style={{ fontFamily: theme.typography.fonts.base, fontSize: 13, padding: '8px 10px', height: '100%', overflow: 'auto', color: theme.textColor }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` }}>
        <Segmented
          theme={theme}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'story', label: 'This story' },
            { value: 'all', label: 'Inbox', title: 'Open and ready-to-check notes on every story; click one to restore its view' },
          ]}
        />
        <button
          style={{ padding: '3px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', background: 'transparent', color: theme.textColor, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7 }}
          disabled={!storyId}
          onClick={() => {
            setScope('story');
            setComposing((v) => !v);
          }}
          title="A note on the whole story, not one element"
        >
          + Note on story
        </button>
        {!inbox && (
          <>
            <Segmented theme={theme} value={filter} onChange={setFilter} options={(Object.keys(FILTERS) as Filter[]).map((f) => ({ value: f, label: FILTERS[f].label, title: FILTERS[f].title }))} />
            <Segmented
              theme={theme}
              value={sort}
              onChange={setSort}
              options={[
                { value: 'story', label: 'by story', title: 'Story, then note number: resolving never reorders the list' },
                { value: 'recent', label: 'latest', title: 'Most recently touched first' },
              ]}
            />
          </>
        )}
        <span style={{ fontSize: 11, color: theme.textMutedColor }}>{summary}</span>
        <span style={{ flex: 1 }} />
        <input
          style={{ ...inputStyle(theme), fontSize: 11, width: 110 }}
          value={author}
          onChange={(e) => saveAuthor(e.target.value)}
          placeholder="your name"
          title="Your name on notes and replies (remembered in this browser)"
        />
      </div>

      <ConnectionBanner />
      {threads.error && <div style={banner(theme.color.negative)}>{threads.error}</div>}
      {composing && storyId && (
        <Composer
          heading={`Note on the whole story · ${contextText}`}
          placeholder="What's wrong with this story?"
          author={author}
          busy={threads.busy}
          onCancel={() => setComposing(false)}
          onSubmit={async (body, name) => {
            if (!author.trim()) saveAuthor(name);
            const story = api.getCurrentStoryData();
            const ok = await threads.create({
              storyId,
              story: { storyId, title: story?.title, name: story?.name, importPath: story?.importPath },
              body,
              author: name,
              context,
            });
            if (ok) setComposing(false);
            return ok;
          }}
        />
      )}
      {threads.notice && <div style={banner(theme.color.positive)}>{threads.notice}</div>}

      <ThreadList
        threads={shown}
        grouped={inbox}
        empty={empty}
        renderCard={(t) => (
          <ThreadCard
            key={t.id}
            thread={t}
            active={t.id === activeId}
            unsent={threads.view.unsent.has(t.id)}
            latestFirst={sort === 'recent' && !inbox}
            restorable={!inbox}
            meta={metaInfo}
            actions={threads}
            canvas={{ hasSnapshot: threads.snapshots.has(t.id), unpinned: unpinnedIds.has(t.id), recallPending: recallsPending > 0, onRecall: () => recall(t) }}
            onClick={() => (inbox ? restoreView(t) : select(t))}
            rowTitle={inbox ? 'Restore this note’s view (story, theme, args)' : undefined}
          />
        )}
      />

      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', paddingTop: 8, marginTop: 6, borderTop: `1px solid ${theme.appBorderColor}`, position: 'sticky', bottom: 0, background: theme.barBg ?? theme.background.app }}>
        <span style={{ fontSize: 10.5, color: theme.textMutedColor, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <CommentIcon width={11} height={11} /> agent digest:
        </span>
        <MiniButton theme={theme} onClick={() => exportTo('md', 'copy')}>copy md</MiniButton>
        <MiniButton theme={theme} onClick={() => exportTo('json', 'copy')}>copy json</MiniButton>
        <MiniButton theme={theme} onClick={() => exportTo('md', 'download')}>download md</MiniButton>
        <MiniButton theme={theme} onClick={() => exportTo('json', 'download')}>download json</MiniButton>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono }}>{`curl ${API_BASE}/export?format=md`}</span>
      </div>
    </div>
  );
}

function download(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
