import React, { useEffect, useMemo, useState } from 'react';
import { addons, useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { BellIcon } from '@storybook/icons';
import { API_BASE, FOCUS_THREAD, RECALL_THREAD, THREAD_FOCUSED, THREAD_RECALLED } from '../shared/events';
import { DEFAULT_HOTKEYS, hotkeyLabel } from '../shared/hotkeys';
import { compactArgs } from '../shared/context';
import type { Thread } from '../shared/types';
import { fetchExport } from './api';
import { Composer } from './Composer';
import { ConnectionBanner } from './ConnectionBanner';
import { authorsOf, byRecent, byStory, isWholeEntry, matchesSearch, mentions, restoreView } from './format';
import { usePreviewUi, useThreads } from './hooks';
import { changeAuthor, useAuthorName, withAuthor } from './NameGate';
import { notifyEnabled, notifySupported, setNotify } from './notify';
import { contextFor, meta, panelRequest, pendingSelect, useStore } from './state';
import { SearchBar, ThreadList, type SearchState } from './ThreadList';
import { ThreadCard } from './ThreadView';
import { Button, META, Segmented, banner, sendUiCommand } from './ui';

const SORT_KEY = 'communicado:sort';

type Filter = 'all' | 'open' | 'active' | 'review' | 'rejected';
type Sort = 'story' | 'recent';

const FILTERS: Record<Filter, { label: string; title: string; test: (t: Thread) => boolean; empty: string }> = {
  active: { label: 'Active', title: 'Everything not resolved', test: (t) => t.status !== 'resolved', empty: 'Nothing outstanding: every note is resolved.' },
  open: { label: 'Open', title: 'The agent work queue', test: (t) => t.status === 'open', empty: 'Nothing open.' },
  review: { label: 'To check', title: 'Fixed by the agent, waiting for you', test: (t) => t.status === 'fixed', empty: 'Nothing to check.' },
  rejected: { label: 'Rejected', title: "Waiting for the agent's re-work", test: (t) => t.status === 'rejected', empty: 'Nothing rejected.' },
  all: { label: 'All', title: 'Every note, resolved included', test: () => true, empty: '' },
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
  tick();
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
  const notifying = useStore(notifyEnabled);
  const author = useAuthorName();

  const [scope, setScope] = useState<'story' | 'all'>('story');
  const inbox = scope === 'all';
  const [filter, setFilter] = useState<Filter>('active');
  const [search, setSearch] = useState<SearchState>({ query: '', author: '' });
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
  const [mentionsMe, setMentionsMe] = useState(false);

  const request = useStore(panelRequest);
  useEffect(() => {
    if (!request) return;
    panelRequest.set(null);
    setScope(request.inbox ? 'all' : 'story');
    if (request.compose) setComposing(true);
  }, [request]);

  const threads = useThreads(inbox ? undefined : storyId);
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

  const select = (t: Thread): void => {
    if (t.id === activeId) return setActiveId(null);
    if (isWholeEntry(t)) setActiveId(t.id);
    else focus(t);
  };

  // a note requested by URL or by the canvas: select it once it is listed
  useEffect(() => {
    if (!pending) return;
    const t = all.find((x) => x.id === pending);
    if (!t) return;
    pendingSelect.set(null);
    setScope('story');
    if (!FILTERS[filter].test(t)) setFilter('all');
    if (isWholeEntry(t)) setActiveId(t.id);
    else focus(t);
  }, [pending, all]);

  const ordered = useMemo(() => (sort === 'recent' && !inbox ? byRecent(all) : byStory(all)), [all, sort, inbox]);
  const authors = useMemo(() => authorsOf(all), [all]);
  const shown = useMemo(
    () =>
      ordered.filter(
        (t) => (inbox ? t.status !== 'resolved' : FILTERS[filter].test(t)) && matchesSearch(t, search.query, search.author) && (!mentionsMe || mentions(t, author)),
      ),
    [ordered, filter, inbox, search, mentionsMe, author],
  );
  const unpinnedIds = useMemo(() => new Set(inbox ? [] : ui?.unanchoredIds ?? []), [inbox, ui]);
  const count = (s: Thread['status']): number => all.filter((t) => t.status === s).length;
  const summary = all.length
    ? [`${count('open')} open`, count('fixed') && `${count('fixed')} to check`, count('rejected') && `${count('rejected')} rejected`].filter(Boolean).join(' · ')
    : '';

  const exportTo = (format: 'md' | 'json', sink: 'copy' | 'download'): void => {
    void fetchExport(format, inbox ? undefined : storyId)
      .then(async (text) => {
        if (sink === 'download') return download(text, `communicado-review${inbox || !storyId ? '' : `-${storyId}`}.${format}`);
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

  const searching = !!search.query.trim() || !!search.author || mentionsMe;
  const pinKey = hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin);
  const empty = searching
    ? 'No notes match the search.'
    : all.length
      ? FILTERS[filter].empty
      : inbox
        ? 'Nothing waiting on any story.'
        : <>No notes yet. Click <b>Comment</b> in the toolbar{hotkeysOn ? <> (or press <b>{pinKey}</b>)</> : null}, then click an element.</>;

  return (
    <div style={{ fontFamily: theme.typography.fonts.base, fontSize: 12, padding: '8px 16px 0', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxSizing: 'border-box', color: theme.textColor }}>
      <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 8, borderBottom: `1px solid ${theme.appBorderColor}` }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Segmented
            theme={theme}
            label="Scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'story', label: 'This story' },
              { value: 'all', label: 'Inbox', title: 'Unresolved notes on every story; click one to restore its view' },
            ]}
          />
          {!inbox && (
            <Segmented
              theme={theme}
              label="Status"
              value={filter}
              onChange={setFilter}
              options={(Object.keys(FILTERS) as Filter[]).map((f) => ({ value: f, label: FILTERS[f].label, title: FILTERS[f].title }))}
            />
          )}
          {!inbox && (
            <Segmented
              theme={theme}
              label="Order"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'recent', label: 'Latest', title: 'Most recently touched first' },
                { value: 'story', label: 'By number', title: 'Note number: resolving never reorders the list' },
              ]}
            />
          )}
          <span style={{ flex: 1 }} />
          {notifySupported && (
            <Button
              theme={theme}
              variant="ghost"
              tone={notifying ? 'accent' : 'neutral'}
              aria-pressed={notifying}
              title={notifying ? 'Desktop notifications on: click to turn off' : 'Notify me when my notes are ready to check or get a reply, when someone @mentions you, and of new notes while this tab is hidden'}
              onClick={() => void setNotify(!notifying).then((ok) => !ok && !notifying && threads.setError('Notifications are blocked for this site in the browser settings'))}
            >
              <BellIcon width={12} height={12} /> {notifying ? 'Notifying' : 'Notify me'}
            </Button>
          )}
          <span style={{ fontSize: META, color: theme.textMutedColor, whiteSpace: 'nowrap' }}>
            {author ? (
              <>
                Commenting as <b style={{ color: theme.textColor }}>{author}</b> ·{' '}
              </>
            ) : null}
            <button
              type="button"
              onClick={changeAuthor}
              style={{ padding: 0, border: 'none', background: 'none', font: 'inherit', color: theme.color.secondary, cursor: 'pointer', textDecoration: 'underline' }}
            >
              {author ? 'change' : 'Set your name'}
            </button>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <SearchBar theme={theme} value={search} onChange={setSearch} authors={authors} style={{ flex: '1 1 260px', maxWidth: 480 }} />
          <Button
            theme={theme}
            variant="ghost"
            tone={mentionsMe ? 'accent' : 'neutral'}
            aria-pressed={mentionsMe}
            disabled={!author}
            title={author ? `Only notes that mention @${author}` : 'Set your name to find notes that mention you'}
            onClick={() => setMentionsMe(!mentionsMe)}
          >
            @ Mentions me
          </Button>
          <span style={{ fontSize: META, color: theme.textMutedColor, whiteSpace: 'nowrap' }}>{summary}</span>
          <span style={{ flex: 1 }} />
          <Button
            theme={theme}
            variant="outline"
            disabled={!storyId}
            aria-expanded={composing}
            onClick={() => {
              if (composing) return setComposing(false);
              withAuthor(() => {
                setScope('story');
                setComposing(true);
              });
            }}
            title="A note on the whole story, not one element"
          >
            + Note on story
          </Button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <ConnectionBanner />
        {threads.error && (
          <div role="alert" style={banner(theme.color.negative)}>
            {threads.error}
          </div>
        )}
        {composing && storyId && (
          <Composer
            heading={`Note on the whole story · ${contextText}`}
            placeholder="What's wrong with this story?"
            busy={threads.busy}
            onCancel={() => setComposing(false)}
            onSubmit={async ({ body, attachments }) => {
              const story = api.getCurrentStoryData();
              const ok = await threads.create({
                storyId,
                story: { storyId, title: story?.title, name: story?.name, importPath: story?.importPath },
                body,
                context,
                attachments,
              });
              if (ok) setComposing(false);
              return ok;
            }}
          />
        )}
        {threads.notice && (
          <div role="status" style={banner(theme.color.positive)}>
            {threads.notice}
          </div>
        )}
  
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
              restorable={!inbox}
              meta={metaInfo}
              actions={threads}
              me={author}
              canvas={{ hasSnapshot: threads.snapshots.has(t.id), unpinned: unpinnedIds.has(t.id), recallPending: recallsPending > 0, onRecall: () => recall(t) }}
              onRepin={inbox || t.storyId !== storyId ? undefined : () => withAuthor(() => sendUiCommand({ command: 'repin', threadId: t.id }))}
              onClick={() => (inbox ? restoreView(t) : select(t))}
              rowTitle={inbox ? 'Restore this note’s view (story, theme, args)' : undefined}
            />
          )}
        />
      </div>

      <div style={{ flexShrink: 0, display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderTop: `1px solid ${theme.appBorderColor}`, minWidth: 0 }}>
        <span style={{ fontSize: META, color: theme.textMutedColor, marginRight: 4 }}>Agent digest</span>
        <Button theme={theme} variant="ghost" onClick={() => exportTo('md', 'copy')}>Copy Markdown</Button>
        <Button theme={theme} variant="ghost" onClick={() => exportTo('json', 'copy')}>Copy JSON</Button>
        <Button theme={theme} variant="ghost" onClick={() => exportTo('md', 'download')}>Download .md</Button>
        <Button theme={theme} variant="ghost" onClick={() => exportTo('json', 'download')}>Download .json</Button>
        <code style={{ flex: '1 1 0', minWidth: 0, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono }}>{`curl ${API_BASE}/export?format=md`}</code>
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
