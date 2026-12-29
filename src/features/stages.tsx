import { drawGroups, goingThrough, isFirstStage, knockoutOf, stageTables, type Setup, type Stages } from '../../backend/features/stages';
import { Bracket, Empty, SectionHead } from '../components/ui';
import { Link } from '../lib/router';
import type { Match, Team } from '../lib/types';

const knockoutName = (s: Setup) => (s.knockout === 'double' ? 'double elimination' : 'single elimination');

// The whole format in two or three sentences. Each is one that src/i18n can translate.
export function howItWorks(s: Setup, teams: number) {
  return sentences(s, teams).join(' ');
}
function sentences(s: Setup, teams: number) {
  const sizes = drawGroups(Array.from({ length: teams }, String), s.groups).map(g => g.length);
  const [least, most] = [Math.min(...sizes), Math.max(...sizes)];
  const start = s.rounds ? [`Everyone plays ${s.rounds} Swiss ${s.rounds === 1 ? 'round' : 'rounds'}, each time against a team with a similar record.`, `The top ${s.advance} go through.`]
    : s.groups === 1 ? ['Every team plays every other team once.', `The top ${s.advance} go through.`]
      : [least === most ? `${s.groups} groups of ${most}.` : `${s.groups} groups of ${least} or ${most}.`, 'Teams play everyone in their group once.', s.advance === 1 ? 'The winner of each group goes through.' : `The top ${s.advance} of each group go through.`];
  return [...start, `${goingThrough(s)} teams play a ${knockoutName(s)} knockout.`];
}

const Sentences = ({ list }: { list: string[] }) => <p className='mb-6 max-w-[70ch] text-muted'>{list.map((text, i) => <span key={i}>{i > 0 && ' '}<span>{text}</span></span>)}</p>;

function StageTable({ name, rows, advance, teams, single }: ReturnType<typeof stageTables>[number] & { advance: number; teams: Map<string, Team>; single: boolean }) {
  return (
    <div className='min-w-0 bg-panel p-2'>
      <table className='w-full'>
        <caption className={single ? 'sr-only' : 'p-3 text-start font-display text-lg font-bold text-fg'}>{name}</caption>
        <thead className='text-sm text-muted'><tr><th className='w-10 p-3 text-start font-normal'><span className='sr-only'>Rank</span></th><th className='p-3 text-start font-normal'>Team</th><th className='p-3 text-end font-normal'>Won</th><th className='p-3 text-end font-normal'>Lost</th><th className='p-3 text-end font-normal'>Maps</th></tr></thead>
        <tbody>
          {rows.map(r => {
            const through = r.rank <= advance;
            return (
              <tr key={r.teamId} className={r.rank === advance + 1 ? 'border-t-2 border-accent' : undefined}>
                <td className={`p-3 font-display text-lg font-bold tabular-nums ${through ? 'text-fg' : 'text-muted'}`}>{r.rank}</td>
                <td className='w-full max-w-0 px-3'><Link to={`/teams/${r.teamId}`} className='block truncate py-3 font-semibold hover:underline'>{teams.get(r.teamId)?.name ?? 'Unknown team'}</Link></td>
                <td className='p-3 text-end tabular-nums'>{r.wins}</td><td className='p-3 text-end tabular-nums'>{r.losses}</td>
                <td className='p-3 text-end font-display text-lg font-bold whitespace-nowrap tabular-nums'>{`${r.mapsWon}–${r.mapsLost}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// A tournament with a first stage: its tables and matches, and the knockout, which goes on top once it is drawn.
export function StagedTournament({ stages, matches, participants, places }: { stages: Stages; matches: Match[]; participants: Team[]; places: number }) {
  const first = matches.filter(isFirstStage), knockout = knockoutOf(matches);
  const teams = new Map(participants.map(t => [t.id, t]));
  const tables = stageTables(stages, matches);
  const ties = stages.rounds ? 'Level teams are split by how many wins their opponents have, then the matches between them, then maps won and lost.' : 'Level teams are split by the matches between them, then by maps won and lost.';
  const firstStage = (
    <section key='first'>
      <SectionHead title={stages.rounds ? 'Swiss rounds' : stages.groups === 1 ? 'League' : 'Group stage'} />
      <Sentences list={[...sentences(stages, tables.length ? participants.length : places), ...(tables.length ? ['Teams above the red line go through.', ties] : [])]} />
      {tables.length > 0 && <div className={`mb-8 grid gap-4 ${tables.length > 1 ? 'lg:grid-cols-2' : 'max-w-3xl'}`}>{tables.map(t => <StageTable key={t.name} {...t} advance={stages.advance} teams={teams} single={tables.length === 1} />)}</div>}
      <Bracket linked matches={first} empty='The schedule appears here once it has been made.' />
    </section>
  );
  const last = (
    <section key='knockout'>
      <SectionHead title='Knockout' />
      {knockout.length ? <Bracket linked matches={knockout} /> : <Empty text='The knockout is drawn when the last match before it is finished.' />}
    </section>
  );
  return <>{knockout.length ? [last, firstStage] : [firstStage, last]}</>;
}
