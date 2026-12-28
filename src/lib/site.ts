// The site can sit under a folder, as in erdnabeats.github.io/gamersify-africa,
// with the API on another address. Both default to "same address, no folder".
const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
const apiBase = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const withBase = (path: string) => base + path;

export const currentPath = () => {
  const path = window.location.pathname;
  const inside = base && (path === base || path.startsWith(`${base}/`)) ? path.slice(base.length) : path;
  return inside.replace(/\/+$/, '') || '/';
};

export const siteUrl = (path: string) => window.location.origin + withBase(path);
export const apiUrl = (path: string) => (apiBase || window.location.origin) + path;

// Browsers block cookies from an API on another site, so the page keeps the
// session itself and sends it in a header. See backend/lib/cross-site-sessions.ts.
const STORE = 'gamersify_sessions';
const savedSessions = () => new URLSearchParams(localStorage.getItem(STORE) || '');

function saveSessions(update: string) {
  const sessions = savedSessions();
  new URLSearchParams(update).forEach((value, name) => (value ? sessions.set(name, value) : sessions.delete(name)));
  localStorage.setItem(STORE, sessions.toString());
}

export async function apiFetch(path: string, init: RequestInit = {}) {
  if (!apiBase) return fetch(path, { ...init, credentials: 'include' });

  const headers = new Headers(init.headers);
  const cookies = [...savedSessions()].map(([name, value]) => `${name}=${value}`).join('; ');
  if (cookies) headers.set('X-Gamersify-Session', cookies);
  const response = await fetch(apiBase + path, { ...init, headers, credentials: 'omit' });
  const update = response.headers.get('X-Gamersify-Session-Update');
  if (update) saveSessions(update);
  return response;
}
