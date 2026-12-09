/** The canvas cards: new-note composer, thread card, shortcuts help. */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { elementSummary } from '../shared/describe';
import { AUTHOR_KEY } from '../shared/events';
import { DEFAULT_HOTKEYS, hotkeyLabel, type Hotkeys } from '../shared/hotkeys';
import { MAX_BODY_CHARS, type ComponentRef, type TargetContext, type Thread } from '../shared/types';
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

export function ComposerCard(props: {
  x: number;
  y: number;
  busy: boolean;
  error: string | null;
  component: ComponentRef | null;
  context: TargetContext;
  /** Pinning against a frozen view: clones carry no React fiber. */
  frozenView: boolean;
  onSubmit: (body: string) => void;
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
  const { ref, style } = useClampedPosition(props.x, props.y);
  const canSubmit = !!body.trim() && body.length <= MAX_BODY_CHARS && !props.busy && (!askName || !!authorName.trim());
  const submit = (): void => props.onSubmit(body);
  const componentName = prettyName(props.component?.name);

  return (
    <div ref={ref} className="communicado-card communicado-composer" style={style}>
      <div className="communicado-card-header">
        <span className="communicado-grow">New comment</span>
        <span className="communicado-chip is-meta">&lt;{props.context.tag}&gt;</span>
      </div>
      <div className="communicado-meta-rows">
        <div className="communicado-element-summary" title={props.context.outerHTML}>
          <b>element:</b> {elementSummary(props.context)}
        </div>
        {componentName && (
          <div>
            <b>component:</b> {componentName}
            {props.component?.key != null && <span className="communicado-chip is-meta">key=&quot;{props.component.key}&quot;</span>}
          </div>
        )}
        <SourceLine source={props.component?.source} />
        {props.frozenView && !props.component && (
          <div>
            <b>view:</b> ❄ frozen capture (static — no live component data)
          </div>
        )}
      </div>
      {props.error && <div className="communicado-status-banner is-error">{props.error}</div>}
      {discardArmed && body.trim() && (
        <div className="communicado-status-banner is-info" role="status">
          Press Esc again to discard this comment.
        </div>
      )}
      <div style={{ padding: '10px 12px' }}>
        {askName && (
          <input
            className="communicado-input"
            style={{ width: '100%', marginBottom: 6 }}
            placeholder="Your name (asked once, remembered here)"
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
          placeholder="What's wrong here? (⌘/Ctrl+Enter to pin)"
          value={body}
          maxLength={MAX_BODY_CHARS}
          onChange={(e) => {
            setDiscardArmed(false);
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
        {body.length > MAX_BODY_CHARS - 2000 && (
          <div className="communicado-status-banner is-info" style={{ marginTop: 4 }}>
            {MAX_BODY_CHARS - body.length} characters left
          </div>
        )}
      </div>
      <div className="communicado-reply-row">
        <span style={{ flex: 1 }} />
        <button className="communicado-btn" onClick={props.onCancel}>
          Cancel
        </button>
        <button className="communicado-btn is-primary" disabled={!canSubmit} onClick={submit}>
          Pin it
        </button>
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<Thread['status'], string> = {
  open: '',
  fixed: '(ready to check)',
  rejected: '(rejected)',
  resolved: '(resolved)',
};

/** Reviewer verdicts available per status: [label, next status, style, title]. */
const ACTIONS: Record<Thread['status'], Array<[string, Thread['status'], 'is-ok' | 'is-danger', string]>> = {
  open: [['Resolve', 'resolved', 'is-ok', 'Resolve (reviewer-confirmed)']],
  fixed: [
    ['✓ Confirm', 'resolved', 'is-ok', 'Confirm the fix — the agent addressed this, you verified it'],
    ['Reject', 'rejected', 'is-danger', 'Reject — the fix is not accepted (reply with why); the thread stays marked rejected until re-addressed'],
  ],
  rejected: [
    ['✓ Confirm', 'resolved', 'is-ok', 'Confirm after all — you re-verified and accept the fix'],
    ['Reopen', 'open', 'is-danger', 'Reopen — clears the rejection, back to open'],
  ],
  resolved: [['Reopen', 'open', 'is-danger', 'Reopen']],
};

export function ThreadCard(props: {
  thread: PinThread;
  /** Where the pin is drawn; the card opens beside it. */
  near: { x: number; y: number } | null;
  busy: boolean;
  error: string | null;
  onReply: (t: Thread, body: string) => Promise<boolean>;
  onSetStatus: (t: Thread, status: Thread['status']) => void;
  onClose: () => void;
}): React.ReactElement {
  const t = props.thread;
  const [replyBody, setReplyBody] = useState('');
  const [newestFirst, setNewestFirst] = useState(newestFirstPref);
  const { near } = props;
  const { ref, style } = useClampedPosition(near ? near.x + (near.x > window.innerWidth / 2 ? -120 : 120) : 40, near ? near.y : 60);
  const comp = t.component;
  const compName = prettyName(comp?.name);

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

  return (
    <div ref={ref} className="communicado-card" style={style}>
      <div className="communicado-card-header">
        <span className="communicado-grow">
          #{t.number} {STATUS_LABEL[t.status]}
        </span>
        {compName && <span className="communicado-chip is-component">{compName}</span>}
        {t.transient && (
          <span className="communicado-chip is-meta" title="Pinned inside a frozen view — use the panel's view action to recall the exact state">
            ❄ frozen
          </span>
        )}
        <button
          className="communicado-btn is-small"
          onClick={toggleOrder}
          title={newestFirst ? 'Newest first — click for oldest first' : 'Oldest first — click for newest first'}
        >
          {newestFirst ? '⇅ latest' : '⇅ oldest'}
        </button>
        <button className="communicado-btn is-small" onClick={props.onClose}>
          ✕
        </button>
      </div>
      <div className="communicado-meta-rows">
        {t.story.importPath && (
          <div>
            <b>story:</b> {t.story.title}/{t.story.name} — {t.story.importPath}
          </div>
        )}
        <SourceLine source={comp?.source} />
        {comp && comp.chain?.length > 1 && (
          <div>
            <b>chain:</b> {comp.chain.slice(0, 5).filter((n) => prettyName(n)).join(' > ')}
          </div>
        )}
        {t.target.selector.cssSelector && (
          <div>
            <b>selector:</b> {t.target.selector.cssSelector}
          </div>
        )}
      </div>
      {(newestFirst ? [...t.comments].reverse() : t.comments).map((c) => (
        <div key={c.id} className="communicado-comment">
          <div className="communicado-comment-head">
            <b>{c.author}</b>
            <span>{c.createdAt.slice(0, 16).replace('T', ' ')}</span>
          </div>
          <p>{c.body}</p>
        </div>
      ))}
      {props.error && <div className="communicado-status-banner is-error">{props.error}</div>}
      <div className="communicado-reply-row">
        <input
          className="communicado-input"
          placeholder="Reply…"
          value={replyBody}
          maxLength={MAX_BODY_CHARS}
          onChange={(e) => setReplyBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && replyBody.trim() && !props.busy) {
              void props.onReply(t, replyBody).then((ok) => ok && setReplyBody(''));
            }
          }}
        />
        {ACTIONS[t.status].map(([label, next, cls, title]) => (
          <button key={label} className={`communicado-btn ${cls}`} disabled={props.busy} onClick={() => props.onSetStatus(t, next)} title={title}>
            {label}
          </button>
        ))}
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
      <button className="communicado-btn is-small" onClick={props.onDismiss} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
