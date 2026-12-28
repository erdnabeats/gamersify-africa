import { ArrowRight } from 'lucide-react';
import { BannerArt, LogoA } from '../components/Logo';
import { Empty, Loading, MatchCard, SectionHead, Status, TeamAvatar } from '../components/ui';
import { formatDateTime, formatNewsDate } from '../lib/format';
import { Link } from '../lib/router';
import type { Match, Team, Tournament, TransferNews } from '../lib/types';

const eventOrder = ['ongoing', 'check-in', 'registration', 'draft', 'completed', 'cancelled'];

export function Home({ tournaments, teams, news, matches, loading }: { tournaments: Tournament[]; teams: Team[]; news: TransferNews[]; matches: Match[]; loading: boolean }) {
  const live = matches.filter(m => ['live', 'ready', 'pending-result'].includes(m.status)).sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'));
  // A fixture with no teams yet tells a visitor nothing.
  const upcoming = matches.filter(m => m.status === 'scheduled' && m.teamAId && m.teamBId);
  const [featured, ...others] = [...live, ...upcoming];
  const events = [...tournaments].sort((a, b) => eventOrder.indexOf(a.status) - eventOrder.indexOf(b.status)).slice(0, 4);
  const open = tournaments.find(t => t.status === 'registration');
  const [lead, ...stories] = news.slice(0, 4);

  return (
    <>
      <section className='on-brand relative isolate overflow-hidden bg-ink text-fg'>
        <BannerArt />
        <div className='container relative grid items-center gap-10 py-14 sm:py-20 lg:min-h-[34rem] lg:grid-cols-[1.3fr_1fr] lg:gap-16'>
          <div>
            <h1 className='font-display text-[2.75rem] font-bold leading-none sm:text-6xl xl:text-7xl'>
              <span className='sr-only'>Africa’s home of competition</span>
              <span aria-hidden='true'><LogoA />frica’s home of competition</span>
            </h1>
            <p className='mt-6 max-w-[46ch] text-lg'>Matches, rankings, teams and tournament history for the African Call of Duty: Mobile scene.</p>
            <div className='mt-8 flex flex-wrap gap-3'>
              <Link to='/tournaments' className='button'>Find a tournament</Link>
              <Link to='/rankings' className='button-quiet bg-ink'>See the rankings</Link>
            </div>
          </div>
          {featured && (
            <Link to={`/tournaments/${featured.tournamentId}`} className='block rounded-xl'>
              <h2 className='mb-3 font-display text-xl font-bold'>{featured.status === 'live' ? 'On now' : 'Next up'}</h2>
              <MatchCard match={featured} />
            </Link>
          )}
        </div>
      </section>

      <div className='container space-y-16 py-12 lg:space-y-24 lg:py-20'>
        {others.length > 0 && (
          <section>
            <SectionHead title='More matches' to='/live' action='All live matches' />
            <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
              {others.slice(0, 3).map(m => <Link key={m.id} to={`/tournaments/${m.tournamentId}`} className='block rounded-xl'><MatchCard match={m} /></Link>)}
            </div>
          </section>
        )}

        <div className='grid gap-16 lg:grid-cols-[1.3fr_1fr] lg:gap-12'>
          <section>
            <SectionHead title='Africa rankings' to='/rankings' action='Full rankings' />
            {teams.length ? (
              <ol className='rounded-xl bg-panel p-2'>
                {teams.slice(0, 5).map((t, i) => (
                  <li key={t.id}>
                    <Link to={`/teams/${t.id}`} className='row-link grid-cols-[1.75rem_auto_minmax(0,1fr)_auto]'>
                      <span className={`font-display text-xl font-bold tabular-nums ${i === 0 ? 'text-accent' : 'text-muted'}`}>{i + 1}</span>
                      <TeamAvatar team={t} />
                      <span className='min-w-0'><b className='block truncate'>{t.name}</b><span className='block truncate text-sm text-muted'>{t.region || 'Africa'}, {t.tier}</span></span>
                      <span className='text-right'><b className='font-display text-xl tabular-nums'>{t.points}</b><span className='block text-sm text-muted'>points</span></span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : loading ? <Loading text='Loading rankings' /> : <Empty text='Teams appear here once they are registered.' />}
          </section>

          <section>
            <SectionHead title='Tournaments' to='/tournaments' action='All tournaments' />
            {events.length ? (
              <ul className='space-y-3'>
                {events.map(t => (
                  <li key={t.id}>
                    <Link to={`/tournaments/${t.id}`} className='card-link'>
                      <span className='flex items-start justify-between gap-3'><b className='text-lg leading-snug'>{t.name}</b><Status status={t.status} /></span>
                      <span className='mt-1 block text-sm text-muted'>{formatDateTime(t.date)}, {t.participants?.length || 0} of {t.bracketSize} teams</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : loading ? <Loading text='Loading tournaments' /> : <Empty text='New tournaments are listed here when they are announced.' />}
          </section>
        </div>

        {lead && (
          <section>
            <SectionHead title='Transfer news' to='/news' action='All news' />
            <div className='grid gap-x-12 gap-y-8 lg:grid-cols-[1.3fr_1fr]'>
              <article className='rounded-xl bg-panel p-6 sm:p-8'>
                <p className='text-sm text-muted'>{formatNewsDate(lead.publishedAt)}</p>
                <h3 className='mt-2 font-display text-2xl font-bold sm:text-3xl'>{lead.title}</h3>
                <p className='mt-3 max-w-[60ch] text-muted'>{lead.summary}</p>
              </article>
              {stories.length > 0 && (
                <ul className='space-y-6 self-center'>
                  {stories.map(item => <li key={item.id}><p className='text-sm text-muted'>{formatNewsDate(item.publishedAt)}</p><h3 className='mt-1 text-lg font-semibold'>{item.title}</h3></li>)}
                </ul>
              )}
            </div>
          </section>
        )}

        <section className='flex flex-wrap items-center justify-between gap-6 rounded-xl bg-raised p-6 sm:p-10'>
          <div>
            <h2 className='font-display text-2xl font-bold sm:text-3xl'>Do you run a team?</h2>
            <p className='mt-2 max-w-[56ch] text-muted'>{open ? `Registration is open for ${open.name}. ` : ''}Apply for a manager account to enter tournaments, update your roster and report results.</p>
          </div>
          <Link to='/manager' className='button'>Go to team portal<ArrowRight size={18} aria-hidden='true' /></Link>
        </section>
      </div>
    </>
  );
}
