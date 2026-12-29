import { TryReader } from './TryReader';
import { confirm } from '../components/confirm';
import { useState } from 'react';
import { ChevronDownIcon } from '../components/icons';
import { Input, Select, Status } from '../components/ui';
import { isFinished, Nothing, plainButton, primaryButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatDateTime, inPlayOrder, roundLabel, toDateTimeInput, withTeamNames } from '../lib/format';
import { adminPath } from '../lib/navigation';
import { Link, navigate } from '../lib/router';
import type { Match } from '../lib/types';
import { MatchPickBan, type PickBans } from './PickBan';
import { Block, Button, columns, useAdmin, useForm } from './kit';

const modes = ['Hardpoint', 'Search and Destroy', 'Control'];
const statuses: [string, string][] = [
  ['scheduled', 'Not played yet'], ['check-in', 'Check-in open'], ['ready', 'Teams ready'], ['live', 'Live now'], ['pending-result', 'Awaiting result'], ['disputed', 'Disputed'],
  ['completed', 'Final result'], ['forfeit', 'Final, by forfeit'], ['no-show', 'Final, a team did not show up'], ['disqualified', 'Final, by disqualification'],
];
const finals = ['completed', 'forfeit', 'no-show', 'disqualified'];
// The bracket fills these in by itself.
const automatic = ['bye', 'locked', 'cancelled'];

function ResultForm({ match: m, onSaved }: { match: Match; onSaved: () => void }) {
  const { run, fail, busy } = useAdmin();
  const nameA = m.teamAName!, nameB = m.teamBName!;
  const { values, field, setValues } = useForm({ scoreA: isFinished(m as any) || m.scoreA ? String(m.scoreA ?? '') : '', scoreB: isFinished(m as any) || m.scoreB ? String(m.scoreB ?? '') : '', status: m.status });
  const [maps, setMaps] = useState(() => Object.fromEntries(modes.map(mode => {
    const saved = m.mapResults?.find(r => r.mode === mode);
    return [mode, [String(saved?.teamAWins || ''), String(saved?.teamBWins || '')]];
  })));
  // Typing a score is nearly always the final result, so offer that. It can still be changed.
  const score = (key: 'scoreA' | 'scoreB') => ({ value: values[key], onChange: (value: string) => setValues(v => ({ ...v, [key]: value, status: finals.includes(v.status) || v.status === 'live' ? v.status : 'completed' })) });
  const setMap = (mode: string, side: number, value: string) => setMaps(all => ({ ...all, [mode]: all[mode].map((old, i) => (i === side ? value : old)) }));
  const save = async () => {
    const final = finals.includes(values.status);
    const a = Number(values.scoreA || 0), b = Number(values.scoreB || 0);
    if (final && a === b) return fail('A final result needs a winner, so the scores cannot be level. For a forfeit, give the team that goes through the higher score.');
    if (final && !await confirm(`Save ${nameA} ${a}, ${nameB} ${b} as the final result? ${a > b ? nameA : nameB} wins the match.`)) return;
    const mapResults = modes.map(mode => ({ mode, teamAWins: Number(maps[mode][0] || 0), teamBWins: Number(maps[mode][1] || 0) }));
    if (await run(() => api.put(`/api/admin/matches/${m.id}`, { scoreA: a, scoreB: b, status: values.status, mapResults, reason: `${nameA} ${a}, ${nameB} ${b}` }), final ? 'Final result saved.' : 'Match saved.')) onSaved();
  };
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} className='space-y-4'>
      <div className='grid grid-cols-2 gap-4'>
        <Input label={nameA} type='number' min='0' inputMode='numeric' {...score('scoreA')} />
        <Input label={nameB} type='number' min='0' inputMode='numeric' {...score('scoreB')} />
      </div>
      <Select label='Status' options={statuses} {...field('status')} />
      <details>
        <summary className='flex min-h-11 items-center font-semibold text-fg underline underline-offset-4'>Maps won in each mode (optional)</summary>
        <div className='mt-2 grid gap-4 md:grid-cols-3'>{modes.map(mode => (
          <fieldset key={mode} className='min-w-0'>
            <legend className='mb-1.5 text-sm font-semibold text-fg'>{mode}</legend>
            <div className='grid grid-cols-2 gap-2'>{[nameA, nameB].map((name, side) => (
              <label key={side} className='min-w-0 text-sm text-muted'><span className='block truncate'>{name}</span><input type='number' min='0' max='5' inputMode='numeric' value={maps[mode][side]} onChange={e => setMap(mode, side, e.target.value)} className='control mt-1' /></label>
            ))}</div>
          </fieldset>
        ))}</div>
      </details>
      <button disabled={busy} className={primaryButton}>{busy ? 'Saving…' : 'Save result'}</button>
    </form>
  );
}

function ScheduleForm({ match: m, onSaved }: { match: Match; onSaved: () => void }) {
  const { run } = useAdmin();
  const { values, field } = useForm({ scheduledAt: toDateTimeInput(m.scheduledAt), streamUrl: m.streamUrl ?? '' });
  const save = async () => {
    const body = { scheduledAt: values.scheduledAt ? new Date(values.scheduledAt).toISOString() : null, streamUrl: values.streamUrl };
    if (await run(() => api.put(`/api/admin/matches/${m.id}/schedule`, body), 'Match time and stream saved.')) onSaved();
  };
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} className='space-y-4'>
      <div className={columns}>
        <Input label='Match time, in your time zone' type='datetime-local' {...field('scheduledAt')} />
        <Input label='Live stream link' type='url' placeholder='https://' {...field('streamUrl')} />
      </div>
      <button className={plainButton}>Save time and stream</button>
    </form>
  );
}

function MatchItem({ match: m, pickBans, onPickBan, onSaved }: { match: Match; pickBans: PickBans | null; onPickBan: () => void; onSaved: () => void }) {
  const { isOwner, run } = useAdmin();
  const [open, setOpen] = useState(false);
  // Until the saved match is loaded again, the forms would hold the old score, and saving would bring it back.
  const [savedOver, setSavedOver] = useState<string | null>(null);
  const saved = () => { setSavedOver(m.updatedAt ?? null); onSaved(); };
  const ready = Boolean(m.teamAId && m.teamBId);
  const editable = ready && !automatic.includes(m.status);
  const played = isFinished(m as any) || ['live', 'pending-result', 'disputed'].includes(m.status);
  const remove = async () => {
    if (!await confirm('Delete this match? ' + (['league', 'group', 'swiss'].includes(m.bracket ?? '') ? 'It no longer counts in the table.' : 'The bracket will have a gap where it was.'))) return;
    if (await run(() => api.delete(`/api/admin/matches/${m.id}`), 'Match deleted.')) onSaved();
  };
  const summary = <>
    <span className='min-w-0 flex-1 basis-52 text-start wrap-anywhere'>
      <b className='block text-fg'>{m.teamAName} {played && <span className='tabular-nums'>{m.scoreA}</span>} <span className='font-normal text-muted'>against</span> {m.teamBName} {played && <span className='tabular-nums'>{m.scoreB}</span>}</b>
      <span className='text-sm text-muted'>Match {m.matchNumber}{m.scheduledAt && `, ${formatDateTime(m.scheduledAt)}`}</span>
    </span>
    <Status status={m.status} />
  </>;
  if (!editable) return <li className='flex flex-wrap items-center gap-3 p-3'>{summary}</li>;
  return (
    <li>
      <button type='button' aria-expanded={open} onClick={() => setOpen(v => !v)} className='row-link grid-cols-[minmax(0,1fr)_auto]'><span className='flex flex-wrap items-center gap-3'>{summary}</span><ChevronDownIcon size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} /></button>
      {open && (savedOver !== null && savedOver === m.updatedAt ? <p role='status' className='p-5 text-muted'>Loading…</p> :
        <div className='space-y-8 p-3 pt-2 sm:p-5'>
          <ResultForm key={`result${m.updatedAt}`} match={m} onSaved={() => { setOpen(false); saved(); }} />
          <ScheduleForm key={`time${m.updatedAt}`} match={m} onSaved={saved} />
          {pickBans && <MatchPickBan match={m} state={pickBans} onChange={onPickBan} />}
          <div className='flex flex-wrap gap-2'><Link to={`/matches/${m.id}`} className={plainButton}>Public page</Link>{isOwner && <Button danger onClick={remove}>Delete match</Button>}</div>
        </div>
      )}
    </li>
  );
}

function BracketMatches({ tournamentId }: { tournamentId: string }) {
  const { teams, refresh } = useAdmin();
  const { data, failed, reload } = useLoad<{ matches: Match[] }>(`/api/public/tournaments/${tournamentId}/bracket`);
  const pickBans = useLoad<PickBans>(`/api/admin/tournaments/${tournamentId}/pick-bans`, 15000);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const matches = withTeamNames(inPlayOrder(data.matches), teams);
  if (!matches.length) return <Nothing>The matches have not been drawn yet. Draw them from the Tournaments section.</Nothing>;
  const saved = () => { reload(); refresh(); };
  const rounds = [...new Set(matches.map(m => `${m.bracket || 'winners'}:${m.round}`))];
  return <>{rounds.map(key => {
    const inRound = matches.filter(m => `${m.bracket || 'winners'}:${m.round}` === key);
    return <Block key={key} title={roundLabel(inRound[0])}><ul className='space-y-2'>{inRound.map(m => <MatchItem key={m.id} match={m} pickBans={pickBans.data} onPickBan={pickBans.reload} onSaved={saved} />)}</ul></Block>;
  })}</>;
}

export const Matches = ({ id }: { id: string }) => <div className='space-y-8'><Drawn id={id} /><TryReader /></div>;

function Drawn({ id }: { id: string }) {
  const { tournaments, loading, sections } = useAdmin();
  if (loading) return <Waiting failed='' onRetry={() => {}} />;
  const drawn = tournaments.filter(t => ['ongoing', 'completed'].includes(t.status)).sort((a, b) => Number(b.status === 'ongoing') - Number(a.status === 'ongoing'));
  const chosen = tournaments.find(t => t.id === id) ?? drawn[0];
  if (!chosen) return <Nothing>Matches appear here once a tournament is drawn.{sections.includes('tournaments') && <span className='mt-3 block'><Link to={adminPath('tournaments')} className='text-link'>Go to tournaments</Link></span>}</Nothing>;
  const options = drawn.some(t => t.id === chosen.id) ? drawn : [chosen, ...drawn];
  return (
    <div className='space-y-6'>
      <div className='max-w-md'><Select label='Tournament' value={chosen.id} onChange={next => navigate(adminPath('matches', next))} options={options.map(t => [t.id, t.status === 'completed' ? `${t.name} (finished)` : t.name])} /></div>
      <BracketMatches key={chosen.id} tournamentId={chosen.id} />
    </div>
  );
}
