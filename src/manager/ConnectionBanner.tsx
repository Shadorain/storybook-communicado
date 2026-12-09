import React, { useEffect, useState } from 'react';
import { useTheme } from 'storybook/theming';
import { loadOutbox, onOutboxChange } from '../shared/outbox';
import { connection, rejectedOps, useStore } from './state';
import { Button, banner } from './ui';

/** API down, live channel dropped, and queued changes the server refused. */
export function ConnectionBanner(): React.ReactElement {
  const theme = useTheme();
  const conn = useStore(connection);
  const refused = useStore(rejectedOps);
  const [queued, setQueued] = useState(() => loadOutbox().length);
  useEffect(() => onOutboxChange(() => setQueued(loadOutbox().length)), []);
  return (
    <>
      {conn.api === false && (
        <div role="alert" style={banner(theme.color.negative)}>
          <b>Offline</b>: the notes API is unreachable. New notes, replies and status changes are kept in this browser as <b>Unsent</b> and go out in order when it is back.
          {queued > 0 && ` (${queued} queued)`}
        </div>
      )}
      {conn.api !== false && !conn.channel && (
        <div role="status" style={banner(theme.color.warning)}>
          Live updates are disconnected (Storybook's server channel dropped); the list refreshes every few seconds. Reload the page to reconnect.
        </div>
      )}
      {refused.length > 0 && (
        <div style={banner(theme.color.negative)}>
          The server refused {refused.length} queued change{refused.length === 1 ? '' : 's'}: {refused.join('; ')}{' '}
          <Button theme={theme} variant="ghost" onClick={() => rejectedOps.set([])}>Dismiss</Button>
        </div>
      )}
    </>
  );
}
