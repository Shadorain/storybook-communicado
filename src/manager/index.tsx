import React from 'react';
import { addons, types } from 'storybook/manager-api';
import { AUTHOR_SET, REQUEST_AUTHOR, THREAD_SELECTED, TOGGLE_THREADS_PANEL, type AuthorSet } from '../shared/events';
import { toggleThreadsPanel, type PanelToggleApi } from '../shared/panelToggle';
import { openDocsPopover } from './DocsPopover';
import { requireAuthor } from './NameGate';
import { NotesPanel } from './Panel';
import { installSidebarBadges } from './sidebar';
import { counts, pendingSelect, startMonitor, useStore } from './state';
import { Toolbar } from './Toolbar';
import { ADDON_ID, PANEL_ID, TOOL_ID, openNotesPanel } from './ui';

type ManagerApi = PanelToggleApi & { getUrlState: () => { viewMode?: string; storyId?: string } };

function PanelTitle(props: { storyId?: string }): React.ReactElement {
  const n = useStore(counts).get(props.storyId ?? '')?.todo ?? 0;
  return <>{n ? `Notes (${n})` : 'Notes'}</>;
}

addons.register(ADDON_ID, (api: ManagerApi) => {
  // addons.ready(): before it, getChannel() is a mock that drops events
  void addons.ready().then((ch: { on: (ev: string, fn: (p?: unknown) => void) => void }) => {
    ch.on(TOGGLE_THREADS_PANEL, () => toggleThreadsPanel(api, PANEL_ID));
    ch.on(REQUEST_AUTHOR, (req) => {
      if (!req || typeof req !== 'object' || !('requestId' in req) || typeof req.requestId !== 'string') return;
      const requestId = req.requestId;
      void requireAuthor().then((name) => {
        const msg: AuthorSet = { requestId, name };
        addons.getChannel().emit(AUTHOR_SET, msg);
      });
    });
    ch.on(THREAD_SELECTED, (id) => {
      if (typeof id !== 'string') return;
      if (api.getUrlState().viewMode === 'docs') openDocsPopover({ threadId: id, composing: false });
      else openNotesPanel(api, id);
    });
  });
  startMonitor();
  installSidebarBadges();
  if (pendingSelect.get()) openNotesPanel(api);

  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: () => <PanelTitle storyId={api.getUrlState().storyId} />,
    match: ({ viewMode }: { viewMode?: string }) => viewMode === 'story',
    render: ({ active }: { active?: boolean }) => (active ? <NotesPanel /> : null),
  });

  addons.add(TOOL_ID, {
    type: types.TOOL,
    title: 'Comment',
    match: ({ viewMode }: { viewMode?: string }) => viewMode === 'story' || viewMode === 'docs',
    render: () => <Toolbar />,
  });
});
