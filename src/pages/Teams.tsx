import { Fragment, useEffect, useState } from 'react';
import { BackLink, Choices, Empty, Loading, PageHead, Status, TeamAvatar } from '../components/ui';
import { Facts, SearchField } from '../components/page-parts';
import { Roster } from '../components/roster';
import { TeamStats } from '../features';
import { FollowButton, isFinished, MatchRow, useLoad } from '../features/ui';
import type { PublicMatch } from '../features/types';
import { api } from '../lib/api';
import { formatDateTime, teamPlace, withTier } from '../lib/format';
import { splitColors } from '../lib/team-colors';
import { Link, navigate } from '../lib/router';
import type { Team, TeamDetailData } from '../lib/types';

export function Teams({ teams, loading }: { teams: Team[]; loading: boolean }) {
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('All');
  const [open, setOpen] = useState('');
  const tiers = Array.from(new Set(teams.map(t => t.tier))).sort();
  const term = search.trim().toLowerCase();
  const visible = teams.filter(t => (tier === 'All' || t.tier === tier)
    && (!term || [t.name, t.country, t.region, ...(t.roster || []).map(p => p.inGameName)].some(text => text?.toLowerCase().includes(term))));

  return (
    <div>
      <PageHead title='Meet the teams' subtitle='Every registered team, with its roster, results and points.' />
      <div className='mb-8 flex flex-wrap items-end gap-x-8 gap-y-4'>
        <SearchField label='Search teams' placeholder='Team, country or player' value={search} onChange={setSearch} />
        {tiers.length > 1 && <Choices label='Tier' value={tier} onChange={setTier} options={[['All', 'All tiers'], ...tiers.map(t => [t, t] as [string, string])]} />}
      </div>
      {visible.length ? (
        <ul className='grid grid-flow-dense gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4'>
          {visible.map(t => (
            <Fragment key={t.id}>
              <li style={{ background: splitColors(t.name, 115, 58) }} className='team-card on-brand sm:min-h-[27rem]'>
                <TeamAvatar team={t} size='ghost' />
                <Link to={`/teams/${t.id}`} className='flex flex-1 items-center gap-5 p-5 -outline-offset-4! sm:flex-col sm:justify-center sm:pt-10 sm:text-center'>
                  <TeamAvatar team={t} size='h-20 w-20 sm:h-36 sm:w-36' />
                  <span className='min-w-0'>
                    <span className='label block text-lg leading-tight'>{teamPlace(t)}</span>
                    <b className='block font-display text-xl leading-tight font-extrabold wrap-anywhere sm:text-2xl'>{t.name}</b>
                    <span className='mt-2 block font-semibold tabular-nums'>{t.tier}, {t.points} points</span>
                  </span>
                </Link>
                <div className='p-3 pt-0'>
                  <button type='button' aria-expanded={open === t.id} aria-controls={open === t.id ? `roster-${t.id}` : undefined} aria-label={`${open === t.id ? 'Hide' : 'View'} the roster of ${t.name}`} onClick={() => setOpen(open === t.id ? '' : t.id)} className='button-quiet w-full'>{open === t.id ? 'Hide roster' : 'View roster'}</button>
                </div>
              </li>
              {open === t.id && (
                <li id={`roster-${t.id}`} className='arrive col-span-full bg-panel p-3 sm:p-5'>
                  <div className='mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2'><h2 className='font-display text-xl font-bold sm:text-2xl'>{t.name}</h2><Link to={`/teams/${t.id}`} className='text-link'>Results and points</Link></div>
                  <Roster team={t.name} players={t.roster ?? []} />
                </li>
              )}
            </Fragment>
          ))}
        </ul>
      ) : loading ? <Loading text='Loading teams' /> : <Empty text={teams.length ? 'No teams match your search.' : 'Teams appear here once they are registered.'} />}
    </div>
  );
}

export function TeamDetail({ id }: { id: string }) {
  const [data, setData] = useState<TeamDetailData | null>(null);
  const [error, setError] = useState('');
  const schedule = useLoad<{ matches: PublicMatch[] }>('/api/public/matches');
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
  const own = (schedule.data?.matches ?? []).filter(m => m.teamAId === id || m.teamBId === id);
  const next = own.find(m => !isFinished(m) && m.status !== 'cancelled');
  const recent = own.filter(isFinished).reverse().slice(0, 5);

  return (
    <div className='space-y-12'>
      <div>
        {back}
        <div style={{ background: splitColors(team.name, 115, 64) }} className='poster on-brand flex flex-wrap items-center gap-6 p-6 sm:p-10'>
          <TeamAvatar team={team} size='h-24 w-24 sm:h-40 sm:w-40' />
          <div className='min-w-0 flex-1 basis-48'>
            <h1 className='font-display text-4xl font-bold wrap-anywhere sm:text-5xl'>{team.name}</h1>
            <p className='mt-2 text-lg font-semibold'>{teamPlace(team)}, {team.tier}</p>
          </div>
          <FollowButton teamId={team.id} name={team.name} />
        </div>
      </div>
      <Facts items={[['Points', team.points], ['Best finish', stats.bestPlacement], ['Tournaments', stats.tournamentsPlayed], ['Matches', stats.matchesPlayed], ['Won and lost', `${stats.wins}–${stats.losses}`], ['Win rate', `${stats.winRate}%`]]} />

      <section>
        <h2 className='mb-5 font-display text-2xl font-bold sm:text-3xl'>Roster</h2>
        <Roster team={team.name} players={team.roster ?? []} />
      </section>

      <div className='grid gap-12 lg:grid-cols-2'>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>Matches</h2>
          {next || recent.length ? <div className='bg-panel'>{next && <MatchRow match={next} onNavigate={navigate} />}{recent.map(m => <MatchRow key={m.id} match={m} onNavigate={navigate} />)}</div> : <Empty text='No matches yet.' />}
        </section>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>Win rate by mode</h2>
          {stats.mapWinRates.length ? (
            <ul className='space-y-6 bg-panel p-5'>
              {stats.mapWinRates.map(item => (
                <li key={item.mode}>
                  <div className='flex items-baseline justify-between gap-3'><b>{item.mode}</b><span className='text-sm text-muted'>{item.wins} of {item.mapsPlayed} maps, <b className='text-fg tabular-nums'>{item.winRate}%</b></span></div>
                  <div className='mt-2 h-2 overflow-hidden bg-raised'><div className='h-full bg-brand' style={{ width: `${Math.min(100, item.winRate)}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <Empty text='Map results appear after the first completed match.' />}
        </section>
      </div>

      <TeamStats id={id} />

      <div className='grid gap-12 lg:grid-cols-2'>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>Tournament history</h2>
          {tournamentHistory.length ? (
            <ul className='bg-panel p-2'>
              {tournamentHistory.map(t => (
                <li key={t.id}>
                  <Link to={`/tournaments/${t.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'>
                    <span className='min-w-0'><b className='block truncate'>{t.name}</b><span className='text-sm text-muted'>{formatDateTime(t.date)}</span></span>
                    <span className='text-end'>{t.status === 'completed' ? <b>{t.placement}</b> : <Status status={t.status} />}<span className='block text-sm text-muted'>{t.points} points</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty text='This team has not entered a tournament yet.' />}
        </section>
        <section>
          <h2 className='mb-4 font-display text-2xl font-bold'>How the points were earned</h2>
          {pointsBreakdown.length ? (
            <ul className='bg-panel p-2'>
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
