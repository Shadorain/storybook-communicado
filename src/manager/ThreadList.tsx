import React from 'react';
import { useTheme } from 'storybook/theming';
import { SearchIcon } from '@storybook/icons';
import type { Thread } from '../shared/types';
import { META, inputStyle, type ManagerTheme } from './ui';

/** Notes in order, with a story heading before each story's run when
 *  `grouped` (the inbox). */
export function ThreadList(props: {
  threads: Thread[];
  grouped: boolean;
  empty: React.ReactNode;
  renderCard: (t: Thread) => React.ReactNode;
}): React.ReactElement {
  const theme = useTheme();
  const { threads } = props;
  if (threads.length === 0) return <div style={{ padding: '16px 0', fontSize: 12, color: theme.textMutedColor }}>{props.empty}</div>;
  return (
    <>
      {threads.map((t, i) => (
        <React.Fragment key={t.id}>
          {props.grouped && (i === 0 || threads[i - 1].storyId !== t.storyId) && (
            <div style={{ marginTop: i === 0 ? 8 : 16, fontSize: META, fontWeight: 700, color: theme.textMutedColor, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {[t.story.title, t.story.name].filter(Boolean).join(' › ') || t.storyId}
            </div>
          )}
          {props.renderCard(t)}
        </React.Fragment>
      ))}
    </>
  );
}

export interface SearchState {
  query: string;
  author: string;
}

/** Text search over bodies, replies and authors, plus an author filter. */
export function SearchBar(props: { theme: ManagerTheme; value: SearchState; onChange: (v: SearchState) => void; authors: string[]; style?: React.CSSProperties }): React.ReactElement {
  const { theme, value } = props;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0, ...props.style }}>
      <label style={{ position: 'relative', flex: 1, minWidth: 120, display: 'flex' }}>
        <SearchIcon width={12} height={12} style={{ position: 'absolute', left: 8, top: 6, color: theme.textMutedColor, pointerEvents: 'none' }} />
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search notes"
          value={value.query}
          onChange={(e) => props.onChange({ ...value, query: e.target.value })}
          style={{ ...inputStyle(theme), width: '100%', paddingLeft: 24 }}
        />
      </label>
      {props.authors.length > 1 && (
        <select aria-label="Filter by author" value={value.author} onChange={(e) => props.onChange({ ...value, author: e.target.value })} style={{ ...inputStyle(theme), maxWidth: 140, flexShrink: 0, appearance: 'none', WebkitAppearance: 'none' }}>
          <option value="">Anyone</option>
          {props.authors.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
