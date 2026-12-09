import React, { useRef, useState } from 'react';
import { useTheme } from 'storybook/theming';
import { MAX_BODY_CHARS } from '../shared/types';
import { AttachmentStrip, imageFiles, useAttachmentDraft } from './Attachments';
import { connection, useStore } from './state';
import { Button, META, inputStyle } from './ui';

export interface NoteSubmit {
  body: string;
  author: string;
  attachments: string[];
}

/**
 * The one text box for notes, replies, reject reasons and edits: markdown
 * text plus screenshots pasted, dropped or picked. ⌘/Ctrl+Enter submits.
 */
export function NoteInput(props: {
  author: string;
  /** Saved as typed: the canvas composer reads the same stored name. */
  onAuthorChange?: (name: string) => void;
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
  const [askName] = useState(() => !props.author.trim());
  const draft = useAttachmentDraft();
  const picker = useRef<HTMLInputElement>(null);
  const withImages = props.attachments !== false;
  const author = props.author.trim();
  const offlineImages = draft.items.length > 0 && conn.api === false;
  const canSave = !props.busy && !draft.uploading && !!body.trim() && !!author && !offlineImages;
  const submit = (): void => {
    if (!canSave) return;
    void props.onSubmit({ body, author, attachments: draft.items.map((a) => a.id) }).then((ok) => {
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
      {askName && props.onAuthorChange && (
        <input
          style={inputStyle(theme)}
          aria-label="Your name"
          placeholder="Your name (asked once, remembered here)"
          value={props.author}
          maxLength={80}
          onChange={(e) => props.onAuthorChange?.(e.target.value)}
        />
      )}
      <textarea
        autoFocus={props.autoFocus}
        rows={3}
        aria-label={props.placeholder}
        style={{ ...inputStyle(theme), height: 'auto', padding: 8, resize: 'vertical', lineHeight: 1.4 }}
        placeholder={`${props.placeholder}${withImages ? ' Paste or drop a screenshot.' : ''}`}
        value={body}
        maxLength={MAX_BODY_CHARS}
        onChange={(e) => setBody(e.target.value)}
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
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          if (e.key === 'Escape') props.onCancel?.();
        }}
      />
      <AttachmentStrip items={draft.items} theme={theme} onRemove={draft.remove} />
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
        <span style={{ flex: 1, fontSize: 10, color: theme.textMutedColor }}>**bold**, *italic*, `code`, lists</span>
        {props.onCancel && (
          <Button theme={theme} variant="ghost" onClick={props.onCancel}>
            Cancel
          </Button>
        )}
        <Button theme={theme} variant="solid" tone={props.submitTone ?? 'accent'} disabled={!canSave} title={author ? '⌘/Ctrl+Enter' : 'Enter your name first'} onClick={submit}>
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
