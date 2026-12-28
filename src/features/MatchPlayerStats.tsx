import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { MODES, playerTotals, type StatLine } from '../../backend/features/player-rules';
import { field, panel, primaryButton } from './ui';
import type { PublicMatch } from './types';

export type MatchStat = StatLine & { playerId: string; matchId: string; teamId: string; mode: string; name: string };
type Roster = { id: string; inGameName: string }[];
const FIELDS = ['maps', 'kills', 'deaths', 'assists'] as const;

export function MatchPlayerStats({ match: m, stats }: { match: PublicMatch; stats: MatchStat[] }) {
  if (!stats.length) return null;
  const table = (teamId: string | null, teamName: string) => {
    const rows = playerTotals(stats.filter(s => s.teamId === teamId).map(s => ({ ...s, teamName })));
    return rows.length > 0 && <div className={`${panel} min-w-0 overflow-x-auto p-3 sm:p-5`}><table className='w-full text-end tabular-nums'>
      <caption className='mb-2 text-start font-display font-bold text-fg'>{teamName}</caption>
      <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start font-semibold'>Player</th>{['K', 'D', 'A', 'K/D'].map((h, i) => <th key={h} scope='col' className='px-2 font-semibold'><abbr title={['Kills', 'Deaths', 'Assists', 'Kills for each death'][i]} className='no-underline'>{h}</abbr></th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.playerId} className='border-t border-line text-fg'><th scope='row' className='max-w-32 truncate py-2 text-start'>{r.name}</th>{[r.kills, r.deaths, r.assists, r.kd].map((n, i) => <td key={i} className={`px-2 ${i === 3 ? 'font-bold' : ''}`}>{n}</td>)}</tr>)}</tbody>
    </table></div>;
  };
  return <section className='mb-6'><h2 className='mb-2 font-display text-lg font-bold text-fg'>Player stats</h2><div className='grid gap-4 md:grid-cols-2'>{table(m.teamAId, m.teamAName)}{table(m.teamBId, m.teamBName)}</div></section>;
}

export function PlayerStatsForm({ match, rosters, stats, onSaved }: { match: PublicMatch; rosters: Roster; stats: MatchStat[]; onSaved: () => void }) {
  const [mode, setMode] = useState(MODES[0]);
  const [message, setMessage] = useState('');
  const saved = stats.filter(s => s.mode === mode);
  const players = [...rosters.map(p => ({ id: p.id, name: p.inGameName })), ...saved.filter(s => !rosters.some(p => p.id === s.playerId)).map(s => ({ id: s.playerId, name: s.name }))];
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      await api.put(`/api/admin/matches/${match.id}/player-stats`, { mode, rows: players.map(p => ({ playerId: p.id, ...Object.fromEntries(FIELDS.map(f => [f, form.get(`${p.id}-${f}`)])) })) });
      setMessage(`${mode} stats saved.`);
      onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  return (
    <details className={`${panel} mb-6 p-4`}><summary className='min-h-8 font-semibold text-fg'>Enter player stats (admin only)</summary>
      <label className='mt-3 block max-w-xs text-sm font-semibold text-fg'>Mode<select value={mode} onChange={e => { setMode(e.target.value); setMessage(''); }} className={`${field} mt-1`}>{MODES.map(x => <option key={x}>{x}</option>)}</select></label>
      <p className='mt-2 text-sm text-muted'>Add up every map of this mode in the match. Leave a player empty if they did not play.</p>
      <form key={mode} onSubmit={submit} className='mt-3'>
        <div className='overflow-x-auto'><table className='w-full'>
          <thead><tr className='text-start text-sm text-muted'><th scope='col' className='font-semibold'>Player</th>{FIELDS.map(f => <th key={f} scope='col' className='px-1 font-semibold capitalize'>{f}</th>)}</tr></thead>
          <tbody>{players.map(p => { const row = saved.find(s => s.playerId === p.id); return <tr key={p.id}><th scope='row' className='max-w-28 truncate py-1 pe-2 text-start text-fg'>{p.name}</th>{FIELDS.map(f => <td key={f} className='p-1'><input name={`${p.id}-${f}`} aria-label={`${p.name} ${f}`} type='number' inputMode='numeric' min={0} max={f === 'maps' ? 5 : 500} defaultValue={row?.[f] ?? ''} className={`${field} min-w-14 px-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`} /></td>)}</tr>; })}</tbody>
        </table></div>
        <button className={`${primaryButton} mt-3`}>Save {mode} stats</button>{message && <p role='status' className='mt-2 text-fg'>{message}</p>}
      </form>
    </details>
  );
}
