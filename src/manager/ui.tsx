import React from 'react';
import { addons } from 'storybook/manager-api';
import type { useTheme } from 'storybook/theming';
import { UI_COMMAND, type UiCommand } from '../shared/events';
import type { PanelToggleApi } from '../shared/panelToggle';
import type { ThreadStatus } from '../shared/types';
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

/** Body text colour, set explicitly: host CSS may restyle bare buttons. */
export const fg = (theme: ManagerTheme): string => (theme.base === 'dark' ? theme.color.lightest : theme.color.defaultText);

/** Small type sizes on Storybook's scale: meta (11) and body (s1, 12). */
export const META = 11;

export const STATUS_LABEL: Record<ThreadStatus, string> = {
  open: 'Open',
  fixed: 'Ready to check',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

export function statusColor(theme: ManagerTheme, status: ThreadStatus): string {
  if (status === 'fixed') return theme.color.secondary;
  if (status === 'rejected') return theme.color.negative;
  if (status === 'resolved') return theme.color.positive;
  return theme.color.warning;
}

export function StatusDot(props: { theme: ManagerTheme; status: ThreadStatus; title?: string }): React.ReactElement {
  const color = statusColor(props.theme, props.status);
  return (
    <span title={props.title} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: META, color: props.theme.textMutedColor, whiteSpace: 'nowrap' }}>
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
      {STATUS_LABEL[props.status]}
    </span>
  );
}

export type ButtonVariant = 'ghost' | 'outline' | 'solid';
export type ButtonTone = 'neutral' | 'accent' | 'positive' | 'negative';

export function buttonStyle(theme: ManagerTheme, variant: ButtonVariant = 'outline', tone: ButtonTone = 'neutral'): React.CSSProperties {
  const toneColor = tone === 'accent' ? theme.color.secondary : tone === 'positive' ? theme.color.positive : tone === 'negative' ? theme.color.negative : fg(theme);
  const base: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    height: 24,
    padding: '0 8px',
    borderRadius: theme.appBorderRadius,
    fontSize: META,
    fontWeight: theme.typography.weight.bold,
    fontFamily: 'inherit',
    lineHeight: 1,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  };
  if (variant === 'solid') {
    const bg = tone === 'neutral' ? theme.color.secondary : toneColor;
    return { ...base, border: `1px solid ${bg}`, background: bg, color: theme.color.lightest };
  }
  if (variant === 'ghost') return { ...base, border: '1px solid transparent', background: 'transparent', color: tone === 'neutral' ? theme.textMutedColor : toneColor };
  return { ...base, border: `1px solid ${theme.appBorderColor}`, background: theme.base === 'dark' ? 'rgba(255,255,255,0.06)' : theme.background.content, color: toneColor };
}

export function Button(
  props: { theme: ManagerTheme; variant?: ButtonVariant; tone?: ButtonTone; style?: React.CSSProperties } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'style'>,
): React.ReactElement {
  const { theme, variant, tone, style, disabled, ...rest } = props;
  return <button type="button" disabled={disabled} {...rest} style={{ ...buttonStyle(theme, variant, tone), ...(disabled ? { opacity: 0.5, cursor: 'default' } : null), ...style }} />;
}

export function Chip(props: { theme: ManagerTheme; title?: string; tone?: 'neutral' | 'accent' | 'warning'; children: React.ReactNode }): React.ReactElement {
  const { theme } = props;
  const color = props.tone === 'accent' ? theme.color.secondary : props.tone === 'warning' ? theme.color.warning : theme.textMutedColor;
  return (
    <span
      title={props.title}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 18, padding: '0 6px', borderRadius: 9, fontSize: 10, fontWeight: theme.typography.weight.bold, whiteSpace: 'nowrap', color, border: `1px solid ${theme.appBorderColor}` }}
    >
      {props.children}
    </span>
  );
}

export const banner = (color: string): React.CSSProperties => ({
  margin: '8px 0',
  padding: '8px',
  fontSize: META,
  borderRadius: 4,
  background: `${color}22`,
  color,
  whiteSpace: 'pre-wrap',
});

export const inputStyle = (theme: ManagerTheme): React.CSSProperties => ({
  height: 24,
  padding: '0 8px',
  fontSize: 12,
  borderRadius: theme.input.borderRadius ?? 4,
  border: `1px solid ${theme.input.border}`,
  background: theme.input.background,
  color: theme.input.color,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  // native controls (select, search clear) follow the manager theme
  colorScheme: theme.base === 'dark' ? 'dark' : 'light',
});

/** A segmented control: one button per option, the current one filled. */
export function Segmented<T extends string>(props: {
  theme: ManagerTheme;
  value: T;
  onChange: (v: T) => void;
  label: string;
  options: Array<{ value: T; label: string; title?: string }>;
}): React.ReactElement {
  const { theme } = props;
  return (
    <div role="group" aria-label={props.label} style={{ display: 'flex', border: `1px solid ${theme.appBorderColor}`, borderRadius: theme.appBorderRadius, overflow: 'hidden', flexShrink: 0 }}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            title={o.title}
            onClick={() => props.onChange(o.value)}
            style={{
              height: 22,
              padding: '0 8px',
              fontSize: META,
              fontWeight: theme.typography.weight.bold,
              fontFamily: 'inherit',
              cursor: 'pointer',
              border: 'none',
              background: on ? `${theme.color.secondary}22` : 'transparent',
              color: on ? theme.color.secondary : fg(theme),
              whiteSpace: 'nowrap',
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
