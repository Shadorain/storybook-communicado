/**
 * The reviewer's name: one stored value shared with the preview, and the
 * dialog that asks for it the first time anything writes.
 */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addons } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { AUTHOR_KEY, AUTHOR_SET, type AuthorSet } from '../shared/events';
import { refreshPeople, createStore, useStore } from './state';
import { registerAuthor } from '../shared/api';
import { Button, META, inputStyle } from './ui';

function readAuthor(): string {
  try {
    return localStorage.getItem(AUTHOR_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export const authorStore = createStore<string>(readAuthor());

// the preview iframe writes the same key; storage events reach other windows only
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === AUTHOR_KEY) authorStore.set(readAuthor());
  });
}

function writeAuthor(name: string): void {
  try {
    localStorage.setItem(AUTHOR_KEY, name);
  } catch {
    /* blocked storage: the name lasts this session */
  }
  authorStore.set(name);
  if (name) void registerAuthor(name).then(refreshPeople, () => {});
}

interface Dialog {
  initial: string;
  resolve: (name: string | null) => void;
}

const dialog = createStore<Dialog | null>(null);
let pending: Promise<string | null> | null = null;

function ask(initial: string): Promise<string | null> {
  pending ??= new Promise<string | null>((resolve) => {
    dialog.set({
      initial,
      resolve: (name) => {
        dialog.set(null);
        pending = null;
        if (name) writeAuthor(name);
        resolve(name);
      },
    });
  });
  return pending;
}

/** The stored name, or the dialog's answer the first time; null when cancelled. */
export function requireAuthor(): Promise<string | null> {
  const name = authorStore.get();
  return name ? Promise.resolve(name) : ask('');
}

/** Run `action` once a name exists; does nothing if the reviewer cancels. */
export function withAuthor(action: (name: string) => void): void {
  void requireAuthor().then((name) => {
    if (name) action(name);
  });
}

/** Reopen the dialog to change the name; the preview hears the new one. */
export function changeAuthor(): void {
  void ask(authorStore.get()).then((name) => {
    if (!name) return;
    const msg: AuthorSet = { name };
    addons.getChannel().emit(AUTHOR_SET, msg);
  });
}

export const useAuthorName = (): string => useStore(authorStore);

/** Mount once; renders over the whole manager while a name is being asked. */
export function NameDialog(): React.ReactElement | null {
  const d = useStore(dialog);
  return d ? createPortal(<NameForm key={d.initial} dialog={d} />, document.body) : null;
}

function NameForm(props: { dialog: Dialog }): React.ReactElement {
  const theme = useTheme();
  const [name, setName] = useState(props.dialog.initial);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = (value: string | null): void => props.dialog.resolve(value);
  const ok = name.trim().length > 0;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    input.current?.select();
    return () => before?.focus?.();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // the manager's own hotkeys must not fire behind the dialog
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      done(null);
    } else if (e.key === 'Enter' && ok) {
      e.preventDefault();
      done(name.trim());
    } else if (e.key === 'Tab') {
      const items = [...(box.current?.querySelectorAll<HTMLElement>('input, button:not([disabled])') ?? [])];
      if (!items.length) return;
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
      e.preventDefault();
      items[next].focus();
    }
  };

  const dark = theme.base === 'dark';
  return (
    <div
      data-communicado-overlay=""
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) done(null);
      }}
      style={{ position: 'fixed', inset: 0, zIndex: 100_000, background: dark ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="communicado-name-title"
        onKeyDown={onKeyDown}
        style={{
          width: 360,
          maxWidth: 'calc(100vw - 32px)',
          boxSizing: 'border-box',
          padding: 24,
          borderRadius: 8,
          border: `1px solid ${theme.appBorderColor}`,
          background: theme.background.content,
          color: theme.color.defaultText,
          boxShadow: dark ? '0 16px 48px rgba(0,0,0,0.6)' : '0 16px 48px rgba(0,0,0,0.2)',
          fontFamily: theme.typography.fonts.base,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 id="communicado-name-title" style={{ margin: 0, fontSize: theme.typography.size.s3, fontWeight: theme.typography.weight.bold, color: theme.textColor }}>
            What name should your notes show?
          </h2>
          <p style={{ margin: 0, fontSize: META, color: theme.textMutedColor }}>Shown on your notes and replies. Remembered in this browser.</p>
        </div>
        <input
          ref={input}
          aria-label="Your name"
          placeholder="e.g. Ana Lima"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          style={{ ...inputStyle(theme), height: 32, fontSize: 14 }}
        />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button theme={theme} variant="ghost" onClick={() => done(null)}>
            Cancel
          </Button>
          <Button theme={theme} variant="solid" disabled={!ok} onClick={() => done(name.trim())} style={{ height: 28, padding: '0 16px' }}>
            Continue
          </Button>
        </div>
      </div>
    </div>
  );
}
