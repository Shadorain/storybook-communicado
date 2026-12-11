import React, { useMemo, useRef, useState } from 'react';
import { useTheme } from 'storybook/theming';
import { activeMention, insertMention, knownAuthors, mentionCandidates, type ActiveMention } from '../shared/mentions';
import { MAX_BODY_CHARS } from '../shared/types';
import { AttachmentStrip, imageFiles, useAttachmentDraft } from './Attachments';
import { useAuthorName } from './NameGate';
import { allThreads, connection, useStore } from './state';
import { Button, META, inputStyle } from './ui';

export interface NoteSubmit {
  body: string;
  attachments: string[];
}

/**
 * The one text box for notes, replies, reject reasons and edits: markdown
 * text plus screenshots pasted, dropped or picked. ⌘/Ctrl+Enter submits.
 */
export function NoteInput(props: {
  placeholder: string;
  submitLabel: string;
  busy: boolean;
  initial?: string;
  heading?: React.ReactNode;
  autoFocus?: boolean;
  /** Edits keep their screenshots; no picker. */
  attachments?: boolean;
  submitTone?: 'accent' | 'negative';
  /** Resolves true once saved or queued; the draft is kept otherwise. */
  onSubmit: (n: NoteSubmit) => Promise<boolean>;
  onCancel?: () => void;
}): React.ReactElement {
  const theme = useTheme();
  const conn = useStore(connection);
  const [body, setBody] = useState(props.initial ?? '');
  const box = useRef<HTMLTextAreaElement>(null);
  const mention = useMentionAutocomplete(body, box);
  const draft = useAttachmentDraft();
  const picker = useRef<HTMLInputElement>(null);
  const withImages = props.attachments !== false;
  const offlineImages = draft.items.length > 0 && conn.api === false;
  const canSave = !props.busy && !draft.uploading && !!body.trim() && !offlineImages;
  const submit = (): void => {
    if (!canSave) return;
    void props.onSubmit({ body, attachments: draft.items.map((a) => a.id) }).then((ok) => {
      if (!ok) return;
      setBody('');
      draft.clear();
    });
  };
  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
      onClick={(e) => e.stopPropagation()}
      onDragOver={withImages ? (e) => e.preventDefault() : undefined}
      onDrop={
        withImages
          ? (e) => {
              const files = imageFiles(e.dataTransfer);
              if (!files.length) return;
              e.preventDefault();
              draft.add(files);
            }
          : undefined
      }
    >
      {props.heading && <div style={{ fontSize: META, color: theme.textMutedColor }}>{props.heading}</div>}
      <textarea
        autoFocus={props.autoFocus}
        rows={3}
        aria-label={props.placeholder}
        style={{ ...inputStyle(theme), height: 'auto', padding: 8, resize: 'vertical', lineHeight: 1.4 }}
        placeholder={`${props.placeholder}${withImages ? ' Paste or drop a screenshot.' : ''}`}
        ref={box}
        value={body}
        maxLength={MAX_BODY_CHARS}
        aria-autocomplete="list"
        aria-expanded={mention.open}
        onChange={(e) => {
          setBody(e.target.value);
          mention.track(e.target);
        }}
        onSelect={(e) => mention.track(e.currentTarget)}
        onBlur={mention.dismiss}
        onPaste={
          withImages
            ? (e) => {
                const files = imageFiles(e.clipboardData);
                if (!files.length) return;
                e.preventDefault();
                draft.add(files);
              }
            : undefined
        }
        onKeyDown={(e) => {
          if (mention.onKeyDown(e, setBody)) return;
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          if (e.key === 'Escape') props.onCancel?.();
        }}
      />
      {mention.open && (
        <div role="listbox" aria-label="Mention someone" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: -4 }}>
          {mention.candidates.map((name, i) => (
            <button
              key={name}
              type="button"
              role="option"
              aria-selected={i === mention.index}
              // mousedown, not click: the textarea must keep focus and caret
              onMouseDown={(e) => {
                e.preventDefault();
                mention.pick(name, setBody);
              }}
              style={{
                padding: '2px 8px',
                borderRadius: 10,
                border: `1px solid ${theme.color.secondary}`,
                background: i === mention.index ? theme.color.secondary : 'transparent',
                color: i === mention.index ? theme.color.lightest : theme.color.secondary,
                font: 'inherit',
                fontSize: META,
                fontWeight: theme.typography.weight.bold,
                cursor: 'pointer',
              }}
            >
              @{name}
            </button>
          ))}
        </div>
      )}
      <AttachmentStrip items={draft.items} pending={draft.uploading} theme={theme} onRemove={draft.remove} />
      {(draft.error || offlineImages) && (
        <div role="alert" style={{ fontSize: META, color: theme.color.negative }}>
          {offlineImages ? 'Screenshots cannot be kept offline. Remove them, or wait until the notes API is back.' : draft.error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {withImages && (
          <>
            <input
              ref={picker}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              hidden
              onChange={(e) => {
                draft.add(e.target.files ?? []);
                e.target.value = '';
              }}
            />
            <Button theme={theme} variant="ghost" onClick={() => picker.current?.click()} disabled={conn.api === false} title={conn.api === false ? 'Screenshots need the notes API' : 'Attach a screenshot'}>
              {draft.uploading ? 'Uploading…' : '+ Screenshot'}
            </Button>
          </>
        )}
        <span style={{ flex: 1, fontSize: 10, color: theme.textMutedColor }}>**bold**, *italic*, `code`, lists, @name</span>
        {props.onCancel && (
          <Button theme={theme} variant="ghost" onClick={props.onCancel}>
            Cancel
          </Button>
        )}
        <Button theme={theme} variant="solid" tone={props.submitTone ?? 'accent'} disabled={!canSave} title="⌘/Ctrl+Enter" onClick={submit}>
          {props.busy ? 'Saving…' : props.submitLabel}
        </Button>
      </div>
    </div>
  );
}

/** A whole-entry note (story or docs page), framed as a card. */
export function Composer(props: Omit<React.ComponentProps<typeof NoteInput>, 'submitLabel' | 'autoFocus'>): React.ReactElement {
  const theme = useTheme();
  return (
    <div style={{ margin: '8px 0', padding: 8, borderRadius: 4, border: `1px solid ${theme.color.secondary}` }}>
      <NoteInput {...props} submitLabel="Comment" autoFocus />
    </div>
  );
}

/** `@` autocomplete over everyone who has written a note, plus you. */
function useMentionAutocomplete(body: string, box: React.RefObject<HTMLTextAreaElement | null>) {
  const me = useAuthorName();
  const threads = useStore(allThreads);
  const authors = useMemo(() => knownAuthors(threads, me), [threads, me]);
  const [active, setActive] = useState<ActiveMention | null>(null);
  const [index, setIndex] = useState(0);
  const candidates = useMemo(() => (active ? mentionCandidates(authors, active.query) : []), [active, authors]);
  const open = candidates.length > 0;

  const track = (el: HTMLTextAreaElement): void => {
    const next = el.selectionStart === el.selectionEnd ? activeMention(el.value, el.selectionStart) : null;
    if (next?.start !== active?.start || next?.query !== active?.query) setIndex(0);
    setActive(next);
  };
  const pick = (name: string, setBody: (v: string) => void): void => {
    const el = box.current;
    if (!active || !el) return;
    const next = insertMention(body, el.selectionStart, active, name);
    setBody(next.text);
    setActive(null);
    requestAnimationFrame(() => el.setSelectionRange(next.caret, next.caret));
  };
  const onKeyDown = (e: React.KeyboardEvent, setBody: (v: string) => void): boolean => {
    if (!open) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      setIndex((i) => (i + (e.key === 'ArrowDown' ? 1 : candidates.length - 1)) % candidates.length);
    } else if ((e.key === 'Enter' && !e.metaKey && !e.ctrlKey) || e.key === 'Tab') {
      pick(candidates[index] ?? candidates[0], setBody);
    } else if (e.key === 'Escape') {
      setActive(null);
    } else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };
  return { open, candidates, index, track, pick, onKeyDown, dismiss: () => setActive(null) };
}
