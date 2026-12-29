import { useEffect, useState } from 'react';
import { ArrowRightIcon, PageIcon } from '../components/icons';
import { InfinityField } from '../components/InfinityField';
import { LogoA } from '../components/Logo';
import { markPath } from '../components/logo-paths';
import { Scene } from '../components/production-scenes';
import { Podium, TournamentPoster, Versus } from '../components/match-night';
import { Choices, Empty, Loading, MatchCard, SectionHead, TeamAvatar } from '../components/ui';
import { useLoad } from '../features/ui';
import { api } from '../lib/api';
import { formatNewsDate, inPlayOrder, teamPlace, withTeamNames, withTier } from '../lib/format';
import { findPage, modes } from '../lib/navigation';
import { pageLanguage } from '../i18n';
import { Link } from '../lib/router';
import type { Match, Team, Tournament, TransferNews } from '../lib/types';

const eventOrder = ['ongoing', 'check-in', 'registration', 'draft', 'completed', 'cancelled'];

const guide = [
  ['/tournaments', 'Enter a CODM tournament'],
  ['/rankings', 'See the African CODM rankings'],
  ['/run-a-tournament', 'Host your own tournament'],
  ['/event-production', 'Book event production and live streaming'],
  ['/about', 'Read about Gamersify'],
];

const modeColors = ['#5636d6', '#b0186a', '#0a7f65'];
const fanColors = ['#5636d6', '#b0186a', '#0a7f65', '#1170cc', '#8a1fc0', '#cf2630'];

function Mark({ className }: { className: string }) {
  return <svg viewBox='224 0 250 104' aria-hidden='true' className={className}><path d={markPath} fill='currentColor' fillRule='evenodd' /></svg>;
}

export function Home({ tournaments, teams, news, matches, loading }: { tournaments: Tournament[]; teams: Team[]; news: TransferNews[]; matches: Match[]; loading: boolean }) {
  const live = matches.filter(m => ['live', 'ready', 'pending-result'].includes(m.status)).sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'));
  // A fixture with no teams yet tells a visitor nothing.
  const upcoming = matches.filter(m => m.status === 'scheduled' && m.teamAId && m.teamBId);

  // The newest results, so the page has scores on days without a match.
  const [results, setResults] = useState<Match[]>([]);
  const source = tournaments.find(t => t.status === 'ongoing')
    || [...tournaments].filter(t => t.status === 'completed').sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const sourceId = source?.id;
  useEffect(() => {
    if (!sourceId) return;
    let active = true;
    api.get(`/api/public/tournaments/${sourceId}/bracket`)
      .then(r => { if (active) setResults(inPlayOrder(r.data.matches || []).filter(m => m.status === 'completed' && m.teamAId && m.teamBId).reverse()); })
      .catch(() => { if (active) setResults([]); });
    return () => { active = false; };
  }, [sourceId]);
  const finished = withTeamNames(results, teams).map(m => ({ ...m, tournamentName: m.tournamentName || source?.name }));

  const [featured, ...others] = [...live, ...upcoming, ...finished];
  const heading = live.length ? 'Playing now' : upcoming.length ? 'Next match' : 'Last result';
  const next = tournaments.filter(t => ['registration', 'check-in'].includes(t.status) && Date.parse(t.date) > Date.now()).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
  const events = tournaments.filter(t => t.id !== next?.id && t.status !== 'cancelled').sort((a, b) => eventOrder.indexOf(a.status) - eventOrder.indexOf(b.status)).slice(0, 3);
  const [rankedMode, setRankedMode] = useState('multiplayer');
  const royale = useLoad<{ teams: Team[] }>(rankedMode === 'royale' ? '/api/public/rankings/battle-royale' : null);
  const leaders = rankedMode === 'royale' ? (royale.data?.teams ?? []).map(withTier) : teams;
  const podium = leaders.length > 2 ? 3 : 0;
  const [lead, ...stories] = news.slice(0, 4);
  const fanPages = ([
    ['/predictions', 'Call the winners', 'Predict matches and climb the leaderboard.'],
    ['/fantasy', 'Pick a fantasy squad', 'Five real players score for you.'],
    ['/find-a-team', 'Find a team', 'Meet players, teams and practice opponents.'],
    ['/player-stats', 'Compare players', 'Kills, deaths and K/D by map mode.'],
    ['/watch', 'Watch matches', 'Live streams and full replays.'],
    ['/awards', 'Vote in the awards', 'Pick the players and teams who earned it.'],
  ] as const).filter(([path]) => findPage(path));

  return (
    <>
      <section className='chrome chrome-deep relative isolate overflow-hidden bg-ink text-fg'>
        <InfinityField className='absolute inset-x-0 top-0 -z-10 h-[36svh] w-full sm:h-[70%] lg:start-[26%] lg:h-[88%] lg:w-[84%]' />
        <div className='container flex min-h-[calc(100svh-8.5rem)] flex-col justify-between gap-12 pt-[31svh] pb-8 sm:pt-28 lg:min-h-[min(58rem,calc(100svh-9rem))] lg:pt-20 lg:pb-12'>
          <div className='arrive'>
            <h1 className='hero-title font-display font-black'>
              <span className='sr-only'>Africa’s home of competition</span>
              <span aria-hidden='true'>{pageLanguage() === 'en' ? <><LogoA />frica’s<br />home of<br />competition</> : 'Africa’s home of competition'}</span>
            </h1>
            <p className='mt-6 max-w-[44ch] text-lg sm:text-xl'>Matches, rankings, teams and tournament history for the African Call of Duty: Mobile (CODM) scene.</p>
            <div className='mt-7 flex flex-wrap gap-3'>
              <Link to='/tournaments' className='button'>Find a tournament</Link>
              <Link to='/rankings' className='button-quiet bg-ink/60'>See the rankings</Link>
            </div>
          </div>
          {featured && <div className='arrive' style={{ animationDelay: '.15s' }}><Versus match={featured} title={heading} /></div>}
        </div>
      </section>

      <div className='container space-y-20 py-16 lg:space-y-32 lg:py-28'>
        <section>
          <SectionHead title='Choose your game' />
          <ul className='grid gap-4 lg:grid-cols-3'>
            {modes.map(({ id, label, about, items: [first, ...rest] }, i) => (
              <li key={id} style={{ background: modeColors[i] }} className='flex flex-col gap-4 p-6 text-white sm:p-8'>
                <span className='flex items-start justify-between gap-4'><h3 className='font-display text-2xl font-extrabold sm:text-3xl'>{label}</h3><PageIcon path={first.path} size={40} className='shrink-0 [--icon-accent:#fff]' /></span>
                <p className='text-lg'>{about}</p>
                <div className='mt-auto flex flex-wrap gap-x-6'>{[first, ...rest].map(item => <Link key={item.path} to={item.path} className='inline-flex min-h-11 items-center font-bold underline underline-offset-4'>{item.label}</Link>)}</div>
              </li>
            ))}
          </ul>
        </section>

        {next && <section aria-label='Next tournament'><TournamentPoster tournament={next} feature /></section>}

        {others.length > 0 && (
          <section>
            <SectionHead title='Around the matches' to='/live' action='All live matches' />
            <div className='swipe-row'>
              {others.slice(0, 8).map(m => <Link key={m.id} to={`/tournaments/${m.tournamentId}`} className='block'><MatchCard match={m} /></Link>)}
            </div>
          </section>
        )}

        {fanPages.length > 0 && (
          <section aria-label='For fans' className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
            {fanPages.map(([path, title, text], i) => (
              <Link key={path} to={path} style={{ background: fanColors[i] }} className='poster flex flex-col justify-between gap-6 p-6 sm:min-h-56 sm:p-8'>
                <span className='flex items-start justify-between gap-4'><h2 className='font-display text-2xl font-extrabold sm:text-3xl'>{title}</h2><PageIcon path={path} size={40} className='shrink-0 [--icon-accent:#fff]' /></span>
                <p className='flex items-center justify-between gap-4 text-lg'>{text}<ArrowRightIcon aria-hidden='true' className='shrink-0' /></p>
              </Link>
            ))}
          </section>
        )}

        <section>
          <SectionHead title='Who runs Africa' to={rankedMode === 'royale' ? '/rankings/battle-royale' : '/rankings'} action='Full rankings' />
          <div className='mb-10'><Choices label='Game mode' value={rankedMode} onChange={setRankedMode} options={[['multiplayer', 'Multiplayer'], ['royale', 'Battle Royale']]} /></div>
          {leaders.length ? (
            <div className={podium ? 'grid items-end gap-6 lg:grid-cols-[1.5fr_1fr] lg:gap-10' : ''}>
              {podium > 0 && <Podium teams={leaders} />}
              {leaders.length > podium && (
                <ol start={podium + 1} className='bg-panel p-2'>
                  {leaders.slice(podium, podium + 5).map((t, i) => (
                    <li key={t.id}>
                      <Link to={`/teams/${t.id}`} className='row-link grid-cols-[1.75rem_auto_minmax(0,1fr)_auto]'>
                        <span className='font-display text-lg font-bold tabular-nums text-muted'>{podium + i + 1}</span>
                        <TeamAvatar team={t} />
                        <span className='min-w-0'><b className='block truncate'>{t.name}</b><span className='block truncate text-sm text-muted'>{[teamPlace(t), t.tier].filter(Boolean).join(', ')}</span></span>
                        <b className='font-display text-lg tabular-nums'>{t.points}</b>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : (rankedMode === 'royale' ? !royale.data && !royale.failed : loading) ? <Loading text='Loading rankings' /> : <Empty text='No teams are ranked yet.' />}
        </section>

        <section>
          <SectionHead title='Multiplayer tournaments' to='/tournaments' action='All tournaments' />
          {events.length ? <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{events.map(t => <li key={t.id} className='grid'><TournamentPoster tournament={t} /></li>)}</ul>
            : loading ? <Loading text='Loading tournaments' /> : !next && <Empty text='New tournaments are listed here when they are announced.' />}
        </section>

        <section className='chrome chrome-deep grid overflow-hidden bg-panel text-fg lg:grid-cols-[1.3fr_1fr]'>
          <div className='aspect-video lg:aspect-auto lg:min-h-[28rem]'><Scene name='stage' /></div>
          <div className='flex flex-col items-start justify-center p-6 sm:p-10'>
            <h2 className='font-display text-2xl font-extrabold sm:text-4xl'>We run events and stream them live</h2>
            <p className='mt-4 max-w-[44ch] text-lg text-muted'>Planning a gaming event? Gamersify can produce it, put it on stream and keep the crowd busy.</p>
            <Link to='/event-production' className='button-quiet mt-7'>See event production<ArrowRightIcon size={18} aria-hidden='true' /></Link>
          </div>
        </section>

        {lead && (
          <section>
            <SectionHead title='Transfer news' to='/news' action='All news' />
            <div className='grid gap-4 lg:grid-cols-[1.4fr_1fr]'>
              <Link to='/news' className='card-link flex flex-col justify-between gap-10 p-6 sm:p-10'>
                {(lead.fromTeam || lead.toTeam) && (
                  <span className='flex items-center gap-4'>
                    {lead.fromTeam && <TeamAvatar team={{ name: lead.fromTeam } as Team} size='h-16 w-16 sm:h-20 sm:w-20' />}
                    {lead.fromTeam && lead.toTeam && <ArrowRightIcon size={36} aria-hidden='true' className='text-fg' />}
                    {lead.toTeam && <TeamAvatar team={{ name: lead.toTeam } as Team} size='h-16 w-16 sm:h-20 sm:w-20' />}
                  </span>
                )}
                <span>
                  <span className='text-sm text-muted'>{formatNewsDate(lead.publishedAt)}</span>
                  <h3 className='mt-2 font-display text-2xl font-bold wrap-anywhere sm:text-4xl'>{lead.title}</h3>
                  <span className='mt-4 block max-w-[60ch] text-muted'>{lead.summary}</span>
                </span>
              </Link>
              {stories.length > 0 && (
                <ul className='grid gap-4'>
                  {stories.map(item => <li key={item.id} className='grid'><Link to='/news' className='card-link'><span className='text-sm text-muted'>{formatNewsDate(item.publishedAt)}</span><h3 className='mt-1 text-lg font-bold'>{item.title}</h3></Link></li>)}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>

      <section className='container grid gap-8 pb-16 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:pb-28'>
        <h2 className='font-display text-2xl font-extrabold sm:text-4xl'>CODM esports in Africa, in one place</h2>
        <div>
          <p className='max-w-[60ch] text-lg text-muted'>Gamersify hosts Call of Duty: Mobile tournaments for African teams and solo players, and keeps the scores, rosters and rankings. We also run gaming events and stream them live.</p>
          <ul className='mt-6 border-t border-line'>
            {guide.map(([path, label]) => <li key={path} className='border-b border-line'><Link to={path} className='flex min-h-14 items-center justify-between gap-4 text-lg font-bold hover:underline'>{label}<ArrowRightIcon size={20} aria-hidden='true' className='shrink-0' /></Link></li>)}
          </ul>
        </div>
      </section>

      <section className='relative isolate overflow-hidden bg-brand text-white'>
        <Mark className='absolute top-1/2 -right-[12%] -z-10 w-[70rem] max-w-none -translate-y-1/2 text-[#b51d27]' />
        <div className='container py-16 lg:py-28'>
          <h2 className='max-w-[16ch] font-display text-4xl leading-none font-black uppercase sm:text-6xl lg:text-7xl'>Bring your team</h2>
          <p className='mt-5 max-w-[48ch] text-lg'>Apply for a manager account to enter tournaments, update your roster and report results.</p>
          <Link to='/manager' className='button button-light mt-8'>Go to team portal<ArrowRightIcon size={18} aria-hidden='true' /></Link>
        </div>
      </section>
    </>
  );
}
