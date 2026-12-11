import React, { useMemo } from 'react';
import { parseMarkdown, type MdInline } from '../shared/markdown';
import { mentionsName } from '../shared/mentions';
import { useAuthorName } from './NameGate';
import type { ManagerTheme } from './ui';

function Inline(props: { nodes: MdInline[]; theme: ManagerTheme }): React.ReactElement {
  const { theme } = props;
  return (
    <>
      {props.nodes.map((n, i) => {
        switch (n.type) {
          case 'text':
            return <React.Fragment key={i}>{n.text}</React.Fragment>;
          case 'br':
            return <br key={i} />;
          case 'code':
            return (
              <code key={i} style={{ fontFamily: theme.typography.fonts.mono, fontSize: '0.92em', padding: '0 4px', borderRadius: 3, background: `${theme.textMutedColor}22` }}>
                {n.text}
              </code>
            );
          case 'strong':
            return (
              <strong key={i}>
                <Inline nodes={n.children} theme={theme} />
              </strong>
            );
          case 'em':
            return (
              <em key={i}>
                <Inline nodes={n.children} theme={theme} />
              </em>
            );
          case 'mention':
            return <Mention key={i} name={n.name} theme={theme} />;
          case 'link':
            return (
              <a key={i} href={n.href} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} style={{ color: theme.color.secondary }}>
                <Inline nodes={n.children} theme={theme} />
              </a>
            );
        }
      })}
    </>
  );
}

function Mention(props: { name: string; theme: ManagerTheme }): React.ReactElement {
  const { theme } = props;
  const me = mentionsName([props.name], useAuthorName() ?? '');
  return (
    <span
      title={me ? 'Mentions you' : undefined}
      style={{
        padding: '0 4px',
        borderRadius: 3,
        fontWeight: theme.typography.weight.bold,
        background: me ? theme.color.secondary : `${theme.color.secondary}22`,
        color: me ? theme.color.lightest : theme.color.secondary,
      }}
    >
      @{props.name}
    </span>
  );
}

/** A comment body in the shared markdown subset, rendered as React nodes (no HTML strings). */
export function Markdown(props: { text: string; theme: ManagerTheme; style?: React.CSSProperties }): React.ReactElement {
  const { theme } = props;
  const blocks = useMemo(() => parseMarkdown(props.text), [props.text]);
  const gap = { margin: '0 0 4px' };
  return (
    <div style={{ overflowWrap: 'anywhere', ...props.style }}>
      {blocks.map((b, i) => {
        if (b.type === 'paragraph')
          return (
            <p key={i} style={gap}>
              <Inline nodes={b.children} theme={theme} />
            </p>
          );
        if (b.type === 'code')
          return (
            <pre key={i} style={{ ...gap, padding: 8, borderRadius: 4, overflowX: 'auto', fontFamily: theme.typography.fonts.mono, fontSize: 11, background: `${theme.textMutedColor}18` }}>
              {b.text}
            </pre>
          );
        const List = b.ordered ? 'ol' : 'ul';
        return (
          <List key={i} style={{ ...gap, paddingLeft: 20 }}>
            {b.items.map((item, j) => (
              <li key={j}>
                <Inline nodes={item} theme={theme} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
