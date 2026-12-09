/** The canvas cards: new-note composer, thread card, shortcuts help. */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { elementSummary } from '../shared/describe';
import { AUTHOR_KEY } from '../shared/events';
import { DEFAULT_HOTKEYS, hotkeyLabel, type Hotkeys } from '../shared/hotkeys';
import { uploadAttachment } from '../shared/api';
import { isNetworkError } from '../shared/outbox';
import { ATTACHMENT_MIMES, MAX_ATTACHMENT_BYTES, MAX_BODY_CHARS, type AttachmentInfo, type Comment, type ComponentRef, type TargetContext, type Thread } from '../shared/types';
import { Attachments, Byline, Markdown, StatusDot } from './content';
import { clamp, newestFirstPref, saveAuthor, saveNewestFirst, storedAuthor } from './dom';
import type { PinThread } from './pins';

/** Keeps a fixed card inside the iframe viewport using its measured size. */
function useClampedPosition(x: number, y: number): { ref: React.RefObject<HTMLDivElement | null>; style: React.CSSProperties } {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({ left: x, top: y });

  const apply = useCallback(() => {
    const w = ref.current?.offsetWidth ?? 340;
    const h = ref.current?.offsetHeight ?? 260;
    setPos({
      left: clamp(x - w / 2, 8, window.innerWidth - w - 8),
      top: clamp(y - 40, 8, window.innerHeight - h - 8),
    });
  }, [x, y]);

  useLayoutEffect(apply, [apply]);
  useEffect(() => {
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [apply]);

  return { ref, style: pos };
}

/** Minified production names ("E", "KJ") read as bugs; hide them in the UI. */
function prettyName(name: string | undefined): string | null {
  if (!name) return null;
  return /^[A-Za-z$_][A-Za-z0-9$_]?$/.test(name) ? null : name;
}

function SourceLine({ source }: { source: ComponentRef['source'] }): React.ReactElement | null {
  if (!source) return null;
  return (
    <div>
      <b>jsx:</b> {source.file}
      {source.line ? `:${source.line}` : ''}
    </div>
  );
}

/** Screenshots pasted into a note: uploaded at once so submit only sends ids. */
function useAttachments(onError: (msg: string) => void) {
  const [items, setItems] = useState<AttachmentInfo[]>([]);
  const [uploading, setUploading] = useState(0);
  const onPaste = (e: React.ClipboardEvent): void => {
    const files = Array.from(e.clipboardData.files).filter((f) => (ATTACHMENT_MIMES as readonly string[]).includes(f.type));
    if (!files.length) return;
    e.preventDefault();
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        onError(`Screenshot too large (max ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB)`);
        continue;
      }
      setUploading((n) => n + 1);
      const reader = new FileReader();
      reader.onload = () =>
        void uploadAttachment(file.name || 'screenshot.png', String(reader.result))
          .then((a) => setItems((prev) => [...prev, a]))
          .catch((err: unknown) =>
            onError(isNetworkError(err) ? "Offline — screenshots can't be attached until the server is back" : `Upload failed: ${err instanceof Error ? err.message : String(err)}`),
          )
          .finally(() => setUploading((n) => n - 1));
      reader.readAsDataURL(file);
    }
  };
  return {
    items,
    ids: items.map((a) => a.id),
    uploading: uploading > 0,
    onPaste,
    remove: (id: string): void => setItems((prev) => prev.filter((a) => a.id !== id)),
    clear: (): void => setItems([]),
  };
}

function PendingAttachments(props: { items: AttachmentInfo[]; uploading: boolean; onRemove: (id: string) => void }): React.ReactElement | null {
  if (!props.items.length && !props.uploading) return null;
  return (
    <div className="communicado-attachments">
      {props.items.map((a) => (
        <span key={a.id} className="communicado-thumb">
          <img src={a.url} alt="Pasted screenshot" />
          <button className="communicado-btn is-small" onClick={() => props.onRemove(a.id)} aria-label="Remove screenshot">
            ✕
          </button>
        </span>
      ))}
      {props.uploading && <span className="communicado-chip">Uploading…</span>}
    </div>
  );
}

export function ComposerCard(props: {
  x: number;
  y: number;
  busy: boolean;
  error: string | null;
  component: ComponentRef | null;
  context: TargetContext;
  /** Pinning against a frozen view: clones carry no React fiber. */
  frozenView: boolean;
  onSubmit: (body: string, attachments: string[]) => void;
  onCancel: () => void;
  /** Lets the document-level Esc handler apply the same discard guard. */
  onDraftChange: (body: string) => void;
}): React.ReactElement {
  const [body, setBody] = useState('');
  // shared with the manager's note forms; a name typed there while this is open applies here too
  const [askName, setAskName] = useState(() => !storedAuthor());
  const [authorName, setAuthorName] = useState('');
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === AUTHOR_KEY && e.newValue?.trim() && !authorName.trim()) setAskName(false);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [authorName]);
  const [discardArmed, setDiscardArmed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const files = useAttachments(setLocalError);
  const { ref, style } = useClampedPosition(props.x, props.y);
  const canSubmit = !!body.trim() && body.length <= MAX_BODY_CHARS && !props.busy && !files.uploading && (!askName || !!authorName.trim());
  const submit = (): void => props.onSubmit(body, files.ids);
  const componentName = prettyName(props.component?.name);
  const error = localError ?? props.error;

  return (
    <div ref={ref} className="communicado-card communicado-composer" style={style} role="dialog" aria-label="New note">
      <div className="communicado-card-header">
        <span className="communicado-grow">New note</span>
        <span className="communicado-chip">&lt;{props.context.tag}&gt;</span>
      </div>
      <div className="communicado-meta-rows">
        <div className="communicado-element-summary" title={props.context.outerHTML}>
          {elementSummary(props.context)}
        </div>
        {componentName && (
          <div>
            <b>{componentName}</b>
            {props.component?.key != null && ` key="${props.component.key}"`}
          </div>
        )}
        <SourceLine source={props.component?.source} />
        {props.frozenView && !props.component && <div>❄ frozen capture (static, no live component data)</div>}
      </div>
      {error && <div className="communicado-status-banner is-error">{error}</div>}
      {discardArmed && body.trim() && (
        <div className="communicado-status-banner" role="status">
          Press Esc again to discard this note.
        </div>
      )}
      <div style={{ padding: '8px 12px' }}>
        {askName && (
          <input
            className="communicado-input"
            style={{ marginBottom: 8 }}
            placeholder="Your name (asked once, remembered here)"
            aria-label="Your name"
            value={authorName}
            maxLength={80}
            onChange={(e) => {
              setAuthorName(e.target.value);
              saveAuthor(e.target.value.trim());
            }}
          />
        )}
        <textarea
          className="communicado-textarea"
          autoFocus
          aria-label="Note"
          placeholder="What's wrong here? Markdown and pasted screenshots work."
          value={body}
          maxLength={MAX_BODY_CHARS}
          onPaste={files.onPaste}
          onChange={(e) => {
            setDiscardArmed(false);
            setLocalError(null);
            setBody(e.target.value);
            props.onDraftChange(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canSubmit) {
              e.preventDefault();
              submit();
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              if (body.trim() && !discardArmed) {
                setDiscardArmed(true);
                return;
              }
              props.onCancel();
            }
          }}
        />
        <PendingAttachments items={files.items} uploading={files.uploading} onRemove={files.remove} />
        {body.length > MAX_BODY_CHARS - 2000 && (
          <div className="communicado-status-banner" style={{ margin: '4px 0 0' }}>
            {MAX_BODY_CHARS - body.length} characters left
          </div>
        )}
      </div>
      <div className="communicado-reply-row">
        <span className="communicado-grow communicado-byline">⌘/Ctrl+↵</span>
        <button className="communicado-btn is-ghost" onClick={props.onCancel}>
          Cancel
        </button>
        <button className="communicado-btn is-primary" disabled={!canSubmit} onClick={submit}>
          Pin note
        </button>
      </div>
    </div>
  );
}

/** Reviewer verdicts per status: [label, next status, style, title]. Reject is separate: it needs a reason. */
const ACTIONS: Record<Thread['status'], Array<[string, Thread['status'], 'is-ok' | 'is-danger', string]>> = {
  open: [['Resolve', 'resolved', 'is-ok', 'Resolve (reviewer-confirmed)']],
  fixed: [['✓ Confirm', 'resolved', 'is-ok', 'Confirm the fix: the agent addressed this and you verified it']],
  rejected: [
    ['✓ Confirm', 'resolved', 'is-ok', 'Confirm after all: you re-verified and accept the fix'],
    ['Reopen', 'open', 'is-danger', 'Reopen: clears the rejection, back to open'],
  ],
  resolved: [['Reopen', 'open', 'is-danger', 'Reopen']],
};

function CommentView(props: { comment: Comment; mine: boolean; busy: boolean; onEdit: (body: string) => Promise<boolean> }): React.ReactElement {
  const c = props.comment;
  const [draft, setDraft] = useState<string | null>(null);
  const save = (): void => {
    if (draft === null || !draft.trim()) return;
    void props.onEdit(draft).then((ok) => ok && setDraft(null));
  };
  return (
    <div className="communicado-comment">
      <Byline author={c.author} at={c.createdAt} edited={!!c.editedAt}>
        {props.mine && draft === null && (
          <button className="communicado-btn is-small is-ghost communicado-comment-actions" onClick={() => setDraft(c.body)}>
            Edit
          </button>
        )}
      </Byline>
      {draft === null ? (
        <Markdown text={c.body} />
      ) : (
        <div style={{ marginTop: 4 }}>
          <textarea
            className="communicado-textarea"
            autoFocus
            aria-label="Edit comment"
            value={draft}
            maxLength={MAX_BODY_CHARS}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save();
              if (e.key === 'Escape') {
                e.stopPropagation();
                setDraft(null);
              }
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
            <button className="communicado-btn is-small is-ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button className="communicado-btn is-small is-primary" disabled={props.busy || !draft.trim()} onClick={save}>
              Save
            </button>
          </div>
        </div>
      )}
      <Attachments items={c.attachments} />
    </div>
  );
}

export function ThreadCard(props: {
  thread: PinThread;
  /** Where the pin is drawn; the card opens beside it. */
  near: { x: number; y: number } | null;
  busy: boolean;
  error: string | null;
  onReply: (t: Thread, body: string, attachments: string[]) => Promise<boolean>;
  onReject: (t: Thread, body: string, attachments: string[]) => Promise<boolean>;
  onEdit: (t: Thread, commentId: string, body: string) => Promise<boolean>;
  onSetStatus: (t: Thread, status: Thread['status']) => void;
  onClose: () => void;
}): React.ReactElement {
  const t = props.thread;
  const [replyBody, setReplyBody] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const files = useAttachments(setLocalError);
  const [newestFirst, setNewestFirst] = useState(newestFirstPref);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const { near } = props;
  const { ref, style } = useClampedPosition(near ? near.x + (near.x > window.innerWidth / 2 ? -120 : 120) : 40, near ? near.y : 60);
  const comp = t.component;
  const compName = prettyName(comp?.name);
  const me = storedAuthor();

  // Newest-first puts a new reply at the top of a scrolling card; bring it into view.
  const prevCount = useRef(t.comments.length);
  useEffect(() => {
    const grew = t.comments.length > prevCount.current;
    prevCount.current = t.comments.length;
    if (grew && newestFirst && ref.current) ref.current.scrollTop = 0;
  }, [t.comments.length, newestFirst, ref]);

  const toggleOrder = (): void => {
    saveNewestFirst(!newestFirst);
    setNewestFirst(!newestFirst);
  };

  const send = (): void => {
    if (!replyBody.trim() || props.busy || files.uploading) return;
    const go = rejecting ? props.onReject : props.onReply;
    void go(t, replyBody, files.ids).then((ok) => {
      if (!ok) return;
      setReplyBody('');
      setRejecting(false);
      files.clear();
    });
  };

  const error = localError ?? props.error;

  return (
    <div ref={ref} className="communicado-card" style={style} role="dialog" aria-label={`Note #${t.number}`}>
      <div className="communicado-card-header">
        <span className="communicado-grow">#{t.number}</span>
        <StatusDot status={t.status} />
        {compName && <span className="communicado-chip">{compName}</span>}
        {t.transient && (
          <span className="communicado-chip" title="Pinned inside a frozen view; use the panel's view action to recall the exact state">
            ❄ frozen
          </span>
        )}
        <button
          className="communicado-btn is-small is-ghost"
          onClick={toggleOrder}
          title={newestFirst ? 'Newest first; click for oldest first' : 'Oldest first; click for newest first'}
        >
          {newestFirst ? '⇅ latest' : '⇅ oldest'}
        </button>
        <button className="communicado-btn is-small is-ghost" onClick={props.onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="communicado-meta-rows">
        {t.story.importPath && (
          <div>
            {t.story.title}/{t.story.name} · {t.story.importPath}
          </div>
        )}
        <SourceLine source={comp?.source} />
        {t.target.selector.cssSelector && <div>{t.target.selector.cssSelector}</div>}
      </div>
      {(newestFirst ? [...t.comments].reverse() : t.comments).map((c) => (
        <CommentView key={c.id} comment={c} mine={!!me && c.author === me} busy={props.busy} onEdit={(body) => props.onEdit(t, c.id, body)} />
      ))}
      {error && <div className="communicado-status-banner is-error">{error}</div>}
      <div className="communicado-reply-row" style={{ flexDirection: 'column' }}>
        <textarea
          ref={replyRef}
          className="communicado-textarea"
          style={{ minHeight: 40 }}
          aria-label={rejecting ? 'Reason for rejecting' : 'Reply'}
          placeholder={rejecting ? 'Why is the fix not accepted? (required)' : 'Reply… (⌘/Ctrl+↵ sends, paste screenshots)'}
          value={replyBody}
          maxLength={MAX_BODY_CHARS}
          onPaste={files.onPaste}
          onChange={(e) => {
            setLocalError(null);
            setReplyBody(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send();
            }
            if (e.key === 'Escape' && rejecting) {
              e.stopPropagation();
              setRejecting(false);
            }
          }}
        />
        <PendingAttachments items={files.items} uploading={files.uploading} onRemove={files.remove} />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {rejecting ? (
            <>
              <button className="communicado-btn is-ghost" onClick={() => setRejecting(false)}>
                Cancel
              </button>
              <button className="communicado-btn is-danger" disabled={props.busy || !replyBody.trim()} onClick={send}>
                Reject with reason
              </button>
            </>
          ) : (
            <>
              {ACTIONS[t.status].map(([label, next, cls, title]) => (
                <button key={label} className={`communicado-btn ${cls}`} disabled={props.busy} onClick={() => props.onSetStatus(t, next)} title={title}>
                  {label}
                </button>
              ))}
              {t.status === 'fixed' && (
                <button
                  className="communicado-btn is-danger"
                  disabled={props.busy}
                  onClick={() => {
                    setRejecting(true);
                    replyRef.current?.focus();
                  }}
                  title="Reject: explain why the fix is not accepted"
                >
                  Reject…
                </button>
              )}
              <button className="communicado-btn is-primary" disabled={props.busy || !replyBody.trim() || files.uploading} onClick={send}>
                Reply
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function HelpCard(props: { hotkeys: Hotkeys; frozenView: boolean; onClose: () => void }): React.ReactElement {
  const rows: Array<[keyof Hotkeys, string]> = [
    ['pin', 'pin an element (click it)'],
    ['region', 'mark a region (drag)'],
    ...(props.frozenView ? [['freeze', 'freeze / thaw the current view — works without moving the mouse (catches hover-driven UI)'] as [keyof Hotkeys, string]] : []),
    ['layer', 'show / hide pins'],
    ['drawer', 'open the threads panel'],
  ];
  return (
    <div className="communicado-card communicado-help">
      <div className="communicado-card-header">
        <span className="communicado-grow">Notes shortcuts</span>
        <button className="communicado-btn is-small" onClick={props.onClose}>
          ✕
        </button>
      </div>
      <table>
        <tbody>
          {rows.map(([key, text]) => (
            <tr key={key}>
              <td>
                <span className="communicado-kbd">{hotkeyLabel(props.hotkeys[key], DEFAULT_HOTKEYS[key])}</span>
              </td>
              <td>{text}</td>
            </tr>
          ))}
          <tr>
            <td>
              <span className="communicado-kbd">Esc</span>
            </td>
            <td>cancel / close</td>
          </tr>
          <tr>
            <td>
              <span className="communicado-kbd">⌘/Ctrl+↵</span>
            </td>
            <td>submit comment</td>
          </tr>
        </tbody>
      </table>
      <div style={{ padding: '0 12px 10px', fontSize: 11, color: '#64748b' }}>
        Shortcuts are <b>Alt/⌥-prefixed</b>; plain letters belong to the story. Customize via{' '}
        <code>parameters.communicado.hotkeys</code>. The toolbar buttons trigger the same actions; notes live in the Notes panel.
      </div>
    </div>
  );
}

/** One-time nudge so a first-time reviewer knows commenting exists. */
export function FirstRunHint(props: { pinKey: string | null; onDismiss: () => void }): React.ReactElement {
  return (
    <div className="communicado-first-run" role="note">
      <span>
        {props.pinKey ? (
          <>
            <span className="communicado-kbd">{props.pinKey}</span> or the
          </>
        ) : (
          'The'
        )}{' '}
        <b>Comment</b> button to leave a note
      </span>
      <button className="communicado-btn is-small is-ghost" onClick={props.onDismiss} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
