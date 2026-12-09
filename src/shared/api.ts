/** Browser client for the notes API, shared by the manager and the preview (same origin as Storybook). */

import { API_BASE } from './events';

/** A hung request would leave the UI busy forever; every call times out. */
const TIMEOUT_MS = 10_000;

export const threadPath = (id: string): string => `/threads/${encodeURIComponent(id)}`;

/** JSON request; throws the server's `error` text, or the status for non-JSON answers such as a proxy's 502 page. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(body && typeof body === 'object' && 'error' in body ? String(body.error) : `HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
  return body;
}

export function apiSend(path: string, method: string, body: unknown): Promise<unknown> {
  return apiFetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

/** False when the dev-server API is unreachable (stopped, restarting, network). */
export async function apiHealthy(): Promise<boolean> {
  try {
    const body = await apiFetch('/health');
    return !!body && typeof body === 'object' && 'ok' in body && body.ok === true;
  } catch {
    return false;
  }
}
