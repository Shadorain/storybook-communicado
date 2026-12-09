import type { Meta, StoryObj } from '@storybook/react-vite';

import { DisabledControls } from '../components/nimbus/DisabledControls';

const meta: Meta<typeof DisabledControls> = {
  title: 'Nimbus/Greyed Out',
  component: DisabledControls,
};
export default meta;

export const GreyedStory: StoryObj<typeof DisabledControls> = {};

/** Frozen view disabled: freeze entry points are hidden, pinning still works. */
export const GreyedNoFrozenView: StoryObj<typeof DisabledControls> = {
  parameters: { communicado: { frozenView: false } },
};
