import { confirm } from '../components/confirm';
import { useState } from 'react';
import { RulesetField } from '../components/ruleset';
import { BackLink, Input, Select, Status, TeamAvatar, TextArea } from '../components/ui';
import { Nothing, plainButton, primaryButton, useLoad, Waiting } from '../features/ui';
import { LEAGUE, LEAGUE_MAX } from '../../backend/features/league';
import { GROUPS, MAX_GROUPS, MAX_SWISS_ROUNDS, readSetup, LEAGUE_KNOCKOUT, STAGED, SWISS, teamsNeeded, usualSwissRounds } from '../../backend/features/stages';
import { api } from '../lib/api';
import { formatDateTime, toDateTimeInput } from '../lib/format';
import { adminPath } from '../lib/navigation';
import { Link, navigate } from '../lib/router';
import type { Tournament } from '../lib/types';
import { PickBanSettings } from './PickBan';
import { howItWorks } from '../features/stages';
import { Block, Button, columns, FormBlock, includes, plural, Row, Rows, Search, useAdmin, useForm } from './kit';

const list = adminPath('tournaments');
const same = (values: string[]) => values.map(x => [x, x] as [string, string]);
const hasStarted = (t: Tournament) => ['ongoing', 'completed', 'cancelled'].includes(t.status);
const tierNeeded = (type: string) => (type === 'Tier 1 Only' ? 'Tier 1' : type === 'Tier 2 Only' ? 'Tier 2' : '');

// What visitors read on the tournament page. The only part that can change once play has started.
function useInfo(t: Tournament | null) {
  const { values, field } = useForm({ prizePool: t?.prizePool ?? '', rules: t?.rules ?? '', mapsModes: t?.mapsModes ?? '' });
  const fields = <>
    <Input label='Prize' maxLength={120} placeholder='₦500,000' {...field('prizePool')} />
    <TextArea label='Maps and modes' rows={3} {...field('mapsModes')} />
    <RulesetField kind='team' {...field('rules')} />
  </>;
  return { values, fields };
}

const FORMATS: [string, string][] = [
  ['Single Elimination', 'Single elimination'], ['Double Elimination', 'Double elimination'], [LEAGUE, 'League only (round robin)'],
  [GROUPS, 'Groups, then knockout'], [LEAGUE_KNOCKOUT, 'League, then knockout'], [SWISS, 'Swiss rounds, then knockout'],
];
// A sensible start for the number of places. The host can change all of it.
function usualSetup(format: string, places: number) {
  const groups = Math.max(2, places / 4);
  return { groups: String(groups), advance: String(format === GROUPS ? (places === 4 ? 1 : 2) : places / 2), rounds: String(usualSwissRounds(places)) };
}

function SetupForm({ tournament: t }: { tournament: Tournament | null }) {
  const { run, refresh, fail, isOrganiser } = useAdmin();
  const seasons = useLoad<{ seasons: { id: string; name: string }[] }>(isOrganiser ? null : '/api/admin/seasons');
  const info = useInfo(t);
  const { values, field, setValues } = useForm({
    name: t?.name ?? '', type: t?.type ?? 'General', format: t?.format ?? 'Single Elimination', bracketSize: String(t?.bracketSize ?? 8), date: toDateTimeInput(t?.date), status: t?.status ?? 'registration',
    seeding: t?.seeding ?? 'random', seasonId: t?.seasonId ?? '', multiplier: t ? String(t.multiplier) : '',
    ...usualSetup(t?.format ?? '', t?.bracketSize ?? 8), knockout: t?.stages?.knockout ?? 'single',
    ...(t?.stages && { groups: String(t.stages.groups), advance: String(t.stages.advance), rounds: String(t.stages.rounds) }),
  });
  const league = [LEAGUE, LEAGUE_KNOCKOUT].includes(values.format);
  const staged = STAGED.includes(values.format);
  const setup = staged ? readSetup(values.format, values, Number(values.bracketSize)) : null;
  // Another format or size starts again from the usual numbers for it.
  const reshape = (change: { format?: string; bracketSize?: string }) => setValues(v => {
    const next = { ...v, ...change };
    if ([LEAGUE, LEAGUE_KNOCKOUT].includes(next.format) && Number(next.bracketSize) > LEAGUE_MAX) next.bracketSize = String(LEAGUE_MAX);
    return { ...next, ...usualSetup(next.format, Number(next.bracketSize)) };
  });
  const save = async () => {
    if (typeof setup === 'string') return fail(setup);
    const { multiplier, date, groups, advance, rounds, knockout, ...rest } = values;
    const body = { ...rest, ...(setup && { stages: setup }), ...info.values, bracketSize: Number(values.bracketSize), date: date ? new Date(date).toISOString() : null, ...(multiplier && { multiplier: Number(multiplier) }) };
    const saved = await run(() => (t ? api.put(`/api/admin/tournaments/${t.id}`, body) : api.post('/api/admin/tournaments', body)), t ? 'Tournament saved.' : 'Tournament created. Now register the teams.');
    if (!saved) return;
    await refresh();
    if (!t) navigate(adminPath('tournaments', saved.data.tournament.id), { replace: true });
  };
  return (
    <FormBlock back={t ? undefined : { to: list, label: 'All tournaments' }} title={t ? 'Details' : 'New tournament'} submit={t ? 'Save details' : 'Create tournament'} onSubmit={save}>
      <div className={columns}>
        <Input label='Name' required maxLength={100} {...field('name')} />
        <Input label='Start, in your time zone' type='datetime-local' {...field('date')} />
        <Select label='Stage' options={[['draft', 'Not open yet'], ['registration', 'Registration open'], ['check-in', 'Check-in open']]} hint={league || staged ? 'Play starts when you make the schedule' : 'Play starts when you draw the bracket'} {...field('status')} />
        <Select label={league || staged ? 'Places' : 'Bracket size'} options={['4', '8', '16', '32', '64'].filter(n => !league || Number(n) <= LEAGUE_MAX).map(n => [n, `${n} teams`])} value={values.bracketSize} onChange={bracketSize => reshape({ bracketSize })} />
        <Select label='Format' options={FORMATS} hint={values.format === LEAGUE ? `Every team plays every other team once, up to ${LEAGUE_MAX} teams` : undefined} value={values.format} onChange={format => reshape({ format })} />
        <Select label='How teams are placed' options={[['random', 'Random draw'], ['ranking', 'By ranking points'], ...(['random', 'ranking'].includes(values.seeding) ? [] : [[values.seeding, 'In order of registration'] as [string, string]])]} {...field('seeding')} />
        <Select label='Who can enter' options={[['General', 'Every tier'], ['Tier 1 Only', 'Tier 1 only'], ['Tier 2 Only', 'Tier 2 only'], ['Invitational', 'Invitational'], ...(isOrganiser ? [] : [['Custom', 'Custom'] as [string, string]])]} {...field('type')} />
        {!isOrganiser && <Input label='Ranking points multiplier' type='number' min='0' step='any' required={Boolean(t)} hint={t ? undefined : 'Leave empty to use the one for this type'} {...field('multiplier')} />}
        {!isOrganiser && <Select label='Season' options={[['', 'No season'], ...(seasons.data?.seasons ?? []).map(s => [s.id, s.name] as [string, string])]} {...field('seasonId')} />}
      </div>
      {staged && (
        <fieldset className='bg-raised/50 p-4'>
          <legend className='sr-only'>How teams reach the knockout</legend>
          <p aria-hidden='true' className='mb-3 text-lg font-bold text-fg'>How teams reach the knockout</p>
          <div className='grid gap-4 sm:grid-cols-3'>
            {values.format === GROUPS && <Input label='Groups' type='number' inputMode='numeric' required min='2' max={MAX_GROUPS} {...field('groups')} />}
            {values.format === SWISS && <Input label='Swiss rounds' type='number' inputMode='numeric' required min='1' max={MAX_SWISS_ROUNDS} {...field('rounds')} />}
            <Input label={values.format === GROUPS ? 'Qualify per group' : 'Teams that qualify'} type='number' inputMode='numeric' required min='1' {...field('advance')} />
            <Select label='Knockout' options={[['single', 'Single elimination'], ['double', 'Double elimination']]} {...field('knockout')} />
          </div>
          {typeof setup === 'string' ? <p role='alert' className='mt-3 font-semibold text-accent'>{setup}</p> : <p className='mt-3 max-w-[70ch] text-muted'>{howItWorks(setup!, Number(values.bracketSize))}</p>}
        </fieldset>
      )}
      {info.fields}
    </FormBlock>
  );
}

function InfoForm({ tournament }: { tournament: Tournament }) {
  const { run, refresh } = useAdmin();
  const info = useInfo(tournament);
  const save = async () => { if (await run(() => api.put(`/api/admin/tournaments/${tournament.id}`, info.values), 'Tournament page updated.')) refresh(); };
  return <FormBlock title='Tournament page' text='The name, format and dates are fixed once play has started. These can still change.' submit='Save page' onSubmit={save}>{info.fields}</FormBlock>;
}

// Only an owner decides whether an outside organiser's results change the rankings.
function RankingChoice({ tournament: t }: { tournament: Tournament }) {
  const { run, refresh } = useAdmin();
  const on = t.ranked !== false;
  const done = t.status === 'completed';
  const change = async () => {
    const question = on ? `Stop ${t.name} giving ranking points?${done ? ' The points it gave are taken away.' : ''}`
      : `Let ${t.name} give ranking points?${done ? ' Its teams get their points now.' : ' Its teams get them after the final.'}`;
    if (!await confirm(question)) return;
    if (await run(() => api.put(`/api/admin/tournaments/${t.id}/ranked`, { ranked: !on }), on ? 'This tournament gives no ranking points.' : 'This tournament gives ranking points.')) refresh();
  };
  return (
    <Block title={on ? 'Gives ranking points' : 'Gives no ranking points'} text={`Run by ${t.organiserName}. ${on ? 'Its results count towards the official rankings.' : 'Its results do not change the official rankings unless you confirm that they should.'}`}>
      <Button onClick={change}>{on ? 'Stop giving ranking points' : 'Give ranking points'}</Button>
    </Block>
  );
}

function Entrants({ tournament: t }: { tournament: Tournament }) {
  const { teams, run, refresh, isOrganiser } = useAdmin();
  const [chosen, setChosen] = useState('');
  const entered = t.participants ?? [];
  const tier = tierNeeded(t.type);
  const free = teams.filter(team => !entered.includes(team.id) && (!team.status || team.status === 'active') && (!tier || team.tier === tier));
  const open = ['draft', 'registration'].includes(t.status);
  const full = entered.length >= t.bracketSize;
  const act = async (action: () => Promise<unknown>, done: string) => { await run(action, done); refresh(); };
  const nameOf = (id: string) => teams.find(team => team.id === id)?.name ?? 'Unknown team';
  return (
    <Block title={`Teams, ${entered.length} of ${t.bracketSize}`} text={open && tier ? `Only ${tier} teams can enter this tournament.` : undefined}>
      {open && !full && (
        <form onSubmit={e => { e.preventDefault(); act(() => api.put(`/api/admin/tournaments/${t.id}/register`, { teamId: chosen }), `${nameOf(chosen)} registered.`); setChosen(''); }} className='mb-4 flex flex-wrap items-end gap-3'>
          <div className='min-w-0 flex-1 basis-56'><Select label='Register a team' required value={chosen} onChange={setChosen} options={[['', free.length ? 'Choose a team' : 'No more teams can enter'], ...free.map(team => [team.id, team.name] as [string, string])]} /></div>
          <button className={plainButton} disabled={!chosen}>Register</button>
        </form>
      )}
      {!open && !hasStarted(t) && <p className='mb-4 text-muted'>To register more teams, change the stage back to “Registration open”.</p>}
      {open && isOrganiser && <p className='mb-4 max-w-[65ch] text-sm text-muted'>Team managers can also enter their own team from your tournament page. If a team is not listed, <Link to='/contact' className='text-link'>ask Gamersify to add it</Link>.</p>}
      {entered.length ? <Rows>{entered.map(id => (
        <Row key={id} lead={<TeamAvatar team={{ id, name: nameOf(id) } as any} />} title={nameOf(id)}>
          {!hasStarted(t) && <Button aria-label={`Remove ${nameOf(id)}`} onClick={async () => { if (await confirm(`Remove ${nameOf(id)} from ${t.name}?`)) act(() => api.delete(`/api/admin/tournaments/${t.id}/register/${id}`), `${nameOf(id)} removed.`); }}>Remove</Button>}
        </Row>
      ))}</Rows> : <Nothing>No teams registered yet.</Nothing>}
    </Block>
  );
}

function Manage({ tournament: t }: { tournament: Tournament }) {
  const { isOwner, isOrganiser, run, refresh, busy } = useAdmin();
  const ranked = t.ranked !== false;
  const count = t.participants?.length ?? 0;
  const act = async (question: string, action: () => Promise<unknown>, done: string, then?: string) => {
    if (!await confirm(question)) return;
    const result = await run(action, done);
    if (result && then) navigate(then);
    refresh();
  };
  const staged = Boolean(t.stages);
  const league = t.format === LEAGUE || staged;
  const needed = t.stages ? teamsNeeded(t.stages) : 2;
  const games = count * (count - 1) / 2;
  const matches = adminPath('matches', t.id);
  const next = t.status === 'ongoing' ? { title: 'Play is under way', text: staged ? 'Enter each result and the tables update on their own. ' + (t.stages!.rounds ? 'Each Swiss round is drawn when the one before it is finished, and the knockout after the last.' : 'The knockout is drawn when the last result before it is in.') + (ranked ? ' The final awards the ranking points.' : '') : league ? 'Enter each result and the table updates on its own. The tournament ends with the last result' + (ranked ? ', which awards the ranking points.' : '.') : 'Enter each result and the winners move through the bracket on their own.' + (ranked ? ' The final awards the ranking points.' : '') }
    : t.status === 'completed' ? { title: 'This tournament is finished', text: ranked ? 'Ranking points have been awarded.' : 'It gave no ranking points.' }
    : t.status === 'cancelled' ? { title: 'This tournament was cancelled', text: '' }
    : league ? { title: count < needed ? `Register at least ${needed === 2 ? 'two' : needed} teams` : 'Ready to make the schedule', text: count < needed ? 'You can make the schedule after that.' : `${plural(count, 'team')} registered${staged ? '' : `, so ${plural(games, 'match', 'matches')}`}. ${staged ? `${howItWorks(t.stages!, count)} ` : ''}Making the schedule closes registration and starts play.` }
    : { title: count < 2 ? 'Register at least two teams' : 'Ready to draw the bracket', text: count < 2 ? 'You can draw the bracket after that.' : `${plural(count, 'team')} registered. Drawing the bracket closes registration and starts play.` };
  return (
    <div className='space-y-6'>
      <div>
        <BackLink to={list}>All tournaments</BackLink>
        <div className='flex flex-wrap items-center gap-3'><h2 className='text-2xl font-bold text-fg wrap-anywhere'>{t.name}</h2><Status status={t.status} /></div>
        <p className='mt-1 text-muted'>{formatDateTime(t.date)}, {t.format}{t.organiserName && !isOrganiser && `, run by ${t.organiserName}`}</p>
        {isOrganiser && <p className='mt-1 text-muted'>{ranked ? 'Gamersify has confirmed that this tournament gives ranking points.' : 'This tournament gives no ranking points. Gamersify can change that.'}</p>}
      </div>
      <Block title={next.title} text={next.text}>
        <div className='flex flex-wrap gap-2'>
          {!hasStarted(t) && <button type='button' disabled={busy || count < needed} onClick={() => act(`${league ? 'Make the schedule' : 'Draw the bracket'} for ${plural(count, 'team')}? Registration closes and play starts.`, () => api.post(`/api/admin/tournaments/${t.id}/generate-bracket`), league ? 'Schedule made.' : 'Bracket drawn.', matches)} className={primaryButton}>{league ? 'Make the schedule' : 'Draw the bracket'}</button>}
          {t.status === 'ongoing' && <Link to={matches} className='button'>Enter results</Link>}
          {t.status === 'completed' && <Link to={matches} className={plainButton}>See the results</Link>}
          <Link to={`/tournaments/${t.id}`} className={plainButton}>Public page</Link>
          {t.status === 'ongoing' && <Button danger onClick={() => act(`Reset this ${league ? 'schedule' : 'bracket'}? Every match and result in it is deleted, and registration opens again. This cannot be undone.`, () => api.post(`/api/admin/tournaments/${t.id}/reset-bracket`), `${league ? 'Schedule' : 'Bracket'} reset. Registration is open again.`)}>Reset {league ? 'schedule' : 'bracket'}</Button>}
        </div>
      </Block>
      {isOwner && t.organiserId && <RankingChoice tournament={t} />}
      <Entrants tournament={t} />
      {!['completed', 'cancelled'].includes(t.status) && <PickBanSettings key={String(Boolean(t.mapPools))} tournament={t} />}
      {!hasStarted(t) ? <SetupForm key={t.status} tournament={t} /> : isOwner && <InfoForm tournament={t} />}
      {(isOwner || (isOrganiser && !hasStarted(t))) && <Block title='Delete this tournament' text='It disappears from the site, with its bracket.'><Button danger onClick={() => act(`Delete ${t.name}?`, () => api.delete(`/api/admin/tournaments/${t.id}`), `${t.name} deleted.`, list)}>Delete tournament</Button></Block>}
    </div>
  );
}

export function Tournaments({ id }: { id: string }) {
  const { tournaments, loading, isOrganiser } = useAdmin();
  const [search, setSearch] = useState('');
  if (id === 'new') return <SetupForm tournament={null} />;
  if (loading) return <Waiting failed='' onRetry={() => {}} />;
  const chosen = tournaments.find(t => t.id === id);
  if (chosen) return <Manage key={id} tournament={chosen} />;
  const shown = tournaments.filter(t => includes(t.name, search));
  return (
    <Block title={isOrganiser ? 'Your tournaments' : 'All Multiplayer tournaments'} action={<Link to={adminPath('tournaments', 'new')} className='button'>New tournament</Link>}>
      {id && <p role='alert' className='mb-4 text-fg'>That tournament could not be found.</p>}
      {tournaments.length > 5 && <Search label='Search tournaments' value={search} onChange={setSearch} />}
      {shown.length ? <Rows>{shown.map(t => (
        <Row key={t.id} title={t.name} detail={`${formatDateTime(t.date)}, ${t.format}, ${t.participants?.length || 0} of ${t.bracketSize} teams${t.organiserName && !isOrganiser ? `, run by ${t.organiserName}` : ''}`}>
          <Status status={t.status} />
          <Link to={adminPath('tournaments', t.id)} aria-label={`Manage ${t.name}`} className={plainButton}>Manage</Link>
        </Row>
      ))}</Rows> : <Nothing>{tournaments.length ? 'No tournaments match your search.' : 'No tournaments yet.'}</Nothing>}
    </Block>
  );
}
