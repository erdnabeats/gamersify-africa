import { confirm } from '../components/confirm';
import { Fragment, useState } from 'react';
import { RulesetField } from '../components/ruleset';
import { BackLink, Input, Select, Status, TextArea } from '../components/ui';
import { Nothing, plainButton, primaryButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatDateTime, toDateTimeInput } from '../lib/format';
import { adminPath } from '../lib/navigation';
import { Link, navigate } from '../lib/router';
import { groupName, LOBBY_MAX, MAX_GROUPS, MAX_LOBBIES, MAX_ROUNDS, MAX_TEAMS, planRounds, resultPoints, roundName, structureProblem, type RoyaleLobby, type RoyaleSummary, type RoyaleTournament } from '../../backend/features/royale-rules';
import { Block, Button, columns, FormBlock, plural, Row, Rows, useAdmin, useForm } from './kit';

const list = adminPath('royale');
const endpoint = '/api/admin/royale';
const hasStarted = (t: RoyaleTournament) => ['ongoing', 'completed'].includes(t.status);
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const isoDate = (value: string) => (value ? new Date(value).toISOString() : null);

type RoundText = { groups: string; qualifiers: string; lobbies: string };
const EXAMPLE = [{ groups: 4, qualifiers: 6, lobbies: 8 }, { groups: 1, qualifiers: 0, lobbies: 6 }];

function RoundsEditor({ teamCount, rounds, onChange }: { teamCount: number; rounds: RoundText[]; onChange: (rounds: RoundText[]) => void }) {
  const plans = planRounds(teamCount, rounds.map(r => ({ groups: Number(r.groups), qualifiers: Number(r.qualifiers), lobbies: Number(r.lobbies) })));
  const set = (at: number, change: Partial<RoundText>) => onChange(rounds.map((r, i) => (i === at ? { ...r, ...change } : r)));
  // Rounds are added and removed just before the final, which stays as it is.
  const resize = (count: number) => {
    const before = rounds.slice(0, -1).slice(0, count - 1);
    while (before.length < count - 1) before.push({ groups: '2', qualifiers: '10', lobbies: '4' });
    onChange([...before, rounds[rounds.length - 1]]);
  };
  const firstProblem = plans.findIndex(p => p.problem);
  return (
    <div className='space-y-4'>
      <Select label='Number of rounds' hint='The last round is always the final' value={String(rounds.length)} onChange={v => resize(Number(v))} options={Array.from({ length: MAX_ROUNDS }, (_, i) => [String(i + 1), i ? `${i + 1} rounds` : 'Only the final'])} />
      {rounds.map((round, i) => {
        const plan = plans[i];
        const final = i === rounds.length - 1;
        const [largest, smallest] = [plan.sizes[0], plan.sizes[plan.sizes.length - 1]];
        return (
          <fieldset key={final ? 'final' : i} className='bg-raised/50 p-4'>
            <legend className='sr-only'>{roundName(i + 1, rounds.length)}</legend>
            <p aria-hidden='true' className='mb-3 text-lg font-bold text-fg'>{roundName(i + 1, rounds.length)}</p>
            <div className='grid gap-4 sm:grid-cols-3'>
              {!final && <Input label='Groups' type='number' required min='1' max={MAX_GROUPS} value={round.groups} onChange={groups => set(i, { groups })} />}
              <Input label='Lobbies' type='number' required min='1' max={MAX_LOBBIES} value={round.lobbies} onChange={lobbies => set(i, { lobbies })} />
              {!final && <Input label='Qualify per group' type='number' required min='1' max={LOBBY_MAX} value={round.qualifiers} onChange={qualifiers => set(i, { qualifiers })} />}
            </div>
            {/* One mistake can break every later round, so only the first is explained. */}
            {plan.problem ? (i === firstProblem ? <p role='alert' className='mt-3 font-semibold text-accent'>{plan.problem}</p> : <p className='mt-3 text-muted'>Fix the round above first.</p>)
              : i > firstProblem && firstProblem >= 0 ? <p className='mt-3 text-muted'>Fix the round above first.</p>
              : <p className='mt-3 text-muted'>{final ? `${plan.teams} teams play ${plural(plan.lobbiesEach, 'lobby', 'lobbies')} for the title.`
                : `${plan.teams} teams, ${largest === smallest ? largest : `${smallest} or ${largest}`} in each group. Each group plays ${plural(plan.lobbiesEach, 'lobby', 'lobbies')}, and ${plan.through} teams go through.`}</p>}
          </fieldset>
        );
      })}
    </div>
  );
}

function PointsEditor({ points, kill, onPoints, onKill }: { points: string[]; kill: string; onPoints: (points: string[]) => void; onKill: (kill: string) => void }) {
  return (
    <div className='space-y-4'>
      <div className='grid grid-cols-3 gap-3 sm:grid-cols-5'>
        {points.map((value, i) => <Input key={i} label={ordinal(i + 1)} type='number' inputMode='decimal' min='0' max='1000' step='any' placeholder='0' aria-label={`Points for ${ordinal(i + 1)} place`} value={value} onChange={v => onPoints(points.map((p, at) => (at === i ? v : p)))} />)}
      </div>
      <div className='sm:max-w-xs'><Input label='Points for each kill' type='number' inputMode='decimal' min='0' max='1000' step='any' hint='Leave at 0 to count placement only' value={kill} onChange={onKill} /></div>
    </div>
  );
}

function usePage(t: RoyaleTournament | null) {
  const { values, field } = useForm({ name: t?.name ?? '', date: toDateTimeInput(t?.date), prizePool: t?.prizePool ?? '', mapsModes: t?.mapsModes ?? '', rules: t?.rules ?? '' });
  return {
    body: { ...values, date: isoDate(values.date) },
    basics: <><Input label='Name' required maxLength={100} {...field('name')} /><Input label='Start, in your time zone' type='datetime-local' {...field('date')} /></>,
    more: <>
      <Input label='Prize' maxLength={120} placeholder='₦500,000' {...field('prizePool')} />
      <TextArea label='Maps and modes' rows={3} maxLength={2000} {...field('mapsModes')} />
      <RulesetField kind='royale' {...field('rules')} />
    </>,
  };
}

const heading = 'mb-3 border-t border-line pt-5 text-lg font-bold text-fg';

function SetupForm({ tournament: t, onSaved }: { tournament: RoyaleTournament | null; onSaved?: (t: RoyaleTournament) => void }) {
  const { run, fail } = useAdmin();
  const page = usePage(t);
  const { values, field } = useForm({ status: t?.status ?? 'upcoming', teamCount: String(t?.teamCount ?? 100), grouping: t?.grouping ?? 'random' } as Record<string, string>);
  const [rounds, setRounds] = useState<RoundText[]>(() => (t?.rounds ?? EXAMPLE).map(r => ({ groups: String(r.groups), qualifiers: String(r.qualifiers || ''), lobbies: String(r.lobbies) })));
  const [points, setPoints] = useState(() => Array.from({ length: LOBBY_MAX }, (_, i) => String(t?.placementPoints[i] || '')));
  const [kill, setKill] = useState(String(t?.killPoints ?? 0));
  const save = async () => {
    const structure = rounds.map(r => ({ groups: Number(r.groups), qualifiers: Number(r.qualifiers), lobbies: Number(r.lobbies) }));
    const problem = structureProblem(Number(values.teamCount), structure);
    if (problem) return fail(problem);
    const body = { ...page.body, ...values, teamCount: Number(values.teamCount), rounds: structure, placementPoints: points.map(Number), killPoints: Number(kill) };
    const saved = await run(() => (t ? api.put(`${endpoint}/${t.id}`, body) : api.post(endpoint, body)), t ? 'Tournament saved.' : 'Tournament created. Now add the teams.');
    if (!saved) return;
    if (t) onSaved?.(saved.data.tournament);
    else navigate(adminPath('royale', saved.data.tournament.id), { replace: true });
  };
  return (
    <FormBlock back={t ? undefined : { to: list, label: 'All Battle Royale tournaments' }} title={t ? 'Setup' : 'New Battle Royale tournament'} text={t ? 'You can change this until you draw the groups.' : undefined} submit={t ? 'Save setup' : 'Create tournament'} onSubmit={save}>
      <div className={columns}>
        {page.basics}
        <Input label='Number of teams' type='number' required min='2' max={MAX_TEAMS} {...field('teamCount')} />
        <Select label='How teams are grouped' options={[['random', 'Random draw every round'], ['order', 'In the order I list them']]} hint={values.grouping === 'order' ? 'The first teams are Group A. Later rounds spread the best teams out.' : undefined} {...field('grouping')} />
        <Select label='Stage' options={[['upcoming', 'Shown on the site'], ['draft', 'Hidden from visitors']]} {...field('status')} />
      </div>
      <div><h3 className={heading}>Rounds</h3>
        <p className='mb-4 max-w-[65ch] text-muted'>A lobby is one game with up to {LOBBY_MAX} teams, played by one group. If a round has 4 groups and 8 lobbies, each group plays 2. Points start again from zero in every round.</p>
        <RoundsEditor teamCount={Number(values.teamCount)} rounds={rounds} onChange={setRounds} /></div>
      <div><h3 className={heading}>Placement points</h3>
        <p className='mb-4 max-w-[65ch] text-muted'>What each place in a lobby is worth. Places you leave empty give no points.</p>
        <PointsEditor points={points} kill={kill} onPoints={setPoints} onKill={setKill} /></div>
      <div className='space-y-5'><h3 className={`${heading} mb-0`}>Tournament page</h3>{page.more}</div>
    </FormBlock>
  );
}

function PageForm({ tournament: t, onSaved }: { tournament: RoyaleTournament; onSaved: (t: RoyaleTournament) => void }) {
  const { run } = useAdmin();
  const page = usePage(t);
  const save = async () => { const saved = await run(() => api.put(`${endpoint}/${t.id}`, page.body), 'Tournament page updated.'); if (saved) onSaved(saved.data.tournament); };
  return <FormBlock title='Tournament page' text='The rounds and points are fixed once the groups are drawn.' submit='Save page' onSubmit={save}><div className={columns}>{page.basics}</div>{page.more}</FormBlock>;
}

type Act = (method: 'post' | 'delete' | 'put', path: string, body: unknown, done: string, question?: string) => Promise<boolean>;

function Entrants({ tournament: t, act }: { tournament: RoyaleTournament; act: Act }) {
  const { teams, busy } = useAdmin();
  const [names, setNames] = useState('');
  const entered = new Set(t.teams.map(team => team.teamId));
  const free = teams.filter(team => !entered.has(team.id) && (!team.status || team.status === 'active'));
  const add = async (lines: string[]) => { if (await act('post', '/teams', { names: lines }, 'Teams added.')) setNames(''); };
  return (
    <Block title={`Teams, ${t.teams.length} of ${t.teamCount}`}>
      {t.teams.length < t.teamCount && <div className='mb-6 space-y-4'>
        <form onSubmit={e => { e.preventDefault(); add(names.split('\n').filter(line => line.trim())); }} className='space-y-3'>
          <TextArea label='Add teams, one name per line' rows={5} required hint='You can paste a whole list. Teams that are on Gamersify are linked to their page. Only they can be ranked.' value={names} onChange={setNames} />
          <button disabled={busy || !names.trim()} className={plainButton}>Add teams</button>
        </form>
        {free.length > 0 && <Select label='Or pick a Gamersify team' value='' onChange={name => { if (name) add([name]); }} options={[['', 'Choose a team'], ...free.map(team => [team.name, team.name] as [string, string])]} />}
      </div>}
      {t.teams.length ? <ol className='grid gap-2 sm:grid-cols-2'>{t.teams.map((team, i) => (
        <li key={team.id} className='flex items-center gap-3 bg-raised/50 py-1 pr-1 pl-3'>
          <span className='w-7 text-sm tabular-nums text-muted'>{i + 1}</span><span className='min-w-0 flex-1 truncate font-semibold text-fg'>{team.name}{!team.teamId && <span className='block text-sm font-normal text-muted'>Not on Gamersify yet</span>}</span>
          <Button aria-label={`Remove ${team.name}`} onClick={() => act('delete', `/teams/${team.id}`, undefined, `${team.name} removed.`, `Remove ${team.name}?`)}>Remove</Button>
        </li>
      ))}</ol> : <Nothing>No teams yet.</Nothing>}
    </Block>
  );
}

function LobbyForm({ tournament: t, lobby, teamIds, act, onDone }: { tournament: RoyaleTournament; lobby: RoyaleLobby; teamIds: string[]; act: Act; onDone: () => void }) {
  const { busy } = useAdmin();
  const [startsAt, setStartsAt] = useState(toDateTimeInput(lobby.startsAt));
  const [rows, setRows] = useState(() => Object.fromEntries(teamIds.map(id => {
    const saved = lobby.results.find(r => r.teamId === id);
    return [id, { place: saved ? String(saved.place) : '', kills: saved ? String(saved.kills) : '' }];
  })));
  const names = new Map(t.teams.map(team => [team.id, team.name]));
  const set = (id: string, change: object) => setRows(all => ({ ...all, [id]: { ...all[id], ...change } }));
  const save = async (results: { teamId: string; place: number; kills: number }[], done: string, question?: string) => {
    if (await act('put', `/lobbies/${lobby.id}`, { startsAt: isoDate(startsAt), results }, done, question)) onDone();
  };
  const entered = teamIds.filter(id => rows[id].place).map(id => ({ teamId: id, place: Number(rows[id].place), kills: Number(rows[id].kills) }));
  const box = 'control min-w-16 px-2 text-center';
  return (
    <form onSubmit={e => { e.preventDefault(); save(entered, `Lobby ${lobby.number} saved.`); }} className='space-y-4'>
      <div className='sm:max-w-xs'><Input label='Lobby start, in your time zone' type='datetime-local' value={startsAt} onChange={setStartsAt} /></div>
      <table className='w-full table-fixed'>
        <caption className='mb-3 text-left text-sm text-muted'>Leave the place empty for a team that did not play.</caption>
        <thead className='text-sm text-muted'><tr><th className='p-1 text-left font-normal'>Team</th><th className='w-17 p-1 font-normal'>Place</th><th className='w-17 p-1 font-normal'>Kills</th><th className='hidden w-14 p-1 text-right sm:table-cell font-normal'>Points</th></tr></thead>
        <tbody>{teamIds.map(id => { const { place, kills } = rows[id]; const name = names.get(id); return (
          <tr key={id}>
            <td className='p-1 leading-tight font-semibold text-fg wrap-anywhere'>{name}</td>
            <td className='p-1'><input type='number' inputMode='numeric' min='1' max={teamIds.length} required={Boolean(kills)} aria-label={`${name}, place`} value={place} onChange={e => set(id, { place: e.target.value })} className={box} /></td>
            <td className='p-1'><input type='number' inputMode='numeric' min='0' max='200' aria-label={`${name}, kills`} value={kills} onChange={e => set(id, { kills: e.target.value })} className={box} /></td>
            <td className='hidden p-1 text-right font-bold sm:table-cell tabular-nums text-fg'>{place ? resultPoints({ teamId: id, place: Number(place), kills: Number(kills) }, t) : ''}</td>
          </tr>
        ); })}</tbody>
      </table>
      <div className='flex flex-wrap gap-2'>
        <button disabled={busy} className={primaryButton}>Save lobby</button>
        <Button onClick={onDone}>Close</Button>
        {lobby.results.length > 0 && <Button danger onClick={() => save([], `Lobby ${lobby.number} cleared.`, `Clear the result of lobby ${lobby.number}?`)}>Clear result</Button>}
      </div>
    </form>
  );
}

function Lobbies({ tournament: t, act }: { tournament: RoyaleTournament; act: Act }) {
  const [open, setOpen] = useState('');
  const names = new Map(t.teams.map(team => [team.id, team.name]));
  const lobbies = t.lobbies.filter(l => l.round === t.currentRound);
  return (
    <Block title={`${roundName(t.currentRound, t.rounds.length)} lobbies`} text='Set when each lobby plays, then enter the places and kills.'>
      <Rows>{lobbies.map(lobby => {
        const group = t.groups.find(g => g.id === lobby.groupId)!;
        const winner = lobby.results.find(r => r.place === 1);
        return (
          <Fragment key={lobby.id}>
          <Row title={`Lobby ${lobby.number}${t.rounds[t.currentRound - 1].groups > 1 ? `, ${groupName(group.number)}` : ''}`}
            detail={winner ? `Won by ${names.get(winner.teamId)}` : lobby.startsAt ? formatDateTime(lobby.startsAt) : 'No time set'}>
            {open !== lobby.id && <Button aria-label={`${winner ? 'Change' : 'Enter'} result of lobby ${lobby.number}`} onClick={() => setOpen(lobby.id)}>{winner ? 'Change' : 'Enter result'}</Button>}
          </Row>
          {open === lobby.id && <li className='bg-raised/50 p-3 sm:p-4'><LobbyForm tournament={t} lobby={lobby} teamIds={group.teamIds} act={act} onDone={() => setOpen('')} /></li>}
          </Fragment>
        );
      })}</Rows>
    </Block>
  );
}

// Only an owner decides what counts in the rankings.
function RankingChoice({ tournament: t, act }: { tournament: RoyaleTournament; act: Act }) {
  const done = t.status === 'completed';
  const question = t.ranked ? `Stop ${t.name} giving ranking points?${done ? ' The points it gave are taken away.' : ''}`
    : `Let ${t.name} give ranking points?${done ? ' Its teams get their points now.' : ' Its teams get them after the final.'}`;
  return (
    <Block title={t.ranked ? 'Gives ranking points' : 'Gives no ranking points'} text={`${t.organiserName ? `Run by ${t.organiserName}. ` : ''}${t.ranked ? 'Each team’s final place earns Battle Royale ranking points once the tournament is finished.' : 'Its results do not change the Battle Royale rankings.'}`}>
      <Button onClick={() => act('put', '/ranked', { ranked: !t.ranked }, t.ranked ? 'This tournament gives no ranking points.' : 'This tournament gives ranking points.', question)}>{t.ranked ? 'Stop giving ranking points' : 'Give ranking points'}</Button>
    </Block>
  );
}

function Manage({ id }: { id: string }) {
  const { isOrganiser, isOwner, run, busy } = useAdmin();
  const { data, failed, reload } = useLoad<{ tournament: RoyaleTournament }>(`${endpoint}/${id}`);
  const [changed, setChanged] = useState<RoyaleTournament | null>(null);
  const t = changed ?? data?.tournament;
  if (!t) return <><BackLink to={list}>All Battle Royale tournaments</BackLink><Waiting failed={failed} onRetry={reload} /></>;
  const act: Act = async (method, path, body, done, question) => {
    if (question && !await confirm(question)) return false;
    const result = await run(() => (method === 'delete' ? api.delete(`${endpoint}/${id}${path}`) : api[method](`${endpoint}/${id}${path}`, body)), done);
    if (result) setChanged(result.data.tournament);
    return Boolean(result);
  };
  const started = hasStarted(t);
  const total = t.rounds.length;
  const lobbies = t.lobbies.filter(l => l.round === t.currentRound);
  const left = lobbies.filter(l => !l.results.length).length;
  const misfit = started ? '' : structureProblem(t.teams.length, t.rounds);
  const next = t.status === 'completed' ? { title: 'This tournament is finished', text: t.ranked ? 'Its teams have their Battle Royale ranking points. The final table is on the public page.' : 'The final table is on the public page.', button: '' }
    : started ? { title: left ? `${plural(left, 'lobby', 'lobbies')} left in ${t.currentRound === total ? 'the final' : `round ${t.currentRound}`}` : 'Every lobby has a result', text: left ? 'Enter the results below. Then you can move on.' : t.currentRound === total ? 'Finish the tournament to name the winner.' : `Check the results, then draw ${t.currentRound + 1 === total ? 'the final' : `round ${t.currentRound + 1}`}.`, button: t.currentRound === total ? 'Finish the tournament' : `Draw ${t.currentRound + 1 === total ? 'the final' : `round ${t.currentRound + 1}`}` }
    : !t.teams.length ? { title: 'Add the teams', text: 'You can draw the groups after that.', button: 'Draw the groups' }
    : misfit ? { title: 'The teams do not fit the rounds yet', text: `With ${plural(t.teams.length, 'team')}: ${misfit}`, button: 'Draw the groups' }
    : { title: 'Ready to draw the groups', text: `${t.teams.length} of ${t.teamCount} teams have entered. Drawing the groups closes entry and starts round 1.`, button: 'Draw the groups' };
  const question = started ? '' : t.teams.length < t.teamCount ? `Only ${t.teams.length} of ${t.teamCount} teams have entered. Draw the groups anyway?` : '';
  const canUndo = started && (t.status === 'completed' || !lobbies.some(l => l.results.length));
  const remove = async () => { if (await confirm(`Delete ${t.name}?`) && await run(() => api.delete(`${endpoint}/${id}`), `${t.name} deleted.`)) navigate(list); };
  return (
    <div className='space-y-6'>
      <div>
        <BackLink to={list}>All Battle Royale tournaments</BackLink>
        <div className='flex flex-wrap items-center gap-3'><h2 className='text-2xl font-bold text-fg wrap-anywhere'>{t.name}</h2><Status status={t.status} /></div>
        <p className='mt-1 text-muted'>{formatDateTime(t.date)}, {plural(total, 'round')}{t.organiserName && !isOrganiser && `, run by ${t.organiserName}`}. {t.ranked ? 'It counts in the Battle Royale rankings.' : 'It gives no ranking points.'}</p>
      </div>
      <Block title={next.title} text={next.text}>
        <div className='flex flex-wrap gap-2'>
          {next.button && <button type='button' disabled={busy || (started ? left > 0 : Boolean(misfit))} onClick={() => act('post', '/advance', { round: t.currentRound }, started ? (t.currentRound === total ? 'Tournament finished.' : 'Next round drawn.') : 'Groups drawn.', question)} className={primaryButton}>{next.button}</button>}
          {t.status !== 'draft' && <Link to={`/battle-royale/${t.id}`} className={plainButton}>Public page</Link>}
          {canUndo && <Button onClick={() => act('post', '/undo', {}, 'Undone.', t.status === 'completed' ? 'Open the final again?' : `Undo this draw? The groups and lobby times of ${roundName(t.currentRound, total).toLowerCase()} are removed.`)}>{t.status === 'completed' ? 'Open the final again' : 'Undo this draw'}</Button>}
        </div>
      </Block>
      {t.status === 'ongoing' && <Lobbies key={t.currentRound} tournament={t} act={act} />}
      {isOwner && <RankingChoice tournament={t} act={act} />}
      {!started && <Entrants tournament={t} act={act} />}
      {started ? <PageForm tournament={t} onSaved={setChanged} /> : <SetupForm key={`${t.id}-${t.currentRound}`} tournament={t} onSaved={setChanged} />}
      {(isOwner || !isOrganiser || !started) && <Block title='Delete this tournament' text='It disappears from the site, with its results.'><Button danger onClick={remove}>Delete tournament</Button></Block>}
    </div>
  );
}

function All() {
  const { data, failed, reload } = useLoad<{ tournaments: RoyaleSummary[] }>(endpoint);
  return (
    <Block title='All Battle Royale tournaments' action={<Link to={adminPath('royale', 'new')} className='button'>New tournament</Link>}>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : data.tournaments.length ? <Rows>{data.tournaments.map(t => (
        <Row key={t.id} title={<Link to={adminPath('royale', t.id)} className='text-link'>{t.name}</Link>} detail={`${formatDateTime(t.date)}, ${t.entered} of ${t.teamCount} teams, ${plural(t.rounds.length, 'round')}${t.organiserName ? `, run by ${t.organiserName}` : ''}${t.ranked ? '' : ', no ranking points'}`}><Status status={t.status} /></Row>
      ))}</Rows> : <Nothing>No Battle Royale tournaments yet.</Nothing>}
    </Block>
  );
}

export function Royale({ id }: { id: string }) {
  if (id === 'new') return <SetupForm tournament={null} />;
  return id ? <Manage key={id} id={id} /> : <All />;
}
