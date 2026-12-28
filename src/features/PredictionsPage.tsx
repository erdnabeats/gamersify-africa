import { useState } from 'react';
import { api } from '../lib/api';
import { splitColors, versusColors } from '../lib/team-colors';
import { POINTS, possibleScores, type Score, type Standing } from '../../backend/features/prediction-rules';
import { FanForm, useFan } from './fan';
import { formatDay, formatTime, Heading, Logo, Nothing, panel, plainButton, useLoad, Waiting } from './ui';
import type { PageProps, PublicMatch } from './types';

type Open = { match: PublicMatch; pick: Score | null; votes: { total: number; forA: number } };
type Past = { match: PublicMatch; pick: Score; points: number | null };
const VIEWS = { play: 'Predict', mine: 'My results', board: 'Leaderboard' } as const;
type View = keyof typeof VIEWS;
const same = (a: Score | null, b: Score) => a?.scoreA === b.scoreA && a.scoreB === b.scoreB;

function OpenMatch({ item, onPick }: { item: Open; onPick: (score: Score) => void }) {
  const { match: m, pick, votes } = item;
  const share = votes.total ? Math.round((votes.forA / votes.total) * 100) : 0;
  const scores = possibleScores(m.bestOf);
  const row = (name: string, logo: string, options: Score[]) => (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
      <span className='flex min-w-0 flex-1 basis-40 items-center gap-3'><Logo name={name} url={logo} size='h-12 w-12 text-sm' /><strong className='min-w-0 truncate text-lg text-fg'>{name}</strong></span>
      <span className='flex gap-2'>{options.map(s => {
        const label = `${Math.max(s.scoreA, s.scoreB)}-${Math.min(s.scoreA, s.scoreB)}`;
        const on = same(pick, s);
        return <button key={label} type='button' aria-pressed={on} aria-label={`${name} to win ${label}`} onClick={() => onPick(s)} className={`min-h-12 min-w-16 rounded-xl px-3 font-display font-bold tabular-nums ${on ? 'bg-brand text-white' : 'bg-raised text-fg hover:outline-2 hover:outline-line'}`}>{label}</button>;
      })}</span>
    </div>
  );
  return (
    <article style={versusColors(m.teamAName, m.teamBName)} className='match-card p-4 sm:p-6'>
      <p className='mb-4 text-sm text-muted'>{m.tournamentName}, {m.roundName}. {m.scheduledAt ? `Closes ${formatDay(m.scheduledAt)}, ${formatTime(m.scheduledAt)}` : 'Closes when the match starts'}</p>
      <div className='space-y-3'>
        {row(m.teamAName, m.teamALogo, scores.filter(s => s.scoreA > s.scoreB))}
        {row(m.teamBName, m.teamBLogo, scores.filter(s => s.scoreB > s.scoreA).reverse())}
      </div>
      {pick && votes.total > 0 && <div className='mt-4'>
        <div aria-hidden='true' className='flex h-2 overflow-hidden rounded-full bg-raised'><span className='bg-violet' style={{ width: `${share}%` }} /></div>
        <p className='mt-2 text-sm text-muted'>Your pick is saved. {share}% of fans back {m.teamAName}, {100 - share}% back {m.teamBName}.</p>
      </div>}
    </article>
  );
}

function Leaderboard({ fanId }: { fanId?: string }) {
  const [period, setPeriod] = useState<'month' | 'all'>('month');
  const { data, failed, reload } = useLoad<{ top: Standing[]; me: Standing | null }>(`/api/public/predictions/leaderboard?period=${period}`);
  const line = (r: Standing) => <li key={r.fanId} className={`flex items-center gap-4 px-4 py-3 ${r.fanId === fanId ? 'bg-raised' : ''}`}><span className='w-8 font-display text-lg font-bold text-muted'>{r.rank}</span><span className='min-w-0 flex-1'><strong className='block truncate text-fg'>{r.name}{r.fanId === fanId && ' (you)'}</strong><span className='text-sm text-muted'>{r.exact} exact of {r.played}</span></span><strong className='text-lg text-fg'>{r.points}</strong></li>;
  return <>
    <div role='group' aria-label='Period' className='mb-4 flex flex-wrap gap-2'>{([['month', 'This month'], ['all', 'All time']] as const).map(([k, v]) => <button key={k} type='button' aria-pressed={period === k} onClick={() => setPeriod(k)} className='choice'>{v}</button>)}</div>
    {!data ? <Waiting failed={failed} onRetry={reload} /> : !data.top.length ? <Nothing>No points yet. The table fills in after the next result.</Nothing> : <>
      {data.top.length > 2 && <ol aria-label='Top three' className='podium mx-auto mb-4 max-w-3xl'>{data.top.slice(0, 3).map((r, i) => <li key={r.fanId} className={`podium-${i + 1}`}><b className='mb-3 block px-1 text-center text-sm text-fg wrap-anywhere sm:text-xl'>{r.name}{r.fanId === fanId && ' (you)'}</b><span className='podium-step' style={{ background: splitColors(r.name, 160, 62) }}><b className='font-display text-4xl leading-none font-black sm:text-8xl'><span className='sr-only'>Rank </span>{r.rank}</b><span className='text-center text-sm font-semibold sm:text-base'><b className='block font-display text-sm whitespace-nowrap tabular-nums sm:text-2xl'>{r.points} {r.points === 1 ? 'pt' : 'pts'}</b><span className='sr-only sm:not-sr-only'>{r.exact} exact of {r.played}</span></span></span></li>)}</ol>}
      {data.top.length !== 3 && <ol className={`${panel} divide-y divide-line overflow-hidden`}>{data.top.slice(data.top.length > 2 ? 3 : 0).map(line)}</ol>}
      {data.me && !data.top.some(r => r.fanId === data.me!.fanId) && <ol className={`${panel} mt-3 overflow-hidden`}>{line(data.me)}</ol>}
    </>}
  </>;
}

export function PredictionsPage({ onNavigate }: PageProps) {
  const { fan, setFan } = useFan();
  const { data, failed, reload } = useLoad<{ open: Open[]; past: Past[] }>('/api/public/predictions');
  const [view, setView] = useState<View>('play');
  const [waiting, setWaiting] = useState<{ id: string; score: Score } | null>(null);
  const [message, setMessage] = useState('');

  const save = async (id: string, score: Score) => {
    setMessage('');
    try {
      await api.put(`/api/fan/predictions/${id}`, score);
    } catch (err) {
      setMessage((err as Error).message);
    }
    reload();
  };
  // A pick made before signing in is kept, then saved once the account is ready.
  const pick = (id: string, score: Score) => (fan ? save(id, score) : setWaiting({ id, score }));
  const joined = (next: typeof fan) => {
    setFan(next);
    if (waiting) save(waiting.id, waiting.score);
    else reload();
    setWaiting(null);
  };

  return (
    <div className='max-w-4xl'>
      <Heading title='Predictions'>Call the score before each match. {POINTS.exact} points for the exact score, {POINTS.winner} for the right winner. Free to play.</Heading>
      <div className='mb-6 flex flex-wrap items-center gap-2'>
        <div role='group' aria-label='Show' className='flex flex-wrap gap-2'>{(Object.keys(VIEWS) as View[]).map(v => <button key={v} type='button' aria-pressed={view === v} onClick={() => setView(v)} className='choice'>{VIEWS[v]}</button>)}</div>
        {fan && <button type='button' onClick={() => onNavigate('/account')} className={plainButton}>{fan.displayName}</button>}
      </div>
      {message && <p role='alert' className={`${panel} mb-4 p-4 text-fg`}>{message}</p>}
      {fan === null && (waiting || view === 'mine') && <div className='mb-6 max-w-lg'><FanForm key={waiting ? 'pick' : 'mine'} title={waiting ? 'Save your pick' : 'See your results'} onDone={joined}>Create a free account to keep your picks and climb the table.</FanForm></div>}
      {view === 'board' ? <Leaderboard fanId={fan?.id} />
        : !data ? <Waiting failed={failed} onRetry={reload} />
          : view === 'play' ? (data.open.length
            ? <div className='space-y-4'>{data.open.map(item => <OpenMatch key={item.match.id} item={waiting?.id === item.match.id ? { ...item, pick: waiting.score, votes: { total: 0, forA: 0 } } : item} onPick={score => pick(item.match.id, score)} />)}</div>
            : <Nothing>No matches are open for predictions right now.</Nothing>)
            : fan && (data.past.length
              ? <ul className={`${panel} divide-y divide-line`}>{data.past.map(({ match: m, pick: p, points }) => <li key={m.id} className='flex items-center gap-4 px-4 py-3'><button type='button' onClick={() => onNavigate(`/matches/${m.id}`)} className='min-w-0 flex-1 text-left'><strong className='block text-fg'>{m.teamAName} vs {m.teamBName}</strong><span className='text-sm text-muted'>You said {p.scoreA}-{p.scoreB}{points !== null && `, it ended ${m.scoreA}-${m.scoreB}`}</span></button><strong className={points ? 'text-ok' : 'text-muted'}>{points === null ? (m.status === 'completed' || m.status === 'live' || m.status === 'pending-result' || m.status === 'scheduled' ? 'Pending' : 'No points') : `+${points}`}</strong></li>)}</ul>
              : <Nothing>Your picks show up here once their matches start.</Nothing>)}
    </div>
  );
}
