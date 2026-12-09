import React, { useEffect, useState } from 'react';
import { useTheme } from 'storybook/theming';
import { CameraIcon, CheckIcon, EyeIcon } from '@storybook/icons';
import { API_BASE } from '../shared/events';
import { compactArgs, sameCommit } from '../shared/context';
import { unrestorable } from '../shared/restore';
import type { MetaInfo, Thread, ThreadStatus } from '../shared/types';
import { MAX_BODY_CHARS } from '../shared/types';
import { STATUS_LABEL, ago, isWholeEntry, lastActivity, restoreView } from './format';
import type { ThreadsApi } from './hooks';
import { chip, type ManagerTheme } from './ui';

function statusColor(theme: ManagerTheme, status: ThreadStatus): string {
  if (status === 'fixed') return theme.color.secondary;
  if (status === 'rejected') return theme.color.negative;
  if (status === 'resolved') return theme.color.positive;
  return theme.color.warning;
}

const STATUS_TITLE: Partial<Record<ThreadStatus, string>> = {
  fixed: 'addressed by the agent, ready for you to check',
  rejected: 'you rejected the fix; re-work expected',
};

/** theme · viewport · changed args · branch@commit, plus the commit-mismatch
 *  warning and the names Restore view cannot carry. */
function ContextLine(props: { thread: Thread; meta: MetaInfo | null; theme: ManagerTheme }): React.ReactElement | null {
  const { thread: t, meta: m, theme } = props;
  const c = t.context;
  if (!c) return null;
  const parts: string[] = [];
  if (c.theme) parts.push(`theme ${c.theme}`);
  if (c.viewport) parts.push(`${c.viewport.width}×${c.viewport.height}`);
  const args = compactArgs(c.args);
  if (args) parts.push(args);
  if (c.commit) parts.push(`${c.branch ?? '?'}@${c.commit.slice(0, 7)}`);
  const mismatch = c.commit && m?.commit && !sameCommit(c.commit, m.commit) ? { left: c.commit, running: m.commit } : null;
  const lost = unrestorable(c);
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 3, fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono }}>
      {parts.length > 0 && <span>{parts.join(' · ')}</span>}
      {mismatch && (
        <span
          title="This note was left on a different commit from the one running now; the code may have changed since."
          style={{ padding: '0 6px', borderRadius: 999, background: `${theme.color.warning}22`, color: theme.color.warningText ?? theme.color.warning, fontWeight: 700, fontFamily: theme.typography.fonts.base }}
        >
          ⚠ left on {mismatch.left.slice(0, 7)}, running {mismatch.running.slice(0, 7)}
        </span>
      )}
      {lost.length > 0 && (
        <span title="Restore view cannot put these in the URL (objects, functions, or unsafe text)" style={{ fontFamily: theme.typography.fonts.base }}>
          not restorable: {lost.join(', ')}
        </span>
      )}
    </div>
  );
}

/** Canvas-only affordances; absent on docs pages. */
export interface CanvasLinks {
  hasSnapshot: boolean;
  unpinned: boolean;
  recallPending: boolean;
  onRecall: () => void;
}

export function ThreadCard(props: {
  thread: Thread;
  active: boolean;
  unsent: boolean;
  /** Lead with the latest reply instead of the first comment. */
  latestFirst: boolean;
  /** Offer "restore view" (off in the inbox, where the whole row restores). */
  restorable: boolean;
  meta: MetaInfo | null;
  actions: ThreadsApi;
  canvas?: CanvasLinks;
  onClick: () => void;
  rowTitle?: string;
}): React.ReactElement {
  const { thread: t, active, canvas } = props;
  const theme = useTheme();
  const color = statusColor(theme, t.status);
  const latest = props.latestFirst && t.comments.length > 1 ? lastActivity(t) : null;
  const stop = (fn: () => void) => (e: React.MouseEvent): void => {
    e.stopPropagation();
    fn();
  };
  return (
    <div
      style={{
        padding: '6px 6px 6px 8px',
        margin: '5px 0',
        borderRadius: 7,
        border: `1px ${props.unsent ? 'dashed' : 'solid'} ${active ? theme.color.secondary : theme.appBorderColor}`,
        background: active ? `${theme.color.secondary}11` : 'transparent',
        cursor: 'pointer',
        opacity: t.status === 'resolved' ? 0.75 : 1,
      }}
      onClick={props.onClick}
      title={props.rowTitle}
    >
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={chip(`${color}22`, color)} title={STATUS_TITLE[t.status] ?? STATUS_LABEL[t.status] ?? t.status}>
          {t.number ? `#${t.number} ` : ''}
          {STATUS_LABEL[t.status] ?? 'open'}
        </span>
        {props.unsent && <span style={chip(`${theme.color.warning}22`, theme.color.warning)} title="Saved in this browser; sends when the API is reachable">Unsent</span>}
        {isWholeEntry(t) && <span style={chip(`${theme.color.secondary}18`, theme.color.secondary)} title="A note on the whole entry, not one element">{canvas ? "Whole story" : "Whole page"}</span>}
        {canvas?.unpinned && <span style={chip(`${theme.textMutedColor}22`, theme.textMutedColor)} title="Its element is not in the story right now; the note stays on the story">Unpinned</span>}
        {t.component?.name && <span style={chip(`${theme.color.secondary}18`, theme.color.secondary)}>{t.component.name}</span>}
        {t.transient && <span style={chip('#0c4a6e18', '#0369a1')} title="Pinned inside a frozen view; “view” shows the exact state">❄</span>}
        {canvas?.hasSnapshot && (
          <>
            <a
              href={`${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`}
              target="_blank"
              rel="noreferrer"
              title="The story DOM captured when the note was left, its element highlighted"
              style={{ ...chip('#d9770618', '#b45309'), textDecoration: 'none', display: 'inline-flex', gap: 3, alignItems: 'center' }}
              onClick={(e) => e.stopPropagation()}
            >
              <CameraIcon width={10} height={10} /> dom
            </a>
            <button
              title={canvas.recallPending ? 'The story is still loading' : 'Re-create the view the note was left on and show its pin alone (Esc returns)'}
              disabled={canvas.recallPending}
              style={{ ...chip('#0c4a6e18', '#0369a1'), font: 'inherit', display: 'inline-flex', gap: 3, alignItems: 'center', cursor: canvas.recallPending ? 'default' : 'pointer', opacity: canvas.recallPending ? 0.55 : 1 }}
              onClick={stop(canvas.onRecall)}
            >
              <EyeIcon width={10} height={10} /> view
            </button>
          </>
        )}
        {props.restorable && (
          <button
            title="Reopen this story with the note's theme and args"
            style={{ ...chip(`${theme.color.secondary}18`, theme.color.secondary), fontFamily: 'inherit', cursor: 'pointer' }}
            onClick={stop(() => restoreView(t))}
          >
            ↺ restore view
          </button>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: theme.textMutedColor }} title={`left ${t.createdAt.slice(0, 10)}`}>
          {props.latestFirst ? ago(t.updatedAt ?? t.createdAt) || (t.updatedAt ?? t.createdAt).slice(0, 10) : t.createdAt.slice(0, 10)}
        </span>
      </div>
      {latest && (
        <div style={{ fontSize: 12, marginTop: 3 }}>
          <b>{latest.author}:</b> {latest.body.split('\n')[0].slice(0, 120)}
          <span style={{ fontSize: 10, color: theme.textMutedColor }}> · {ago(latest.createdAt)}</span>
        </div>
      )}
      <div style={{ fontSize: 12, marginTop: 3, color: latest ? theme.textMutedColor : theme.textColor, textDecoration: t.status === 'resolved' ? 'line-through' : 'none' }}>
        {t.comments[0]?.body?.split('\n')[0]?.slice(0, 140) ?? '(no text)'}
      </div>
      <ContextLine thread={t} meta={props.meta} theme={theme} />
      {t.component?.source && (
        <div style={{ fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono, marginTop: 2 }}>
          {t.component.source.file}
          {t.component.source.line ? `:${t.component.source.line}` : ''}
        </div>
      )}
      {active ? (
        <>
          {t.comments.slice(1).map((c) => (
            <div key={c.id} style={{ fontSize: 11.5, marginTop: 3, paddingLeft: 8, borderLeft: `2px solid ${theme.appBorderColor}` }}>
              <b>{c.author}</b> <span style={{ fontSize: 10, color: theme.textMutedColor }}>{ago(c.createdAt)}</span>
              <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
            </div>
          ))}
          <ThreadActions thread={t} actions={props.actions} />
        </>
      ) : (
        t.comments.length > 1 && <div style={{ fontSize: 10.5, color: theme.textMutedColor, marginTop: 2 }}>+{t.comments.length - 1} replies</div>
      )}
    </div>
  );
}

interface StatusAction {
  to: ThreadStatus;
  label: string;
  title: string;
  positive: boolean;
}

const STATUS_ACTIONS: Record<ThreadStatus, StatusAction[]> = {
  open: [{ to: 'resolved', label: 'resolve', title: 'Resolve', positive: true }],
  fixed: [
    { to: 'resolved', label: 'confirm', title: 'Confirm the fix: you checked it', positive: true },
    { to: 'rejected', label: 'reject', title: 'Reject the fix (reply with why); it stays rejected until re-addressed', positive: false },
  ],
  rejected: [
    { to: 'resolved', label: 'confirm', title: 'Accept the fix after all', positive: true },
    { to: 'open', label: 'reopen', title: 'Clear the rejection, back to open', positive: false },
  ],
  resolved: [{ to: 'open', label: 'reopen', title: 'Reopen', positive: false }],
};

function ThreadActions(props: { thread: Thread; actions: ThreadsApi }): React.ReactElement {
  const { thread: t, actions } = props;
  const theme = useTheme();
  const [body, setBody] = useState('');
  // two clicks within 3s delete: lighter than a modal, immune to a stray click
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => {
    if (!confirmingDelete) return undefined;
    const reset = window.setTimeout(() => setConfirmingDelete(false), 3000);
    return () => window.clearTimeout(reset);
  }, [confirmingDelete]);
  const button = (color: string, border: string): React.CSSProperties => ({
    padding: '3px 9px',
    fontSize: 11,
    fontWeight: 600,
    cursor: actions.busy ? 'default' : 'pointer',
    borderRadius: 6,
    border: `1px solid ${border}`,
    background: 'transparent',
    color,
    display: 'inline-flex',
    gap: 4,
    alignItems: 'center',
  });
  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
      <input
        style={{ flex: 1, minWidth: 120, padding: '3px 8px', fontSize: 12, borderRadius: 6, border: `1px solid ${theme.appBorderColor}`, background: 'transparent', color: theme.textColor }}
        placeholder="Reply…"
        aria-label="Reply"
        value={body}
        maxLength={MAX_BODY_CHARS}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !body.trim() || actions.busy) return;
          // a failed reply keeps its draft
          void actions.reply(t, body).then((ok) => ok && setBody(''));
        }}
      />
      {(STATUS_ACTIONS[t.status] ?? STATUS_ACTIONS.open).map((a) => (
        <button
          key={a.to}
          style={a.positive ? button('#15803d', '#86efac') : button('#b91c1c', '#fecaca')}
          disabled={actions.busy}
          title={a.title}
          onClick={() => void actions.setStatus(t, a.to)}
        >
          {a.positive && <CheckIcon width={11} height={11} />}
          {a.label}
        </button>
      ))}
      <span style={{ flex: 1 }} />
      <button
        style={{ ...button(confirmingDelete ? '#b91c1c' : theme.textMutedColor, confirmingDelete ? '#b91c1c' : theme.appBorderColor), fontSize: 10 }}
        disabled={actions.busy}
        title={confirmingDelete ? 'Click again to delete this note permanently' : 'Delete this note (click twice)'}
        onClick={() => {
          if (!confirmingDelete) return setConfirmingDelete(true);
          setConfirmingDelete(false);
          void actions.remove(t);
        }}
      >
        {confirmingDelete ? 'sure?' : 'delete'}
      </button>
    </div>
  );
}
