/**
 * Pick mode: arming pin/region capture and turning a click or drag on the
 * canvas into a composer target.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { BBox, ThreadTarget } from '../shared/types';
import { captureAnchor } from './anchor';
import { hitTest, inOverlay, isPinnableTarget, type GreyedGate } from './hittest';

type PickMode = 'idle' | 'pin' | 'region';

export interface Picked {
  x: number;
  y: number;
  target: ThreadTarget;
  element: HTMLElement | null;
}

const CURSOR_CLASS = 'communicado-cursor';

export function usePickMode(opts: {
  /** Where hits may land (frozen container or the live root). */
  hitScope: () => HTMLElement;
  /** The root an element's anchor is captured relative to. */
  captureRoot: (el: HTMLElement) => HTMLElement;
  /** The root region fragments are measured from. */
  regionRoot: () => HTMLElement;
  gate: GreyedGate;
  onPick: (picked: Picked) => void;
  onDeadClick: () => void;
}) {
  const [mode, setMode] = useState<PickMode>('idle');
  const [hoverBox, setHoverBox] = useState<BBox | null>(null);
  const [dragRect, setDragRect] = useState<BBox | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  // Chrome fires no click on :disabled controls, so those are picked on
  // pointerup; this records it so a click that does arrive is not acted twice.
  const lastAct = useRef<{ x: number; y: number; t: number } | null>(null);
  const pointerDown = useRef<{ x: number; y: number; t: number; pointerId: number } | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const enter = useCallback((m: PickMode) => {
    setMode(m);
    document.documentElement.classList.toggle(CURSOR_CLASS, m !== 'idle');
  }, []);

  const exit = useCallback(() => {
    setMode('idle');
    setHoverBox(null);
    setDragRect(null);
    dragStart.current = null;
    document.documentElement.classList.remove(CURSOR_CLASS);
  }, []);

  // The layer remounts per story while body persists; never leave the cursor behind.
  useEffect(() => () => document.documentElement.classList.remove(CURSOR_CLASS), []);

  useEffect(() => {
    if (mode === 'idle') return undefined;
    const o = (): typeof opts => optsRef.current;
    let lastRaw: Element | null = null;
    let lastFullAt = 0;

    const pick = (x: number, y: number, hit?: HTMLElement): void => {
      const scope = o().hitScope();
      const target = hit ?? hitTest(x, y, scope, o().gate);
      if (!target) return;
      if (!isPinnableTarget(target, scope)) {
        o().onDeadClick();
        return;
      }
      const anchor = captureAnchor(target, o().captureRoot(target));
      o().onPick({ x, y, target: { kind: 'pin', ...anchor }, element: target });
      exit();
    };

    const startDrag = (e: MouseEvent): void => {
      if (mode !== 'region' || e.button !== 0 || (e.target instanceof Element && inOverlay(e.target))) return;
      e.preventDefault();
      dragStart.current ??= { x: e.clientX, y: e.clientY };
    };

    const finishDrag = (x: number, y: number): void => {
      const s = dragStart.current;
      if (!s) return;
      dragStart.current = null;
      setDragRect(null);
      const rect = { x: Math.min(s.x, x), y: Math.min(s.y, y), w: Math.abs(x - s.x), h: Math.abs(y - s.y) };
      if (rect.w < 8 || rect.h < 8) return;
      const rootRect = o().regionRoot().getBoundingClientRect();
      const fragment = {
        x: Math.round(rect.x - rootRect.left),
        y: Math.round(rect.y - rootRect.top),
        w: Math.round(rect.w),
        h: Math.round(rect.h),
      };
      o().onPick({
        x: rect.x + rect.w / 2,
        y: rect.y + 8,
        target: { kind: 'region', selector: { fragment }, context: { tag: 'region' }, bbox: fragment, captureViewportWidth: Math.round(rootRect.width) },
        element: null,
      });
      exit();
    };

    const onClick = (e: MouseEvent): void => {
      // our own chrome (the pick bar's Cancel) must stay clickable
      if (mode !== 'pin' || (e.target instanceof Element && inOverlay(e.target))) return;
      e.preventDefault();
      e.stopPropagation();
      const la = lastAct.current;
      if (la && Math.abs(e.clientX - la.x) < 8 && Math.abs(e.clientY - la.y) < 8 && Date.now() - la.t < 50) return;
      pick(e.clientX, e.clientY);
    };

    // Region drags start on pointerdown: mousedown never fires on :disabled targets.
    const onPointerDown = (e: PointerEvent): void => {
      pointerDown.current = { x: e.clientX, y: e.clientY, t: Date.now(), pointerId: e.pointerId };
      startDrag(e);
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (mode === 'region') {
        if (dragStart.current && e.button === 0) finishDrag(e.clientX, e.clientY);
        return;
      }
      const d = pointerDown.current;
      pointerDown.current = null;
      if (!d || e.pointerId !== d.pointerId || e.button !== 0) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || Date.now() - d.t > 1000) return;
      const el = hitTest(e.clientX, e.clientY, o().hitScope(), o().gate);
      if (!el?.matches(':disabled')) return;
      lastAct.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      pick(e.clientX, e.clientY, el);
    };

    const onPointerCancel = (): void => {
      pointerDown.current = null;
      if (dragStart.current) {
        dragStart.current = null;
        setDragRect(null);
      }
    };

    const onMove = (e: MouseEvent): void => {
      if (mode === 'pin') {
        // a full hit test per mousemove is costly; within one element the box cannot change
        const raw = document.elementFromPoint(e.clientX, e.clientY);
        if (raw === lastRaw && performance.now() - lastFullAt < 120) return;
        lastRaw = raw;
        lastFullAt = performance.now();
        const r = hitTest(e.clientX, e.clientY, o().hitScope(), o().gate)?.getBoundingClientRect();
        setHoverBox(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
      } else if (dragStart.current) {
        const s = dragStart.current;
        setDragRect({ x: Math.min(s.x, e.clientX), y: Math.min(s.y, e.clientY), w: Math.abs(e.clientX - s.x), h: Math.abs(e.clientY - s.y) });
      }
    };

    const onMouseUp = (e: MouseEvent): void => {
      if (mode === 'region' && dragStart.current) finishDrag(e.clientX, e.clientY);
    };

    const capture = { capture: true };
    document.addEventListener('click', onClick, capture);
    document.addEventListener('pointerdown', onPointerDown, capture);
    document.addEventListener('pointerup', onPointerUp, capture);
    document.addEventListener('pointercancel', onPointerCancel, capture);
    document.addEventListener('mousedown', startDrag, capture);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('click', onClick, capture);
      document.removeEventListener('pointerdown', onPointerDown, capture);
      document.removeEventListener('pointerup', onPointerUp, capture);
      document.removeEventListener('pointercancel', onPointerCancel, capture);
      document.removeEventListener('mousedown', startDrag, capture);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, [mode, exit]);

  return { mode, modeRef, enter, exit, hoverBox, dragRect };
}
