/**
 * One-line element summary shared by the composer and the markdown digest, so
 * reviewer and agent see the same string, e.g.
 *   <span#kpi-value.value.tabular-nums:nth(2) [testid=kpi-value label="Revenue"] "Revenue Q3">
 */

import type { TargetContext } from './types';

function clip(s: string, n: number): string {
  const t = s.trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

export function elementSummary(ctx: TargetContext | null | undefined): string {
  if (!ctx || !ctx.tag) return '(unknown element)';
  const parts: string[] = [ctx.tag];
  if (ctx.id) parts.push(`#${ctx.id}`);
  if (ctx.classes) {
    const classes = ctx.classes.split(/\s+/).filter(Boolean).slice(0, 3);
    if (classes.length) parts.push(classes.map((c) => `.${c}`).join(''));
  }
  if (ctx.nth && ctx.nth > 0) parts.push(`:nth(${ctx.nth})`);

  const attrs: string[] = [];
  if (ctx.testid) attrs.push(`testid=${ctx.testid}`);
  if (ctx.name) attrs.push(`name=${ctx.name}`);
  if (ctx.label) attrs.push(`label="${clip(ctx.label, 30)}"`);
  if (ctx.placeholder) attrs.push(`placeholder="${clip(ctx.placeholder, 30)}"`);
  if (ctx.alt) attrs.push(`alt="${clip(ctx.alt, 30)}"`);
  if (ctx.value) attrs.push(`value="${clip(ctx.value, 30)}"`);
  if (ctx.ariaLabel && !ctx.text) attrs.push(`aria-label="${clip(ctx.ariaLabel, 30)}"`);
  if (attrs.length) parts.push(` [${attrs.join(' ')}]`);

  if (ctx.text) parts.push(` "${clip(ctx.text.replace(/\s+/g, ' '), 48)}"`);
  return `<${parts.join('')}>`;
}
