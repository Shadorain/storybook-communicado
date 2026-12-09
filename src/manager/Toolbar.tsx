import React, { useEffect, useMemo, useRef } from 'react';
import { addons, useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { BoxIcon, ChevronDownIcon, CommentIcon, CommentsIcon, EyeCloseIcon, EyeIcon } from '@storybook/icons';
import { THEME_STATE, type PinsMode, type ThemeState } from '../shared/events';
import { DEFAULT_HOTKEYS, hotkeyLabel, hotkeyMatches, isTypingTarget, parseHotkey } from '../shared/hotkeys';
import { panelShownNow, toggleThreadsPanel, type PanelLayoutState } from '../shared/panelToggle';
import { DocsPopover, docsPopover, openDocsPopover } from './DocsPopover';
import { countsTitle } from './format';
import { usePreviewUi } from './hooks';
import { NameDialog, withAuthor } from './NameGate';
import { counts, pinsMode, useStore } from './state';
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
      if (hotkeyMatches(e, keys.pin)) withAuthor(() => sendUiCommand({ command: 'pin' }));
      else if (hotkeyMatches(e, keys.region)) withAuthor(() => sendUiCommand({ command: 'region' }));
      else if (hotkeyMatches(e, keys.layer)) sendUiCommand({ command: 'layer' });
      // a held key must not flap the panel
      else if (!e.repeat && hotkeyMatches(e, keys.drawer)) docs ? openDocsPopover({}) : toggleThreadsPanel(api, PANEL_ID);
      else if (frozenViewEnabled && hotkeyMatches(e, keys.freeze)) sendUiCommand({ command: 'freeze' });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [keys, hotkeysOn, frozenViewEnabled, api, docs]);

  // starting a note on a story, however it was started, shows the panel
  const mode = ui?.mode;
  useEffect(() => {
    if (!docs && (mode === 'pin' || mode === 'region')) openNotesPanel(api);
  }, [mode, docs, api]);

  // the preview styles its own UI from the manager theme; a new story's layer asks implicitly by reporting UI_STATE
  const base = theme.base === 'dark' ? 'dark' : 'light';
  const previewStory = ui?.storyId;
  useEffect(() => {
    const msg: ThemeState = { base };
    addons.getChannel().emit(THEME_STATE, msg);
  }, [base, previewStory]);

  const apiDown = ui?.apiOk === false;
  const key = (spec: string, fallback: string): string => (hotkeysOn ? ` (${hotkeyLabel(spec, fallback)})` : '');
  const panelShown = !docs && sb.selectedPanel === PANEL_ID && panelShownNow(api, (sb as { layout?: PanelLayoutState }).layout);
  const picking = mode === 'pin';

  const comment = (): void => {
    if (docs && popover.open) return docsPopover.set({ ...popover, open: false });
    withAuthor(() => {
      if (docs) return openDocsPopover({ composing: true, threadId: null });
      sendUiCommand({ command: 'pin' });
      openNotesPanel(api);
    });
  };
  const showList = (): void => {
    if (docs) return popover.open ? docsPopover.set({ ...popover, open: false }) : openDocsPopover({ composing: false });
    toggleThreadsPanel(api, PANEL_ID);
  };
  const listOpen = docs ? popover.open : panelShown;

  const pill: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    height: 28,
    padding: '0 8px',
    borderRadius: theme.appBorderRadius,
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
    cursor: 'pointer',
    fontFamily: theme.typography.fonts.base,
  };

  return (
    <div ref={anchor} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <button
        type="button"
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
          border: 'none',
          background: picking ? theme.color.secondary : `${theme.color.secondary}1f`,
          color: picking ? theme.color.lightest : theme.color.secondary,
        }}
      >
        <CommentIcon width={14} height={14} />
        Comment
      </button>
      <button
        type="button"
        aria-label={`Notes: ${countsTitle(noteCount)}. Show the list`}
        aria-expanded={listOpen}
        title={`${countsTitle(noteCount)}; show the list${docs ? '' : key(hk.drawer, DEFAULT_HOTKEYS.drawer)}`}
        onClick={showList}
        style={{ ...pill, padding: '0 6px', border: 'none', background: listOpen ? `${theme.color.secondary}1f` : 'transparent', color: listOpen ? theme.barSelectedColor : theme.barTextColor }}
      >
        <CommentsIcon width={14} height={14} />
        <span style={{ minWidth: 8, textAlign: 'center', color: todo ? theme.color.warning : undefined }}>{todo}</span>
        {check > 0 && (
          <span title={`${check} to check`} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: theme.color.secondary }}>
            <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: theme.color.secondary }} />
            {check}
          </span>
        )}
      </button>
      {!docs && (
        <>
          <span aria-hidden style={{ width: 1, height: 16, background: theme.appBorderColor, margin: '0 4px' }} />
          <IconButton theme={theme} label={`Mark a region${key(hk.region, DEFAULT_HOTKEYS.region)}`} on={mode === 'region'} disabled={apiDown} onClick={() => sendUiCommand({ command: 'region' })}>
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
              onClick={() => sendUiCommand({ command: 'freeze' })}
            >
              <span style={{ fontSize: 14, lineHeight: '14px' }} aria-hidden>
                ❄
              </span>
            </IconButton>
          )}
          <PinsControl theme={theme} layerKey={key(hk.layer, DEFAULT_HOTKEYS.layer)} />
        </>
      )}
      {docs && entryId && <DocsPopover anchor={anchor} entryId={entryId} />}
      <NameDialog />
    </div>
  );
}

const PINS_LABEL: Record<PinsMode, string> = { active: 'Active pins', all: 'All pins', none: 'No pins' };

/** Which pins the canvas shows; the preview owns and persists the choice. */
function PinsControl(props: { theme: ManagerTheme; layerKey: string }): React.ReactElement {
  const { theme } = props;
  const mode = useStore(pinsMode);
  return (
    <label title={`Which note pins the canvas shows: active hides resolved ones${props.layerKey}`} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4, height: 28, padding: '0 4px', color: mode === 'none' ? theme.barTextColor : theme.barSelectedColor, cursor: 'pointer' }}>
      {mode === 'none' ? <EyeCloseIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
      <span style={{ fontSize: 12, fontWeight: theme.typography.weight.bold, color: theme.barTextColor }}>{PINS_LABEL[mode]}</span>
      <ChevronDownIcon width={10} height={10} style={{ color: theme.barTextColor }} />
      <select
        aria-label="Pins shown"
        value={mode}
        onChange={(e) => sendUiCommand({ command: 'pins', mode: e.target.value as PinsMode })}
        style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
      >
        <option value="active">Active pins (hide resolved)</option>
        <option value="all">All pins</option>
        <option value="none">No pins</option>
      </select>
    </label>
  );
}
