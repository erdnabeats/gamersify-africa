import { useEffect, useState } from 'react';
import { Empty, Loading, MatchCard, PageHead } from '../components/ui';
import { Versus } from '../components/match-night';
import { api } from '../lib/api';
import { inPlayOrder } from '../lib/format';
import { Link } from '../lib/router';
import type { Match } from '../lib/types';

type LiveMatch = Match & { teamAReady?: boolean; teamBReady?: boolean; technicalPause?: boolean; pauseReason?: string };

const groups: [string, (m: LiveMatch) => boolean][] = [
  ['Playing now', m => m.status === 'live'],
  ['Starting soon', m => m.status === 'ready' || m.status === 'pending-result'],
  ['Scheduled', m => m.status === 'scheduled'],
];

export function Live() {
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () => api.get('/api/public/live')
      .then(r => { if (active) { setMatches(inPlayOrder(r.data.matches || []) as LiveMatch[]); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  return (
    <div>
      <PageHead title='Live matches' subtitle='Scores and team readiness. This page updates itself every 15 seconds.' />
      {failed && <p role='alert' className='mb-6 rounded-xl bg-raised p-4 text-warn'>Scores could not be updated. Trying again in a few seconds.</p>}
      {loading ? <Loading text='Loading matches' /> : !matches.length ? (
        !failed && <Empty text='No matches are being played right now.'><Link to='/tournaments' className='button-quiet'>See tournaments</Link></Empty>
      ) : (
        <div className='space-y-12'>
          {groups.map(([title, belongs]) => {
            const list = matches.filter(belongs);
            return list.length > 0 && (
              <section key={title}>
                <h2 className='mb-4 font-display text-2xl font-bold'>{title}</h2>
                <div className={title === 'Playing now' ? 'space-y-4' : 'grid gap-4 md:grid-cols-2 xl:grid-cols-3'}>
                  {list.map(m => title === 'Playing now' && !m.technicalPause ? <Versus key={m.id} match={m} /> : (
                    <Link key={m.id} to={`/tournaments/${m.tournamentId}`} className='block rounded-xl'>
                      <MatchCard match={m}>
                        {m.teamAId && m.teamBId && m.status !== 'live' && <p className='mt-4 text-sm text-muted'>{m.teamAReady && m.teamBReady ? 'Both teams are ready' : m.teamAReady ? `${m.teamAName} are ready` : m.teamBReady ? `${m.teamBName} are ready` : 'Waiting for both teams'}</p>}
                        {m.technicalPause && <p className='mt-4 text-sm font-semibold text-warn'>Technical pause{m.pauseReason ? `: ${m.pauseReason}` : ''}</p>}
                      </MatchCard>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
