import { MODES } from '../../backend/features/player-rules';
import { Select, type Option } from '../components/controls';
import type { SceneRecord } from '../../backend/features/scene-stats';
import { Choices } from '../components/ui';
import { useSearch } from '../lib/router';
import { Block, Board, Figures, RECORDS, recordRows, StatsTabs } from './stats-parts';
import { Heading, MatchRow, Nothing, panel, useLoad, Waiting } from './ui';
import type { PageProps, PublicMatch } from './types';

type Leader = { teamId: string; name: string; value: number };
type Records = {
  totals: { matchesPlayed: number; teamsWithResults: number; players: number; tournamentsFinished: number };
  minMatchesForWinRate: number; leaders: Record<'wins' | 'winRate', Leader[]>; biggestWins: PublicMatch[]; records: SceneRecord[]; tournaments: { id: string; name: string }[];
};

const GROUPS: [string, string[]][] = [
  ['On one map', ['mapKills', 'mapKd', 'mapAssists', 'mapDamage', 'mapScore', 'mapObjective', 'mapPerformance']],
  ['Careers', ['careerKills', 'careerMaps', 'careerMvps', 'playerTitles']],
  ['Teams', ['teamTitles', 'teamStreak', 'upsets']],
];

export function RecordsPage({ onNavigate }: PageProps) {
  const [mode, setMode] = useSearch('mode');
  const [tournament, setTournament] = useSearch('tournament');
  const { data, failed, reload } = useLoad<Records>(`/api/public/records?${new URLSearchParams({ mode, tournament })}`);
  const leaders = (list: Leader[], unit: (n: number) => string) => list.map(l => ({ key: l.teamId, rank: list.findIndex(x => x.value === l.value) + 1, name: l.name, value: unit(l.value), to: `/teams/${l.teamId}` }));
  return (
    <div>
      <Heading title='Records'>The best numbers anyone has put up in a Gamersify team tournament.</Heading>
      <StatsTabs current='/records' />
      <div className='mb-6 flex flex-wrap items-end gap-4'><Choices label='Mode' value={mode} onChange={setMode} options={[['', 'All modes'], ...MODES.map(m => [m, m] as [string, string])]} />{data && (data.tournaments.length > 1 || tournament) && <Select plain className='w-full sm:w-64' label='Tournament' value={tournament} onChange={setTournament} options={[['', 'All tournaments'], ...data.tournaments.map(t => [t.id, t.name] as Option)]} />}</div>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : <div className='space-y-10'>
        {!mode && !tournament && <Figures items={[{ label: 'Matches played', value: data.totals.matchesPlayed }, { label: 'Tournaments finished', value: data.totals.tournamentsFinished }, { label: 'Teams with results', value: data.totals.teamsWithResults }, { label: 'Players', value: data.totals.players }]} />}
        {!data.totals.matchesPlayed && <Nothing>Records will fill in as match results are saved.</Nothing>}
        {GROUPS.map(([title, keys]) => {
          const found = data.records.filter(r => keys.includes(r.key) && r.rows.length);
          const teams = title === 'Teams' && !mode && !tournament;
          if (!found.length && !teams) return null;
          return <section key={title}><h2 className='mb-3 font-display text-2xl font-bold'>{title}</h2><div className='grid gap-4 md:grid-cols-2'>
            {found.map(r => <Block key={r.key} title={RECORDS[r.key].title} note={RECORDS[r.key].note}><Board rows={recordRows(r)} /></Block>)}
            {teams && <><Block title='Most wins'><Board rows={leaders(data.leaders.wins, n => `${n} ${n === 1 ? 'win' : 'wins'}`)} /></Block>
              <Block title='Best win rate' note={`Teams with at least ${data.minMatchesForWinRate} matches`}><Board rows={leaders(data.leaders.winRate, n => `${n}%`)} /></Block></>}
          </div></section>;
        })}
        {(mode || tournament) && !data.records.some(r => r.rows.length) && <Nothing>No records for this choice yet.</Nothing>}
        {!mode && !tournament && data.biggestWins.length > 0 && <section><h2 className='mb-3 font-display text-2xl font-bold'>Biggest wins</h2><div className={`${panel} overflow-hidden`}>{data.biggestWins.map(m => <MatchRow key={m.id} match={m} onNavigate={onNavigate} />)}</div></section>}
        <details className='fold'><summary>How it is counted</summary><div className='max-w-[65ch] space-y-3 px-5 pt-1 pb-6 text-muted'><p>Only matches recorded on Gamersify count. Records for one map need stats entered for that map, not a total for the whole match.</p><p>A forfeit does not add to a streak or end it. A player shares a title when they played for the winning team in that tournament.</p><p>An upset is a win by a team that had less than a 40% chance, once both teams had played at least three matches.</p></div></details>
      </div>}
    </div>
  );
}
