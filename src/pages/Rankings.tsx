import { useEffect, useState } from 'react';
import { Choices, Empty, Loading, PageHead, PlayerAvatar, TeamAvatar } from '../components/ui';
import { Select, type Option } from '../components/controls';
import { tableRow } from '../../backend/features/match-stats';
import { Form } from '../features/MatchPage';
import type { PublicMatch } from '../features/types';
import { useLoad } from '../features/ui';
import { Podium } from '../components/match-night';
import { EmailUpdatesLink } from '../features/EmailUpdatesPage';
import { api } from '../lib/api';
import { withTier } from '../lib/format';
import { Link } from '../lib/router';
import type { Tournament } from '../lib/types';

const COLUMNS: [string, string][] = [['Points', 'Ranking points'], ['MP', 'Matches played'], ['MW', 'Matches won'], ['ML', 'Matches lost'], ['Win %', 'Share of matches won'], ['Maps W', 'Maps won'], ['Maps L', 'Maps lost'], ['Last five', 'Last five results, newest on the right']];

function Explainers() {
  const { data } = useLoad<{ settings: { points: Record<string, number> } }>('/api/public/settings');
  const finishes = Object.entries(data?.settings.points ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className='mt-12 space-y-2'>
      <details className='fold'>
        <summary>How teams earn points</summary>
        <div className='px-5 pt-1 pb-6'>
          <p className='max-w-[65ch] text-muted'>A team earns points for how far it goes in each tournament. Bigger tournaments multiply them.</p>
          {finishes.length > 0 && <dl className='mt-4 grid max-w-xl gap-x-10 sm:grid-cols-2'>{finishes.map(([finish, points]) => <div key={finish} className='flex justify-between gap-4 border-b border-line py-2'><dt>{finish}</dt><dd className='font-bold tabular-nums'>{points}</dd></div>)}</dl>}
          <Link to='/how-rankings-work' className='text-link mt-3'>How rankings work</Link>
        </div>
      </details>
      <details className='fold'>
        <summary>Teams on the same points</summary>
        <p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>Teams on the same points are listed alphabetically. Matches and maps won do not change the order.</p>
      </details>
      <details className='fold'>
        <summary>What the columns mean</summary>
        <dl className='grid max-w-2xl gap-x-10 px-5 pt-1 pb-6 sm:grid-cols-2'>{COLUMNS.map(([short, long]) => <div key={short} className='flex gap-4 border-b border-line py-2'><dt className='w-20 shrink-0 font-bold'>{short}</dt><dd className='text-muted'>{long}</dd></div>)}</dl>
      </details>
    </div>
  );
}

export function Rankings({ tournaments }: { tournaments: Tournament[] }) {
  const [seasons, setSeasons] = useState<any[]>([]);
  const [seasonId, setSeasonId] = useState('');
  const [tier, setTier] = useState('All');
  const [mode, setMode] = useState('teams');
  const results = useLoad<{ matches: PublicMatch[] }>('/api/public/matches');
  const [data, setData] = useState<any>({ teams: [], players: [], history: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/public/seasons').then(r => {
      const list = r.data.seasons || [];
      setSeasons(list);
      const active = list.find((s: any) => s.status === 'active');
      if (active) setSeasonId(active.id);
    }).catch(() => {});
  }, []);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams();
    if (seasonId) query.set('seasonId', seasonId);
    if (tier !== 'All') query.set('tier', tier);
    api.get(`/api/public/rankings?${query}`)
      .then(r => { if (live) setData({ teams: [], players: [], history: [], ...r.data }); })
      .catch((e: any) => { if (live) setError(e?.message || 'Rankings could not be loaded.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [seasonId, tier]);

  const events = data.history.flatMap((h: any) => h.events.map((e: any) => ({ ...e, teamId: h.teamId, teamName: h.teamName })));

  // Only matches that count here: tournaments that give points, in the chosen season.
  const counted = new Set(tournaments.filter(t => t.ranked !== false && (!seasonId || t.seasonId === seasonId)).map(t => t.id));
  const matches = (results.data?.matches ?? []).filter(m => counted.has(m.tournamentId));

  return (
    <div>
      <PageHead title='Africa rankings' subtitle='Points earned by teams and players across Gamersify tournaments.'>
        <div className='flex w-full flex-wrap items-end gap-3 sm:w-auto'>
          <Select plain className='min-w-0 flex-[1.7] sm:w-60 sm:flex-none' label='Season' value={seasonId} onChange={setSeasonId} options={[['', 'All time'], ...seasons.map(s => [s.id, s.status === 'active' ? `${s.name} (current)` : s.name] as Option)]} />
          <Select plain className='min-w-0 flex-1 sm:w-44 sm:flex-none' label='Tier' value={tier} onChange={setTier} options={[['All', 'All tiers'], ['Tier 1', 'Tier 1'], ['Tier 2', 'Tier 2']]} />
        </div>
      </PageHead>
      <Choices label='Show' value={mode} onChange={setMode} options={[['teams', 'Teams'], ['players', 'Players'], ['history', 'Points history']]} />
      <div className='mb-8' />

      {loading ? <Loading text='Loading rankings' /> : error ? <Empty text={error} /> : mode === 'history' ? (
        events.length ? (
          <ul className='rounded-xl bg-panel p-2'>
            {events.map((e: any) => (
              <li key={`${e.teamId}${e.tournamentId}${e.createdAt}${e.placement}`}>
                <Link to={`/teams/${e.teamId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'>
                  <span className='min-w-0'><b className='block truncate'>{e.teamName}</b><span className='text-sm text-muted'>{e.placement}, {e.tournamentName || 'Tournament'}</span></span>
                  <b className='font-display text-xl tabular-nums'>+{e.points}</b>
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty text='Points history appears after a tournament is finalised.' />
      ) : mode === 'players' ? (
        data.players.length ? (
          <div tabIndex={0} role='region' aria-label='Player rankings' className='overflow-x-auto'>
            <table className='standings'>
              <thead><tr><th scope='col' className='stay'>Player</th><th scope='col' className='text-start'>Team</th><th scope='col'>Points</th></tr></thead>
              <tbody>{data.players.map((p: any, i: number) => (
                <tr key={p.id}>
                  <th scope='row' className='stay font-normal'><Link to={`/players/${p.id}`} className='flex min-h-11 items-center gap-3'><span className='w-8 shrink-0 text-center font-display text-lg font-bold'>{i + 1}</span><PlayerAvatar player={p} /><b className='wrap-anywhere'>{p.inGameName}</b></Link></th>
                  <td className='text-start text-muted'>{p.teamName || 'Free agent'}</td>
                  <td className='font-display text-lg font-bold'>{p.points}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <Empty text='No players are ranked for this selection yet.' />
      ) : data.teams.length ? (
        <>
        {data.teams.length > 2 && <div className='mx-auto mb-10 max-w-4xl'><Podium teams={data.teams} /></div>}
        <div tabIndex={0} role='region' aria-label='Team rankings' className='overflow-x-auto'>
          <table className='standings'>
            <thead><tr><th scope='col' className='stay'>Team</th>{COLUMNS.map(([short, long]) => <th key={short} scope='col'><abbr title={long} className='no-underline'>{short}</abbr></th>)}</tr></thead>
            <tbody>{data.teams.map(withTier).map((t: any, i: number) => {
              const row = tableRow(t.id, matches);
              return (
                <tr key={t.id}>
                  <th scope='row' className='stay font-normal'>
                    <Link to={`/teams/${t.id}`} className='flex min-h-11 items-center gap-3'>
                      <span className='w-7 shrink-0 text-center font-display text-lg font-bold sm:w-8'>{i + 1}</span><TeamAvatar team={t} size='h-9 w-9 sm:h-11 sm:w-11' />
                      <span className='w-28 min-w-0 sm:w-auto'><b className='line-clamp-2 leading-tight'>{t.name}</b><span className='hidden text-sm text-muted sm:block'>{t.region || 'Africa'}, {t.tier}</span></span>
                    </Link>
                  </th>
                  <td className='font-display text-lg font-bold'>{t.points}</td><td>{row.played}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.played ? `${row.winRate}%` : '–'}</td><td>{row.mapsWon}</td><td>{row.mapsLost}</td>
                  <td className='whitespace-nowrap'>{row.form.length ? <Form results={row.form} /> : '–'}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <Explainers />
        <div className='mt-6'><EmailUpdatesLink /></div>
        </>
      ) : <Empty text='No teams are ranked for this selection yet.' />}
    </div>
  );
}
