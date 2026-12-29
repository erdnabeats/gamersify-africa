import { useEffect, useState } from 'react';
import { CLUES, MAX_GUESSES, type Clue, type ClueName, type GuessRow } from '../../backend/features/puzzle-rules';
import { Select } from '../components/controls';
import { api } from '../lib/api';
import { t } from '../i18n';
import { Link } from '../lib/router';
import { siteUrl } from '../lib/site';
import { PlayTabs } from './play-tabs';
import { share } from './share';
import { formatDay, formatTime, Heading, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Today = { number: number; ready: boolean; nextAt: string; players: { id: string; name: string; team: string }[] };
type Result = { rows: GuessRow[]; won: boolean; over: boolean; answer: { id: string; name: string; team: string } | null };
// Kept in this browser only. `tries` is 0 for a puzzle that was not solved.
type Saved = { number: number; guesses: string[]; past: { number: number; tries: number }[] };

const STORE = 'gamersify_puzzle';
const LABELS: Record<ClueName, string> = { team: 'Team', region: 'Region', country: 'Country', tier: 'Tier', role: 'Role', weapons: 'Weapon role' };
const WORDS: Record<Clue, string> = { yes: 'Same', partly: 'Partly', no: 'Different' };
const LOOK: Record<Clue, string> = { yes: 'border-ok text-ok', partly: 'border-warn text-warn', no: 'border-line text-muted' };

function readSaved(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '');
    if (Array.isArray(saved.guesses) && Array.isArray(saved.past)) return saved;
  } catch { /* nothing saved, or storage is off */ }
  return { number: 0, guesses: [], past: [] };
}
const keep = (saved: Saved) => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* storage is off */ } };

function streakOf(past: Saved['past'], number: number) {
  const solved = new Set(past.filter(p => p.tries).map(p => p.number));
  let day = solved.has(number) ? number : number - 1;
  let streak = 0;
  while (solved.has(day--)) streak++;
  return streak;
}

function Guess({ row }: { row: GuessRow }) {
  return (
    <li className={`${panel} p-4`}>
      <p className='font-display text-lg font-bold text-fg wrap-anywhere'>{row.name}</p>
      <dl className='mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6'>{CLUES.map(name => {
        const { value, clue } = row.clues[name];
        return (
          <div key={name} className={`min-w-0 border-s-4 bg-raised p-3 ${LOOK[clue]}`}>
            <dt className='text-sm text-muted'>{LABELS[name]}</dt>
            <dd><b className='block text-fg wrap-anywhere'>{value || '–'}</b><span className='text-sm font-semibold'>{WORDS[clue]}</span></dd>
          </div>
        );
      })}</dl>
    </li>
  );
}

function Puzzle({ today, onExpired }: { today: Today; onExpired: () => void }) {
  const [saved, setSaved] = useState<Saved>(() => { const s = readSaved(); return s.number === today.number ? s : { ...s, number: today.number, guesses: [] }; });
  const [result, setResult] = useState<Result | null>(null);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const check = async (guesses: string[]) => {
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post<Result>('/api/public/puzzle', { number: today.number, guesses });
      const past = data.over && !saved.past.some(p => p.number === today.number) ? [...saved.past, { number: today.number, tries: data.won ? guesses.length : 0 }].slice(-400) : saved.past;
      const next = { number: today.number, guesses, past };
      keep(next);
      setSaved(next);
      setResult(data);
      setChoice('');
    } catch (err) {
      setMessage((err as Error).message);
    }
    setBusy(false);
  };
  // Carry on where this browser left off.
  useEffect(() => { if (saved.guesses.length) check(saved.guesses); }, []);

  const rows = result?.rows ?? [];
  const streak = streakOf(saved.past, today.number);
  const solved = saved.past.filter(p => p.tries).length;
  const send = async () => {
    const squares = rows.map(r => CLUES.map(c => ({ yes: '🟩', partly: '🟨', no: '⬛' })[r.clues[c].clue]).join('')).join('\n');
    setMessage(await share(`${t('Guess the player')} ${today.number}, ${result!.won ? rows.length : 'X'}/${MAX_GUESSES}\n${squares}\n`, siteUrl('/guess-the-player')));
  };

  return (
    <>
      {result?.over && result.answer ? (
        <section className={`${panel} mb-6 p-6 sm:p-8`}>
          <p className='font-semibold text-muted'>{result.won ? (rows.length === 1 ? 'Got it on the first guess' : `Got it in ${rows.length} guesses`) : 'Not this time. It was'}</p>
          <h2 className='mt-1 font-display text-3xl font-black text-fg wrap-anywhere sm:text-5xl'>{result.answer.name}</h2>
          <p className='mt-1 text-muted'>{result.answer.team}</p>
          <div className='mt-5 flex flex-wrap gap-3'><button type='button' onClick={send} className={primaryButton}>Share result</button><Link to={`/players/${result.answer.id}`} className={plainButton}>Player page</Link></div>
          <p className='mt-5 text-muted'>Next player: {formatDay(today.nextAt)}, {formatTime(today.nextAt)}</p>
        </section>
      ) : (
        <form onSubmit={e => { e.preventDefault(); if (choice) check([...saved.guesses, choice]); }} className={`${panel} mb-6 grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end`}>
          <Select label={`Guess ${rows.length + 1} of ${MAX_GUESSES}`} value={choice} onChange={setChoice} options={[['', 'Choose a player'], ...today.players.map(p => [p.id, `${p.name}, ${p.team}`, saved.guesses.includes(p.id)] as [string, string, boolean])]} />
          <button disabled={!choice || busy} aria-busy={busy} className={primaryButton}>Guess</button>
        </form>
      )}
      {message && <p role='alert' className={`${panel} mb-6 p-4 text-fg`}>{message}{/new puzzle/.test(message) && <button type='button' onClick={onExpired} className={`${plainButton} ms-3`}>Load it</button>}</p>}
      <ol aria-label='Your guesses' className='space-y-3'>{[...rows].reverse().map(row => <Guess key={row.id} row={row} />)}</ol>
      {!rows.length && <p className='text-muted'>After each guess you see what that player shares with today’s player.</p>}
      {saved.past.length > 0 && <p className='mt-6 text-muted'>{solved} of {saved.past.length} solved, streak {streak}</p>}
    </>
  );
}

export function PuzzlePage() {
  const { data, failed, reload } = useLoad<Today>('/api/public/puzzle');
  return (
    <div className='max-w-4xl'>
      <Heading title='Guess the player'>One player from an African CODM team, a new one every day. You have {MAX_GUESSES} guesses.</Heading>
      <PlayTabs current='/guess-the-player' />
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !data.ready ? <Nothing>The puzzle starts once more players are on team rosters.</Nothing> : <Puzzle key={data.number} today={data} onExpired={reload} />}
    </div>
  );
}
