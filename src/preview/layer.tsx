/**
 * The review layer over a story canvas or docs page: pins, pick mode, the
 * composer and thread cards, frozen views, and the bridge to the manager.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FOCUS_THREAD,
  RECALL_THREAD,
  THREAD_FOCUSED,
  THREAD_SELECTED,
  TOGGLE_THREADS_PANEL,
  UI_COMMAND,
  UI_STATE,
  AUTHOR_SET,
  REQUEST_AUTHOR,
  type AuthorRequest,
  type AuthorSet,
  PINS_STATE,
  type PinsMode,
  type PinsState,
  type UiCommand,
  type UiState,
} from '../shared/events';
import { altMatches, DEFAULT_HOTKEYS, hotkeyLabel, hotkeyMatches, isTypingTarget, parseHotkey, type Hotkeys } from '../shared/hotkeys';
import type { ComponentRef, DomSnapshot, ThreadInput } from '../shared/types';
import { resolveAnchor } from './anchor';
import { fetchAuthors } from '../shared/api';
import { knownAuthors } from '../shared/mentions';
import { AuthorsContext } from './content';
import { ComposerCard, FirstRunHint, HelpCard, ThreadCard } from './cards';
import { currentContext } from './context';
import { channel, dismissFirstRunHint, embeddedStoryId, emit, currentTheme, firstRunHintSeen, getAuthor, onThemeChange, storedAuthor, savePinsMode, storedPinsMode, inertOutside, liftInert, reviewRoot, uid } from './dom';
import { correctSource, inspectComponent } from './fiber';
import { useFrozenView } from './frozen';
import { GreyedGate } from './hittest';
import { usePickMode, type Picked } from './pick';
import { computePinViews, hasPin, PinMarkers, type ResolvedPin } from './pins';
import { captureFrozenSnapshot, captureSnapshot, type FrozenMount } from './snapshot';
import { buildStoryRef } from './story-meta';
import { injectOverlayCss } from './styles';
import { useThreads } from './sync';

export interface CommunicadoLayerProps {
  /** Story or docs entry id the notes belong to. */
  storyId: string;
  title?: string;
  name?: string;
  /** parameters.communicado.hotkeys; false disables shortcuts. */
  hotkeys?: Partial<Hotkeys> | false;
  /** false disables frozen views for this story. */
  frozenView?: boolean;
  /** Anchoring to a docs page instead of the story canvas. */
  docs?: boolean;
}

const HINT_MS = 2600;
const FLASH_MS = 3400;
const API_DOWN = 'Notes API unreachable — is `storybook dev` running?';
const FINISH_COMPOSER = 'Submit or cancel the open comment first (Esc)';
const CLOSE_CARD = 'Close the open thread card first (Esc)';
const RECALL_READ_ONLY = 'This is the recalled past — Esc to return to the live view';

function flash(el: HTMLElement, center: boolean): void {
  if (center) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.setAttribute('data-communicado-flash', '1');
  window.setTimeout(() => el.removeAttribute('data-communicado-flash'), FLASH_MS);
}

async function componentOf(el: HTMLElement): Promise<ComponentRef | null> {
  const raw = inspectComponent(el);
  if (!raw?.source) return raw;
  const source = await correctSource(raw.source);
  return source === raw.source ? raw : { ...raw, source };
}

export function CommunicadoLayer({ storyId, title, name, hotkeys, frozenView = true, docs = false }: CommunicadoLayerProps): React.ReactElement | null {
  const data = useThreads(storyId);
  const { apiOk, threads: allThreads } = data;
  const threads = useMemo(() => allThreads.filter(hasPin), [allThreads]);
  const [people, setPeople] = useState<string[]>([]);
  // allThreads changes on load, on THREADS_CHANGED and after our own writes: exactly when the roster can grow
  useEffect(() => {
    let live = true;
    fetchAuthors().then((names) => live && setPeople(names), () => undefined);
    return () => {
      live = false;
    };
  }, [allThreads]);
  const authors = useMemo(() => knownAuthors(people, storedAuthor()), [people]);

  const [visible, setVisible] = useState(true);
  const [composer, setComposer] = useState<Picked | null>(null);
  const [composerMeta, setComposerMeta] = useState<ComponentRef | null>(null);
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pinsMode, setPinsModeState] = useState<PinsMode>(storedPinsMode);
  const setPinsMode = useCallback((m: PinsMode) => {
    savePinsMode(m);
    setPinsModeState(m);
  }, []);
  useEffect(() => emit(PINS_STATE, { mode: pinsMode } satisfies PinsState), [pinsMode]);
  const repinning = useRef<string | null>(null);
  const [repinNumber, setRepinNumber] = useState<number | null>(null);
  const [showFirstRun, setShowFirstRun] = useState(() => !firstRunHintSeen());
  const [anchors, setAnchors] = useState<Map<string, ResolvedPin>>(new Map());
  const [, setTick] = useState(0);
  const rerender = useCallback(() => setTick((n) => n + 1), []);

  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number | undefined>(undefined);
  const showHint = useCallback((text: string) => {
    setHint(text);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), HINT_MS);
  }, []);
  const clearHint = useCallback(() => {
    window.clearTimeout(hintTimer.current);
    setHint(null);
  }, []);
  useEffect(() => () => window.clearTimeout(hintTimer.current), []);

  // Mirrors for callbacks that must read the latest value after an await.
  const composerRef = useRef(composer);
  composerRef.current = composer;
  const activeThreadRef = useRef(activeThread);
  activeThreadRef.current = activeThread;
  /** Composer text, so the document-level Esc can guard a draft like the textarea does. */
  const draftBody = useRef('');
  const discardArmed = useRef(false);
  /** Stable client id per composer, so a retried create replays instead of duplicating. */
  const draftId = useRef<{ composer: Picked; id: string } | null>(null);

  const hk = useMemo<Hotkeys>(() => ({ ...DEFAULT_HOTKEYS, ...(hotkeys || {}) }), [hotkeys]);
  const keys = useMemo(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      help: parseHotkey(hk.help, DEFAULT_HOTKEYS.help),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze),
    }),
    [hk],
  );
  const pinKey = hotkeys === false ? null : hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin);

  /* ---- roots ---- */
  const mountRef = useRef<FrozenMount | null>(null);
  const liveRoot = useCallback(() => reviewRoot(docs), [docs]);
  /** While frozen, the story clone: it has the live root's exact box. */
  const activeRoot = useCallback(() => mountRef.current?.storyClone ?? liveRoot(), [liveRoot]);
  /** Caches whether the scope has pointer-events:none elements; reset on story mutations. */
  const gate = useMemo(() => new GreyedGate(), []);

  useEffect(injectOverlayCss, []);

  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => onThemeChange(() => setTheme(currentTheme())), []);

  /* ---- name gate: the manager asks for a name; the action resumes once it is set ---- */
  const authorWaits = useRef(new Map<string, (ok: boolean) => void>());
  useEffect(() => {
    const ch = channel();
    const onSet = (p: AuthorSet): void => {
      const id = p?.requestId;
      const done = id ? authorWaits.current.get(id) : undefined;
      if (!id || !done) return;
      authorWaits.current.delete(id);
      done(!!p.name);
    };
    ch.on(AUTHOR_SET, onSet);
    const waits = authorWaits.current;
    return () => {
      ch.removeListener(AUTHOR_SET, onSet);
      waits.forEach((done) => done(false));
      waits.clear();
    };
  }, []);
  /** Resolves true once a name is stored; false when the reviewer cancelled. */
  const ensureAuthor = useCallback((): Promise<boolean> => {
    if (storedAuthor()) return Promise.resolve(true);
    const requestId = uid('ask');
    return new Promise((resolve) => {
      authorWaits.current.set(requestId, resolve);
      emit(REQUEST_AUTHOR, { requestId } satisfies AuthorRequest);
    });
  }, []);
  const gated = <A extends unknown[], R>(fn: (...args: A) => Promise<R>, cancelled: R) =>
    async (...args: A): Promise<R> => ((await ensureAuthor()) ? fn(...args) : cancelled);

  /* ---- pick mode ---- */
  const pick = usePickMode({
    hitScope: () => mountRef.current?.container ?? liveRoot(),
    // body-portal clones (menus, tooltips) anchor to the frozen container
    captureRoot: (el) => {
      const m = mountRef.current;
      return m && !el.closest('[data-communicado-frozen-story]') && m.container.contains(el) ? m.container : activeRoot();
    },
    regionRoot: activeRoot,
    gate,
    onPick: (picked) => {
      const repinId = repinning.current;
      if (repinId) {
        repinning.current = null;
        if (picked.target.kind !== 'pin') return;
        void data.repin(repinId, picked.target).then((ok) => ok && openThread(repinId));
        return;
      }
      setComposer(picked);
      setShowFirstRun(false);
      dismissFirstRunHint();
    },
    onDeadClick: () => showHint(docs ? 'Click an element on the page to pin it' : 'Click an element inside the story to pin it'),
  });

  // Corrected component meta for the composer: raw at once, source-mapped line when it resolves.
  useEffect(() => {
    const el = composer?.target.kind === 'pin' ? composer.element : null;
    setComposerMeta(el ? inspectComponent(el) : null);
    if (!el) return;
    let alive = true;
    void componentOf(el).then((c) => alive && setComposerMeta(c));
    return () => {
      alive = false;
    };
  }, [composer]);

  useEffect(() => {
    if (composer) return;
    draftBody.current = '';
    discardArmed.current = false;
  }, [composer]);

  /* ---- anchors ---- */
  const resolveAll = useCallback(() => {
    const m = mountRef.current;
    const primary = m ? m.storyClone : liveRoot();
    const map = new Map<string, ResolvedPin>();
    for (const t of threads) {
      if (t.target.kind === 'region') continue;
      let r = resolveAnchor(t.target, primary);
      // portal pins captured in a frozen view anchor to its container
      if (r.status === 'unanchored' && m) r = resolveAnchor(t.target, m.container);
      map.set(t.id, { el: r.element, status: r.status });
    }
    setAnchors(map);
  }, [threads, liveRoot]);

  /* ---- frozen views ---- */
  const frozenView$ = useFrozenView(mountRef, {
    liveRoot,
    blocker: () => (composerRef.current ? FINISH_COMPOSER : activeThreadRef.current ? CLOSE_CARD : null),
    disarm: () => pick.modeRef.current !== 'idle' && pick.exit(),
    showHint,
    clearHint,
    resolveAll,
    onRecalled: (id) => {
      setVisible(true);
      setActiveThread(id);
    },
    onFallback: (id) => focusThread(id),
    freezeHint:
      pinKey === null ? '❄ frozen — the toolbar Pin button pins what you see · Esc to thaw' : `❄ frozen — ${pinKey} to pin what you see · Esc to thaw`,
    recallHint: (id) => `❄ recalling #${threads.find((t) => t.id === id)?.number ?? '?'} — read-only · Esc to return`,
  });
  const { frozen, frozenRef, scrollRestored } = frozenView$;

  // Stories render late (async effects, suspense, fonts): resolve again after settling.
  useEffect(() => {
    if (apiOk === false) return;
    resolveAll();
    const timers = [setTimeout(resolveAll, 350), setTimeout(resolveAll, 1200)];
    const raf = requestAnimationFrame(rerender);
    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
    };
  }, [apiOk, resolveAll, rerender]);

  // Story mutations re-resolve (debounced); scroll and resize re-measure.
  useEffect(() => {
    if (apiOk === false) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const obs = new MutationObserver((records) => {
      if (records.every((r) => (r.target as Element).closest?.('[data-communicado-overlay]'))) return;
      gate.invalidate();
      clearTimeout(timer);
      timer = setTimeout(resolveAll, 350);
    });
    obs.observe(liveRoot(), { childList: true, subtree: true, characterData: true, attributes: true });
    let raf = 0;
    const onReflow = (): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(rerender);
    };
    window.addEventListener('scroll', onReflow, { passive: true, capture: true });
    window.addEventListener('resize', onReflow);
    return () => {
      obs.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onReflow, { capture: true });
      window.removeEventListener('resize', onReflow);
    };
  }, [apiOk, resolveAll, liveRoot, gate, rerender]);

  useEffect(() => () => gate.invalidate(), [gate]);

  /* ---- actions ---- */
  const openThread = useCallback((id: string) => {
    setActiveThread(id);
    emit(THREAD_SELECTED, id);
  }, []);

  const focusThread = useCallback(
    (id: string) => {
      setActiveThread(id);
      const el = anchors.get(id)?.el;
      if (!el) return; // stay silent so the manager retries once anchors resolve
      flash(el, true);
      emit(THREAD_FOCUSED, id);
    },
    [anchors],
  );

  // Recall flash: anchors commit asynchronously, so flash once the pin resolves inside the view.
  useEffect(() => {
    if (frozen?.kind !== 'recall') return;
    const raf = requestAnimationFrame(() => {
      const el = anchors.get(frozen.threadId)?.el;
      if (el?.closest('[data-communicado-frozen]')) flash(el, !scrollRestored.current);
    });
    return () => cancelAnimationFrame(raf);
  }, [frozen, anchors, scrollRestored]);

  /** `repinId`: the click re-attaches that thread instead of opening the composer. */
  const armPick = useCallback(
    (m: 'pin' | 'region', repinId?: string) => {
      if (apiOk === false) return showHint(API_DOWN);
      if (frozenRef.current?.kind === 'recall') return showHint(RECALL_READ_ONLY);
      if (composer) return showHint(FINISH_COMPOSER);
      setActiveThread(null);
      repinning.current = repinId ?? null;
      if (!repinId) setRepinNumber(null);
      if (repinId) {
        const n = allThreads.find((t) => t.id === repinId)?.number;
        setRepinNumber(n ?? null);
        pick.enter('pin');
      } else if (pick.mode === m) pick.exit();
      else pick.enter(m);
    },
    [apiOk, composer, pick, showHint, frozenRef, allThreads],
  );

  const toggleFreeze = useCallback(() => {
    if (!frozenView) return showHint('Frozen views are disabled for this story (parameters.communicado.frozenView: false)');
    if (composer) return showHint(FINISH_COMPOSER);
    // the card's inert walk owns the veil while it is open
    if (activeThread) return showHint(CLOSE_CARD);
    if (apiOk === false) return showHint(API_DOWN);
    frozenView$.toggleFreeze();
  }, [frozenView, composer, activeThread, apiOk, showHint, frozenView$]);

  const cancelComposer = useCallback((): void => {
    if (draftBody.current.trim() && !discardArmed.current) {
      discardArmed.current = true;
      return showHint('Press Esc again to discard the draft');
    }
    setComposer(null);
  }, [showHint]);

  /** Canvas hotkeys arm through the name gate; the manager gates its own buttons. */
  const armGated = useCallback(
    (m: 'pin' | 'region') => {
      if (pick.mode === m) return armPick(m);
      void ensureAuthor().then((ok) => ok && armPick(m));
    },
    [pick.mode, armPick, ensureAuthor],
  );

  const escape = useCallback(() => {
    if (pick.mode !== 'idle') {
      repinning.current = null;
      pick.exit();
    } else if (composer) cancelComposer();
    else if (activeThread) setActiveThread(null);
    else if (frozen) frozenView$.exit();
    else if (helpOpen) setHelpOpen(false);
  }, [pick, composer, cancelComposer, activeThread, frozen, frozenView$, helpOpen]);

  /* ---- manager commands ---- */
  useEffect(() => {
    const ch = channel();
    const onCommand = (cmd: UiCommand | undefined): void => {
      switch (cmd?.command) {
        case 'pin':
        case 'region':
          return armPick(cmd.command);
        case 'layer':
          return setVisible((v) => !v);
        case 'help':
          return setHelpOpen((h) => !h);
        case 'freeze':
          return toggleFreeze();
        case 'repin':
          return armPick('pin', cmd.threadId);
        case 'pins':
          return setPinsMode(cmd.mode);
      }
    };
    const onRecall = (id: unknown): void => {
      if (typeof id === 'string' && id) void frozenView$.recall(id);
    };
    ch.on(FOCUS_THREAD, focusThread);
    ch.on(UI_COMMAND, onCommand);
    ch.on(RECALL_THREAD, onRecall);
    return () => {
      ch.removeListener(FOCUS_THREAD, focusThread);
      ch.removeListener(UI_COMMAND, onCommand);
      ch.removeListener(RECALL_THREAD, onRecall);
    };
  }, [focusThread, armPick, toggleFreeze, frozenView$]);

  /* ---- keyboard ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isTypingTarget(e.target)) {
        if (e.key === 'Escape') (e.target as HTMLElement).blur();
        return;
      }
      if (e.key === 'Escape') return escape();
      if (hotkeys === false) return;
      if (hotkeyMatches(e, keys.help)) setHelpOpen((h) => !h);
      else if (altMatches(e, keys.pin)) armGated('pin');
      else if (altMatches(e, keys.region)) armGated('region');
      else if (altMatches(e, keys.layer)) setVisible((v) => !v);
      else if (altMatches(e, keys.drawer)) !e.repeat && emit(TOGGLE_THREADS_PANEL);
      else if (altMatches(e, keys.freeze)) toggleFreeze();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [escape, hotkeys, keys, armPick, toggleFreeze]);

  /* ---- state → manager ---- */
  // Before the first resolve pass every thread would read as unanchored.
  const anchorsResolved = anchors.size > 0 || threads.length === 0;
  const unanchoredIds = useMemo(
    () => (anchorsResolved ? threads.filter((t) => t.target.kind !== 'region' && (anchors.get(t.id)?.status ?? 'unanchored') === 'unanchored').map((t) => t.id) : []),
    [anchorsResolved, threads, anchors],
  );
  useEffect(() => {
    const state: UiState = {
      storyId,
      apiOk,
      visible,
      mode: pick.mode,
      unanchoredIds,
      frozen: !!frozen,
      hotkeys: hotkeys === false ? null : hk,
      frozenViewEnabled: frozenView,
    };
    emit(UI_STATE, state);
  }, [storyId, apiOk, visible, pick.mode, unanchoredIds, frozen, hk, hotkeys, frozenView]);

  /* ---- modal surfaces ---- */
  // An open composer or card makes the story inert: story focus traps would
  // otherwise steal the textarea's focus and outside-click handlers fire mid-note.
  const inerted = useRef<Element[]>([]);
  useEffect(() => {
    const open = !!composer || !!activeThread;
    if (open && inerted.current.length === 0) {
      inerted.current = inertOutside(mountRef.current?.container ?? null);
      // a trap may have taken focus before the veil landed; inputs first, then buttons
      requestAnimationFrame(() => {
        const target =
          document.querySelector<HTMLElement>('.communicado-root .communicado-textarea, .communicado-root .communicado-input') ??
          document.querySelector<HTMLElement>('.communicado-root button');
        target?.focus();
      });
    } else if (!open) {
      liftInert(inerted.current);
      inerted.current = [];
    }
  }, [composer, activeThread]);
  useEffect(() => () => liftInert(inerted.current), []);

  /* ---- create ---- */
  const submitThread = useCallback(
    async (body: string, attachments: string[]) => {
      if (!composer || !(await ensureAuthor())) return;
      const m = mountRef.current;
      const frozenPin = !!m && frozenRef.current?.kind === 'freeze';
      const el = composer.target.kind === 'pin' ? composer.element : null;
      let input: ThreadInput | null = null;
      try {
        const snap: DomSnapshot = frozenPin ? captureFrozenSnapshot(m, el) : captureSnapshot(liveRoot(), el);
        // clones carry no React fiber
        const component = !frozenPin && el ? await componentOf(el) : null;
        const story = await buildStoryRef(storyId, { title, name });
        if (draftId.current?.composer !== composer) draftId.current = { composer, id: uid('th') };
        const embedded = docs && el ? embeddedStoryId(el) : undefined;
        input = {
          id: draftId.current.id,
          storyId,
          story,
          component,
          target: composer.target,
          comments: [{ id: uid('c'), author: getAuthor(), body, createdAt: new Date().toISOString(), ...(attachments.length ? { attachments } : {}) }],
          pinned: true,
          context: { ...currentContext(), ...(embedded ? { embeddedStoryId: embedded } : {}) },
          ...(frozenPin ? { transient: true } : {}),
        };
        const created = await data.create(input, snap);
        setComposer(null);
        if (created) emit(THREAD_SELECTED, created.id);
        else showHint('Offline — note saved as Unsent; it sends when the server is back');
      } catch (e) {
        data.setError(e instanceof Error ? e.message : String(e));
      }
    },
    [composer, storyId, title, name, docs, liveRoot, data, showHint, frozenRef, ensureAuthor],
  );

  /* ---- render ---- */
  const hintEl = hint && (
    <div className="communicado-capture-hint" role="status">
      {hint}
    </div>
  );
  // No canvas footprint without a store; the toolbar and panel explain why.
  if (apiOk === false) return hintEl ? <div className="communicado-root">{hintEl}</div> : null;

  const shownThreads = pinsMode === 'all' ? threads : pinsMode === 'none' ? [] : threads.filter((t) => t.status !== 'resolved' || t.id === activeThread);
  const views = computePinViews(shownThreads, anchors, activeRoot(), {
    soloId: frozen?.kind === 'recall' ? frozen.threadId : null,
    onlyInView: docs,
  });
  const activeT = threads.find((t) => t.id === activeThread) ?? null;
  const activeView = activeT && views.find((v) => v.thread.id === activeT.id);
  const { hoverBox, dragRect } = pick;

  return (
    <AuthorsContext.Provider value={authors}>
    <div data-communicado-overlay="1" className={`communicado-root${theme === 'dark' ? ' is-dark' : ''}`}>
      {visible && <PinMarkers views={views} activeId={activeThread} onOpen={openThread} />}
      {hintEl}
      {pick.mode !== 'idle' && (
        <div className="communicado-pick-bar" role="status">
          <span>
            {repinning.current
              ? `Click the element to re-attach #${repinNumber ?? '?'}`
              : pick.mode === 'region'
                ? 'Drag a box around the area for your note'
                : 'Click an element to pin your note'}{' '}
            · Esc to cancel
          </span>
          <button className="communicado-btn is-small" onClick={escape}>
            Cancel
          </button>
        </div>
      )}
      {hoverBox && <div className="communicado-hover-box" style={{ left: hoverBox.x, top: hoverBox.y, width: hoverBox.w, height: hoverBox.h }} />}
      {dragRect && <div className="communicado-drag-rect" style={{ left: dragRect.x, top: dragRect.y, width: dragRect.w, height: dragRect.h }} />}
      {data.error && !composer && (
        <div className="communicado-toast is-error" role="alert">
          {data.error}
          <button className="communicado-btn is-small" onClick={() => data.setError(null)}>
            ✕
          </button>
        </div>
      )}
      {composer && (
        <ComposerCard
          x={composer.x}
          y={composer.y}
          busy={data.busy}
          error={data.error}
          component={composerMeta}
          context={composer.target.context}
          frozenView={frozen?.kind === 'freeze'}
          onSubmit={submitThread}
          onCancel={() => setComposer(null)}
          onDraftChange={(b) => {
            draftBody.current = b;
            if (b.trim()) discardArmed.current = false;
          }}
        />
      )}
      {activeT && !composer && (
        <ThreadCard
          thread={activeT}
          near={activeView?.at ?? null}
          busy={data.busy}
          error={data.error}
          onReply={gated(data.reply, false)}
          onReject={gated(data.reject, false)}
          onEdit={gated(data.editBody, false)}
          onRepin={(t) => void ensureAuthor().then((ok) => ok && armPick('pin', t.id))}
          unanchored={activeView?.status === 'unanchored'}
          onSetStatus={gated(data.setStatus, undefined)}
          onClose={() => setActiveThread(null)}
        />
      )}
      {helpOpen && <HelpCard hotkeys={hk} frozenView={frozenView} onClose={() => setHelpOpen(false)} />}
      {showFirstRun && apiOk && !composer && pick.mode === 'idle' && (
        <FirstRunHint
          pinKey={pinKey}
          onDismiss={() => {
            setShowFirstRun(false);
            dismissFirstRunHint();
          }}
        />
      )}
    </div>
    </AuthorsContext.Provider>
  );
}
