import type { Meta, StoryObj } from '@storybook/react-vite';

import { DisabledKit } from '../components/nimbus/DisabledKit';

const meta: Meta<typeof DisabledKit> = {
  title: 'Nimbus/Greyed Out',
  component: DisabledKit,
};
export default meta;

export const GreyedStory: StoryObj<typeof DisabledKit> = {};

/** Frozen view disabled: freeze entry points are hidden, pinning still works. */
export const GreyedNoFrozenView: StoryObj<typeof DisabledKit> = {
  parameters: { communicado: { frozenView: false } },
};
