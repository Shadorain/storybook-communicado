import React from 'react';
import { useTheme } from 'storybook/theming';
import type { Thread } from '../shared/types';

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
  if (threads.length === 0) return <div style={{ padding: '12px 4px', fontSize: 12, color: theme.textMutedColor }}>{props.empty}</div>;
  return (
    <>
      {threads.map((t, i) => (
        <React.Fragment key={t.id}>
          {props.grouped && (i === 0 || threads[i - 1].storyId !== t.storyId) && (
            <div style={{ marginTop: i === 0 ? 6 : 12, fontSize: 11, fontWeight: 700, color: theme.textMutedColor }}>
              {[t.story.title, t.story.name].filter(Boolean).join(' › ') || t.storyId}
            </div>
          )}
          {props.renderCard(t)}
        </React.Fragment>
      ))}
    </>
  );
}
