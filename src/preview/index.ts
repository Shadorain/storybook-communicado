/**
 * Preview entry, wired in by the preset. Every story gets the review layer
 * through one global decorator; docs pages get their own layer mounted on
 * DOCS_RENDERED, since Storybook renders no decorator around a docs page.
 *
 * Per-story options:
 *
 *   parameters: {
 *     communicado: {
 *       disabled: true,                       // opt this story out
 *       hotkeys: { pin: 'k', region: 'x' },   // customize shortcuts
 *       hotkeys: false,                       // disable shortcuts (UI only)
 *       frozenView: false,                    // no freeze entry points
 *     },
 *   }
 */

import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CURRENT_STORY_WAS_SET, DOCS_RENDERED } from 'storybook/internal/core-events';
import { CommunicadoLayer, type Hotkeys } from './layer';
import { trackDocsContext, trackStoryContext } from './context';
import { addons } from 'storybook/preview-api';

interface StoryContext {
  id?: string;
  title?: string;
  name?: string;
  viewMode?: string;
  globals?: Record<string, unknown>;
  args?: Record<string, unknown>;
  initialArgs?: Record<string, unknown>;
  parameters?: { communicado?: { disabled?: boolean; hotkeys?: Partial<Hotkeys> | false; frozenView?: boolean } };
}

export const decorators = [
  (StoryFn: () => React.ReactElement, context: StoryContext) => {
    // stories embedded in a docs page are covered by the page's layer
    if (context.viewMode === 'docs') {
      trackDocsContext(context.globals);
      return React.createElement(StoryFn);
    }
    const params = context.parameters?.communicado;
    if (params?.disabled) return React.createElement(StoryFn);
    trackStoryContext(context);
    return React.createElement(
      React.Fragment,
      null,
      React.createElement(StoryFn),
      React.createElement(CommunicadoLayer, {
        storyId: context.id ?? '',
        title: context.title,
        name: context.name,
        hotkeys: params?.hotkeys,
        frozenView: params?.frozenView !== false,
      }),
    );
  },
];

let docsRoot: Root | null = null;
let docsHost: HTMLElement | null = null;
let docsEntry = '';

function unmountDocsLayer(): void {
  docsRoot?.unmount();
  docsHost?.remove();
  docsRoot = null;
  docsHost = null;
  docsEntry = '';
}

function mountDocsLayer(docsId: string): void {
  if (docsRoot && docsEntry === docsId) return;
  unmountDocsLayer();
  docsEntry = docsId;
  trackDocsContext(undefined, docsId);
  docsHost = document.createElement('div');
  docsHost.setAttribute('data-communicado-docs-layer', '');
  document.body.appendChild(docsHost);
  docsRoot = createRoot(docsHost);
  docsRoot.render(React.createElement(CommunicadoLayer, { storyId: docsId, docs: true, frozenView: false }));
}

void addons.ready().then((ch) => {
  ch.on(DOCS_RENDERED, (docsId: string) => mountDocsLayer(docsId));
  ch.on(CURRENT_STORY_WAS_SET, (sel: { viewMode?: string }) => {
    if (sel?.viewMode !== 'docs') unmountDocsLayer();
  });
});
