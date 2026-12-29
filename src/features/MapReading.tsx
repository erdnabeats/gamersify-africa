import { useEffect, useRef, useState } from 'react';
import { LIMITS, readingKey, type MapRead, type ReadLine, type RosterPlayer } from '../../backend/features/reading-rules';
import { Input, Select } from '../components/controls';
import { api } from '../lib/api';
import type { Shot } from './room-parts';
import { plainButton, useLoad } from './ui';

// `ask` are the lines nobody on the roster fitted, so the manager is asked who they are.
export type Reading = { key: string; lines: ReadLine[]; warnings: string[]; ask: number[] };
type Known = { on: boolean; roster: RosterPlayer[]; readings: { game: number; key: string; lines: ReadLine[] }[] } | null;
type Team = { id: string; name: string };

export const useReadings = (matchId: string, staff = false, version = '') => useLoad<NonNullable<Known>>(`/api/${staff ? 'admin' : 'manager'}/matches/${encodeURIComponent(matchId)}/readings${version && `?v=${encodeURIComponent(version)}`}`).data as Known;

const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

function Numbers({ team, lines, roster }: { team: Team; lines: ReadLine[]; roster: RosterPlayer[] }) {
  const own = lines.filter(l => l.teamId === team.id);
  if (!own.length) return null;
  const has = (key: 'score' | 'objective') => own.some(l => l[key] !== null);
  return (
    <div className='relative min-w-0 overflow-x-auto bg-raised p-3'>
      <table className='w-full text-end text-sm tabular-nums'>
        <caption className='mb-1 text-start font-bold text-fg'>{team.name}</caption>
        <thead><tr className='text-muted'><th scope='col' className='py-1 text-start font-semibold'>Player</th>{[['K', 'Kills'], ['D', 'Deaths'], ['A', 'Assists'], ...(has('score') ? [['PTS', 'Score in the game']] : []), ...(has('objective') ? [['OBJ', 'Time on the objective']] : [])].map(([head, title]) => <th key={head} scope='col' className='px-1.5 font-semibold'><abbr title={title} className='no-underline'>{head}</abbr></th>)}</tr></thead>
        <tbody>{own.map((l, i) => {
          const name = roster.find(p => p.id === l.playerId)?.name;
          return (
            <tr key={i} className='border-t border-line text-fg'>
              <th scope='row' className='max-w-32 py-2 text-start font-semibold'><span translate='no' className={`block truncate ${name ? '' : 'text-muted'}`}>{name ?? l.name}</span>{name ? l.mvp && <span className='text-ok'>MVP</span> : <span className='font-normal text-warn'>Left out</span>}</th>
              <td className='px-1.5'>{l.kills}</td><td className='px-1.5'>{l.deaths}</td><td className='px-1.5'>{l.assists}</td>
              {has('score') && <td className='px-1.5'>{l.score ?? '–'}</td>}{has('objective') && <td className='px-1.5'>{l.objective === null ? '–' : clock(l.objective)}</td>}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

const FIELDS = [['kills', 'Kills'], ['deaths', 'Deaths'], ['assists', 'Assists'], ['score', 'Score'], ['objective', 'Objective, seconds']] as const;

// Reads the screenshots of one map as soon as they are attached, and lets the manager put right what is wrong.
export function MapReader({ matchId, game, teams, known, shots, value, onChange, onFound }: { matchId: string; game: number; teams: [Team, Team]; known: Known; shots: Shot[]; value?: Reading; onChange: (reading?: Reading) => void; onFound: (found: MapRead) => void }) {
  const [state, setState] = useState<'idle' | 'reading' | 'failed'>('idle');
  const [failed, setFailed] = useState('');
  const [editing, setEditing] = useState(false);
  const paths = shots.map(s => s.path);
  const key = readingKey(paths);
  const latest = useRef('');

  const read = async () => {
    latest.current = key;
    setState('reading');
    try {
      const { data } = await api.post<MapRead>(`/api/manager/matches/${matchId}/readings/${game}`, { screenshots: paths });
      if (latest.current !== key) return;
      onChange({ key, lines: data.lines, warnings: data.warnings, ask: data.lines.flatMap((l, i) => (l.playerId ? [] : [i])) });
      onFound(data);
      setState('idle');
    } catch (err) {
      if (latest.current !== key) return;
      setFailed((err as Error).message);
      setState('failed');
    }
  };
  const ready = known !== null;
  useEffect(() => {
    if (!ready || value?.key === key) return;
    latest.current = key;
    setState('idle');
    setEditing(false);
    const saved = known.readings.find(r => r.game === game && r.key === key);
    if (saved) onChange({ key, lines: saved.lines, warnings: [], ask: [] });
    else { onChange(undefined); if (key && known.on) read(); }
  }, [key, ready]);

  if (!known || !key) return null;
  if (state === 'reading') return <p role='status' className='mt-3 text-muted'>Reading the player numbers from your screenshot. This takes a few seconds.</p>;
  if (state === 'failed') return <div role='alert' className='mt-3 text-fg'><p>{failed}</p><button type='button' onClick={read} className={`${plainButton} mt-3`}>Read it again</button></div>;
  if (!value) return null;

  const change = (index: number, part: Partial<ReadLine>) => onChange({ ...value, lines: value.lines.map((l, i) => (i === index ? { ...l, ...part } : l)) });
  const choices = (index: number) => {
    const line = value.lines[index];
    const taken = value.lines.filter((l, i) => i !== index && l.playerId).map(l => l.playerId);
    return [['', 'Not on the roster, leave out'], ...known.roster.filter(p => p.teamId === line.teamId && !taken.includes(p.id)).map(p => [p.id, p.name])] as [string, string][];
  };
  return (
    <div className='mt-4'>
      <h3 className='font-bold text-fg'>Player numbers from your screenshot</h3>
      <p className='mb-3 text-sm text-muted'>Check them before you send the result. They count as player stats once it is final.</p>
      {value.warnings.map(w => <p key={w} role='alert' className='mb-3 font-semibold text-warn'>{w}</p>)}
      {!editing && value.ask.length > 0 && <div className='mb-4 grid gap-4 sm:grid-cols-2'>{value.ask.map(i => <Select key={i} plain label={`Who is ${value.lines[i].name}?`} value={value.lines[i].playerId} onChange={playerId => change(i, { playerId })} options={choices(i)} />)}</div>}
      {editing ? teams.map(team => (
        <div key={team.id} className='mb-4'>
          <p className='font-bold text-fg'>{team.name}</p>
          <ul className='divide-y divide-line'>{value.lines.map((l, i) => l.teamId === team.id && (
            <li key={i} className='grid grid-cols-3 items-end gap-3 py-4 sm:grid-cols-6'>
              <Select plain label={l.name} className='col-span-3 sm:col-span-6' value={l.playerId} onChange={playerId => change(i, { playerId })} options={choices(i)} />
              {FIELDS.map(([field, label]) => <Input key={field} label={label} type='number' inputMode='numeric' step='any' min={0} max={LIMITS[field]} required={['kills', 'deaths', 'assists'].includes(field)} value={l[field] === null || Number.isNaN(l[field]) ? '' : String(l[field])} onChange={text => change(i, { [field]: text === '' ? null : Number(text) })} />)}
              <button type='button' aria-pressed={l.mvp} aria-label={`MVP: ${l.name}`} onClick={() => onChange({ ...value, lines: value.lines.map((x, n) => ({ ...x, mvp: n === i && !l.mvp })) })} className='toggle'>MVP</button>
            </li>
          ))}</ul>
        </div>
      )) : <div className='grid gap-3 xl:grid-cols-2'>{teams.map(team => <Numbers key={team.id} team={team} lines={value.lines} roster={known.roster} />)}</div>}
      <button type='button' onClick={() => setEditing(!editing)} className={`${plainButton} mt-3`}>{editing ? 'Done' : 'Correct the numbers'}</button>
    </div>
  );
}

// What was sent, for the other manager and the admins to look at.
export function SentNumbers({ game, teams, known }: { game: number; teams: [Team, Team]; known: Known }) {
  const reading = known?.readings.find(r => r.game === game);
  if (!known || !reading) return null;
  return <div className='mt-3 grid gap-3 xl:grid-cols-2'>{teams.map(team => <Numbers key={team.id} team={team} lines={reading.lines} roster={known.roster} />)}</div>;
}
