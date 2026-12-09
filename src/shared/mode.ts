/**
 * storybook-communicado — runtime probe: is the dev-server API reachable?
 * The addon only registers for `storybook dev`; 'down' means the server is
 * unreachable (stopped, restarting, or a network hiccup).
 */

import { API_BASE } from './events';

export type KitMode = 'dev' | 'down';

export async function probeMode(): Promise<KitMode> {
  try {
    const res = await fetch(`${API_BASE}/health`, { cache: 'no-store' });
    if (!res.ok) return 'down';
    const body = (await res.json()) as { ok?: boolean };
    return body?.ok === true ? 'dev' : 'down';
  } catch {
    return 'down';
  }
}
