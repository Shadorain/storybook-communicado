/** Rendering for note content: markdown, author byline, status dot, attachments. */

import React from 'react';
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
