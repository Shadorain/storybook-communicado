/**
 * Restore a recalled view's scroll position. A 'frozen' snapshot stores the
 * container's own scroll, applied as is. A story-root snapshot stores the
 * window scroll at capture, while the holder sits at the live root's current
 * rect, so it is offset by the live window scroll. Returns false and leaves the
 * container alone when the snapshot has no usable scroll.
 */
export function applyRecallScroll(
  snap: { surface?: 'story' | 'frozen'; scroll?: { x: number; y: number } } | null | undefined,
  container: { scrollLeft: number; scrollTop: number },
  liveScroll: { x: number; y: number },
): boolean {
  const s = snap?.scroll;
  if (!s) return false;
  const x = Number(s.x);
  const y = Number(s.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const frozen = snap?.surface === 'frozen';
  container.scrollLeft = Math.max(0, Math.round(frozen ? x : x - liveScroll.x));
  container.scrollTop = Math.max(0, Math.round(frozen ? y : y - liveScroll.y));
  return true;
}
