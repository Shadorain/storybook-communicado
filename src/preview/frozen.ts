/**
 * Frozen views. A freeze clones the live canvas so hover/focus-driven UI can
 * be pinned; a recall re-mounts a thread's stored snapshot read-only with only
 * that pin shown. Both live in one body-level mount the layer owns; the live
 * DOM is never written, only veiled with `inert` so keyboard input cannot
 * reach it.
 */

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyRecallScroll } from '../shared/recall';
import { THREAD_RECALLED } from '../shared/events';
import type { DomSnapshot } from '../shared/types';
import { getSnapshot } from './api';
import { emit, inertOutside, liftInert } from './dom';
import { captureFrozenView, mountRecalledView, type FrozenMount } from './snapshot';

export type Frozen = { kind: 'freeze' } | { kind: 'recall'; threadId: string };

export interface FrozenDeps {
  liveRoot: () => HTMLElement;
  /** Why a recall must not start now (an open composer or card), or null. */
  blocker: () => string | null;
  disarm: () => void;
  showHint: (text: string) => void;
  clearHint: () => void;
  resolveAll: () => void;
  /** Recall landed: show and open this thread. */
  onRecalled: (threadId: string) => void;
  /** No usable snapshot: flash the live pin instead. */
  onFallback: (threadId: string) => void;
  freezeHint: string;
  recallHint: (threadId: string) => string;
}

export function useFrozenView(mountRef: React.MutableRefObject<FrozenMount | null>, deps: FrozenDeps) {
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  const veil = useRef<Element[]>([]);
  // Last-started recall wins; an overtaken one touches nothing after its await.
  const recallSeq = useRef(0);
  /** The recalled view restored its captured scroll; don't re-center the pin. */
  const scrollRestored = useRef(false);
  const d = useRef(deps);
  d.current = deps;

  const lift = useCallback(() => {
    liftInert(veil.current);
    veil.current = [];
  }, []);

  const drop = useCallback(() => {
    mountRef.current?.teardown();
    mountRef.current = null;
    lift();
  }, [lift]);

  const install = useCallback(
    (mount: FrozenMount, state: Frozen) => {
      mountRef.current = mount;
      lift();
      veil.current = inertOutside(mount.container);
      setFrozen(state);
    },
    [lift],
  );

  useEffect(() => drop, [drop]);

  const exit = useCallback(() => {
    drop();
    d.current.clearHint();
    if (frozenRef.current) setFrozen(null);
    d.current.resolveAll();
  }, [drop]);

  /** Toggle: freeze → thaw; recall → replaced by a fresh freeze. */
  const toggleFreeze = useCallback(() => {
    if (frozenRef.current?.kind === 'freeze') return exit();
    drop();
    d.current.disarm();
    install(captureFrozenView(d.current.liveRoot()), { kind: 'freeze' });
    d.current.showHint(d.current.freezeHint);
    d.current.resolveAll();
  }, [drop, exit, install]);

  const recall = useCallback(
    async (threadId: string): Promise<void> => {
      const early = d.current.blocker();
      if (early) return d.current.showHint(early);
      d.current.disarm();
      const seq = ++recallSeq.current;
      scrollRestored.current = false;
      drop();
      setFrozen(null);
      const snap: DomSnapshot | null = await getSnapshot(threadId).catch(() => null);
      if (seq !== recallSeq.current) return;
      emit(THREAD_RECALLED, threadId);
      // a surface opened or a pick armed while the snapshot loaded
      const late = d.current.blocker();
      if (late) return d.current.showHint(late);
      d.current.disarm();
      if (!snap?.html?.trim() || snap.clipped) {
        d.current.showHint('No recoverable snapshot for this thread — flashing the pin on the live view');
        d.current.onFallback(threadId);
        return;
      }
      // a freeze may have been installed during the await
      drop();
      const mount = mountRecalledView(snap, d.current.liveRoot());
      // the frozen shape nests a fixed-position container; that is what scrolls
      const scroller = mount.container.querySelector<HTMLElement>(':scope > [data-communicado-frozen]') ?? mount.container;
      scrollRestored.current = applyRecallScroll(snap, scroller, { x: window.scrollX, y: window.scrollY });
      install(mount, { kind: 'recall', threadId });
      d.current.showHint(d.current.recallHint(threadId));
      d.current.onRecalled(threadId);
      d.current.resolveAll();
    },
    [drop, install],
  );

  return { frozen, frozenRef, scrollRestored, toggleFreeze, recall, exit };
}
