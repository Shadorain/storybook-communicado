import React, { useEffect, useMemo, useRef } from 'react';
import { useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { BoxIcon, CommentIcon, EyeCloseIcon, EyeIcon } from '@storybook/icons';
import { DEFAULT_HOTKEYS, hotkeyLabel, hotkeyMatches, isTypingTarget, parseHotkey } from '../shared/hotkeys';
import { panelShownNow, toggleThreadsPanel, type PanelLayoutState } from '../shared/panelToggle';
import { DocsPopover, docsPopover, openDocsPopover } from './DocsPopover';
import { countsTitle } from './format';
import { usePreviewUi } from './hooks';
import { counts, useStore } from './state';
import { PANEL_ID, openNotesPanel, sendUiCommand, type ManagerTheme } from './ui';

function IconButton(props: { theme: ManagerTheme; label: string; on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }): React.ReactElement {
  return (
    <button
      title={props.label}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      style={{
        background: 'transparent',
        border: 'none',
        padding: 4,
        display: 'inline-flex',
        alignItems: 'center',
        cursor: props.disabled ? 'default' : 'pointer',
        color: props.on ? props.theme.barSelectedColor : props.theme.barTextColor,
        opacity: props.on ? 1 : 0.75,
      }}
    >
      {props.children}
    </button>
  );
}

/**
 * The toolbar: a labeled "Comment" button and the entry's note count on every
 * view mode; on stories also region, freeze and pin visibility. Commands go
 * to the preview over UI_COMMAND; UI_STATE reports back what is armed.
 */
export function Toolbar(): React.ReactElement {
  const theme = useTheme();
  const api = useStorybookApi();
  const sb = useStorybookState();
  const { ui, hk, hotkeysOn, frozenViewEnabled } = usePreviewUi();
  const entryId = sb.storyId as string | undefined;
  const docs = sb.viewMode === 'docs';
  const noteCount = useStore(counts).get(entryId ?? '');
  const todo = noteCount?.todo ?? 0;
  const check = noteCount?.check ?? 0;
  const popover = useStore(docsPopover);
  const anchor = useRef<HTMLDivElement>(null);

  // Keys work from any manager focus. Only native keydowns: Storybook relays
  // preview keys over the channel, never as manager DOM events, so this never
  // double-fires with the preview's own listener.
  const keys = useMemo(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze),
    }),
    [hk],
  );
  useEffect(() => {
    if (!hotkeysOn) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (!e.isTrusted || isTypingTarget(e.target)) return;
      if (hotkeyMatches(e, keys.pin)) sendUiCommand('pin');
      else if (hotkeyMatches(e, keys.region)) sendUiCommand('region');
      else if (hotkeyMatches(e, keys.layer)) sendUiCommand('layer');
      // a held key must not flap the panel
      else if (!e.repeat && hotkeyMatches(e, keys.drawer)) docs ? openDocsPopover({}) : toggleThreadsPanel(api, PANEL_ID);
      else if (frozenViewEnabled && hotkeyMatches(e, keys.freeze)) sendUiCommand('freeze');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [keys, hotkeysOn, frozenViewEnabled, api, docs]);

  // starting a note on a story, however it was started, shows the panel
  const mode = ui?.mode;
  useEffect(() => {
    if (!docs && (mode === 'pin' || mode === 'region')) openNotesPanel(api);
  }, [mode, docs, api]);

  const apiDown = ui?.apiOk === false;
  const key = (spec: string, fallback: string): string => (hotkeysOn ? ` (${hotkeyLabel(spec, fallback)})` : '');
  const panelShown = !docs && sb.selectedPanel === PANEL_ID && panelShownNow(api, (sb as { layout?: PanelLayoutState }).layout);
  const picking = mode === 'pin';

  const comment = (): void => {
    if (docs) return popover.open ? docsPopover.set({ ...popover, open: false }) : openDocsPopover({ composing: true, threadId: null });
    sendUiCommand('pin');
    openNotesPanel(api);
  };
  const showList = (): void => {
    if (docs) return popover.open ? docsPopover.set({ ...popover, open: false }) : openDocsPopover({ composing: false });
    toggleThreadsPanel(api, PANEL_ID);
  };

  const pill: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    height: 28,
    padding: '0 10px',
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    fontFamily: theme.typography.fonts.base,
  };

  return (
    <div ref={anchor} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <button
        aria-pressed={picking}
        title={
          docs
            ? 'Comment on this page'
            : apiDown
              ? 'Notes API down; new notes are kept in this browser until it is back'
              : `Comment: click an element to leave a note${key(hk.pin, DEFAULT_HOTKEYS.pin)}`
        }
        onClick={comment}
        style={{
          ...pill,
          border: `1px solid ${theme.color.secondary}`,
          background: picking ? theme.color.secondary : `${theme.color.secondary}14`,
          color: picking ? theme.color.lightest : theme.color.secondary,
        }}
      >
        <CommentIcon width={14} height={14} />
        Comment
      </button>
      <button
        aria-label={`Notes: ${countsTitle(noteCount)}`}
        aria-expanded={docs ? popover.open : panelShown}
        title={`${countsTitle(noteCount)} here; show the list${docs ? '' : key(hk.drawer, DEFAULT_HOTKEYS.drawer)}`}
        onClick={showList}
        style={{
          ...pill,
          padding: '0 8px',
          border: `1px solid ${theme.appBorderColor}`,
          background: (docs ? popover.open : panelShown) ? `${theme.color.secondary}14` : 'transparent',
          color: theme.barTextColor,
        }}
      >
        Notes
        <span
          style={{
            minWidth: 16,
            height: 16,
            lineHeight: '16px',
            padding: '0 4px',
            borderRadius: 999,
            fontSize: 10,
            textAlign: 'center',
            background: todo ? theme.color.warning : theme.appBorderColor,
            color: todo ? theme.color.lightest : theme.barTextColor,
          }}
        >
          {todo}
        </span>
        {check > 0 && <span style={{ fontWeight: 600, color: theme.color.secondary }}>· {check} to check</span>}
      </button>
      {!docs && (
        <>
          <IconButton theme={theme} label={`Mark a region${key(hk.region, DEFAULT_HOTKEYS.region)}`} on={mode === 'region'} disabled={apiDown} onClick={() => sendUiCommand('region')}>
            <BoxIcon width={14} height={14} />
          </IconButton>
          {frozenViewEnabled && (
            <IconButton
              theme={theme}
              label={
                ui?.frozen
                  ? 'Thaw the frozen view (Esc)'
                  : `Freeze the current view to comment on it${key(hk.freeze, DEFAULT_HOTKEYS.freeze)}; the hotkey is more reliable, since moving the mouse can close hover UI`
              }
              on={ui?.frozen === true}
              disabled={apiDown}
              onClick={() => sendUiCommand('freeze')}
            >
              <span style={{ fontSize: 14, lineHeight: '14px' }} aria-hidden>
                ❄
              </span>
            </IconButton>
          )}
          <IconButton
            theme={theme}
            label={`${ui?.visible === false ? 'Show' : 'Hide'} note pins${key(hk.layer, DEFAULT_HOTKEYS.layer)}`}
            on={ui?.visible !== false}
            onClick={() => sendUiCommand('layer')}
          >
            {ui?.visible === false ? <EyeCloseIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
          </IconButton>
        </>
      )}
      {docs && entryId && <DocsPopover anchor={anchor} entryId={entryId} />}
    </div>
  );
}
