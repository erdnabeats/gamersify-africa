import { useState } from 'react';
import { Select, type Option } from '../components/controls';
import type { Duel } from '../../backend/features/scene-stats';
import { api } from '../lib/api';
import { Link, useSearch } from '../lib/router';
import { versusColors } from '../lib/team-colors';
import { FanForm, useFan } from './fan';
import { Block, formatShort, PerformanceNote, StatsTabs, two } from './stats-parts';
import { Heading, Nothing, useLoad, Waiting } from './ui';

type Data = { players: { id: string; name: string; teamName: string }[]; duel: Duel | null; votes: { a: number; b: number; mine: string | null } | null };
type Side = Duel['a'];

const ROWS: { label: string; value: (s: Side) => number | null; show?: (n: number) => string; low?: boolean }[] = [
  { label: 'Rating', value: s => s.rating?.rating ?? null },
  { label: 'Performance', value: s => s.performance, show: n => two(n) },
  { label: 'K/D', value: s => s.kd, show: n => two(n) },
  { label: 'Kills per map', value: s => s.killsPerMap },
  { label: 'Damage per map', value: s => s.damagePerMap },
  { label: 'Kills', value: s => s.kills },
  { label: 'Deaths', value: s => s.deaths, low: true },
  { label: 'Assists', value: s => s.assists },
  { label: 'Map MVPs', value: s => s.mvps },
  { label: 'Titles', value: s => s.titles },
  { label: 'Matches', value: s => s.matches },
  { label: 'Maps', value: s => s.maps },
];

export function DuelPage() {
  const [a, setA] = useSearch('a');
  const [b, setB] = useSearch('b');
  const { data, failed, reload } = useLoad<Data>(`/api/public/duel?${new URLSearchParams({ a, b })}`);
  const { fan, setFan } = useFan();
  const [waiting, setWaiting] = useState('');
  const [message, setMessage] = useState('');
  const vote = (id: string) => api.put('/api/fan/rivalries', { kind: 'players', teamId: id, otherId: id === a ? b : a }).then(() => { setMessage('Vote saved.'); setWaiting(''); reload(); }, (e: Error) => setMessage(e.message));
  const options = (other: string): Option[] => [['', 'Choose a player'], ...(data?.players ?? []).filter(p => p.id !== other).map(p => [p.id, p.teamName ? `${p.name}, ${p.teamName}` : p.name] as Option)];
  const duel = data?.duel;
  const votes = data?.votes;
  const total = votes ? votes.a + votes.b : 0;
  const side = (s: Side) => <Link to={`/players/${s.id}`} className='min-w-0 flex-1 text-center'><b className='block font-display text-xl leading-tight font-black wrap-anywhere sm:text-4xl'>{s.name}</b><span className='mt-1 block font-semibold'>{s.teamName || 'Free agent'}</span></Link>;
  const wins = (own: 'a' | 'b') => duel!.meetings.filter(m => m[own].kills > m[own === 'a' ? 'b' : 'a'].kills).length;
  return (
    <div>
      <Heading title='Head to head'>Two players side by side, and every match where they faced each other.</Heading>
      <StatsTabs current='/head-to-head' />
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !data.players.length ? <Nothing>No player stats yet. They appear here as admins record them after each match.</Nothing> : <>
        <div className='mb-8 grid gap-4 sm:grid-cols-2'><Select label='First player' value={a} onChange={id => { setMessage(''); setA(id); }} options={options(b)} /><Select label='Second player' value={b} onChange={id => { setMessage(''); setB(id); }} options={options(a)} /></div>
        {!duel ? <Nothing>Choose two players to compare them.</Nothing> : <div className='space-y-6'>
          <div style={versusColors(duel.a.teamName || duel.a.name, duel.b.teamName || duel.b.name)} className='versus on-brand flex items-center gap-4 text-fg px-4 py-10 sm:px-8'>{side(duel.a)}<span className='font-label text-2xl font-bold'>VS</span>{side(duel.b)}</div>
          <table className='standings'>
            <caption className='sr-only'>Head to head</caption>
            <thead><tr><th scope='col' className='w-1/3'>{duel.a.name}</th><th scope='col'><span className='sr-only'>Stat</span></th><th scope='col' className='w-1/3'>{duel.b.name}</th></tr></thead>
            <tbody>{ROWS.map(r => {
              const [x, y] = [r.value(duel.a), r.value(duel.b)];
              const better = (n: number | null, other: number | null) => n !== null && other !== null && (r.low ? n < other : n > other);
              const cell = (n: number | null, other: number | null) => <td className={`font-display text-lg ${better(n, other) ? 'font-black' : 'text-muted'}`}>{n === null ? '–' : r.show ? r.show(n) : n}{better(n, other) && <span className='sr-only'> (best)</span>}</td>;
              return <tr key={r.label}>{cell(x, y)}<th scope='row' className='text-sm font-normal text-muted'>{r.label}</th>{cell(y, x)}</tr>;
            })}</tbody>
          </table>
          <Block title='Who is better?'>
            <div className='flex gap-2'>{[duel.a, duel.b].map((s, i) => <button key={s.id} type='button' aria-pressed={votes?.mine === s.id} onClick={() => { setMessage(''); if (fan) vote(s.id); else setWaiting(s.id); }} className='toggle min-w-0 flex-1'><span className='truncate'>{s.name}{votes?.mine && total > 0 && `, ${Math.round(((i ? votes.b : votes.a) / total) * 100)}%`}</span></button>)}</div>
            <p className='mt-2 text-sm text-muted'>{total} {total === 1 ? 'vote' : 'votes'}</p>
            {waiting && !fan && <div className='mt-4 max-w-lg'><FanForm title='Save your vote' onDone={next => { setFan(next); vote(waiting); }}>You need a free fan account to vote.</FanForm></div>}
            {message && <p role='status' className='mt-2'>{message}</p>}
          </Block>
          <Block title='When they met' note={duel.together ? `They have also played ${duel.together} ${duel.together === 1 ? 'match' : 'matches'} on the same team` : undefined}>
            {!duel.meetings.length ? <p className='text-muted'>They have not faced each other yet.</p> : <>
              <p className='mb-3'>{`More kills: ${duel.a.name} ${wins('a')}, ${duel.b.name} ${wins('b')}`}</p>
              <ul className='divide-y divide-line'>{duel.meetings.map(m => <li key={m.id}><Link to={`/matches/${m.id}`} className='grid grid-cols-[1fr_minmax(0,1.6fr)_1fr] items-center gap-3 py-3 text-center hover:bg-raised'>
                {[m.a, m.b].map((s, i) => <span key={i} className={i ? 'order-3' : 'order-1'}><b className={`block font-display text-xl tabular-nums ${m.wonA === !i ? 'text-ok' : ''}`}>{s.kills}/{s.deaths}</b><span className='text-sm text-muted'>{two(s.performance)}</span></span>)}
                <span className='order-2 min-w-0'><b className='block text-sm wrap-anywhere'>{m.match}</b><span className='block text-sm text-muted'>{m.tournament}, {formatShort(m.at)}</span></span>
              </Link></li>)}</ul>
              <p className='mt-3 text-sm text-muted'>Kills and deaths in each match, with performance below. The winner of the match is in green.</p>
            </>}
          </Block>
          <PerformanceNote />
        </div>}
      </>}
    </div>
  );
}
