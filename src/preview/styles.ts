/** Overlay CSS, injected at runtime and scoped under .communicado-root so it never depends on the host's styles. */

const OVERLAY_CSS = `
.communicado-root {
  --c-accent: #029cfd;
  --c-accent-fg: #fff;
  --c-bg: #fff;
  --c-bg-subtle: #f6f9fc;
  --c-fg: #2e3438;
  --c-muted: #5c6870;
  --c-border: rgba(38, 85, 115, .15);
  --c-shadow: 0 1px 2px rgba(0, 0, 0, .06), 0 8px 24px rgba(0, 0, 0, .12);
  --c-open: #e69d00;
  --c-fixed: #029cfd;
  --c-rejected: #e0433b;
  --c-resolved: #7a8a96;
  --c-ok: #448028;
  --c-danger: #d43900;
  --c-focus: 0 0 0 2px var(--c-bg), 0 0 0 4px var(--c-accent);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  font-family: "Nunito Sans", -apple-system, ".SFNSText-Regular", "San Francisco", BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: var(--c-fg);
  -webkit-font-smoothing: antialiased;
}
.communicado-root.is-dark {
  --c-bg: #222425;
  --c-bg-subtle: #2b2d2e;
  --c-fg: #c9cdcf;
  --c-muted: #a3aab0;
  --c-border: rgba(255, 255, 255, .12);
  --c-shadow: 0 1px 2px rgba(0, 0, 0, .3), 0 8px 24px rgba(0, 0, 0, .45);
  --c-resolved: #8a969e;
  --c-ok: #6dba48;
  --c-danger: #ff6a4d;
}
.communicado-root * { box-sizing: border-box; }
.communicado-root button, .communicado-root textarea, .communicado-root input { font: inherit; color: inherit; }
.communicado-root :focus-visible { outline: none; box-shadow: var(--c-focus); }

/* z-stack: 10 passive overlays (pointer-events none so they never hide or
 * swallow a pin), 20 pins and regions, 25 hover preview, 30 invoked cards. */

/* ---------- pins ---------- */
.communicado-pin {
  --pin-bg: var(--communicado-pin-accent, var(--c-accent));
  position: fixed;
  z-index: 20;
  pointer-events: auto;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border-radius: 12px 12px 12px 4px;
  background: var(--pin-bg);
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  line-height: 20px;
  text-align: center;
  cursor: pointer;
  border: 2px solid #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .3);
  user-select: none;
  transition: transform .12s ease;
}
.communicado-pin::before {
  content: '';
  position: absolute;
  right: -5px;
  top: -5px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: var(--pin-status, transparent);
  display: var(--pin-status-display, none);
}
.communicado-pin.is-fixed { --pin-status: var(--c-fixed); --pin-status-display: block; }
.communicado-pin.is-rejected { --pin-status: var(--c-rejected); --pin-status-display: block; }
.communicado-pin.is-resolved { --pin-bg: var(--c-resolved); opacity: .8; }
.communicado-pin.is-unanchored { background: var(--c-bg); color: var(--c-muted); border: 2px dashed var(--c-resolved); }
.communicado-pin:hover { transform: scale(1.1); }
.communicado-pin.is-active { box-shadow: 0 0 0 2px var(--c-bg), 0 0 0 4px var(--pin-bg); }
.communicado-pin:not(.is-resolved):not(.is-unanchored)::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  animation: communicado-pin-pulse 2.4s ease-out 3;
  pointer-events: none;
}
@keyframes communicado-pin-pulse {
  0% { box-shadow: 0 0 0 0 var(--pin-bg); opacity: .5; }
  100% { box-shadow: 0 0 0 10px var(--pin-bg); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .communicado-pin::after { animation: none !important; }
  .communicado-pin { transition: none; }
}

/* ---------- surfaces ---------- */
.communicado-card, .communicado-pin-preview, .communicado-first-run {
  background: var(--c-bg);
  color: var(--c-fg);
  border: 1px solid var(--c-border);
  border-radius: 8px;
  box-shadow: var(--c-shadow);
}
.communicado-card {
  position: fixed;
  z-index: 30;
  pointer-events: auto;
  width: 344px;
  max-height: 60vh;
  overflow: auto;
  overflow-anchor: none;
}
.communicado-pin-preview {
  position: fixed;
  z-index: 25;
  width: 272px;
  pointer-events: none;
  padding: 8px 12px;
}
.communicado-pin-preview .communicado-md { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.communicado-pin-preview-foot { margin-top: 4px; font-size: 12px; color: var(--c-muted); }

.communicado-byline { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--c-muted); }
.communicado-byline b { color: var(--c-fg); font-weight: 700; }
.communicado-byline .communicado-grow { flex: 1; }
.communicado-avatar {
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: #fff;
  font-size: 10px;
  font-weight: 800;
  line-height: 20px;
  text-align: center;
}
.communicado-status { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--c-muted); }
.communicado-status::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--dot, var(--c-open)); }
.communicado-status.is-fixed { --dot: var(--c-fixed); }
.communicado-status.is-rejected { --dot: var(--c-rejected); }
.communicado-status.is-resolved { --dot: var(--c-resolved); }

.communicado-first-run {
  position: fixed;
  z-index: 10;
  right: 16px;
  bottom: 16px;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 4px 4px 12px;
  font-size: 13px;
}

/* ---------- regions ---------- */
.communicado-region {
  position: fixed;
  z-index: 20;
  pointer-events: auto;
  border: 2px dashed var(--communicado-pin-accent, var(--c-accent));
  border-radius: 4px;
  cursor: pointer;
}
.communicado-region.is-resolved { border-color: var(--c-resolved); }
.communicado-region.is-active { border-style: solid; }
.communicado-region .communicado-region-tag {
  position: absolute;
  top: -22px;
  left: -2px;
  background: var(--communicado-pin-accent, var(--c-accent));
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  line-height: 18px;
  padding: 0 8px;
  border-radius: 9px;
}
.communicado-region.is-resolved .communicado-region-tag { background: var(--c-resolved); }

/* ---------- pick mode ---------- */
.communicado-capture-hint {
  position: fixed;
  z-index: 10;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  background: #2e3438;
  color: #fff;
  padding: 4px 16px;
  border-radius: 16px;
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
  box-shadow: var(--c-shadow);
}
.communicado-hover-box, .communicado-drag-rect {
  position: fixed;
  z-index: 10;
  border: 2px solid var(--c-accent);
  background: rgba(2, 156, 253, .08);
  border-radius: 4px;
  pointer-events: none;
}
html.communicado-cursor, html.communicado-cursor * { cursor: crosshair !important; }
.communicado-pick-bar {
  position: fixed;
  z-index: 30;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 4px 4px 16px;
  border-radius: 20px;
  background: var(--c-bg);
  color: var(--c-fg);
  border: 1px solid var(--c-border);
  box-shadow: var(--c-shadow), 0 0 0 2px var(--c-accent);
  font-size: 13px;
  font-weight: 700;
  pointer-events: auto;
  white-space: nowrap;
}
.communicado-pick-bar, .communicado-pick-bar * { cursor: default !important; }
.communicado-pick-bar button { cursor: pointer !important; }

/* ---------- card parts ---------- */
.communicado-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--c-border);
  font-weight: 700;
}
.communicado-grow { flex: 1; min-width: 0; }
.communicado-chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 0 8px;
  border-radius: 10px;
  background: var(--c-bg-subtle);
  border: 1px solid var(--c-border);
  color: var(--c-muted);
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.communicado-meta-rows { padding: 8px 12px; border-bottom: 1px solid var(--c-border); }
.communicado-meta-rows div, .communicado-element-summary {
  font-family: ui-monospace, Menlo, Monaco, "Courier New", monospace;
  font-size: 11px;
  line-height: 16px;
  color: var(--c-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.communicado-meta-rows b { color: var(--c-fg); font-weight: 600; }

.communicado-comment { padding: 8px 12px; border-bottom: 1px solid var(--c-border); }
.communicado-comment:hover .communicado-comment-actions, .communicado-comment:focus-within .communicado-comment-actions { opacity: 1; }
.communicado-comment-actions { opacity: 0; transition: opacity .1s; }
.communicado-comment .communicado-md { margin-top: 4px; }

.communicado-md { overflow-wrap: anywhere; }
.communicado-md > * { margin: 0 0 4px; }
.communicado-md > *:last-child { margin-bottom: 0; }
.communicado-md ul { padding-left: 20px; list-style: disc; }
.communicado-md ol { padding-left: 20px; list-style: decimal; }
.communicado-md code { font-family: ui-monospace, Menlo, monospace; font-size: 12px; background: var(--c-bg-subtle); border: 1px solid var(--c-border); border-radius: 4px; padding: 0 4px; }
.communicado-md pre { font-family: ui-monospace, Menlo, monospace; font-size: 12px; background: var(--c-bg-subtle); border: 1px solid var(--c-border); border-radius: 4px; padding: 8px; overflow: auto; white-space: pre; }
.communicado-md pre code { border: none; padding: 0; background: none; }
.communicado-md a { color: var(--c-accent); }
.communicado-mention { display: inline-block; padding: 0 6px; border-radius: 10px; background: color-mix(in srgb, var(--c-accent) 16%, transparent); color: var(--c-accent); font-weight: 700; line-height: 18px; }
.communicado-mention-wrap { position: relative; width: 100%; }
.communicado-mention-list { margin: 4px 0 0; padding: 4px; list-style: none; background: var(--c-bg); border: 1px solid var(--c-border); border-radius: 8px; box-shadow: var(--c-shadow); max-height: 192px; overflow: auto; }
.communicado-mention-list li { display: flex; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 4px; cursor: pointer; }
.communicado-mention-list li.is-active, .communicado-mention-list li:hover { background: var(--c-bg-subtle); }

.communicado-attachments { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.communicado-attachments a, .communicado-attachments .communicado-thumb { position: relative; display: block; }
.communicado-attachments img { display: block; max-width: 136px; max-height: 96px; border-radius: 4px; border: 1px solid var(--c-border); object-fit: cover; }
.communicado-thumb.is-uploading { display: flex; align-items: center; justify-content: center; width: 96px; height: 64px; border: 1px dashed var(--c-border); border-radius: 4px; font-size: 11px; color: var(--c-muted); }
.communicado-card.is-dropping { box-shadow: var(--c-shadow), 0 0 0 2px var(--c-accent); }
.communicado-thumb button { position: absolute; top: -8px; right: -8px; width: 20px; height: 20px; padding: 0; border-radius: 50%; }

.communicado-reply-row {
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--c-border);
  position: sticky;
  bottom: 0;
  background: var(--c-bg);
}
.communicado-input, .communicado-textarea {
  width: 100%;
  border: 1px solid var(--c-border);
  border-radius: 4px;
  padding: 4px 8px;
  background: var(--c-bg);
  outline: none;
}
.communicado-textarea { min-height: 72px; resize: vertical; }
.communicado-input::placeholder, .communicado-textarea::placeholder { color: var(--c-muted); opacity: 1; }
.communicado-input:focus, .communicado-textarea:focus { border-color: var(--c-accent); box-shadow: 0 0 0 1px var(--c-accent); }

.communicado-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--c-border);
  border-radius: 4px;
  background: transparent;
  color: var(--c-fg);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.communicado-btn:hover { background: var(--c-bg-subtle); }
.communicado-btn.is-primary { background: var(--c-accent); border-color: var(--c-accent); color: var(--c-accent-fg); }
.communicado-btn.is-primary:hover { filter: brightness(1.06); }
.communicado-btn.is-ghost { border-color: transparent; color: var(--c-muted); }
.communicado-btn.is-ghost:hover { color: var(--c-fg); }
.communicado-btn.is-danger { color: var(--c-danger); }
.communicado-btn.is-ok { color: var(--c-ok); }
.communicado-btn.is-small { height: 24px; padding: 0 8px; font-size: 11px; }
.communicado-btn:disabled, .communicado-btn.is-primary:disabled {
  background: var(--c-bg-subtle);
  border-color: var(--c-border);
  color: var(--c-muted);
  filter: none;
  cursor: default;
}

.communicado-status-banner { margin: 8px 12px; padding: 8px 12px; border-radius: 4px; font-size: 12px; border: 1px solid var(--c-border); background: var(--c-bg-subtle); }
.communicado-status-banner.is-error { color: var(--c-danger); }

/* ---------- help ---------- */
.communicado-help { left: 50%; bottom: 56px; transform: translateX(-50%); width: 320px; }
.communicado-help table { width: 100%; border-collapse: collapse; margin: 8px 12px; }
.communicado-help td { padding: 2px 0; font-size: 12px; color: var(--c-muted); }
.communicado-help td:first-child { width: 72px; }
.communicado-kbd {
  display: inline-block;
  min-width: 20px;
  padding: 0 4px;
  border: 1px solid var(--c-border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--c-bg-subtle);
  font-family: ui-monospace, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
}

/* ---------- toast ---------- */
.communicado-toast {
  position: fixed;
  z-index: 10;
  top: 8px;
  right: 16px;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 384px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--c-bg);
  color: var(--c-danger);
  border: 1px solid var(--c-border);
  box-shadow: var(--c-shadow);
  font-size: 12px;
  font-weight: 700;
}
.communicado-toast .communicado-btn { pointer-events: auto; }

/* ---------- flash highlight on the story element ---------- */
@keyframes communicado-flash {
  0% { box-shadow: 0 0 0 0 rgba(2, 156, 253, .55); }
  25% { box-shadow: 0 0 0 4px rgba(2, 156, 253, .35), 0 0 24px 4px rgba(2, 156, 253, .3); }
  100% { box-shadow: 0 0 0 16px rgba(2, 156, 253, 0), 0 0 40px 12px rgba(2, 156, 253, 0); }
}
[data-communicado-flash] { animation: communicado-flash 1.5s cubic-bezier(.16,.84,.44,1) 2 !important; }
`;

export function injectOverlayCss(): void {
  if (document.getElementById('communicado-overlay-style')) return;
  const style = document.createElement('style');
  style.id = 'communicado-overlay-style';
  style.textContent = OVERLAY_CSS;
  document.head.appendChild(style);
}
