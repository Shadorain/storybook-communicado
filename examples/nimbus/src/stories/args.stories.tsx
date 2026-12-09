/**
 * An args-driven story: change `status` in Controls (or flip the toolbar
 * theme) before leaving a note, and the note's "Restore view" brings both back.
 */

import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatusBadge } from '@/components/nimbus';

const meta = {
  title: 'Nimbus/Status Badge',
  component: StatusBadge,
  args: { status: 'pending' },
  argTypes: { status: { control: 'select', options: ['pending', 'shipped', 'delivered', 'refunded'] } },
  render: (args) => (
    <div className="p-6">
      <StatusBadge {...args} />
    </div>
  ),
} satisfies Meta<typeof StatusBadge>;

export default meta;

export const Playground: StoryObj<typeof meta> = {};
