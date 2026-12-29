import { useState } from 'react';
import { BackLink, Choices, Empty, Loading, PageHead, SectionHead, Status, TeamAvatar } from '../components/ui';
import { TournamentPoster } from '../components/match-night';
import { Facts, ModeNav } from '../components/page-parts';
import { RulesetLink, RulesetSection } from '../components/ruleset';
import { formatDateTime } from '../lib/format';
import { Link } from '../lib/router';
import type { Team, Tournament } from '../lib/types';
import { groupName, groupStandings, planRounds, resultPoints, roundName, type RoyaleGroup, type RoyaleLobby, type RoyaleSummary, type RoyaleTournament } from '../../backend/features/royale-rules';
import { useLoad, Waiting } from './ui';

const PATH = '/battle-royale';
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function RoyalePage() {
  const { data, failed, reload } = useLoad<{ tournaments: RoyaleSummary[] }>('/api/public/royale');
  return (
    <div>
      <ModeNav mode='royale' path={PATH} />
      <PageHead title='Battle Royale tournaments' subtitle='Full lobbies, points for every place, and only the best teams go through.' />
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !data.tournaments.length ? <Empty text='Battle royale tournaments are listed here when they are announced.' /> : (
        <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{data.tournaments.map(t => (
          <li key={t.id} className='grid'>
            <TournamentPoster to={`${PATH}/${t.id}`} tournament={{ ...t, format: `Battle royale, ${count(t.rounds.length, 'round', 'rounds')}`, bracketSize: t.teamCount, participants: Array(t.entered).fill('') } as unknown as Tournament} />
          </li>
        ))}</ul>
      )}
    </div>
  );
}

type NameOf = (id: string) => { id: string; name: string; teamId: string | null };

function TeamName({ team }: { team: ReturnType<NameOf> }) {
  const inside = <><TeamAvatar team={{ id: team.teamId ?? '', name: team.name } as Team} size='h-8 w-8' /><span className='line-clamp-2 wrap-anywhere leading-tight'>{team.name}</span></>;
  const look = 'flex min-w-0 items-center gap-3 font-semibold text-fg';
  return team.teamId ? <Link to={`/teams/${team.teamId}`} className={`${look} min-h-11 hover:underline`}>{inside}</Link> : <span className={`${look} min-h-11`}>{inside}</span>;
}

const head = 'px-2 py-3 font-normal';
const cell = 'px-2 text-end tabular-nums';

function GroupTable({ tournament: t, group, lobbies, nameOf }: { tournament: RoyaleTournament; group: RoyaleGroup; lobbies: RoyaleLobby[]; nameOf: NameOf }) {
  const through = group.round === t.rounds.length ? 0 : t.rounds[group.round - 1].qualifiers;
  const table = groupStandings(group.teamIds, lobbies, t);
  return (
    <div className='bg-panel p-2 sm:p-4'>
      {t.rounds[group.round - 1].groups > 1 && <h3 className='px-2 pt-2 font-display text-xl font-bold'>{groupName(group.number)}</h3>}
      {through > 0 && <p className='px-2 pt-1 text-sm text-muted'>The top {through} go through.</p>}
      <table className='w-full table-fixed'>
        <thead className='text-sm text-muted'><tr><th className={`${head} w-10 text-start`}><span className='sr-only'>Rank</span></th><th className={`${head} text-start`}>Team</th><th className={`${head} hidden w-20 text-end sm:table-cell`}>Lobbies</th><th className={`${head} hidden w-14 text-end sm:table-cell`}>Wins</th><th className={`${head} w-14 text-end`}>Kills</th><th className={`${head} w-16 text-end`}>Points</th></tr></thead>
        <tbody>{table.map(row => (
          <tr key={row.teamId} className={row.rank === through ? 'border-b-2 border-ok' : row.rank === through + 1 || row.rank === 1 ? '' : 'border-t border-line'}>
            <td className={`px-2 font-display font-bold tabular-nums ${through && row.rank <= through ? 'text-ok' : 'text-muted'}`}>{row.rank}</td>
            <td className='px-2'><TeamName team={nameOf(row.teamId)} /></td>
            <td className={`${cell} hidden sm:table-cell`}>{row.played}</td><td className={`${cell} hidden sm:table-cell`}>{row.wins}</td><td className={cell}>{row.kills}</td>
            <td className={`${cell} font-display text-lg font-bold`}>{row.points}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function LobbyCard({ tournament: t, lobby, group, nameOf }: { tournament: RoyaleTournament; lobby: RoyaleLobby; group: RoyaleGroup; nameOf: NameOf }) {
  const title = <><b className='block text-fg'>Lobby {lobby.number}{t.rounds[lobby.round - 1].groups > 1 && `, ${groupName(group.number)}`}</b><span className='block truncate text-sm text-muted'>{lobby.results.length ? `Won by ${nameOf(lobby.results[0].teamId).name}` : formatDateTime(lobby.startsAt)}</span></>;
  if (!lobby.results.length) return <div className='bg-panel p-4'>{title}</div>;
  return (
    <details className='bg-panel'>
      <summary className='flex items-center justify-between gap-3 p-4'><span className='min-w-0'>{title}</span><span className='shrink-0 text-sm font-semibold underline underline-offset-4'>Results</span></summary>
      <ol className='px-4 pb-4 text-sm'>{lobby.results.map(r => (
        <li key={r.teamId} className='flex gap-3 border-t border-line py-2'><b className='w-6 tabular-nums text-muted'>{r.place}</b><span className='min-w-0 flex-1 truncate font-semibold'>{nameOf(r.teamId).name}</span><span className='text-muted tabular-nums'>{count(r.kills, 'kill', 'kills')}</span><b className='w-10 text-end tabular-nums'>{resultPoints(r, t)}</b></li>
      ))}</ol>
    </details>
  );
}

// Places that are worth the same are shown together: "4 to 10".
function pointRows({ placementPoints }: RoyaleTournament) {
  const rows: { from: number; to: number; points: number }[] = [];
  placementPoints.forEach((points, i) => {
    const last = rows[rows.length - 1];
    if (last?.points === points) last.to = i + 1;
    else rows.push({ from: i + 1, to: i + 1, points });
  });
  return rows.filter(r => r.points);
}

function Structure({ tournament: t }: { tournament: RoyaleTournament }) {
  const plans = planRounds(t.currentRound ? t.teams.length : t.teamCount, t.rounds);
  return (
    <section className='grid gap-14 lg:grid-cols-[1.4fr_1fr] lg:gap-12'>
      <div>
        <SectionHead title='How it works' />
        <ol className='space-y-3'>{plans.map((plan, i) => (
          <li key={i} className='bg-panel p-5'>
            <h3 className='font-display text-lg font-bold'>{roundName(i + 1, plans.length)}</h3>
            <p className='mt-1 text-muted'>{plan.teams} teams{t.rounds[i].groups > 1 && ` in ${t.rounds[i].groups} groups`}, {count(t.rounds[i].lobbies, 'lobby', 'lobbies')}. {t.rounds[i].groups > 1 && `Each group plays ${plan.lobbiesEach}. `}{plan.through ? `The top ${t.rounds[i].qualifiers}${t.rounds[i].groups > 1 ? ' of each group' : ''} go through.` : 'Most points wins the tournament.'}</p>
          </li>
        ))}</ol>
        <p className='mt-4 max-w-[65ch] text-sm text-muted'>Points start from zero in every round. Level teams are split by lobbies won, then kills, then the best place in their latest lobby.</p>
      </div>
      <div>
        <SectionHead title='Points' />
        <dl className='bg-panel px-5 py-2'>{[...pointRows(t).map(r => [`Place ${r.from}${r.to > r.from ? ` to ${r.to}` : ''}`, r.points] as const), ...(t.killPoints ? [['Each kill', t.killPoints] as const] : [])].map(([label, points]) => (
          <div key={label} className='flex justify-between border-b border-line py-3 last:border-0'><dt>{label}</dt><dd className='font-display font-bold tabular-nums'>{points}</dd></div>
        ))}</dl>
      </div>
    </section>
  );
}

export function RoyaleDetail({ id }: { id: string }) {
  const { data, failed, reload } = useLoad<{ tournament: RoyaleTournament }>(`/api/public/royale/${encodeURIComponent(id)}`, 60000);
  const [chosen, setChosen] = useState(0);
  const back = <BackLink to={PATH}>All battle royale tournaments</BackLink>;
  if (!data) return <>{back}{failed ? <Waiting failed={failed} onRetry={reload} /> : <Loading text='Loading tournament' />}</>;
  const t = data.tournament;
  const byId = new Map(t.teams.map(team => [team.id, team]));
  const nameOf: NameOf = teamId => byId.get(teamId) ?? { id: teamId, name: 'Unknown team', teamId: null };
  const total = t.rounds.length;
  const round = Math.min(chosen || t.currentRound, t.currentRound);
  const groups = t.groups.filter(g => g.round === round);
  const lobbies = t.lobbies.filter(l => l.round === round);
  const winner = t.status === 'completed' ? nameOf(groupStandings(t.groups.find(g => g.round === total)!.teamIds, t.lobbies.filter(l => l.round === total), t)[0].teamId) : null;
  const facts: [string, string | number][] = [['Starts', formatDateTime(t.date)], ['Teams', t.currentRound ? t.teams.length : `${t.teams.length} of ${t.teamCount}`], ['Rounds', total]];
  if (t.prizePool) facts.push(['Prize', t.prizePool]);
  if (t.organiserName) facts.push(['Organiser', t.organiserName]);
  return (
    <div className='space-y-14'>
      <div>
        {back}
        <div><Status status={t.status} /></div>
        <h1 className='mt-3 font-display text-4xl font-bold wrap-anywhere sm:text-5xl lg:text-6xl'>{t.name}</h1>
        <div className='mt-8'><Facts items={facts} /></div>
        {t.rules && <div className='mt-4'><RulesetLink text={t.rules} /></div>}
        <p className='mt-4 max-w-[70ch] text-muted'>{t.organiserName && `This tournament is run by ${t.organiserName}, not by Gamersify. `}{t.ranked ? (t.organiserName ? 'Gamersify has confirmed that it gives ranking points.' : 'Its final places earn Battle Royale ranking points.') : 'It gives no ranking points.'}</p>
        {winner && <div className='mt-8 flex items-center gap-5 bg-raised p-5 sm:p-7'><TeamAvatar team={{ id: winner.teamId ?? '', name: winner.name } as Team} large /><p className='min-w-0'><span className='block text-muted'>Winner</span><b className='block font-display text-2xl font-extrabold wrap-anywhere sm:text-4xl'>{winner.name}</b></p></div>}
      </div>
      {t.currentRound > 0 && <>
        <section>
          <SectionHead title='Standings' />
          {t.currentRound > 1 && <div className='mb-5'><Choices label='Round' value={String(round)} onChange={v => setChosen(Number(v))} options={Array.from({ length: t.currentRound }, (_, i) => [String(i + 1), roundName(i + 1, total)])} /></div>}
          <div className={`grid items-start gap-6 ${groups.length > 1 ? 'xl:grid-cols-2' : ''}`}>{groups.map(g => <GroupTable key={g.id} tournament={t} group={g} lobbies={lobbies.filter(l => l.groupId === g.id)} nameOf={nameOf} />)}</div>
        </section>
        <section>
          <SectionHead title={`${roundName(round, total)} lobbies`} />
          <div className='grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3'>{lobbies.map(l => <LobbyCard key={l.id} tournament={t} lobby={l} group={groups.find(g => g.id === l.groupId)!} nameOf={nameOf} />)}</div>
        </section>
      </>}
      <Structure tournament={t} />
      {!t.currentRound && <section>
        <SectionHead title='Teams' />
        {t.teams.length ? <ul className='grid gap-x-6 bg-panel p-4 sm:grid-cols-2 lg:grid-cols-3'>{t.teams.map(team => <li key={team.id} className='py-1'><TeamName team={team} /></li>)}</ul> : <Empty text='No teams have entered yet.' />}
      </section>}
      {t.mapsModes && <section className='max-w-[70ch]'><SectionHead title='Maps and modes' /><p className='whitespace-pre-line text-muted'>{t.mapsModes}</p></section>}
      <RulesetSection text={t.rules} />
    </div>
  );
}
