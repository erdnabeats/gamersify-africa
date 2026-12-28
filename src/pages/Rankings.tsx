import { useEffect, useState } from 'react';
import { Choices, Empty, Loading, PageHead, PlayerAvatar, TeamAvatar } from '../components/ui';
import { Podium } from '../components/match-night';
import { EmailUpdatesLink } from '../features/EmailUpdatesPage';
import { api } from '../lib/api';
import { withTier } from '../lib/format';
import { Link } from '../lib/router';

const columns = 'grid-cols-[2rem_auto_minmax(0,1fr)_auto] sm:grid-cols-[3rem_auto_minmax(0,1fr)_7rem_6rem]';

export function Rankings() {
  const [seasons, setSeasons] = useState<any[]>([]);
  const [seasonId, setSeasonId] = useState('');
  const [tier, setTier] = useState('All');
  const [mode, setMode] = useState('teams');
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

  return (
    <div>
      <PageHead title='Africa rankings' subtitle='Points earned by teams and players across Gamersify tournaments.'>
        <Choices label='Show' value={mode} onChange={setMode} options={[['teams', 'Teams'], ['players', 'Players'], ['history', 'Points history']]} />
        <EmailUpdatesLink />
      </PageHead>
      <div className='mb-6 flex flex-wrap items-center gap-x-6 gap-y-3'>
        <Choices label='Tier' value={tier} onChange={setTier} options={[['All', 'All tiers'], ['Tier 1', 'Tier 1'], ['Tier 2', 'Tier 2']]} />
        <label className='flex items-center gap-3 text-sm text-muted'>Season
          <select value={seasonId} onChange={e => setSeasonId(e.target.value)} className='min-h-11 rounded-lg border border-field bg-panel px-3 text-fg'>
            <option value=''>All time</option>
            {seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.status === 'active' ? ' (current)' : ''}</option>)}
          </select>
        </label>
      </div>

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
          <ol className='rounded-xl bg-panel p-2'>
            {data.players.map((p: any, i: number) => (
              <li key={p.id}>
                <Link to={`/players/${p.id}`} className={`row-link ${columns}`}>
                  <span className={`font-display text-xl font-bold tabular-nums ${i < 3 ? 'text-accent' : 'text-muted'}`}>{i + 1}</span>
                  <PlayerAvatar player={p} />
                  <b className='truncate'>{p.inGameName}</b>
                  <span className='hidden truncate text-sm text-muted sm:block'>{p.teamName || 'Free agent'}</span>
                  <b className='text-right font-display text-xl tabular-nums'>{p.points}</b>
                </Link>
              </li>
            ))}
          </ol>
        ) : <Empty text='No players are ranked for this selection yet.' />
      ) : data.teams.length ? (
        <>
        {data.teams.length > 2 && <div className='mx-auto mb-10 max-w-4xl'><Podium teams={data.teams} /></div>}
        <ol className='rounded-xl bg-panel p-2'>
          {data.teams.map(withTier).map((t: any, i: number) => (
            <li key={t.id}>
              <Link to={`/teams/${t.id}`} className={`row-link ${columns}`}>
                <span className={`font-display text-xl font-bold tabular-nums ${i < 3 ? 'text-accent' : 'text-muted'}`}>{i + 1}</span>
                <TeamAvatar team={t} />
                <span className='min-w-0'><b className='block truncate'>{t.name}</b><span className='text-sm text-muted'>{t.region || 'Africa'}<span className='sm:hidden'>, {t.tier}</span></span></span>
                <span className='hidden text-sm text-muted sm:block'>{t.tier}</span>
                <span className='text-right'><b className='font-display text-xl tabular-nums'>{t.points}</b><span className='block text-sm text-muted'>points</span></span>
              </Link>
            </li>
          ))}
        </ol>
        </>
      ) : <Empty text='No teams are ranked for this selection yet.' />}
    </div>
  );
}
