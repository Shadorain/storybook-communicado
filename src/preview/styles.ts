/** Overlay CSS, injected at runtime and scoped under .communicado-root so it never depends on the host's styles. */

const OVERLAY_CSS = `
.communicado-root {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
  line-height: 1.45;
  color: #1f2430;
  --communicado-accent: #4f46e5;
  --communicado-danger: #dc2626;
  --communicado-ok: #16a34a;
  --communicado-warn: #d97706;
}
.communicado-root * { box-sizing: border-box; }
.communicado-root button, .communicado-root textarea, .communicado-root input {
  font: inherit;
  color: inherit;
}

/* z-stack: 10 passive overlays (hints, toast; pointer-events none so they
 * never hide or swallow a pin), 20 pins and regions, 30 invoked cards. */

/* ---------- pin markers ---------- */
.communicado-pin {
  --communicado-pin-bg: var(--communicado-pin-accent, var(--communicado-accent));
  position: fixed;
  z-index: 20;
  pointer-events: auto;
  min-width: 26px;
  height: 26px;
  padding: 0 7px;
  border-radius: 13px 13px 13px 3px;
  background: var(--communicado-pin-bg);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 22px;
  text-align: center;
  cursor: pointer;
  border: 2px solid #fff;
  box-shadow: 0 2px 8px rgba(15, 23, 42, .35);
  user-select: none;
  transition: transform .12s ease;
}
.communicado-pin:not(.is-resolved):not(.is-unanchored)::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  box-shadow: 0 0 0 0 var(--communicado-pin-bg);
  animation: communicado-pin-pulse 2.4s ease-out 3;
  pointer-events: none;
}
@keyframes communicado-pin-pulse {
  0% { box-shadow: 0 0 0 0 var(--communicado-pin-bg); opacity: .6; }
  100% { box-shadow: 0 0 0 10px var(--communicado-pin-bg); opacity: 0; }
}
.communicado-pin:hover, .communicado-pin:focus-visible { transform: scale(1.15); outline: none; }
.communicado-pin.is-resolved { --communicado-pin-bg: #94a3b8; }
.communicado-pin.is-fixed { --communicado-pin-bg: #2563eb; }
.communicado-pin.is-rejected { --communicado-pin-bg: #dc2626; }
.communicado-pin.is-unanchored { background: #fff; color: #94a3b8; border: 2px dashed #94a3b8; }
.communicado-pin.is-active { outline: 2px solid var(--communicado-pin-bg); outline-offset: 2px; }

.communicado-pin-preview {
  position: fixed;
  z-index: 25;
  width: 260px;
  pointer-events: none;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  box-shadow: 0 10px 30px rgba(15, 23, 42, .2);
  padding: 8px 10px;
}
.communicado-pin-preview-head { display: flex; gap: 6px; align-items: center; font-size: 11px; color: #64748b; margin-bottom: 3px; }
.communicado-pin-preview p {
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-wrap;
}
.communicado-pin-preview-foot { margin-top: 4px; font-size: 11px; color: #94a3b8; }

.communicado-first-run {
  position: fixed;
  z-index: 10;
  right: 14px;
  bottom: 14px;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 6px 12px;
  background: rgba(17, 24, 39, .88);
  color: #f9fafb;
  border-radius: 999px;
  font-size: 12px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, .25);
}
.communicado-first-run .communicado-kbd { background: rgba(255,255,255,.12); border-color: rgba(255,255,255,.25); color: #fff; }
.communicado-first-run .communicado-btn { background: transparent; border: none; color: #cbd5e1; }

/* ---------- region outlines ---------- */
.communicado-region {
  position: fixed;
  z-index: 20;
  pointer-events: auto;
  border: 2px dashed var(--communicado-pin-accent, var(--communicado-accent));
  background: rgba(79, 70, 229, .06);
  border-radius: 4px;
  cursor: pointer;
}
.communicado-region.is-resolved { border-color: #94a3b8; background: rgba(148,163,184,.06); }
.communicado-region.is-fixed { border-color: #2563eb; background: rgba(37,99,235,.08); }
.communicado-region.is-rejected { border-color: #dc2626; background: rgba(220,38,38,.08); }
.communicado-region .communicado-region-tag {
  position: absolute;
  top: -20px;
  left: -2px;
  background: var(--communicado-pin-accent, var(--communicado-accent));
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 999px;
}
.communicado-region.is-resolved .communicado-region-tag { background: #94a3b8; }
.communicado-region.is-fixed .communicado-region-tag { background: #2563eb; }
.communicado-region.is-rejected .communicado-region-tag { background: #dc2626; }

/* ---------- capture mode ---------- */
.communicado-capture-hint {
  position: fixed;
  z-index: 10;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  background: #111827;
  color: #f9fafb;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  pointer-events: none;
  box-shadow: 0 4px 14px rgba(0,0,0,.3);
}

.communicado-hover-box {
  position: fixed;
  z-index: 10;
  border: 2px solid var(--communicado-accent);
  background: rgba(79, 70, 229, .12);
  border-radius: 3px;
  pointer-events: none;
}
body.communicado-cursor * { cursor: crosshair !important; }

/* drag region */
.communicado-drag-rect {
  position: fixed;
  z-index: 10;
  border: 2px solid var(--communicado-accent);
  background: rgba(79, 70, 229, .12);
  pointer-events: none;
  border-radius: 3px;
}

/* ---------- cards ---------- */
.communicado-card {
  position: fixed;
  z-index: 30;
  pointer-events: auto;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 10px 40px rgba(15, 23, 42, .22), 0 2px 8px rgba(15, 23, 42, .1);
  border: 1px solid #e5e7eb;
  width: 340px;
  max-height: 60vh;
  overflow: auto;
}
.communicado-card-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border-bottom: 1px solid #eef0f4;
  font-weight: 700;
  font-size: 12px;
}
.communicado-card-header .communicado-grow { flex: 1; }
.communicado-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  color: #334155;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.communicado-chip.is-component { background: #eef2ff; border-color: #c7d2fe; color: #3730a3; }
.communicado-chip.is-meta { background: #f8fafc; color: #64748b; }

.communicado-meta-rows { padding: 8px 12px; border-bottom: 1px solid #eef0f4; }
.communicado-meta-rows div {
  font-size: 11px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.communicado-meta-rows b { color: #334155; font-weight: 600; }

.communicado-comment { padding: 8px 12px; border-bottom: 1px solid #f1f3f7; }
.communicado-comment .communicado-comment-head {
  font-size: 11px;
  color: #64748b;
  display: flex;
  gap: 6px;
  margin-bottom: 2px;
}
.communicado-comment .communicado-comment-head b { color: #1f2430; }
.communicado-comment p { margin: 0; white-space: pre-wrap; }

.communicado-reply-row { display: flex; gap: 6px; padding: 8px 12px; border-top: 1px solid #eef0f4; position: sticky; bottom: 0; background: #fff; border-radius: 0 0 10px 10px; }
.communicado-input, .communicado-textarea {
  width: 100%;
  border: 1px solid #d7dbe3;
  border-radius: 7px;
  padding: 6px 8px;
  background: #fff;
  outline: none;
}
.communicado-textarea { min-height: 64px; resize: vertical; }
.communicado-input:focus, .communicado-textarea:focus { border-color: var(--communicado-accent); }

.communicado-btn {
  border: 1px solid #d7dbe3;
  background: #fff;
  border-radius: 7px;
  padding: 5px 11px;
  font-weight: 600;
  font-size: 12px;
  cursor: pointer;
  color: #334155;
  white-space: nowrap;
}
.communicado-btn:hover { background: #f8fafc; }
.communicado-btn.is-primary { background: var(--communicado-accent); border-color: var(--communicado-accent); color: #fff; }
.communicado-btn.is-primary:hover { filter: brightness(1.08); }
.communicado-btn.is-danger { color: var(--communicado-danger); border-color: #fecaca; }
.communicado-btn.is-ok { color: var(--communicado-ok); border-color: #bbf7d0; }
.communicado-btn.is-small { padding: 2px 8px; font-size: 11px; border-radius: 5px; }
.communicado-btn:disabled { opacity: .5; cursor: default; }

.communicado-status-banner {
  padding: 8px 12px;
  font-size: 11.5px;
  border-radius: 8px;
  margin: 8px 12px;
}
.communicado-status-banner.is-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
.communicado-status-banner.is-info { background: #f0f9ff; color: #075985; border: 1px solid #bae6fd; }


.communicado-element-summary {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: #334155;
  word-break: break-all;
  white-space: pre-wrap;
}


/* ---------- help ---------- */
.communicado-help {
  position: fixed;
  z-index: 30;
  left: 50%;
  bottom: 60px;
  transform: translateX(-50%);
  width: 300px;
  pointer-events: auto;
}
.communicado-help table { width: 100%; border-collapse: collapse; padding: 4px 12px 10px; }
.communicado-help td { padding: 3px 0; font-size: 12px; color: #475569; }
.communicado-help td:first-child { width: 72px; }
.communicado-kbd {
  display: inline-block;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-bottom-width: 2px;
  border-radius: 4px;
  padding: 0 5px;
  font-family: ui-monospace, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #334155;
}

/* ---------- toast ---------- */
.communicado-toast {
  position: fixed;
  z-index: 10;
  top: 12px;
  right: 14px;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 600;
  max-width: 380px;
  box-shadow: 0 6px 22px rgba(15, 23, 42, .14);
}
.communicado-toast .communicado-btn { border: none; background: transparent; padding: 0 4px; cursor: pointer; color: inherit; pointer-events: auto; }

/* ---------- flash highlight on the story element ---------- */
@keyframes communicado-flash {
  0% { box-shadow: 0 0 0 0 rgba(79, 70, 229, .55); }
  25% { box-shadow: 0 0 0 5px rgba(79, 70, 229, .35), 0 0 22px 4px rgba(79, 70, 229, .3); }
  100% { box-shadow: 0 0 0 14px rgba(79, 70, 229, 0), 0 0 40px 12px rgba(79, 70, 229, 0); }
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
