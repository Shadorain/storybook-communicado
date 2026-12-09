/**
 * Stacked-pin offsets: pins whose rendered positions fall in the same slot are
 * fanned out 10px each toward the viewport interior so every pin stays clickable.
 * Offsets apply after the render clamp; offsetting the unclamped anchor gets
 * re-eaten by the clamp for pins far past an edge.
 */

export interface CascadePin {
  /** Unclamped anchor. */
  x: number;
  y: number;
  /** Regions are not cascaded. */
  region?: boolean;
}

export interface CascadeSlot {
  /** Final render left/top in px. */
  x: number;
  y: number;
}

// Mirrors the pin CSS: left = clamp(x - 4, 2, vw - 26), top = clamp(y - 26, 2, vh - 26).
const PIN_OFFSET_X = 4;
const PIN_OFFSET_Y = 26;
const MIN_POS = 2;
const PIN_SIZE = 26;
const SLOT_BUCKET = 12;
const CASCADE_STEP = 10;

export function cascadeSlots(pins: CascadePin[], vw: number, vh: number): CascadeSlot[] {
  const maxX = Math.max(vw - PIN_SIZE, MIN_POS);
  const maxY = Math.max(vh - PIN_SIZE, MIN_POS);
  const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
  const slotCount = new Map<string, number>();
  return pins.map((p) => {
    let x = clamp(p.x - PIN_OFFSET_X, MIN_POS, maxX);
    let y = clamp(p.y - PIN_OFFSET_Y, MIN_POS, maxY);
    if (p.region) return { x, y };
    const key = `${Math.round(x / SLOT_BUCKET)}:${Math.round(y / SLOT_BUCKET)}`;
    const n = slotCount.get(key) ?? 0;
    slotCount.set(key, n + 1);
    if (n > 0) {
      // At the right/bottom edge the interior is left/up; elsewhere down-right.
      x = x >= maxX - 0.5 ? Math.max(x - n * CASCADE_STEP, MIN_POS) : Math.min(x + n * CASCADE_STEP, maxX);
      y = y >= maxY - 0.5 ? Math.max(y - n * CASCADE_STEP, MIN_POS) : Math.min(y + n * CASCADE_STEP, maxY);
    }
    return { x, y };
  });
}
