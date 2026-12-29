import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { checkLines, knownNames, likeness, readMap, readingKey, seconds, type MapRead, type RosterPlayer } from '../../backend/features/reading-rules';
import { seenSchema, type Seen } from '../../backend/features/reading-schema';
import { readPictures, ReadError } from '../../backend/lib/gemini';

const player = (teamId: string, name: string): RosterPlayer => ({ id: `${teamId}-${name}`, name, teamId });
const roster = [
  ...['Kobra', 'Zuma', 'DeeJay', 'NoScope', 'Tano'].map(n => player('a', n)),
  ...['Blitz', 'Mamba', 'Okon', 'Râven', 'Sleek'].map(n => player('b', n)),
];
const row = (side: 'left' | 'right', name: string, kills: number, extra: Partial<Seen['players'][number]> = {}): Seen['players'][number] => ({ side, name, score: 3000, kills, deaths: 20, assists: 5, time: null, damage: null, mvp: 'none', ...extra });
const seen: Seen = {
  isResult: true, mode: 'Hardpoint', map: 'COMBINE', leftScore: 250, rightScore: 170,
  players: [
    row('left', 'KBR · Kobra(Kobra)', 31, { mvp: 'gold', time: '01:47' }), row('left', 'KBR Zuma', 22), row('left', 'KBR DeeJoy', 20), row('left', 'N0Scope', 18), row('left', 'KBRTano', 9),
    row('right', '★Blitz★', 25, { mvp: 'silver' }), row('right', 'VX mamba', 21), row('right', 'VX·Okon(ok...', 17), row('right', 'RAVEN', 12), row('right', 'unknown guy', 7),
  ],
};
const expected = { mode: 'Hardpoint', map: 'Combine', teamA: 'a', teamB: 'b', sender: 'a' } as const;
const read = (s: Seen, e: Parameters<typeof readMap>[2] = expected, known = new Map<string, string>()) => readMap(s, roster, e, known) as MapRead;

test('names on the end screen find their player through clan tags, brackets, accents and misreadings', () => {
  const { lines, scoreA, scoreB, warnings } = read(seen);
  assert.deepEqual(lines.map(l => l.playerId), ['a-Kobra', 'a-Zuma', 'a-DeeJay', 'a-NoScope', 'a-Tano', 'b-Blitz', 'b-Mamba', 'b-Okon', 'b-Râven', '']);
  assert.deepEqual([scoreA, scoreB, warnings], [250, 170, []]);
  assert.equal(lines[0].objective, 107);
  assert.deepEqual(lines.filter(l => l.mvp).map(l => l.playerId), ['a-Kobra']);
  assert.ok(likeness('Zuma', 'Blitz') < 0.5);
});

test('the names decide the sides, whoever took the picture', () => {
  const swapped = read(seen, { ...expected, teamA: 'b', teamB: 'a', sender: 'b' });
  assert.deepEqual([swapped.scoreA, swapped.scoreB], [170, 250]);
  assert.equal(swapped.lines[0].playerId, 'b-Blitz');
  // With no name known, the picture belongs to the team that sent it.
  const strangers = { ...seen, players: seen.players.map((p, i) => ({ ...p, name: `${i}${i}${i}` })) };
  assert.deepEqual([read(strangers, { ...expected, sender: 'b' }).scoreA, read(strangers).scoreA], [170, 250]);
});

test('a name matched by hand is remembered', () => {
  const known = knownNames([{ name: 'unknown guy', playerId: 'b-Sleek' }]);
  assert.equal(read(seen, expected, known).lines[9].playerId, 'b-Sleek');
});

test('a wrong or unreadable picture is said so', () => {
  assert.equal(typeof readMap({ ...seen, isResult: false }, roster, expected, new Map()), 'string');
  const wrong = read(seen, { ...expected, mode: 'Control' });
  assert.deepEqual([wrong.scoreA, wrong.warnings.length], [null, 1]);
  assert.match(read(seen, { ...expected, map: 'Slums' }).warnings[0], /COMBINE, not Slums/);
  const gaps = read({ ...seen, players: [{ ...seen.players[0], deaths: null }] });
  assert.equal(gaps.warnings.length, 2);
  assert.deepEqual([seconds('1:05'), seconds('x'), seconds(null)], [65, null, null]);
  assert.equal(readingKey(['b', 'a']), readingKey(['a', 'b']));
});

test('corrected numbers are checked', () => {
  const lines = read(seen).lines;
  assert.deepEqual(checkLines(lines, roster, ['a', 'b']), lines);
  const change = (part: object) => checkLines([{ ...lines[0], ...part }, ...lines.slice(1)], roster, ['a', 'b']);
  for (const bad of [{ kills: -1 }, { kills: 1.5 }, { deaths: null }, { score: 'x' }, { playerId: 'a-Zuma' }, { playerId: 'b-Sleek' }, { teamId: 'c' }]) assert.equal(typeof change(bad), 'string', JSON.stringify(bad));
  assert.equal(typeof checkLines(lines.map(l => ({ ...l, mvp: true })), roster, ['a', 'b']), 'string');
});

test('the second model answers when the first has reached its limit', async () => {
  const asked: { url: string; body: any; key: unknown }[] = [];
  let down = false;
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    asked.push({ url: request.url!, body: JSON.parse(body), key: request.headers['x-goog-api-key'] });
    const limited = down || asked.length === 1;
    response.writeHead(limited ? 429 : 200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(limited ? { error: { message: 'quota' } } : { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'thinking', thought: true }, { text: JSON.stringify(seen) }] } }] }));
  }).listen(0);
  await new Promise(done => server.once('listening', done));
  const log = console.error;
  console.error = () => {};
  Object.assign(process.env, { GEMINI_API_KEY: 'test-key', GEMINI_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
  try {
    const picture = { mimeType: 'image/png', data: Buffer.from('x') };
    assert.deepEqual(await readPictures('read', [picture], seenSchema), seen);
    assert.notEqual(asked[0].url, asked[1].url);
    assert.equal(asked[1].key, 'test-key');
    assert.equal(asked[1].body.contents[0].parts[0].inlineData.data, 'eA==');
    assert.equal(asked[1].body.generationConfig.responseFormat.text.schema.type, 'object');
    down = true;
    await assert.rejects(readPictures('read', [picture], seenSchema), (e: ReadError) => e.busy);
  } finally {
    console.error = log;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_BASE_URL;
    server.close();
  }
});
