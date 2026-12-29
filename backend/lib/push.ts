import crypto from 'node:crypto';
import { generateRequestDetails } from 'web-push';

const CONTACT = 'mailto:gamersifyaf@gmail.com';

// The server sends to an address the browser gives us, so only the browser makers' own
// services are allowed. Otherwise anyone could make the server call any address.
const SERVICES = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
export type PushMessage = { title: string; body: string; path: string; tag: string };

const bytes = (value: unknown) => (typeof value === 'string' && /^[\w-]+$/.test(value) ? Buffer.from(value, 'base64url').length : 0);

export function readSubscription(value: any): Subscription | null {
  const { endpoint, keys } = value ?? {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !URL.canParse(endpoint)) return null;
  const url = new URL(endpoint);
  // Tests run their own service.
  const testing = process.env.NODE_ENV !== 'production' && url.hostname === '127.0.0.1';
  if (!testing && (url.protocol !== 'https:' || url.port || url.username || !SERVICES.some(service => service.test(url.hostname)))) return null;
  return bytes(keys?.p256dh) === 65 && bytes(keys?.auth) === 16 ? { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } } : null;
}

type Keys = { publicKey: string; privateKey: string };

// "gone" means the person turned notifications off or removed the browser.
export async function sendPush(to: Subscription, message: PushMessage, { publicKey, privateKey }: Keys, { minutes, urgent }: { minutes: number; urgent: boolean }): Promise<'sent' | 'gone' | 'failed'> {
  try {
    const { endpoint, headers, body } = generateRequestDetails(to, JSON.stringify(message), {
      vapidDetails: { subject: CONTACT, publicKey, privateKey },
      TTL: minutes * 60,
      urgency: urgent ? 'high' : 'normal',
      // A phone that was off gets only the latest message about each match.
      topic: crypto.createHash('sha256').update(message.tag).digest('base64url').slice(0, 32),
    });
    const { 'Content-Length': _, ...rest } = headers as Record<string, string | number>;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: Object.fromEntries(Object.entries(rest).map(([name, value]) => [name, String(value)])),
      body: new Uint8Array(body),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    await response.body?.cancel();
    if (response.ok) return 'sent';
    if (response.status === 404 || response.status === 410) return 'gone';
    console.error(`[PUSH] ${new URL(endpoint).hostname} answered ${response.status}`);
  } catch (e) {
    console.error('[PUSH]', e instanceof Error ? e.message : e);
  }
  return 'failed';
}
