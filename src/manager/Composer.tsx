import React, { useState } from 'react';
import { useTheme } from 'storybook/theming';
import { MAX_BODY_CHARS } from '../shared/types';
import { MiniButton, inputStyle } from './ui';

/** A note on a whole entry (story or docs page), not one element. */
export function Composer(props: {
  /** What the note is about, e.g. "Note on the whole story · theme dark". */
  heading: string;
  placeholder: string;
  author: string;
  // saved as typed: the canvas composer reads the same stored name
  onAuthorChange: (name: string) => void;
  busy: boolean;
  /** Resolves true once saved or queued; the draft is kept otherwise. */
  onSubmit: (body: string, author: string) => Promise<boolean>;
  onCancel: () => void;
}): React.ReactElement {
  const theme = useTheme();
  const [body, setBody] = useState('');
  const [askName] = useState(() => !props.author.trim());
  const author = props.author.trim();
  const canSave = !props.busy && !!body.trim() && !!author;
  const submit = (): void => {
    if (!canSave) return;
    void props.onSubmit(body, author).then((ok) => {
      if (ok) setBody('');
    });
  };
  return (
    <div style={{ margin: '6px 0', padding: 8, borderRadius: 7, border: `1px solid ${theme.color.secondary}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 11, color: theme.textMutedColor }}>{props.heading}</div>
      {askName && (
        <input style={inputStyle(theme)} placeholder="Your name (asked once, remembered here)" value={props.author} maxLength={80} onChange={(e) => props.onAuthorChange(e.target.value)} />
      )}
      <textarea
        autoFocus
        rows={3}
        style={{ ...inputStyle(theme), padding: '5px 8px', resize: 'vertical' }}
        placeholder={`${props.placeholder} (⌘/Ctrl+Enter to save)`}
        value={body}
        maxLength={MAX_BODY_CHARS}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          if (e.key === 'Escape') props.onCancel();
        }}
      />
      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
        <MiniButton theme={theme} onClick={props.onCancel}>cancel</MiniButton>
        <button
          style={{ padding: '2px 8px', fontSize: 10.5, fontWeight: 600, borderRadius: 6, border: `1px solid ${theme.color.secondary}`, background: theme.color.secondary, color: theme.color.lightest, cursor: 'pointer', opacity: canSave ? 1 : 0.5 }}
          disabled={!canSave}
          title={author ? undefined : 'Enter your name first'}
          onClick={submit}
        >
          {props.busy ? 'saving…' : 'Comment'}
        </button>
      </div>
    </div>
  );
}
