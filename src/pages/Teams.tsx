import { useEffect, useState } from 'react';
import { BackLink, Choices, Empty, Loading, PageHead, PlayerAvatar, Status, TeamAvatar } from '../components/ui';
import { Facts, SearchField } from '../components/page-parts';
import { api } from '../lib/api';
import { formatDateTime, withTier } from '../lib/format';
import { splitColors, versusColors } from '../lib/team-colors';
import { Link } from '../lib/router';
import type { Team, TeamDetailData } from '../lib/types';

export function Teams({ teams, loading }: { teams: Team[]; loading: boolean }) {
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('All');
  const tiers = Array.from(new Set(teams.map(t => t.tier))).sort();
  const term = search.trim().toLowerCase();
  const visible = teams.filter(t => (tier === 'All' || t.tier === tier)
    && (!term || [t.name, t.region, ...(t.roster || []).map(p => p.inGameName)].some(text => text?.toLowerCase().includes(term))));

  return (
    <div>
      <PageHead title='Teams' subtitle='Every registered team, with its roster, results and points.' />
      <div className='mb-6 flex flex-wrap items-center gap-4'>
        <SearchField label='Search teams' placeholder='Team, country or player' value={search} onChange={setSearch} />
        {tiers.length > 1 && <Choices label='Tier' value={tier} onChange={setTier} options={[['All', 'All tiers'], ...tiers.map(t => [t, t] as [string, string])]} />}
      </div>
      {visible.length ? (
        <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
          {visible.map(t => (
            <li key={t.id}>
              <Link to={`/teams/${t.id}`} style={versusColors(t.name)} className='card-link match-card h-full'>
                <span className='flex items-center gap-4'>
                  <TeamAvatar team={t} large />
                  <span className='min-w-0 flex-1'><b className='block truncate text-lg'>{t.name}</b><span className='text-sm text-muted'>{t.region || 'Africa'}, {t.tier}</span></span>
                  <span className='text-right'><b className='font-display text-2xl tabular-nums'>{t.points}</b><span className='block text-sm text-muted'>points</span></span>
                </span>
                <span className='mt-4 line-clamp-2 block text-sm text-muted'>{t.roster?.length ? t.roster.map(p => p.inGameName).join(', ') : 'Roster not published yet'}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : loading ? <Loading text='Loading teams' /> : <Empty text={teams.length ? 'No teams match your search.' : 'Teams appear here once they are registered.'} />}
    </div>
  );
}

export function TeamDetail({ id }: { id: string }) {
  const [data, setData] = useState<TeamDetailData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setData(null);
    setError('');
    api.get(`/api/public/teams/${id}`)
      .then(r => { if (live) setData({ ...r.data, team: withTier(r.data.team) }); })
      .catch((e: any) => { if (live) setError(e?.message || 'This team could not be loaded.'); });
    return () => { live = false; };
  }, [id]);

  const back = <BackLink to='/teams'>All teams</BackLink>;
  if (error) return <>{back}<Empty text={error} /></>;
  if (!data) return <>{back}<Loading text='Loading team' /></>;
  const { team, stats, tournamentHistory, pointsBreakdown } = data;

  return (
    <div className='space-y-12'>
      <div>
        {back}
        <div style={{ background: splitColors(team.name, 115, 64) }} className='poster flex flex-wrap items-center gap-6 p-6 sm:p-10'>
          <span className='rounded-2xl bg-black/30 p-3'><TeamAvatar team={team} size='h-24 w-24 text-3xl sm:h-32 sm:w-32 sm:text-5xl' /></span>
          <div className='min-w-0 flex-1'>
            <h1 className='font-display text-4xl font-bold wrap-anywhere sm:text-5xl'>{team.name}</h1>
            <p className='mt-2 text-lg font-semibold'>{team.region || 'Africa'}, {team.tier}</p>
          </div>
        </div>
      </div>
      <Facts items={[['Points', team.points], ['Best finish', stats.bestPlacement], ['Tournaments', stats.tournamentsPlayed], ['Matches', stats.matchesPlayed], ['Won and lost', `${stats.wins}–${stats.losses}`], ['Win rate', `${stats.winRate}%`]]} />

      <div className='grid gap-12 lg:grid-cols-2'>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>Roster</h2>
          {team.roster?.length ? (
            <ul className='rounded-xl bg-panel p-2'>
              {team.roster.map((p, i) => (
                <li key={`${p.inGameName}-${i}`} className='flex items-center gap-4 p-3'>
                  <PlayerAvatar player={p} />
                  <span className='min-w-0 flex-1'><b className='block truncate'>{p.inGameName}</b><span className='text-sm text-muted'>{[p.realName, p.country].filter(Boolean).join(', ')}</span></span>
                  <span className='text-sm text-muted'>{p.role}</span>
                </li>
              ))}
            </ul>
          ) : <Empty text='This roster has not been published yet.' />}
        </section>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>Win rate by mode</h2>
          {stats.mapWinRates.length ? (
            <ul className='space-y-6 rounded-xl bg-panel p-5'>
              {stats.mapWinRates.map(item => (
                <li key={item.mode}>
                  <div className='flex items-baseline justify-between gap-3'><b>{item.mode}</b><span className='text-sm text-muted'>{item.wins} of {item.mapsPlayed} maps, <b className='text-fg tabular-nums'>{item.winRate}%</b></span></div>
                  <div className='mt-2 h-2 overflow-hidden rounded-full bg-raised'><div className='h-full rounded-full bg-brand' style={{ width: `${Math.min(100, item.winRate)}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <Empty text='Map results appear after the first completed match.' />}
        </section>
      </div>

      <div className='grid gap-12 lg:grid-cols-2'>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>Tournament history</h2>
          {tournamentHistory.length ? (
            <ul className='rounded-xl bg-panel p-2'>
              {tournamentHistory.map(t => (
                <li key={t.id}>
                  <Link to={`/tournaments/${t.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'>
                    <span className='min-w-0'><b className='block truncate'>{t.name}</b><span className='text-sm text-muted'>{formatDateTime(t.date)}</span></span>
                    <span className='text-right'>{t.status === 'completed' ? <b>{t.placement}</b> : <Status status={t.status} />}<span className='block text-sm text-muted'>{t.points} points</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty text='This team has not entered a tournament yet.' />}
        </section>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>How the points were earned</h2>
          {pointsBreakdown.length ? (
            <ul className='rounded-xl bg-panel p-2'>
              {pointsBreakdown.map((p, i) => (
                <li key={`${p.tournamentId}-${i}`} className='flex items-center justify-between gap-3 p-3'>
                  <span><b className='block'>{p.placement}</b><span className='text-sm text-muted'>{p.tournamentName ? `${p.tournamentName}, ` : ''}{p.basePoints} × {p.multiplier}</span></span>
                  <b className='font-display text-xl tabular-nums'>+{p.points}</b>
                </li>
              ))}
            </ul>
          ) : <Empty text='No points earned yet.' />}
        </section>
      </div>
    </div>
  );
}
