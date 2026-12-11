/** Rendering for note content: markdown, author byline, status dot, attachments. */

import React, { createContext, useContext, useRef, useState } from 'react';
import { activeMention, insertMention, mentionCandidates, type ActiveMention } from '../shared/mentions';
import { authorColor, authorInitials } from '../shared/author';
import { parseMarkdown, type MdBlock, type MdInline } from '../shared/markdown';
import type { AttachmentRef, Thread } from '../shared/types';

function Inline({ nodes }: { nodes: MdInline[] }): React.ReactElement {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.type) {
          case 'text':
            return <React.Fragment key={i}>{n.text}</React.Fragment>;
          case 'code':
            return <code key={i}>{n.text}</code>;
          case 'strong':
            return (
              <strong key={i}>
                <Inline nodes={n.children} />
              </strong>
            );
          case 'em':
            return (
              <em key={i}>
                <Inline nodes={n.children} />
              </em>
            );
          case 'link':
            return (
              <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">
                <Inline nodes={n.children} />
              </a>
            );
          case 'br':
            return <br key={i} />;
          case 'mention':
            return (
              <span key={i} className="communicado-mention">
                @{n.name}
              </span>
            );
        }
      })}
    </>
  );
}

function Block({ block }: { block: MdBlock }): React.ReactElement {
  switch (block.type) {
    case 'paragraph':
      return (
        <p>
          <Inline nodes={block.children} />
        </p>
      );
    case 'list': {
      const items = block.items.map((item, i) => (
        <li key={i}>
          <Inline nodes={item} />
        </li>
      ));
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'code':
      return (
        <pre>
          <code>{block.text}</code>
        </pre>
      );
  }
}

export function Markdown({ text }: { text: string }): React.ReactElement {
  return (
    <div className="communicado-md">
      {parseMarkdown(text).map((b, i) => (
        <Block key={i} block={b} />
      ))}
    </div>
  );
}

export function Avatar({ name }: { name: string }): React.ReactElement {
  return (
    <span className="communicado-avatar" style={{ background: authorColor(name) }} aria-hidden="true">
      {authorInitials(name)}
    </span>
  );
}

const RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });

export function relativeTime(iso: string, now = Date.now()): string {
  const s = Math.round((Date.parse(iso) - now) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return 'just now';
  if (abs < 3600) return RELATIVE.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return RELATIVE.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 30) return RELATIVE.format(Math.round(s / 86400), 'day');
  return new Date(iso).toLocaleDateString();
}

const STATUS_TEXT: Record<Thread['status'], string> = {
  open: 'Open',
  fixed: 'Ready to check',
  rejected: 'Rejected',
  resolved: 'Resolved',
};

export function StatusDot({ status }: { status: Thread['status'] }): React.ReactElement {
  return <span className={`communicado-status is-${status}`}>{STATUS_TEXT[status]}</span>;
}

export function Byline(props: { author: string; at: string; edited?: boolean; children?: React.ReactNode }): React.ReactElement {
  return (
    <div className="communicado-byline">
      <Avatar name={props.author} />
      <b>{props.author}</b>
      <span className="communicado-grow" title={new Date(props.at).toLocaleString()}>
        {relativeTime(props.at)}
        {props.edited && ' · edited'}
      </span>
      {props.children}
    </div>
  );
}

export function Attachments(props: { items: AttachmentRef[] | undefined }): React.ReactElement | null {
  if (!props.items?.length) return null;
  return (
    <div className="communicado-attachments">
      {props.items.map((a) => (
        <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer">
          <img src={a.url} alt="Attached screenshot" width={a.width} height={a.height} loading="lazy" />
        </a>
      ))}
    </div>
  );
}

/** Names offered by @mention autocomplete: everyone who has written on the loaded notes, plus the reviewer. */
export const AuthorsContext = createContext<readonly string[]>([]);

type TextareaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (text: string) => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
};

/** A textarea with @mention autocomplete; keys go to the suggestion list while it is open. */
export function MentionTextarea({ value, onValueChange, textareaRef, onKeyDown, ...rest }: TextareaProps): React.ReactElement {
  const authors = useContext(AuthorsContext);
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = textareaRef ?? own;
  const [active, setActive] = useState<ActiveMention | null>(null);
  const [index, setIndex] = useState(0);
  const options = active ? mentionCandidates(authors, active.query) : [];
  const open = options.length > 0;

  const track = (el: HTMLTextAreaElement): void => {
    setActive(activeMention(el.value, el.selectionStart));
    setIndex(0);
  };
  const choose = (name: string): void => {
    const el = ref.current;
    if (!el || !active) return;
    const next = insertMention(el.value, el.selectionStart, active, name);
    onValueChange(next.text);
    setActive(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  };

  return (
    <div className="communicado-mention-wrap">
      <textarea
        {...rest}
        ref={ref}
        value={value}
        aria-autocomplete="list"
        aria-expanded={open}
        onChange={(e) => {
          onValueChange(e.target.value);
          track(e.target);
        }}
        onClick={(e) => track(e.currentTarget)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setIndex((i) => (i + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
              return;
            }
            if ((e.key === 'Enter' && !e.metaKey && !e.ctrlKey) || e.key === 'Tab') {
              e.preventDefault();
              choose(options[index]);
              return;
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              setActive(null);
              return;
            }
          }
          onKeyDown?.(e);
        }}
      />
      {open && (
        <ul className="communicado-mention-list" role="listbox" aria-label="Mention someone">
          {options.map((name, i) => (
            <li
              key={name}
              role="option"
              aria-selected={i === index}
              className={i === index ? 'is-active' : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(name);
              }}
            >
              <Avatar name={name} />
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
