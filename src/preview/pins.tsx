/** Pin and region markers on the canvas, with a hover preview of the note. */

import React, { useState } from 'react';
import { cascadeSlots } from '../shared/cascade';
import type { Thread, ThreadTarget } from '../shared/types';
import type { AnchorResolution } from './anchor';
import { accentFor, clamp } from './dom';

/** A thread drawn on the canvas; whole-story notes have no pin. */
export type PinThread = Thread & { target: ThreadTarget };
export const hasPin = (t: Thread): t is PinThread => t.pinned !== false && !!t.target;

export interface ResolvedPin {
  el: HTMLElement | null;
  status: AnchorResolution['status'];
}

export interface PinView {
  thread: PinThread;
  /** The anchored box in viewport coordinates. */
  box: { x: number; y: number; w: number; h: number };
  /** Final marker position: clamped to the viewport and fanned out from overlaps. */
  at: { x: number; y: number };
  status: ResolvedPin['status'];
}

/**
 * Viewport positions for every pin. Unanchored pins fall back to their stored
 * root-relative fragment. With `onlyInView`, pins whose box is scrolled out of
 * the viewport are skipped instead of clamped to an edge (long docs pages).
 */
export function computePinViews(
  threads: PinThread[],
  anchors: Map<string, ResolvedPin>,
  root: HTMLElement,
  opts: { soloId: string | null; onlyInView: boolean },
): PinView[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rootRect = root.getBoundingClientRect();
  const out: PinView[] = [];
  for (const t of threads) {
    if (opts.soloId && t.id !== opts.soloId) continue;
    const pin = t.target.kind === 'region' ? null : anchors.get(t.id);
    let box: PinView['box'];
    if (pin?.el) {
      const r = pin.el.getBoundingClientRect();
      box = { x: r.left, y: r.top, w: r.width, h: r.height };
    } else {
      const f = t.target.selector.fragment ?? t.target.bbox;
      box = { x: rootRect.left + f.x, y: rootRect.top + f.y, w: f.w, h: f.h };
    }
    if (opts.onlyInView && (box.y + box.h < 0 || box.y > vh || box.x + box.w < 0 || box.x > vw)) continue;
    const status = t.target.kind === 'region' ? 'resolved' : (pin?.status ?? 'unanchored');
    out.push({ thread: t, box, at: { x: 0, y: 0 }, status });
  }
  const slots = cascadeSlots(
    out.map((v) => ({ x: v.box.x, y: v.box.y, region: v.thread.target.kind === 'region' })),
    vw,
    vh,
  );
  out.forEach((v, i) => (v.at = slots[i] ?? { x: 2, y: 2 }));
  return out;
}

function statusClasses(t: Thread, extra: Array<string | false>): string {
  return [t.status !== 'open' && `is-${t.status}`, ...extra].filter(Boolean).join(' ');
}

function openOnKey(e: React.KeyboardEvent, open: () => void): void {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    open();
  }
}

function Preview({ view }: { view: PinView }): React.ReactElement {
  const t = view.thread;
  const first = t.comments[0];
  const replies = t.comments.length - 1;
  const left = clamp(view.at.x + 28, 8, window.innerWidth - 268);
  const top = clamp(view.at.y - 4, 8, window.innerHeight - 120);
  return (
    <div className="communicado-pin-preview" style={{ left, top }} role="tooltip">
      <div className="communicado-pin-preview-head">
        <b style={{ color: accentFor(first?.author) }}>{first?.author ?? 'reviewer'}</b>
        <span>#{t.number}</span>
        {t.status !== 'open' && <span className={`communicado-chip is-meta is-${t.status}`}>{t.status}</span>}
      </div>
      <p>{first?.body ?? ''}</p>
      {replies > 0 && <div className="communicado-pin-preview-foot">{replies === 1 ? '1 reply' : `${replies} replies`} · click to open</div>}
    </div>
  );
}

export function PinMarkers(props: { views: PinView[]; activeId: string | null; onOpen: (id: string) => void }): React.ReactElement {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const hovered = hoverId && hoverId !== props.activeId ? props.views.find((v) => v.thread.id === hoverId) : undefined;
  return (
    <>
      {props.views.map((view) => {
        const { thread: t, box, at, status } = view;
        const open = (): void => props.onOpen(t.id);
        const common = {
          onClick: open,
          onKeyDown: (e: React.KeyboardEvent) => openOnKey(e, open),
          onMouseEnter: () => setHoverId(t.id),
          onMouseLeave: () => setHoverId((id) => (id === t.id ? null : id)),
          onFocus: () => setHoverId(t.id),
          onBlur: () => setHoverId((id) => (id === t.id ? null : id)),
          tabIndex: 0,
          role: 'button',
        } as const;
        const accent = { '--communicado-pin-accent': accentFor(t.comments[0]?.author) } as React.CSSProperties;
        if (t.target.kind === 'region') {
          return (
            <div
              key={t.id}
              {...common}
              className={`communicado-region ${statusClasses(t, [t.id === props.activeId && 'is-active'])}`}
              style={{
                ...accent,
                left: clamp(box.x, 0, window.innerWidth - box.w),
                top: clamp(box.y, 0, window.innerHeight - box.h),
                width: box.w,
                height: box.h,
              }}
              aria-label={`Open region note #${t.number} (${t.status})`}
            >
              <span className="communicado-region-tag">#{t.number}</span>
            </div>
          );
        }
        return (
          <div
            key={t.id}
            {...common}
            className={`communicado-pin ${statusClasses(t, [status === 'unanchored' && 'is-unanchored', t.id === props.activeId && 'is-active'])}`}
            style={{ ...accent, left: at.x, top: at.y }}
            aria-label={`Open note #${t.number} (${t.status})${status === 'unanchored' ? ', element not found' : ''}`}
          >
            {t.number}
          </div>
        );
      })}
      {hovered && <Preview view={hovered} />}
    </>
  );
}
