import { chosenLanguage } from '../i18n';
import { api } from '../lib/api';
import { withBase } from '../lib/site';

// Notifications for this browser. The choices are kept here as well as on the server,
// so the page can show them without asking.
const TOPICS = 'gamersify_push_topics';
const SENT = 'gamersify_push_sent';
const ASKED = 'gamersify_push_asked';
const ASK_AGAIN_MS = 30 * 24 * 60 * 60 * 1000;

export type PushState = 'on' | 'off' | 'blocked' | 'needs-home-screen' | 'unsupported';

const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
// iPads say they are Macs, but Macs have no touch screen.
const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export const savedTopics = () => (localStorage.getItem(TOPICS) ?? '').split(',').filter(Boolean);

export function pushState(): PushState {
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return isApplePhone() && !isInstalled() ? 'needs-home-screen' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && savedTopics().length ? 'on' : 'off';
}

// Ask once, then leave people alone for a month.
export const canAsk = () => ['off', 'needs-home-screen'].includes(pushState()) && Date.now() - Number(localStorage.getItem(ASKED) ?? 0) > ASK_AGAIN_MS;
export const noteAsked = () => localStorage.setItem(ASKED, String(Date.now()));

const worker = async () => {
  await navigator.serviceWorker.register(withBase('/sw.js'), { scope: withBase('/') });
  return navigator.serviceWorker.ready;
};

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sameKey = (saved: ArrayBuffer | null | undefined, key: Uint8Array) => !saved || new Uint8Array(saved).every((byte, i) => byte === key[i]);

async function subscribe() {
  const [{ pushManager }, { data }] = await Promise.all([worker(), api.get<{ key: string }>('/api/public/push')]);
  const key = toBytes(data.key);
  const old = await pushManager.getSubscription();
  if (old && sameKey(old.options.applicationServerKey, key)) return old;
  await old?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

async function save(subscription: PushSubscription, topics: string[]) {
  const language = chosenLanguage();
  await api.post('/api/public/push', { subscription, topics, language });
  localStorage.setItem(TOPICS, topics.join());
  localStorage.setItem(SENT, `${language} ${subscription.endpoint}`);
}

// Must be called from a tap, or the browser will not show its question.
export async function turnOnPush(topics: string[]): Promise<PushState> {
  if (await Notification.requestPermission() !== 'granted') return pushState();
  await save(await subscribe(), topics);
  return pushState();
}

export async function turnOffPush() {
  const subscription = await (await navigator.serviceWorker.getRegistration(withBase('/')))?.pushManager.getSubscription();
  if (subscription) {
    await api.post('/api/public/push', { subscription, topics: [] });
    await subscription.unsubscribe();
  }
  localStorage.removeItem(TOPICS);
  localStorage.removeItem(SENT);
}

// Browsers sometimes replace a subscription, and people change language. Both have to be sent again.
export async function keepPush() {
  if (pushState() !== 'on') return;
  const subscription = await subscribe();
  if (localStorage.getItem(SENT) !== `${chosenLanguage()} ${subscription.endpoint}`) await save(subscription, savedTopics());
}
