import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { isFromDiscord, message, plain } from '../../backend/features/discord/api';
import { boardText, COMMANDS, dueNotice, managesServer, noticeKey, scoreWarnings, type BoardMatch } from '../../backend/features/discord/rules';

const now = new Date('2027-01-10T18:00:00Z');
const at = (minutes: number) => new Date(now.getTime() + minutes * 60000);
const match = (change: Partial<BoardMatch> = {}): BoardMatch => ({
  id: 'm1', status: 'scheduled', matchNumber: '1', roundName: 'Final', bestOf: 5, teamAId: 'a', teamBId: 'b', teamA: 'Lagos', teamB: 'Accra',
  scoreA: 0, scoreB: 0, scheduledAt: at(60), completedAt: null, waiting: false, ...change,
});
const reminders = { remindBefore: 30, remindResult: 90 };

test('each message is due at its own time', () => {
  const due = (change: Partial<BoardMatch>, settings = reminders) => dueNotice(match(change), settings, now);
  assert.equal(due({}), 'time');
  assert.equal(due({ scheduledAt: at(30) }), 'start');
  assert.equal(due({ scheduledAt: at(-10) }), null);
  assert.equal(due({ scheduledAt: at(-90) }), 'result');
  assert.equal(due({ scheduledAt: at(-90), waiting: true }), null);
  assert.equal(due({ scheduledAt: at(-90), status: 'completed' }), null);
  assert.equal(due({ scheduledAt: at(-3000) }), null, 'old matches are left alone');
  assert.equal(due({ scheduledAt: null }), null);
  assert.equal(due({ teamBId: null }), null);
  assert.equal(due({ scheduledAt: at(5) }, { remindBefore: 0, remindResult: 0 }), 'time');
  assert.equal(due({ scheduledAt: at(-90) }, { remindBefore: 0, remindResult: 0 }), null);
});

test('a new time or opponent is a new message', () => {
  const key = noticeKey('start', match(), 'a');
  assert.equal(key, noticeKey('start', match(), 'a'));
  assert.notEqual(key, noticeKey('start', match({ scheduledAt: at(61) }), 'a'));
  assert.notEqual(key, noticeKey('start', match({ teamBId: 'c' }), 'a'));
});

test('staff are told when a score looks wrong', () => {
  assert.deepEqual(scoreWarnings({ bestOf: 5 }, 3, 1, null), []);
  assert.match(scoreWarnings({ bestOf: 5 }, 2, 1, null)[0], /wins 3 maps/);
  assert.match(scoreWarnings({ bestOf: 5 }, 3, 1, { scoreA: 1, scoreB: 3 })[0], /do not agree/);
  assert.deepEqual(scoreWarnings({ bestOf: 5 }, 3, 1, { scoreA: 3, scoreB: 1 }), []);
});

test('the board groups matches and stays inside the length Discord allows', () => {
  const text = boardText([
    match(), match({ status: 'live' }), match({ scheduledAt: at(-100) }), match({ scheduledAt: null }), match({ waiting: true, status: 'pending-result' }),
    match({ status: 'completed', scoreA: 3, scoreB: 1, completedAt: at(-200) }), match({ teamBId: null }),
  ], reminders, now);
  assert.deepEqual(text.match(/\*\*[^*]+ \(\d+\)\*\*/g), ['**Waiting for staff to approve (1)**', '**Result is late (1)**', '**Playing now (1)**', '**Coming up (1)**', '**No time set (1)**', '**Finished (1)**']);
  const many = ['scheduled', 'live', 'disputed', 'pending-result', 'completed'].flatMap(status => Array.from({ length: 40 }, () => match({ status, teamA: 'A'.repeat(100), teamB: '_'.repeat(100) })));
  assert.ok(boardText(many, reminders, now).length <= 4096);
  assert.match(boardText([], reminders, now), /not been drawn/);
});

test('names cannot mention people or add formatting', () => {
  assert.doesNotMatch(plain('<@1>'), /<@/);
  assert.deepEqual(message('@everyone').allowed_mentions, { parse: [], roles: [], users: [] });
});

test('only requests signed by Discord are accepted', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const key = Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url').toString('hex');
  const body = Buffer.from('{"type":1}');
  const time = String(Math.floor(now.getTime() / 1000));
  const signature = crypto.sign(null, Buffer.concat([Buffer.from(time), body]), privateKey).toString('hex');
  const check = (s = signature, t = time, b = body, when = now.getTime()) => isFromDiscord(key, s, t, b, when);
  assert.equal(await check(), true);
  assert.equal(await check(signature, time, Buffer.from('{"type":2}')), false);
  assert.equal(await check('00'.repeat(64)), false);
  assert.equal(await check(''), false);
  assert.equal(await check(signature, 'abc'), false);
  assert.equal(await check(signature, time, body, now.getTime() + 600000), false);
});

test('commands stay inside the limits Discord sets', () => {
  for (const command of COMMANDS) {
    for (const item of [command, ...command.options]) {
      assert.match(item.name, /^[a-z0-9-]{1,32}$/);
      assert.ok(item.description.length <= 100, item.description);
    }
    const required = command.options.map(o => Boolean((o as { required?: boolean }).required));
    assert.deepEqual(required, [...required].sort((a, b) => Number(b) - Number(a)), 'required options come first');
  }
  assert.equal(managesServer('32'), true);
  assert.equal(managesServer('8'), true);
  assert.equal(managesServer('2048'), false);
});
