import React, { useEffect, useState } from 'react';
import { useTheme } from 'storybook/theming';
import { CameraIcon, EyeIcon, LinkIcon, PinIcon, UndoIcon } from '@storybook/icons';
import { authorColor, authorInitials } from '../shared/author';
import { API_BASE } from '../shared/events';
import { compactArgs, sameCommit } from '../shared/context';
import { unrestorable } from '../shared/restore';
import type { Comment, MetaInfo, Thread, ThreadStatus } from '../shared/types';
import { AttachmentStrip } from './Attachments';
import { NoteInput } from './Composer';
import { ago, isWholeEntry, noteLink, restoreView } from './format';
import type { ThreadsApi } from './hooks';
import { Markdown } from './Markdown';
import { Button, Chip, META, StatusDot, type ManagerTheme } from './ui';

const STATUS_TITLE: Partial<Record<ThreadStatus, string>> = {
  fixed: 'The agent addressed it; ready for you to check',
  rejected: 'You rejected the fix; re-work expected',
};

export function Avatar(props: { name: string; size?: number }): React.ReactElement {
  const size = props.size ?? 24;
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: authorColor(props.name),
        color: '#fff',
        fontSize: Math.round(size * 0.42),
        fontWeight: 700,
      }}
    >
      {authorInitials(props.name)}
    </span>
  );
}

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
  if (!parts.length && !mismatch && !lost.length) return null;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono }}>
      {parts.length > 0 && <span>{parts.join(' · ')}</span>}
      {mismatch && (
        <span title="Left on a different commit from the one running now; the code may have changed since." style={{ color: theme.color.warning, fontWeight: 700, fontFamily: theme.typography.fonts.base }}>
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

function Byline(props: { comment: Comment; theme: ManagerTheme; size?: number; trailing?: React.ReactNode }): React.ReactElement {
  const { comment: c, theme } = props;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <Avatar name={c.author} size={props.size} />
      <b style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.author}</b>
      <span style={{ fontSize: META, color: theme.textMutedColor, whiteSpace: 'nowrap' }} title={c.createdAt}>
        {ago(c.createdAt)}
        {c.editedAt && <span title={`edited ${c.editedAt}`}> · edited</span>}
      </span>
      {props.trailing}
    </div>
  );
}

export function ThreadCard(props: {
  thread: Thread;
  active: boolean;
  unsent: boolean;
  /** Offer "restore view" (off in the inbox, where the whole row restores). */
  restorable: boolean;
  meta: MetaInfo | null;
  actions: ThreadsApi;
  /** The reviewer's name: their own comments are editable. */
  me: string;
  canvas?: CanvasLinks;
  /** Pick a new element for this note; absent where the preview cannot pin. */
  onRepin?: () => void;
  onClick: () => void;
  rowTitle?: string;
}): React.ReactElement {
  const { thread: t, active, canvas, actions } = props;
  const theme = useTheme();
  const [hover, setHover] = useState(false);
  const [copied, setCopied] = useState(false);
  const first = t.comments[0];
  const replies = t.comments.slice(1);
  const showActions = hover || active;
  const stop = (fn: () => void) => (e: React.MouseEvent): void => {
    e.stopPropagation();
    fn();
  };
  const copyLink = (): void => {
    void navigator.clipboard.writeText(noteLink(t)).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      },
      () => actions.setError('Clipboard blocked'),
    );
  };
  const whole = isWholeEntry(t);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHover(false);
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 8,
        margin: '8px 0',
        borderRadius: 4,
        border: `1px ${props.unsent ? 'dashed' : 'solid'} ${active ? theme.color.secondary : theme.appBorderColor}`,
        background: active ? `${theme.color.secondary}0d` : theme.background.content,
        opacity: t.status === 'resolved' && !active ? 0.7 : 1,
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={active}
        onClick={props.onClick}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            props.onClick();
          }
        }}
        title={props.rowTitle}
        style={{ display: 'flex', flexDirection: 'column', gap: 4, cursor: 'pointer', outlineOffset: 2 }}
      >
        {first && (
          <Byline
            comment={first}
            theme={theme}
            trailing={
              <>
                <span style={{ flex: 1 }} />
                {t.number > 0 && <span style={{ fontSize: META, color: theme.textMutedColor }}>#{t.number}</span>}
                <StatusDot theme={theme} status={t.status} title={STATUS_TITLE[t.status]} />
              </>
            }
          />
        )}
        <div style={{ paddingLeft: 32, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Markdown
            text={first?.body ?? ''}
            theme={theme}
            style={{
              fontSize: 12,
              lineHeight: 1.45,
              textDecoration: t.status === 'resolved' ? 'line-through' : undefined,
              ...(active ? null : { maxHeight: '4.4em', overflow: 'hidden' }),
            }}
          />
          {first?.attachments && <AttachmentStrip items={first.attachments} theme={theme} />}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
            {props.unsent && (
              <Chip theme={theme} tone="warning" title="Saved in this browser; sends when the API is reachable">
                Unsent
              </Chip>
            )}
            {whole && (
              <Chip theme={theme} title="A note on the whole entry, not one element">
                {canvas ? 'Whole story' : 'Whole page'}
              </Chip>
            )}
            {canvas?.unpinned && (
              <Chip theme={theme} tone="warning" title="Its element is not in the story right now; the note stays on the story">
                Unpinned
              </Chip>
            )}
            {t.component?.name && <Chip theme={theme}>{t.component.name}</Chip>}
            {t.transient && <Chip theme={theme} title="Left inside a frozen view; View shows the exact state">❄ frozen</Chip>}
            {!active && replies.length > 0 && (
              <span style={{ fontSize: META, color: theme.textMutedColor }}>
                {replies.length} {replies.length === 1 ? 'reply' : 'replies'} · last {ago(replies[replies.length - 1].createdAt)}
              </span>
            )}
          </div>
          <ContextLine thread={t} meta={props.meta} theme={theme} />
          {t.component?.source && (
            <div style={{ fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono }}>
              {t.component.source.file}
              {t.component.source.line ? `:${t.component.source.line}` : ''}
            </div>
          )}
        </div>
      </div>

      <div style={{ paddingLeft: 32, display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', visibility: showActions ? 'visible' : 'hidden', height: showActions ? undefined : 0, marginTop: showActions ? 0 : -8 }}>
        {canvas?.hasSnapshot && (
          <>
            <Button
              theme={theme}
              variant="ghost"
              disabled={canvas.recallPending}
              title={canvas.recallPending ? 'The story is still loading' : 'Re-create the view the note was left on and show its pin alone (Esc returns)'}
              onClick={stop(canvas.onRecall)}
            >
              <EyeIcon width={12} height={12} /> View
            </Button>
            <a
              href={`${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`}
              target="_blank"
              rel="noreferrer"
              title="The story DOM captured when the note was left, its element highlighted"
              style={{ ...ghostLink(theme) }}
              onClick={(e) => e.stopPropagation()}
            >
              <CameraIcon width={12} height={12} /> DOM
            </a>
          </>
        )}
        {props.restorable && (
          <Button theme={theme} variant="ghost" title="Reopen this story with the note's theme and args" onClick={stop(() => restoreView(t))}>
            <UndoIcon width={12} height={12} /> Restore view
          </Button>
        )}
        {props.onRepin && (whole || canvas?.unpinned) && (
          <Button theme={theme} variant="ghost" title="Click an element to attach this note to it (Esc cancels)" onClick={stop(props.onRepin)}>
            <PinIcon width={12} height={12} /> {whole ? 'Pin to element' : 'Re-attach'}
          </Button>
        )}
        <Button theme={theme} variant="ghost" title="Copy a link that reopens this note" onClick={stop(copyLink)}>
          <LinkIcon width={12} height={12} /> {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>

      {active && <Conversation thread={t} replies={replies} actions={actions} me={props.me} theme={theme} />}
    </div>
  );
}

function ghostLink(theme: ManagerTheme): React.CSSProperties {
  return { display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 8px', fontSize: META, fontWeight: 700, color: theme.textMutedColor, textDecoration: 'none', borderRadius: 4 };
}

function CommentView(props: { thread: Thread; comment: Comment; actions: ThreadsApi; me: string; theme: ManagerTheme; size?: number }): React.ReactElement {
  const { comment: c, theme, actions } = props;
  const [editing, setEditing] = useState(false);
  const mine = !!props.me.trim() && props.me.trim() === c.author;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Byline
        comment={c}
        theme={theme}
        size={props.size}
        trailing={
          mine && !editing ? (
            <Button theme={theme} variant="ghost" style={{ height: 20, padding: '0 4px' }} onClick={() => setEditing(true)} aria-label="Edit comment">
              Edit
            </Button>
          ) : null
        }
      />
      <div style={{ paddingLeft: (props.size ?? 24) + 8 }}>
        {editing ? (
          <NoteInput
            author={props.me}
            initial={c.body}
            placeholder="Edit your comment."
            submitLabel="Save"
            attachments={false}
            autoFocus
            busy={actions.busy}
            onCancel={() => setEditing(false)}
            onSubmit={async ({ body }) => {
              const ok = await actions.edit(props.thread, c.id, body);
              if (ok) setEditing(false);
              return ok;
            }}
          />
        ) : (
          <>
            <Markdown text={c.body} theme={theme} style={{ fontSize: 12, lineHeight: 1.45 }} />
            {c.attachments && <AttachmentStrip items={c.attachments} theme={theme} />}
          </>
        )}
      </div>
    </div>
  );
}

interface StatusAction {
  to: ThreadStatus;
  label: string;
  title: string;
  tone: 'positive' | 'negative' | 'neutral';
}

const STATUS_ACTIONS: Record<ThreadStatus, StatusAction[]> = {
  open: [{ to: 'resolved', label: 'Resolve', title: 'Resolve', tone: 'positive' }],
  fixed: [
    { to: 'resolved', label: 'Confirm fix', title: 'You checked the fix', tone: 'positive' },
    { to: 'rejected', label: 'Reject…', title: 'Reject the fix; you will be asked why', tone: 'negative' },
  ],
  rejected: [
    { to: 'resolved', label: 'Accept fix', title: 'Accept the fix after all', tone: 'positive' },
    { to: 'open', label: 'Reopen', title: 'Clear the rejection, back to open', tone: 'neutral' },
  ],
  resolved: [{ to: 'open', label: 'Reopen', title: 'Reopen', tone: 'neutral' }],
};

function Conversation(props: { thread: Thread; replies: Comment[]; actions: ThreadsApi; me: string; theme: ManagerTheme }): React.ReactElement {
  const { thread: t, actions, theme } = props;
  const [rejecting, setRejecting] = useState(false);
  // two clicks within 3s delete: lighter than a modal, immune to a stray click
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => {
    if (!confirmingDelete) return undefined;
    const reset = window.setTimeout(() => setConfirmingDelete(false), 3000);
    return () => window.clearTimeout(reset);
  }, [confirmingDelete]);
  const first = t.comments[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 32 }} onClick={(e) => e.stopPropagation()}>
      {first && props.me.trim() === first.author && <OwnFirstEdit thread={t} comment={first} actions={actions} me={props.me} theme={theme} />}
      {props.replies.map((c) => (
        <div key={c.id} style={{ paddingLeft: 8, borderLeft: `2px solid ${theme.appBorderColor}` }}>
          <CommentView thread={t} comment={c} actions={actions} me={props.me} theme={theme} size={20} />
        </div>
      ))}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
        {STATUS_ACTIONS[t.status].map((a) => (
          <Button
            key={a.to}
            theme={theme}
            variant="outline"
            tone={a.tone}
            disabled={actions.busy}
            title={a.title}
            aria-pressed={a.to === 'rejected' ? rejecting : undefined}
            onClick={() => (a.to === 'rejected' ? setRejecting((v) => !v) : void actions.setStatus(t, a.to))}
          >
            {a.label}
          </Button>
        ))}
        <span style={{ flex: 1 }} />
        <Button
          theme={theme}
          variant="ghost"
          tone={confirmingDelete ? 'negative' : 'neutral'}
          disabled={actions.busy}
          title={confirmingDelete ? 'Click again to delete this note permanently' : 'Delete this note (click twice)'}
          onClick={() => {
            if (!confirmingDelete) return setConfirmingDelete(true);
            setConfirmingDelete(false);
            void actions.remove(t);
          }}
        >
          {confirmingDelete ? 'Click again to delete' : 'Delete'}
        </Button>
      </div>
      {rejecting ? (
        <NoteInput
          key="reject"
          author={props.me}
          placeholder="Why is the fix not right? The agent sees this reply."
          submitLabel="Reject fix"
          submitTone="negative"
          autoFocus
          busy={actions.busy}
          onCancel={() => setRejecting(false)}
          onSubmit={async ({ body, attachments }) => {
            const ok = await actions.reject(t, body, attachments);
            if (ok) setRejecting(false);
            return ok;
          }}
        />
      ) : (
        <NoteInput
          key="reply"
          author={props.me}
          placeholder="Reply…"
          submitLabel="Reply"
          busy={actions.busy}
          onSubmit={({ body, attachments }) => actions.reply(t, body, attachments)}
        />
      )}
    </div>
  );
}

/** The first comment shows in the card header; its author can still edit it here. */
function OwnFirstEdit(props: { thread: Thread; comment: Comment; actions: ThreadsApi; me: string; theme: ManagerTheme }): React.ReactElement {
  const [editing, setEditing] = useState(false);
  if (!editing)
    return (
      <div>
        <Button theme={props.theme} variant="ghost" style={{ height: 20, padding: '0 4px' }} onClick={() => setEditing(true)}>
          Edit note
        </Button>
      </div>
    );
  return (
    <NoteInput
      author={props.me}
      initial={props.comment.body}
      placeholder="Edit your note."
      submitLabel="Save"
      attachments={false}
      autoFocus
      busy={props.actions.busy}
      onCancel={() => setEditing(false)}
      onSubmit={async ({ body }) => {
        const ok = await props.actions.edit(props.thread, props.comment.id, body);
        if (ok) setEditing(false);
        return ok;
      }}
    />
  );
}
