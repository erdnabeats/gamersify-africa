import { useEffect, useState } from 'react';
import { BackLink, Empty, Loading, PageHead, PlayerAvatar } from '../components/ui';
import { Facts, SearchField } from '../components/page-parts';
import { api } from '../lib/api';
import { withTeamNames } from '../lib/format';
import { versusColors } from '../lib/team-colors';
import { Link } from '../lib/router';
import { PlayerStats } from '../features';
import type { Match, Player, Team } from '../lib/types';

export function Players() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api.get('/api/public/players')
      .then(r => { if (live) setPlayers(r.data.players || []); })
      .catch((e: any) => { if (live) setError(e?.message || 'Players could not be loaded.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);
  const term = search.trim().toLowerCase();
  const visible = players.filter(p => !term || [p.inGameName, p.realName, p.playerId, p.teamName].some(text => text?.toLowerCase().includes(term)));

  return (
    <div>
      <PageHead title='Players' subtitle='The competitors on Gamersify rosters, and their match records.' />
      <div className='mb-6'><SearchField label='Search players' placeholder='Name, player ID or team' value={search} onChange={setSearch} /></div>
      {loading ? <Loading text='Loading players' /> : visible.length ? (
        <ul className='grid gap-3 md:grid-cols-2 xl:grid-cols-3'>
          {visible.map(p => (
            <li key={p.id}>
              <Link to={`/players/${p.id}`} style={versusColors(p.teamName || p.inGameName)} className='card-link match-card flex h-full items-center gap-4'>
                <PlayerAvatar player={p} size='h-14 w-14' />
                <span className='min-w-0 flex-1'><b className='block truncate text-lg'>{p.inGameName}</b><span className='block truncate text-sm text-muted'>{p.teamName || 'Free agent'}</span></span>
                <span className='text-end'><b className='font-display text-xl tabular-nums'>{p.stats?.winRate || 0}%</b><span className='block text-sm text-muted'>won of {p.stats?.matchesPlayed || 0}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty text={error || (players.length ? 'No players match your search.' : 'Players appear here once rosters are published.')} />}
    </div>
  );
}

export function PlayerDetail({ id, teams }: { id: string; teams: Team[] }) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [history, setHistory] = useState<Match[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setPlayer(null);
    setError('');
    api.get(`/api/public/players/${id}`)
      .then(r => { if (live) { setPlayer(r.data.player); setHistory(r.data.matchHistory || []); } })
      .catch((e: any) => { if (live) setError(e?.message || 'This player could not be loaded.'); });
    return () => { live = false; };
  }, [id]);

  const back = <BackLink to='/players'>All players</BackLink>;
  if (error) return <>{back}<Empty text={error} /></>;
  if (!player) return <>{back}<Loading text='Loading player' /></>;
  const stats = player.stats;

  return (
    <div className='space-y-12'>
      <div>
        {back}
        <div className='flex flex-wrap items-center gap-5'>
          <PlayerAvatar player={player} size='h-20 w-20' />
          <div className='min-w-0'>
            <h1 className='font-display text-4xl font-bold wrap-anywhere sm:text-5xl'>{player.inGameName}</h1>
            <p className='mt-2 text-muted'>
              {player.role}, {player.teamId ? <Link to={`/teams/${player.teamId}`} className='text-link'>{player.teamName || 'View team'}</Link> : 'free agent'}
            </p>
            {!!player.weaponRoles?.length && <p className='label text-lg'>{player.weaponRoles.join(', ')}</p>}
            <p className='text-sm text-muted'>{[player.realName, player.country, `Player ID ${player.playerId}`].filter(Boolean).join(', ')}</p>
          </div>
        </div>
      </div>
      <Facts items={[['Matches', stats?.matchesPlayed ?? 0], ['Won and lost', `${stats?.wins ?? 0}–${stats?.losses ?? 0}`], ['Win rate', `${stats?.winRate ?? 0}%`], ['Tournaments', stats?.tournamentsPlayed ?? 0]]} />
      <PlayerStats id={id} />
      <section>
        <h2 className='mb-4 font-display text-2xl font-bold'>Recent matches</h2>
        {history.length ? (
          <ul className='bg-panel p-2'>
            {withTeamNames(history, teams).map(m => (
              <li key={m.id}>
                <Link to={`/tournaments/${m.tournamentId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'>
                  <span className='min-w-0'><b className='block'>{m.teamAName} v {m.teamBName}</b><span className='text-sm text-muted'>{m.roundName || 'Match'}{m.winnerId ? (m.winnerId === player.teamId ? ', won' : ', lost') : ''}</span></span>
                  <b className='font-display text-xl tabular-nums'>{m.scoreA ?? 0}–{m.scoreB ?? 0}</b>
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty text='No completed matches yet.' />}
      </section>
    </div>
  );
}
