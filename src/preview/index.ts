/**
 * storybook-communicado — preview entry.
 *
 * Registers ONE global decorator via `previewAnnotations` (the preset wires this
 * module in): every story gets the review layer automatically. Storybook is the
 * host; the addon asks nothing of the user. Per-story options:
 *
 *   parameters: {
 *     communicado: {
 *       disabled: true,                       // opt this story out
 *       hotkeys: { pin: 'k', region: 'x' },   // customize shortcuts
 *       hotkeys: false,                       // disable shortcuts (UI only)
 *       frozenView: false,                    // v0.6.10: no freeze entry points
 *     },
 *   }
 */

import React from 'react';
import { CommunicadoLayer, type Hotkeys } from './layer';
import { trackStoryContext } from './context';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const decorators = [
  (StoryFn: () => React.ReactElement, context: any) => {
    if (context?.viewMode === 'docs') return React.createElement(StoryFn);
    const params = context?.parameters?.communicado as
      | { disabled?: boolean; hotkeys?: Partial<Hotkeys> | false; frozenView?: boolean }
      | undefined;
    if (params?.disabled) return React.createElement(StoryFn);

    const storyId: string = context?.id ?? '';
    trackStoryContext(context ?? {});
    return React.createElement(
      React.Fragment,
      null,
      React.createElement(StoryFn),
      React.createElement(CommunicadoLayer, {
        storyId,
        title: context?.title,
        name: context?.name,
        hotkeys: params?.hotkeys,
        frozenView: params?.frozenView !== false,
      }),
    );
  },
];
