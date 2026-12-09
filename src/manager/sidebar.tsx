/**
 * storybook-communicado — open-note count badges in the sidebar, through
 * Storybook's `sidebar.renderLabel`. A consumer's own renderLabel keeps
 * rendering the label; we only append the badge.
 */

import React from 'react';
import { addons } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { countsTitle } from './format';
import { counts, useStore } from './state';

interface SidebarItem {
  id: string;
  name: string;
  type?: string;
}
type RenderLabel = (item: SidebarItem, api: unknown) => React.ReactNode;

const WRAPPED = Symbol.for('communicado.renderLabel');

function CountBadge({ id }: { id: string }): React.ReactElement | null {
  const c = useStore(counts).get(id);
  const theme = useTheme();
  if (!c) return null;
  return (
    <span
      title={countsTitle(c)}
      style={{
        marginLeft: 6,
        padding: '0 5px',
        minWidth: 14,
        height: 14,
        lineHeight: '14px',
        borderRadius: 999,
        fontSize: 9,
        fontWeight: theme.typography.weight.bold,
        textAlign: 'center',
        background: c.todo ? theme.color.warning : theme.color.secondary,
        color: theme.color.lightest,
        flexShrink: 0,
      }}
    >
      {[c.todo || '', c.check ? `${c.check}✓` : ''].filter(Boolean).join(' · ')}
    </span>
  );
}

/** Wrap whatever renderLabel is configured now (the consumer's manager.ts has
 *  run by the time addons register). Idempotent. */
export function installSidebarBadges(): void {
  const sidebar = (addons.getConfig().sidebar ?? {}) as { renderLabel?: RenderLabel & { [WRAPPED]?: true } };
  const inner = sidebar.renderLabel;
  if (inner?.[WRAPPED]) return;
  const renderLabel: RenderLabel & { [WRAPPED]?: true } = (item, api) => {
    const label = inner ? inner(item, api) : undefined;
    if (item.type !== 'story' && item.type !== 'component') return label;
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', minWidth: 0 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label ?? item.name}</span>
        <CountBadge id={item.id} />
      </span>
    );
  };
  renderLabel[WRAPPED] = true;
  addons.setConfig({ sidebar: { ...sidebar, renderLabel } });
}
