import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PUSH_LANGUAGES, PUSH_TOPICS, writePush, writeTogether, type News } from '../../backend/features/push-content';
import { readSubscription } from '../../backend/lib/push';

const at = { path: '/x', tag: 'x' };
const match = (scoreA: number, scoreB: number, state: 'live' | 'final' | 'walkover' = 'live'): News => ({ kind: 'match', state, a: 'Lagos Lions', b: 'Accra Aces', scoreA, scoreB, event: 'Lagos Open', ...at });

test('a match says where it stands', () => {
  assert.equal(writePush(match(0, 0), 'en').title, 'Now live: Lagos Lions vs Accra Aces');
  assert.equal(writePush(match(2, 1), 'en').title, 'Live: Lagos Lions 2–1 Accra Aces');
  assert.equal(writePush(match(3, 1, 'final'), 'en').title, 'Final: Lagos Lions 3–1 Accra Aces');
  assert.deepEqual([writePush(match(0, 0, 'walkover'), 'en')].map(m => [m.title, m.body]), [['Lagos Lions win by walkover', 'Against Accra Aces. Lagos Open']]);
});

test('the day lists some games and counts the rest', () => {
  const games = Array.from({ length: 5 }, (_, i) => ({ a: `A${i}`, b: `B${i}`, scoreA: 3, scoreB: i % 3 }));
  const { title, body } = writePush({ kind: 'day', games, total: 6, ...at }, 'en');
  assert.equal(title, '6 games finished today');
  assert.equal(body.split('\n').length, 5);
  assert.match(body, /And 2 more$/);
  assert.equal(writePush({ kind: 'day', games: games.slice(0, 1), total: 1, ...at }, 'en').title, '1 game finished today');
});

test('a ban names the player and the end date, and has no reason', () => {
  const ban: News = { kind: 'ban', player: 'Ghost', team: 'Lagos Lions', until: new Date('2027-03-01T12:00:00Z'), ...at };
  assert.deepEqual(writePush(ban, 'en'), { title: 'Ghost is banned until 1 March 2027', body: 'Team: Lagos Lions', ...at });
  assert.equal(writePush({ ...ban, until: null }, 'en').title, 'Ghost has been banned');
});

test('many live results at once become one notification', () => {
  const message = writeTogether([match(1, 0), match(2, 0), match(2, 1), match(2, 2), match(3, 2, 'final')], 'en');
  assert.equal(message.title, '5 live results');
  assert.match(message.body, /And 1 more$/);
});

test('every language fills in every value', () => {
  const all: News[] = [match(0, 0), match(2, 1), match(3, 1, 'final'), match(0, 0, 'walkover'),
    { kind: 'lobby', event: 'Cup', lobby: 2, top: ['A', 'B', 'C'], ...at }, { kind: 'rankings', top: ['A'], ...at },
    { kind: 'story', title: 'T', summary: 'S', player: 'P', from: '', to: 'B', ...at }, { kind: 'ban', player: 'P', team: '', until: new Date(), ...at }];
  for (const language of PUSH_LANGUAGES) for (const news of all) {
    const { title, body } = writePush(news, language);
    assert.ok(title && body && !/[{}]|undefined/.test(title + body), `${language}: ${title} / ${body}`);
  }
});

test('the page and the server offer the same choices', () => {
  const page = readFileSync(new URL('../../src/features/NotificationsPage.tsx', import.meta.url), 'utf8');
  assert.deepEqual([...page.matchAll(/id: '(\w+)', label: '([^']+)'/g)].map(m => [m[1], m[2]]), Object.entries(PUSH_TOPICS));
});

test('only the browser makers’ own services are accepted', () => {
  const keys = { p256dh: crypto.randomBytes(65).toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') };
  for (const endpoint of ['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-par02p.notify.windows.com/w/?token=a']) assert.ok(readSubscription({ endpoint, keys }), endpoint);
  for (const endpoint of ['http://fcm.googleapis.com/a', 'https://fcm.googleapis.com.evil.test/a', 'https://evilpush.apple.com/a', 'https://169.254.169.254/a', 'https://fcm.googleapis.com:8443/a', 'https://a@web.push.apple.com/a', 'nonsense']) assert.equal(readSubscription({ endpoint, keys }), null, endpoint);
  assert.equal(readSubscription({ endpoint: 'https://web.push.apple.com/a', keys: { ...keys, auth: 'x' } }), null);
  assert.equal(readSubscription(null), null);
});
