import { API_BASE } from './events';

/** 'down' when the dev-server API is unreachable (stopped, restarting, network). */
export async function probeMode(): Promise<'dev' | 'down'> {
  try {
    const res = await fetch(`${API_BASE}/health`, { cache: 'no-store' });
    if (!res.ok) return 'down';
    const body = (await res.json()) as { ok?: boolean };
    return body?.ok === true ? 'dev' : 'down';
  } catch {
    return 'down';
  }
}
