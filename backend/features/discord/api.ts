import crypto from 'node:crypto';

// Talks to Discord as the Gamersify bot. The bot's token is the only setting it needs.
const token = () => String(process.env.DISCORD_BOT_TOKEN || '').trim();
export const discordReady = () => Boolean(token());

const base = () => (process.env.DISCORD_API_URL || 'https://discord.com/api/v10').replace(/\/+$/, '');

export class DiscordError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export type File = { name: string; type: string; bytes: ArrayBuffer };

export async function discord<T = any>(method: string, path: string, body?: object, files: File[] = [], again = true): Promise<T> {
  // Paths under /webhooks carry their own key.
  const headers: Record<string, string> = { 'User-Agent': 'DiscordBot (https://discord.com, 1.0)' };
  if (!path.startsWith('/webhooks/')) headers.Authorization = `Bot ${token()}`;
  let payload: BodyInit | undefined;
  if (files.length) {
    const form = new FormData();
    form.append('payload_json', JSON.stringify(body));
    files.forEach((file, i) => form.append(`files[${i}]`, new Blob([file.bytes], { type: file.type }), file.name));
    payload = form;
  } else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(base() + path, { method, headers, body: payload, signal: AbortSignal.timeout(20000) });
  if (response.ok) return (response.status === 204 ? null : await response.json()) as T;
  const problem: any = await response.json().catch(() => ({}));
  const wait = Number(problem.retry_after ?? 60);
  if (response.status === 429 && again && wait <= 5) {
    await new Promise(done => setTimeout(done, wait * 1000));
    return discord(method, path, body, files, false);
  }
  // The path is left out because the ones under /webhooks hold a key.
  throw new DiscordError(`Discord answered ${response.status}: ${problem.message || 'no reason given'}`, response.status);
}

export type App = { id: string; verify_key: string; interactions_endpoint_url?: string | null };
let app: { token: string; value: Promise<App> } | null = null;

export function currentApp() {
  if (app?.token !== token()) {
    const value = discord<App>('GET', '/applications/@me');
    app = { token: token(), value };
    value.catch(() => { app = null; });
  }
  return app!.value;
}

const FIVE_MINUTES = 5 * 60;

// Whether Discord sent this request. It signs the time and the exact body.
export async function isFromDiscord(publicKey: string, signature: string, timestamp: string, body: Buffer, now = Date.now()) {
  if (!/^[0-9a-f]{128}$/i.test(signature) || Math.abs(now / 1000 - Number(timestamp)) > FIVE_MINUTES || !/^\d+$/.test(timestamp)) return false;
  const key = await crypto.webcrypto.subtle.importKey('raw', Buffer.from(publicKey, 'hex'), 'Ed25519', false, ['verify']);
  return crypto.webcrypto.subtle.verify('Ed25519', key, Buffer.from(signature, 'hex'), Buffer.concat([Buffer.from(timestamp), body]));
}

// Names people typed must not turn into formatting, links or mentions.
export const plain = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').replace(/[\\*_~`|>#[\]()<:@-]/g, '\\$&').slice(0, 200);

export type Mention = { mentionId: string; mentionIsRole: boolean };
export const mentionText = (m: Mention) => (m.mentionIsRole ? `<@&${m.mentionId}>` : `<@${m.mentionId}>`);

// Only the given people are notified, whatever else the text holds.
export const message = (content: string, notify: Mention[] = [], rest: object = {}) => ({
  content,
  allowed_mentions: { parse: [], roles: notify.filter(m => m.mentionIsRole).map(m => m.mentionId), users: notify.filter(m => !m.mentionIsRole).map(m => m.mentionId) },
  ...rest,
});

export const send = (channelId: string, body: object, files?: File[]) => discord<{ id: string }>('POST', `/channels/${channelId}/messages`, body, files);
export const edit = (channelId: string, messageId: string, body: object) => discord('PATCH', `/channels/${channelId}/messages/${messageId}`, body);
