import { Input } from '../components/controls';
import { useContext, useState, type FormEvent } from 'react';
import { MyTeamContext, roomPath } from '../components/ui';
import { Countdown } from '../components/match-night';
import { api } from '../lib/api';
import { versusColors } from '../lib/team-colors';
import { dayKey, FollowButton, formatDay, formatTime, isFinished, Logo, MatchRow, panel, plainButton, primaryButton, statusLabel, useLoad, Waiting } from './ui';
import { MapByMap, MatchPlayerStats, PlayerStatsForm, type MatchMap, type MatchStat } from './MatchPlayerStats';
import { SetMaps } from './PickBanPage';
import { share } from './share';
import { siteUrl } from '../lib/site';
import { Link } from '../lib/router';
import { stateOf, type PickBan } from '../../backend/features/pick-ban-rules';
import type { PageProps, PublicMatch, TeamRecord } from './types';

type Side = { record: TeamRecord; players: { id: string; inGameName: string; role: string; country: string }[] } | null;
type MatchData = { match: PublicMatch; teamA: Side; teamB: Side; headToHead: { meetings: PublicMatch[]; winsA: number; winsB: number } | null; playerStats: MatchStat[]; maps: MatchMap[]; pickBan: PickBan | null };

export function Form({ results }: { results: ('W' | 'L')[] }) {
  if (!results.length) return <span className='text-muted'>No matches yet</span>;
  return <span className='inline-flex justify-center gap-0.5'>{results.map((r, i) => <span key={i} title={r === 'W' ? 'Won' : 'Lost'} className={`grid h-6 w-4.5 place-items-center text-xs sm:h-7 sm:w-6 font-bold ${r === 'W' ? 'bg-ok text-ink' : 'bg-raised text-muted'}`}>{r}</span>)}</span>;
}

function ScheduleForm({ match, onSaved }: { match: PublicMatch; onSaved: () => void }) {
  const [value, setValue] = useState(() => match.scheduledAt ? `${dayKey(match.scheduledAt)}T${new Date(match.scheduledAt).toTimeString().slice(0, 5)}` : '');
  const [streamUrl, setStreamUrl] = useState(match.streamUrl);
  const [message, setMessage] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.put(`/api/admin/matches/${match.id}/schedule`, { scheduledAt: value ? new Date(value).toISOString() : null, streamUrl });
      setMessage('Match details saved.');
      onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  return (
    <form onSubmit={save} className={`${panel} mb-6 flex flex-wrap items-end gap-3 p-4`}>
      <Input label='Match time (admin only, your time zone)' className='flex-1 basis-60' type='datetime-local' value={value} onChange={setValue} />
      <Input label='Live stream link' className='flex-1 basis-60' type='url' value={streamUrl} placeholder='https://' onChange={setStreamUrl} />
      <button className={primaryButton}>Save</button>
      {message && <p role='status' className='w-full text-sm text-muted'>{message}</p>}
    </form>
  );
}

type Forecast = { a: { rating: number; rd: number }; b: { rating: number; rd: number }; chanceA: number; played: boolean };

// What the ratings said before the match, or say now when it has not been played.
function ChanceBar({ match: m }: { match: PublicMatch }) {
  const { data } = useLoad<{ forecast: Forecast | null }>(`/api/public/matches/${encodeURIComponent(m.id)}/forecast`);
  const f = data?.forecast;
  if (!f) return null;
  const side = (name: string, chance: number, rating: number, end = false) => <div className={`min-w-0 ${end ? 'text-end' : ''}`}><b className='font-display text-3xl font-black tabular-nums text-fg'>{chance}%</b><span className='block truncate font-semibold text-fg'>{name}</span><span className='text-sm text-muted'>Rating {rating}</span></div>;
  return (
    <section className={`${panel} mb-6 p-5`}>
      <h2 className='mb-3 font-display text-lg font-bold text-fg'>{f.played ? 'Chance of winning before the match' : 'Chance of winning'}</h2>
      <div className='flex justify-between gap-6'>{side(m.teamAName, f.chanceA, f.a.rating)}{side(m.teamBName, 100 - f.chanceA, f.b.rating, true)}</div>
      <div aria-hidden='true' style={versusColors(m.teamAName, m.teamBName)} className='mt-3 flex h-3 gap-0.5'><span style={{ width: `${f.chanceA}%`, background: 'var(--team-a)' }} /><span style={{ background: 'var(--team-b)' }} className='flex-1' /></div>
      <p className='mt-3 text-sm text-muted'>Worked out from both teams’ <Link to='/ratings' className='text-link'>ratings</Link>.</p>
    </section>
  );
}

export function MatchPage({ matchId, isAdmin, onNavigate }: PageProps & { matchId: string; isAdmin: boolean }) {
  const { data, failed, reload } = useLoad<MatchData>(`/api/public/matches/${encodeURIComponent(matchId)}`, 15000);
  const [shared, setShared] = useState('');
  const myTeam = useContext(MyTeamContext);
  const back = <button type='button' onClick={() => onNavigate('/matches')} className={`${plainButton} mb-5`}>All matches</button>;
  if (!data) return <>{back}<Waiting failed={failed} onRetry={reload} /></>;
  const { match: m, teamA, teamB, headToHead, playerStats, maps: recorded, pickBan } = data;
  const maps = m.mapResults.filter(r => r.teamAWins || r.teamBWins);
  const isMine = Boolean(myTeam) && [m.teamAId, m.teamBId].includes(myTeam);
  const started = isFinished(m) || ['live', 'pending-result'].includes(m.status);

  const team = (name: string, logo: string, id: string | null) => (
    <div className='flex min-w-0 flex-col items-center gap-3 text-center'>
      <Logo name={name} url={logo} size='h-20 w-20 sm:h-28 sm:w-28' />
      <h2 className='line-clamp-3 w-full font-display text-sm font-bold text-fg wrap-anywhere sm:text-2xl'>{name}</h2>
      {id && <FollowButton teamId={id} name={name} />}
    </div>
  );
  const details = (name: string, side: Side) => (
    <section className={`${panel} min-w-0 p-5`}>
      <h3 className='text-lg font-display font-bold text-fg'>{name}</h3>
      {!side ? <p className='mt-2 text-muted'>This team is decided by an earlier match.</p> : <>
        <p className='mt-1 text-muted'>{side.record.wins} won, {side.record.losses} lost</p>
        <p className='mt-4 mb-2 text-sm font-semibold text-fg'>Last five results</p><Form results={side.record.form} />
        <p className='mt-4 text-sm font-semibold text-fg'>Roster</p>
        {side.players.length ? <ul className='mt-1 divide-y divide-line'>{side.players.map(p => <li key={p.id} className='flex justify-between gap-3 py-2 text-fg'><span className='truncate'>{p.inGameName}</span><span className='shrink-0 text-muted'>{p.role}</span></li>)}</ul> : <p className='mt-1 text-muted'>No players listed.</p>}
      </>}
    </section>
  );

  return (
    <div>
      {back}
      <section style={versusColors(m.teamAName, m.teamBName)} className='versus on-brand mb-6 p-5 text-fg sm:p-8'>
        <h1 className='sr-only'>{m.teamAName} against {m.teamBName}</h1>
        <p className='mb-6 text-center text-fg'><button type='button' onClick={() => onNavigate(`/tournaments/${m.tournamentId}`)} className='text-link'>{m.tournamentName}</button><br />{m.roundName}, best of {m.bestOf}</p>
        <div className='flex items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>{team(m.teamAName, m.teamALogo, m.teamAId)}</div>
          <div className='shrink-0 pt-4 text-center'>
            <p className='font-display text-3xl font-extrabold tabular-nums text-fg uppercase sm:text-6xl'>{started ? `${m.scoreA} : ${m.scoreB}` : 'vs'}</p>
            <p className={`mt-3 text-sm font-bold text-fg`}>{statusLabel(m.status)}</p>
          </div>
          <div className='min-w-0 flex-1'>{team(m.teamBName, m.teamBLogo, m.teamBId)}</div>
        </div>
        <p className='mt-6 text-center text-fg'>{m.timeConfirmed && m.date ? `${formatDay(m.date)}, ${formatTime(m.date)}` : 'Time to be set'}</p>
        {m.status === 'scheduled' && m.scheduledAt && <div className='mx-auto mt-5 max-w-lg'><Countdown to={m.scheduledAt} /></div>}
        <div className='mt-5 flex flex-wrap justify-center gap-3'>
          {m.streamUrl && <a href={m.streamUrl} target='_blank' rel='noopener noreferrer' className='button button-light'>{isFinished(m) ? 'Watch the replay' : 'Watch live'}</a>}
          {m.status === 'scheduled' && m.teamAId && m.teamBId && <button type='button' onClick={() => onNavigate('/predictions')} className={plainButton}>Predict the score</button>}
          {m.teamAId && m.teamBId && (isMine || isAdmin || !isFinished(m)) && <Link to={roomPath(m.id)} className={isMine ? 'button button-light' : plainButton}>{isMine ? 'Open match room' : 'Team managers'}</Link>}
          <button type='button' onClick={() => share(`${m.teamAName} ${started ? `${m.scoreA}-${m.scoreB}` : 'vs'} ${m.teamBName}`, siteUrl(`/matches/${m.id}`)).then(setShared)} className={plainButton}>Share</button>
        </div>
        {shared && <p role='status' className='mt-3 text-center text-sm'>{shared}</p>}
      </section>
      {isAdmin && <ScheduleForm match={m} onSaved={reload} />}
      {isAdmin && (teamA || teamB) && <PlayerStatsForm match={m} maps={recorded} games={pickBan?.done ? stateOf(pickBan).games : []} rosters={[...(teamA?.players ?? []), ...(teamB?.players ?? [])]} stats={playerStats} onSaved={reload} />}
      {pickBan && <section className='mb-6'><h2 className='mb-2 text-lg font-display font-bold text-fg'>Maps for this match</h2><div className={`${panel} px-4`}><SetMaps pickBan={pickBan} /></div></section>}
      <ChanceBar match={m} />
      {recorded.length > 0 && <MapByMap match={m} maps={recorded} />}
      <MatchPlayerStats match={m} stats={playerStats} maps={recorded} />
      {!recorded.length && maps.length > 0 && <section className='mb-6'><h2 className='mb-2 text-lg font-display font-bold text-fg'>Maps won by mode</h2><ul style={versusColors(m.teamAName, m.teamBName)} className='mode-scores'>{maps.map(r => <li key={r.mode} className='mode-score'><strong className={r.teamAWins > r.teamBWins ? '' : 'text-muted'}>{r.teamAWins}</strong><span className='mode'>{r.mode}</span><strong className={r.teamBWins > r.teamAWins ? '' : 'text-muted'}>{r.teamBWins}</strong></li>)}</ul></section>}
      <div className='mb-6 flex flex-col gap-4 md:flex-row'><div className='min-w-0 flex-1'>{details(m.teamAName, teamA)}</div><div className='min-w-0 flex-1'>{details(m.teamBName, teamB)}</div></div>
      {headToHead && <section><h2 className='mb-2 text-lg font-display font-bold text-fg'>Past meetings</h2>
        {headToHead.meetings.length ? <><p className='mb-3 text-muted'>{m.teamAName} {headToHead.winsA}, {m.teamBName} {headToHead.winsB}</p><div className={`${panel} overflow-hidden`}>{headToHead.meetings.slice(0, 10).map(x => <MatchRow key={x.id} match={x} onNavigate={onNavigate} />)}</div></> : <p className='text-muted'>These teams have not met before.</p>}
      </section>}
    </div>
  );
}
