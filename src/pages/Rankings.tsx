import { useState } from 'react';
import { ModeNav } from '../components/page-parts';
import { Empty, PageHead, PlayerAvatar, TeamAvatar } from '../components/ui';
import { Select, type Option } from '../components/controls';
import { tableRow } from '../../backend/features/match-stats';
import { FINISHES, royalePoints, type RoyaleEvent, type RoyaleRow } from '../../backend/features/royale-ranking';
import { Form } from '../features/MatchPage';
import type { PublicMatch } from '../features/types';
import { useLoad, Waiting } from '../features/ui';
import { Podium } from '../components/match-night';
import { EmailUpdatesLink } from '../features/EmailUpdatesPage';
import { teamPlace, withTier } from '../lib/format';
import { Link } from '../lib/router';
import type { Team, Tournament } from '../lib/types';
import { NotFound } from './Info';

export type RankedMode = 'multiplayer' | 'royale';
export type RankingView = 'teams' | 'players' | 'history';
type Season = { id: string; name: string; status: string; startDate: string | null; endDate: string | null };
type RankedTeam = Team & { tierName: string };
type RankedPlayer = { id: string; inGameName: string; teamName: string; points: number };
type Column = [short: string, long: string];

const MULTIPLAYER: Column[] = [['Points', 'Ranking points'], ['MP', 'Matches played'], ['MW', 'Matches won'], ['ML', 'Matches lost'], ['Win %', 'Share of matches won'], ['Maps W', 'Maps won'], ['Maps L', 'Maps lost'], ['Last five', 'Last five results, newest on the right']];
const ROYALE: Column[] = [['Points', 'Ranking points'], ['Events', 'Tournaments played'], ['Titles', 'Tournaments won'], ['LP', 'Lobbies played'], ['LW', 'Lobbies won'], ['Kills', 'Kills in every lobby']];

const pages: Record<string, [RankedMode, RankingView]> = {
  '/rankings': ['multiplayer', 'teams'], '/rankings/players': ['multiplayer', 'players'], '/rankings/history': ['multiplayer', 'history'],
  '/rankings/battle-royale': ['royale', 'teams'], '/rankings/battle-royale/players': ['royale', 'players'], '/rankings/battle-royale/history': ['royale', 'history'],
};

function Explainers({ mode }: { mode: RankedMode }) {
  const { data } = useLoad<{ settings: { points: Record<string, number>; royalePoints?: Record<string, number> } }>('/api/public/settings');
  const royale = mode === 'royale';
  const finishes: [string, number][] = !data ? [] : royale ? FINISHES.map(f => [f.name, royalePoints(data.settings.royalePoints)[f.name]]) : Object.entries(data.settings.points).sort((a, b) => b[1] - a[1]);
  return (
    <div className='mt-12 space-y-2'>
      <details className='fold'>
        <summary>How teams earn points</summary>
        <div className='px-5 pt-1 pb-6'>
          <p className='max-w-[65ch] text-muted'>{royale ? 'A team earns points for its final place in each Battle Royale tournament. They are separate from Multiplayer points.' : 'A team earns points for how far it goes in each tournament. Bigger tournaments multiply them.'}</p>
          {finishes.length > 0 && <dl className='mt-4 grid max-w-xl gap-x-10 sm:grid-cols-2'>{finishes.map(([finish, points]) => <div key={finish} className='flex justify-between gap-4 border-b border-line py-2'><dt>{finish}</dt><dd className='font-bold tabular-nums'>{points}</dd></div>)}</dl>}
          <Link to='/how-rankings-work' className='text-link mt-3'>How rankings work</Link>
        </div>
      </details>
      <details className='fold'>
        <summary>Teams on the same points</summary>
        <p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>{royale ? 'Teams on the same points are split by kills, then listed alphabetically.' : 'Teams on the same points are listed alphabetically. Matches and maps won do not change the order.'}</p>
      </details>
      <details className='fold'>
        <summary>What the columns mean</summary>
        <dl className='grid max-w-2xl gap-x-10 px-5 pt-1 pb-6 sm:grid-cols-2'>{(royale ? ROYALE : MULTIPLAYER).map(([short, long]) => <div key={short} className='flex gap-4 border-b border-line py-2'><dt className='w-20 shrink-0 font-bold'>{short}</dt><dd className='text-muted'>{long}</dd></div>)}</dl>
      </details>
    </div>
  );
}

function History({ events }: { events: RoyaleEvent[] }) {
  return (
    <ul className='bg-panel p-2'>
      {events.map(e => (
        <li key={`${e.teamId}${e.tournamentId}${e.createdAt}${e.placement}`}>
          <Link to={`/teams/${e.teamId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'>
            <span className='min-w-0'><b className='block truncate'>{e.teamName}</b><span className='text-sm text-muted'>{e.placement}, {e.tournamentName || 'Tournament'}</span></span>
            <b className='font-display text-xl tabular-nums'>+{e.points}</b>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PlayerTable({ players }: { players: RankedPlayer[] }) {
  return (
    <div tabIndex={0} role='region' aria-label='Player rankings' className='overflow-x-auto'>
      <table className='standings'>
        <thead><tr><th scope='col' className='stay'>Player</th><th scope='col' className='text-start'>Team</th><th scope='col'>Points</th></tr></thead>
        <tbody>{players.map((p, i) => (
          <tr key={p.id}>
            <th scope='row' className='stay font-normal'><Link to={`/players/${p.id}`} className='flex min-h-11 items-center gap-3'><span className='w-8 shrink-0 text-center font-display text-lg font-bold'>{i + 1}</span><PlayerAvatar player={p as any} /><b className='wrap-anywhere'>{p.inGameName}</b></Link></th>
            <td className='text-start text-muted'>{p.teamName || 'Free agent'}</td>
            <td className='font-display text-lg font-bold'>{p.points}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function TeamTable({ mode, teams, matches }: { mode: RankedMode; teams: RankedTeam[]; matches: PublicMatch[] }) {
  const cells = (t: RankedTeam) => {
    if (mode === 'royale') {
      const row = t as RoyaleRow<RankedTeam>;
      return [row.tournaments, row.titles, row.lobbies, row.wins, row.kills];
    }
    const row = tableRow(t.id, matches);
    return [row.played, row.wins, row.losses, row.played ? `${row.winRate}%` : '–', row.mapsWon, row.mapsLost, row.form.length ? <Form results={row.form} /> : '–'];
  };
  return (
    <div tabIndex={0} role='region' aria-label='Team rankings' className='overflow-x-auto'>
      <table className='standings'>
        <thead><tr><th scope='col' className='stay'>Team</th>{(mode === 'royale' ? ROYALE : MULTIPLAYER).map(([short, long]) => <th key={short} scope='col'><abbr title={long} className='no-underline'>{short}</abbr></th>)}</tr></thead>
        <tbody>{teams.map(withTier).map((t, i) => (
          <tr key={t.id}>
            <th scope='row' className='stay font-normal'>
              <Link to={`/teams/${t.id}`} className='flex min-h-11 items-center gap-3'>
                <span className='w-7 shrink-0 text-center font-display text-lg font-bold sm:w-8'>{i + 1}</span><TeamAvatar team={t} size='h-9 w-9 sm:h-11 sm:w-11' />
                <span className='w-28 min-w-0 sm:w-auto'><b className='line-clamp-2 leading-tight'>{t.name}</b><span className='hidden text-sm text-muted sm:block'>{teamPlace(t)}, {t.tier}</span></span>
              </Link>
            </th>
            <td className='font-display text-lg font-bold'>{t.points}</td>{cells(t).map((cell, at) => <td key={at} className='whitespace-nowrap'>{cell}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

// One mode's season and tier choices and its table. The admin area shows the same one.
export function useRankings(mode: RankedMode, tournaments: Tournament[]) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [tier, setTier] = useState('All');
  const all = useLoad<{ seasons: Season[] }>('/api/public/seasons');
  // Battle Royale tournaments belong to a season by their date, so it needs one.
  const seasons = (all.data?.seasons ?? []).filter(s => mode === 'multiplayer' || s.startDate || s.endDate);
  const wanted = chosen ?? seasons.find(s => s.status === 'active')?.id ?? '';
  const seasonId = seasons.some(s => s.id === wanted) ? wanted : '';
  const query = new URLSearchParams({ ...(seasonId && { seasonId }), ...(tier !== 'All' && { tier }) });
  const { data, failed, reload } = useLoad<{ teams?: RankedTeam[]; players?: RankedPlayer[]; history?: any[] }>(!all.data && !all.failed ? null : `/api/public/rankings${mode === 'royale' ? '/battle-royale' : ''}?${query}`);
  const results = useLoad<{ matches: PublicMatch[] }>(mode === 'multiplayer' ? '/api/public/matches' : null);

  const filters = (
    <div className='flex w-full flex-wrap items-end gap-3 sm:w-auto'>
      <Select plain className='min-w-0 flex-[1.7] sm:w-60 sm:flex-none' label='Season' value={seasonId} onChange={setChosen} options={[['', 'All time'], ...seasons.map(s => [s.id, s.status === 'active' ? `${s.name} (current)` : s.name] as Option)]} />
      <Select plain className='min-w-0 flex-1 sm:w-44 sm:flex-none' label='Tier' value={tier} onChange={setTier} options={[['All', 'All tiers'], ['Tier 1', 'Tier 1'], ['Tier 2', 'Tier 2']]} />
    </div>
  );

  const show = (view: RankingView, withPodium = false) => {
    if (!data) return <Waiting failed={failed} onRetry={reload} />;
    const { teams = [], players = [], history = [] } = data;
    if (view === 'history') {
      const events: RoyaleEvent[] = mode === 'royale' ? history : history.flatMap(h => h.events.map((e: any) => ({ ...e, teamId: h.teamId, teamName: h.teamName })));
      return events.length ? <History events={events} /> : <Empty text='Points history appears after a tournament is finalised.' />;
    }
    if (view === 'players') return players.length ? <PlayerTable players={players} /> : <Empty text='No players are ranked for this selection yet.' />;
    if (!teams.length) return <Empty text={mode === 'royale' ? 'Teams are ranked here after the first Battle Royale tournament finishes.' : 'No teams are ranked for this selection yet.'} />;
    // Only matches that count here: tournaments that give points, in the chosen season.
    const counted = new Set(tournaments.filter(t => t.ranked !== false && (!seasonId || t.seasonId === seasonId)).map(t => t.id));
    const matches = (results.data?.matches ?? []).filter(m => counted.has(m.tournamentId));
    return <>
      {withPodium && teams.length > 2 && <div className='mx-auto mb-10 max-w-4xl'><Podium teams={teams} /></div>}
      <TeamTable mode={mode} teams={teams} matches={matches} />
    </>;
  };
  return { filters, show, ready: Boolean(data) };
}

function RankingPage({ path, mode, view, tournaments }: { path: string; mode: RankedMode; view: RankingView; tournaments: Tournament[] }) {
  const { filters, show, ready } = useRankings(mode, tournaments);
  const royale = mode === 'royale';
  return (
    <div>
      <ModeNav mode={mode} path={path} />
      <PageHead title={royale ? 'Battle Royale rankings' : 'Multiplayer rankings'} subtitle={view === 'players' ? 'Players have the points of the team they play for now.' : royale ? 'Points for every final place in Gamersify Battle Royale tournaments.' : 'Points teams have earned across Gamersify Multiplayer tournaments.'}>{filters}</PageHead>
      {show(view, true)}
      {ready && view !== 'history' && <><Explainers mode={mode} /><div className='mt-6'><EmailUpdatesLink /></div></>}
    </div>
  );
}

export function Rankings({ path, tournaments }: { path: string; tournaments: Tournament[] }) {
  const page = pages[path];
  if (!page) return <NotFound />;
  // A new mode starts again from its own seasons; the tabs of one mode keep the choices.
  return <RankingPage key={page[0]} path={path} mode={page[0]} view={page[1]} tournaments={tournaments} />;
}
