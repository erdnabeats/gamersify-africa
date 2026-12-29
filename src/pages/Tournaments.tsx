import { useEffect, useState } from 'react';
import { BracketInvite, TournamentNumbers } from '../features';
import { BackLink, Bracket, Choices, Empty, Loading, PageHead, SectionHead, Status, TeamAvatar } from '../components/ui';
import { Countdown, TournamentPoster, Versus } from '../components/match-night';
import { Facts, ModeNav } from '../components/page-parts';
import { RulesetLink, RulesetSection } from '../components/ruleset';
import { EmailUpdatesLink } from '../features/EmailUpdatesPage';
import { isLeague } from '../../backend/features/league';
import { knockoutOf } from '../../backend/features/stages';
import { StagedTournament } from '../features/stages';
import { api } from '../lib/api';
import { formatDateTime, inPlayOrder, teamPlace, withTeamNames, withTier } from '../lib/format';
import { Link } from '../lib/router';
import type { Match, Team, Tournament, TournamentDetailData } from '../lib/types';

const stages: Record<string, string[]> = { open: ['registration', 'check-in'], playing: ['ongoing'], finished: ['completed', 'cancelled'] };

export function Tournaments({ tournaments, teams, loading }: { tournaments: Tournament[]; teams: Team[]; loading: boolean }) {
  const [stage, setStage] = useState('all');
  const [matches, setMatches] = useState<Match[]>([]);
  const visible = tournaments.filter(t => stage === 'all' || stages[stage].includes(t.status));
  const featured = tournaments.find(t => t.status === 'ongoing') || tournaments.find(t => t.status === 'completed');
  const featuredId = featured?.id;
  useEffect(() => {
    if (!featuredId) return;
    let live = true;
    api.get(`/api/public/tournaments/${featuredId}/bracket`)
      .then(r => { if (live) setMatches(inPlayOrder(r.data.matches || [])); })
      .catch(() => { if (live) setMatches([]); });
    return () => { live = false; };
  }, [featuredId]);

  return (
    <div>
      <ModeNav mode='multiplayer' path='/tournaments' />
      <PageHead title='Multiplayer tournaments' subtitle='Team against team. Enter an open event, follow one in progress, or look up past results.'>
        <Choices label='Stage' value={stage} onChange={setStage} options={[['all', 'All'], ['open', 'Open to enter'], ['playing', 'In progress'], ['finished', 'Finished']]} />
        <EmailUpdatesLink />
      </PageHead>
      {visible.length ? (
        <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
          {visible.map(t => (
            <li key={t.id} className='grid'>
              <TournamentPoster tournament={t} />
            </li>
          ))}
        </ul>
      ) : loading ? <Loading text='Loading tournaments' /> : <Empty text={tournaments.length ? 'No tournaments at this stage.' : 'New tournaments are listed here when they are announced.'} />}
      {featured && matches.length > 0 && (
        <section className='mt-16'>
          <SectionHead title={isLeague(featured.format, matches) || !knockoutOf(matches).length ? `${featured.name} schedule` : `${featured.name} bracket`} to={`/tournaments/${featured.id}`} action='Tournament page' />
          <Bracket linked matches={withTeamNames(knockoutOf(matches).length ? knockoutOf(matches) : matches, teams)} />
        </section>
      )}
    </div>
  );
}

export function TournamentDetail({ id }: { id: string }) {
  const [data, setData] = useState<TournamentDetailData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setData(null);
    setError('');
    api.get(`/api/public/tournaments/${id}`).then(r => {
      if (!live) return;
      const participants = (r.data.participants || []).map(withTier);
      setData({ ...r.data, participants, standings: r.data.standings || [], matches: withTeamNames(inPlayOrder(r.data.matches || []), participants) });
    }).catch((e: any) => { if (live) setError(e?.message || 'This tournament could not be loaded.'); });
    return () => { live = false; };
  }, [id]);

  const back = <BackLink to='/tournaments'>All tournaments</BackLink>;
  if (error) return <>{back}<Empty text={error} /></>;
  if (!data) return <>{back}<Loading text='Loading tournament' /></>;
  const { tournament, participants, matches, standings } = data;
  const league = isLeague(tournament.format, matches);
  const live = matches.filter(m => ['live', 'ready', 'pending-result'].includes(m.status));
  const next = matches.filter(m => m.status === 'scheduled' && m.teamAId && m.teamBId);
  const shown = (live.length ? live : next).slice(0, 3);
  const prize = data.prize || tournament.prizePool;
  const facts: [string, string | number][] = [['Starts', formatDateTime(tournament.date)], ['Teams', `${participants.length} of ${tournament.bracketSize}`], ['Format', tournament.format]];
  if (prize) facts.push(['Prize', prize]);
  if (tournament.organiserName) facts.push(['Organiser', tournament.organiserName]);

  return (
    <div className='space-y-14'>
      <div>
        {back}
        <div className='flex flex-wrap items-end justify-between gap-6'>
          <div className='min-w-0'>
            <Status status={tournament.status} />
            <h1 className='mt-3 font-display text-4xl font-bold wrap-anywhere sm:text-5xl lg:text-6xl'>{tournament.name}</h1>
          </div>
          <div className='flex flex-wrap gap-3'>
            <RulesetLink text={tournament.rules} />
            <BracketInvite id={id} status={tournament.status} matches={matches} />
            {tournament.status === 'registration' && <Link to='/manager' className='button'>Enter your team</Link>}
          </div>
        </div>
        {['registration', 'check-in'].includes(tournament.status) && <div className='mt-8 max-w-lg'><Countdown to={tournament.date} /></div>}
        <div className='mt-8'><Facts items={facts} /></div>
        {tournament.organiserName && <p className='mt-4 max-w-[70ch] text-muted'>This tournament is run by {tournament.organiserName}, not by Gamersify. {tournament.ranked === false ? 'It gives no ranking points.' : 'Gamersify has confirmed that it gives ranking points.'}</p>}
      </div>

      {shown.length > 0 && (
        <section>
          <SectionHead title={live.length ? 'Playing now' : 'Next matches'} />
          <div className='space-y-4'>{shown.map(m => <Versus key={m.id} match={m} />)}</div>
        </section>
      )}

      {tournament.stages ? <StagedTournament stages={tournament.stages} matches={matches} participants={participants} places={tournament.bracketSize} /> : <section>
        <SectionHead title={league ? 'Schedule' : 'Bracket'} />
        {league && <p className='mb-4 max-w-[70ch] text-muted'>Every team plays every other team once. Most wins finishes first. Level teams are split by the matches between them, then by maps won and lost.</p>}
        <Bracket linked matches={matches} empty={league ? 'The schedule appears here once it has been made.' : undefined} />
      </section>}

      <TournamentNumbers id={id} />

      <div className='grid gap-14 lg:grid-cols-2 lg:gap-12'>
        {/* Until the end, the tables of the first stage say more. */}
        {(!tournament.stages || tournament.status === 'completed') && <section>
          <SectionHead title='Standings' />
          {standings.length ? (
            <div className='bg-panel p-2'>
              <table className='w-full'>
                <thead className='text-sm text-muted'><tr><th className='w-10 p-3 text-start font-normal'><span className='sr-only'>Rank</span></th><th className='p-3 text-start font-normal'>Team</th><th className='p-3 text-end font-normal'>Won</th><th className='p-3 text-end font-normal'>Lost</th><th className='p-3 text-end font-normal'>{league ? 'Maps' : 'Points'}</th></tr></thead>
                <tbody>
                  {standings.map(r => (
                    <tr key={r.teamId}>
                      <td className='p-3 font-display text-lg font-bold tabular-nums text-muted'>{r.rank}</td>
                      <td className='w-full max-w-0 px-3'><Link to={`/teams/${r.teamId}`} className='block truncate py-3 font-semibold hover:underline'>{r.teamName}</Link></td>
                      <td className='p-3 text-end tabular-nums'>{r.wins}</td><td className='p-3 text-end tabular-nums'>{r.losses}</td>
                      <td className='p-3 text-end font-display text-lg font-bold whitespace-nowrap tabular-nums'>{league ? `${r.mapsWon ?? 0}–${r.mapsLost ?? 0}` : r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty text='Standings appear after the first result.' />}
        </section>}
        <section>
          <SectionHead title='Teams' />
          {participants.length ? (
            <ul className='bg-panel p-2'>
              {participants.map(t => (
                <li key={t.id}>
                  <Link to={`/teams/${t.id}`} className='row-link grid-cols-[auto_minmax(0,1fr)_auto]'>
                    <TeamAvatar team={t} /><b className='truncate'>{t.name}</b><span className='text-sm text-muted'>{teamPlace(t)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty text='No teams have entered yet.' />}
        </section>
      </div>

      {tournament.mapsModes && <section className='max-w-[70ch]'><SectionHead title='Maps and modes' /><p className='whitespace-pre-line text-muted'>{tournament.mapsModes}</p></section>}
      <RulesetSection text={tournament.rules} />
    </div>
  );
}
