import React from 'react';
import { addons } from 'storybook/manager-api';
import type { useTheme } from 'storybook/theming';
import { UI_COMMAND, type UiCommand } from '../shared/events';
import type { PanelToggleApi } from '../shared/panelToggle';
import { pendingSelect } from './state';

export const ADDON_ID = 'communicado';
export const PANEL_ID = `${ADDON_ID}/panel`;
export const TOOL_ID = `${ADDON_ID}/tool`;

export type ManagerTheme = ReturnType<typeof useTheme>;

/** Show the Notes panel, selecting `threadId` once it is listed. */
export function openNotesPanel(api: PanelToggleApi, threadId?: string): void {
  if (threadId) pendingSelect.set(threadId);
  api.setSelectedPanel(PANEL_ID);
  api.togglePanel(true);
}

/** Ask the preview layer to run a UI action. */
export function sendUiCommand(command: UiCommand['command']): void {
  const cmd: UiCommand = { command };
  addons.getChannel().emit(UI_COMMAND, cmd);
}

export const chip = (bg: string, color: string): React.CSSProperties => ({
  background: bg,
  color,
  borderRadius: 999,
  padding: '1px 7px',
  fontSize: 10,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  border: `1px solid ${color}33`,
});

export const banner = (color: string): React.CSSProperties => ({
  margin: '6px 0',
  padding: '6px 8px',
  fontSize: 11,
  borderRadius: 6,
  background: `${color}22`,
  color,
  whiteSpace: 'pre-wrap',
});

export const inputStyle = (theme: ManagerTheme): React.CSSProperties => ({
  padding: '3px 8px',
  fontSize: 12,
  borderRadius: 6,
  border: `1px solid ${theme.input.border}`,
  background: theme.input.background,
  color: theme.input.color,
  fontFamily: 'inherit',
});

/** A neutral button readable on dark and light manager themes; set explicitly
 *  because host CSS may give bare buttons a dark fill. */
export const buttonStyle = (theme: ManagerTheme): React.CSSProperties => ({
  padding: '3px 9px',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  borderRadius: 6,
  border: `1px solid ${theme.appBorderColor}`,
  background: theme.base === 'dark' ? 'rgba(255,255,255,0.08)' : theme.background.app,
  color: theme.base === 'dark' ? theme.color.lightest : theme.color.defaultText,
  whiteSpace: 'nowrap',
  display: 'inline-flex',
  gap: 4,
  alignItems: 'center',
  flexShrink: 0,
});

export function MiniButton(props: { theme: ManagerTheme; onClick: () => void; children: React.ReactNode }): React.ReactElement {
  return (
    <button
      style={{ ...buttonStyle(props.theme), padding: '2px 8px', fontSize: 10.5 }}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

/** A segmented control: one button per option, the current one filled. */
export function Segmented<T extends string>(props: {
  theme: ManagerTheme;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; title?: string }>;
}): React.ReactElement {
  const { theme } = props;
  return (
    <div style={{ display: 'flex', border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: 'hidden' }}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <button
            key={o.value}
            aria-pressed={on}
            title={o.title}
            onClick={() => props.onChange(o.value)}
            style={{ padding: '3px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', border: 'none', background: on ? theme.color.secondary : 'transparent', color: on ? '#fff' : theme.base === 'dark' ? theme.color.lightest : theme.color.defaultText, whiteSpace: 'nowrap' }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
