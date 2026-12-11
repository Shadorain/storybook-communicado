import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addons, useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { PopoverProvider, ToggleButton } from 'storybook/internal/components';
import { useTheme } from 'storybook/theming';
import { BoxIcon, ChevronDownIcon, CommentAddIcon, CommentIcon, CommentsIcon, DocumentIcon, PinIcon, EmailIcon } from '@storybook/icons';
import { API_BASE, THEME_STATE, type PinsMode, type ThemeState } from '../shared/events';
import { DEFAULT_HOTKEYS, hotkeyLabel, hotkeyMatches, isTypingTarget, parseHotkey } from '../shared/hotkeys';
import { panelShownNow, toggleThreadsPanel, type PanelLayoutState } from '../shared/panelToggle';
import { DocsPopover, docsPopover, openDocsPopover } from './DocsPopover';
import { countsTitle } from './format';
import { usePreviewUi } from './hooks';
import { NameDialog, withAuthor } from './NameGate';
import { counts, panelRequest, pinsMode, useStore } from './state';
import { META, PANEL_ID, Segmented, fg, openNotesPanel, sendUiCommand, type ManagerTheme } from './ui';

const INBOX_PAGE = API_BASE.replace(/\/api$/, '');

/**
 * One toolbar button with the open-note count; its menu starts notes, shows
 * the list or inbox and picks which pins the canvas shows. Commands go to the
 * preview over UI_COMMAND; UI_STATE reports back what is armed.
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
  const pins = useStore(pinsMode);
  const anchor = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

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
  const key = (spec: string, fallback: string): string | undefined => (hotkeysOn ? hotkeyLabel(spec, fallback) : undefined);
  const panelShown = !docs && sb.selectedPanel === PANEL_ID && panelShownNow(api, (sb as { layout?: PanelLayoutState }).layout);
  // the preview only takes canvas commands once its layer reports this entry
  const canvasReady = ui?.storyId === entryId && !apiDown;

  const run = (fn: () => void): void => {
    setMenuOpen(false);
    fn();
  };
  const pick = (command: 'pin' | 'region'): void =>
    run(() =>
      withAuthor(() => {
        if (docs) docsPopover.set({ ...docsPopover.get(), open: false });
        sendUiCommand({ command });
      }),
    );
  const noteOnEntry = (): void =>
    run(() =>
      withAuthor(() => {
        if (docs) return openDocsPopover({ composing: true, threadId: null });
        panelRequest.set({ compose: true });
        openNotesPanel(api);
      }),
    );
  const showList = (): void =>
    run(() => {
      if (docs) return openDocsPopover({ composing: false });
      if (panelShown) toggleThreadsPanel(api, PANEL_ID);
      else openNotesPanel(api);
    });
  const openInbox = (): void =>
    run(() => {
      if (!docs) {
        panelRequest.set({ inbox: true });
        return openNotesPanel(api);
      }
      window.open(INBOX_PAGE, '_blank', 'noopener');
    });

  const label = `Notes: ${countsTitle(noteCount)}`;
  const armed = mode === 'pin' || mode === 'region';
  const listOpen = docs ? popover.open : panelShown;

  return (
    <div ref={anchor} style={{ display: 'inline-flex', alignItems: 'center' }}>
      <PopoverProvider
        ariaLabel="Notes menu"
        placement="bottom-start"
        padding={0}
        visible={menuOpen}
        onVisibleChange={setMenuOpen}
        popover={
          <div role="menu" aria-label="Notes" style={{ width: 268, padding: 4, fontFamily: theme.typography.fonts.base, fontSize: 12, color: fg(theme) }}>
            <MenuItem theme={theme} icon={<CommentAddIcon />} label="Leave a note" hint={key(hk.pin, DEFAULT_HOTKEYS.pin)} sub="Click an element to pin it" disabled={!canvasReady} onClick={() => pick('pin')} />
            <MenuItem theme={theme} icon={<BoxIcon />} label="Mark a region" hint={key(hk.region, DEFAULT_HOTKEYS.region)} sub="Drag a box over the canvas" disabled={!canvasReady} onClick={() => pick('region')} />
            {frozenViewEnabled && !docs && (
              <MenuItem
                theme={theme}
                icon={<span aria-hidden>❄</span>}
                label={ui?.frozen ? 'Thaw the frozen view' : 'Freeze the view'}
                hint={ui?.frozen ? 'Esc' : key(hk.freeze, DEFAULT_HOTKEYS.freeze)}
                sub="Keeps hover UI open while you comment"
                disabled={!canvasReady}
                onClick={() => run(() => sendUiCommand({ command: 'freeze' }))}
              />
            )}
            <MenuItem theme={theme} icon={<DocumentIcon />} label={docs ? 'Note on this page' : 'Note on this story'} sub="Not tied to one element" disabled={!entryId} onClick={noteOnEntry} />
            <Divider theme={theme} />
            <MenuItem
              theme={theme}
              icon={<CommentsIcon />}
              label={docs ? 'Notes on this page' : 'Notes on this story'}
              sub={countsTitle(noteCount)}
              hint={docs ? undefined : key(hk.drawer, DEFAULT_HOTKEYS.drawer)}
              pressed={listOpen}
              onClick={showList}
              trailing={<Counts theme={theme} todo={todo} check={check} />}
            />
            <MenuItem theme={theme} icon={<EmailIcon />} label="Open inbox" sub="Unresolved notes on every story" onClick={openInbox} />
            {!docs && (
              <>
                <Divider theme={theme} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 8px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: META, color: theme.textMutedColor }} title={hotkeysOn ? `Cycle with ${key(hk.layer, DEFAULT_HOTKEYS.layer)}` : undefined}>
                    <PinIcon width={12} height={12} /> Pins
                  </span>
                  <Segmented
                    theme={theme}
                    label="Pins shown"
                    value={pins}
                    onChange={(m: PinsMode) => sendUiCommand({ command: 'pins', mode: m })}
                    options={[
                      { value: 'active', label: 'Active', title: 'Hide resolved notes' },
                      { value: 'all', label: 'All' },
                      { value: 'none', label: 'None' },
                    ]}
                  />
                </div>
              </>
            )}
          </div>
        }
      >
        <ToggleButton
          variant="ghost"
          padding="small"
          ariaLabel={`${label}. Open the notes menu`}
          tooltip={apiDown ? 'Notes API down; new notes are kept in this browser until it is back' : undefined}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          pressed={armed || menuOpen}
          style={{ gap: 6 }}
        >
          <CommentIcon />
          <span>Comment</span>
          {todo > 0 && <Badge theme={theme} color={theme.color.warning}>{todo}</Badge>}
          {check > 0 && <Badge theme={theme} color={theme.color.secondary} title={`${check} to check`}>{check}</Badge>}
          <ChevronDownIcon width={10} height={10} />
        </ToggleButton>
      </PopoverProvider>
      {docs && entryId && <DocsPopover anchor={anchor} entryId={entryId} />}
      <NameDialog />
    </div>
  );
}

function Badge(props: { theme: ManagerTheme; color: string; title?: string; children: React.ReactNode }): React.ReactElement {
  return (
    <span
      title={props.title}
      style={{ minWidth: 16, height: 16, padding: '0 4px', boxSizing: 'border-box', borderRadius: 8, background: props.color, color: props.theme.color.lightest, fontSize: 10, lineHeight: '16px', fontWeight: props.theme.typography.weight.bold, textAlign: 'center' }}
    >
      {props.children}
    </span>
  );
}

function Counts(props: { theme: ManagerTheme; todo: number; check: number }): React.ReactElement {
  const { theme } = props;
  return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      <Badge theme={theme} color={props.todo ? theme.color.warning : theme.color.mediumdark} title={`${props.todo} open`}>
        {props.todo}
      </Badge>
      {props.check > 0 && (
        <Badge theme={theme} color={theme.color.secondary} title={`${props.check} to check`}>
          {props.check}
        </Badge>
      )}
    </span>
  );
}

function Divider(props: { theme: ManagerTheme }): React.ReactElement {
  return <div role="separator" style={{ height: 1, margin: '4px 0', background: props.theme.appBorderColor }} />;
}

function MenuItem(props: {
  theme: ManagerTheme;
  icon: React.ReactNode;
  label: string;
  sub?: string;
  hint?: string;
  pressed?: boolean;
  disabled?: boolean;
  trailing?: React.ReactNode;
  onClick: () => void;
}): React.ReactElement {
  const { theme } = props;
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={props.disabled}
      aria-pressed={props.pressed}
      onClick={props.onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '6px 8px',
        border: 'none',
        borderRadius: theme.appBorderRadius,
        background: hover && !props.disabled ? `${theme.color.secondary}1f` : 'transparent',
        color: fg(theme),
        font: 'inherit',
        textAlign: 'left',
        cursor: props.disabled ? 'default' : 'pointer',
        opacity: props.disabled ? 0.5 : 1,
      }}
    >
      <span aria-hidden style={{ display: 'inline-flex', width: 14, justifyContent: 'center', color: props.pressed ? theme.color.secondary : theme.textMutedColor }}>
        {props.icon}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontWeight: theme.typography.weight.bold }}>{props.label}</span>
        {props.sub && <span style={{ fontSize: META, color: theme.textMutedColor }}>{props.sub}</span>}
      </span>
      {props.trailing}
      {props.hint && <kbd style={{ fontSize: 10, fontFamily: theme.typography.fonts.mono, color: theme.textMutedColor }}>{props.hint}</kbd>}
    </button>
  );
}
