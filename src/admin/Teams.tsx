import { confirm } from '../components/confirm';
import { useState } from 'react';
import { playsMatches, regionOf, REGIONS } from '../../backend/features/team-options';
import { CountrySelect, WeaponRoles } from '../components/player-fields';
import { Input, Select, Status, TeamAvatar } from '../components/ui';
import { Nothing, plainButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { adminPath } from '../lib/navigation';
import { Link, navigate } from '../lib/router';
import type { Person, Team, Tier } from '../lib/types';
import { ImagePicker, type Picture } from './ImagePicker';
import { Block, Button, columns, FormBlock, includes, plural, Row, Rows, Search, useAdmin, useForm } from './kit';

const list = adminPath('teams');
const roles = ['Captain', 'Player', 'Substitute', 'Manager', 'Coach'].map(x => [x, x] as [string, string]);
const MAX_ROSTER = 10;
type Member = Person & { key: number; picture?: Picture };
let nextKey = 0;
const blank = (role: string): Member => ({ key: nextKey++, inGameName: '', role });

// The same rules as the server, so the form can say what is missing while you type.
function rosterProblem(roster: Member[]) {
  const named = roster.filter(p => p.inGameName.trim());
  const count = (role: string) => named.filter(p => p.role === role).length;
  if (count('Captain') !== 1) return count('Captain') ? 'Choose only one captain.' : 'Add a captain.';
  if (count('Player') < 4) return `Add ${plural(4 - count('Player'), 'more player')}.`;
  if (count('Player') > 5) return 'A team has at most 5 players besides the captain. Make the others substitutes.';
  if (count('Substitute') > 2) return 'A team has at most 2 substitutes.';
  if (count('Manager') > 1 || count('Coach') > 1) return 'A team has at most one manager and one coach.';
  if (new Set(named.map(p => p.inGameName.trim().toLowerCase())).size !== named.length) return 'Two people have the same in-game name.';
  return '';
}

function TeamForm({ team, tiers }: { team: Team | null; tiers: Tier[] }) {
  const { teams, isOwner, run, fail, refresh } = useAdmin();
  const { values, field, setValues } = useForm({ name: team?.name ?? '', tierId: team?.tierId ?? tiers[0]?.id ?? '', country: team?.country ?? '', region: team?.region ?? '', status: team?.status ?? 'active' });
  const [logo, setLogo] = useState<Picture | null>(null);
  const [roster, setRoster] = useState<Member[]>(() => (team ? team.roster.map(p => ({ ...p, key: nextKey++ })) : ['Captain', 'Player', 'Player', 'Player', 'Player'].map(blank)));
  const change = (key: number, values: Partial<Member>) => setRoster(all => all.map(p => (p.key === key ? { ...p, ...values } : p)));
  const problem = rosterProblem(roster);

  const save = async () => {
    if (problem) return fail(problem);
    const members = roster.filter(p => p.inGameName.trim());
    const body = { ...values, name: values.name.trim(), roster: members.map(({ key, picture, banned, ...person }) => person) };
    const saved = await run(async () => {
      const { data } = await (team ? api.put(`/api/admin/teams/${team.id}`, body) : api.post('/api/admin/teams', body));
      // The team is saved by now, so a picture that fails must not look like the whole form failed.
      const url = `/api/admin/teams/${data.team.id}`;
      const savedRoster: Person[] = data.team.roster ?? [];
      const uploads: [string, string, Picture][] = logo ? [['the logo', `${url}/logo`, logo]] : [];
      for (const p of members) {
        const index = savedRoster.findIndex(x => x.inGameName.toLowerCase() === p.inGameName.trim().toLowerCase());
        if (p.picture && index >= 0) uploads.push([`the photo of ${p.inGameName}`, `${url}/roster/${index}/photo`, p.picture]);
      }
      const missing: string[] = [];
      for (const [name, address, picture] of uploads) await api.post(address, picture).catch(() => missing.push(name));
      return { id: data.team.id as string, missing };
    }, `${body.name} saved.`);
    if (!saved) return;
    await refresh();
    if (saved.missing.length) {
      navigate(adminPath('teams', saved.id));
      fail(`${body.name} is saved, but ${saved.missing.join(' and ')} could not be uploaded. Try adding it again.`);
    } else navigate(list);
  };
  const remove = async () => {
    if (!await confirm(`Permanently delete ${team!.name}? This also deletes its players, team manager accounts, payouts and ranking points. This cannot be undone.`)) return;
    if (await run(() => api.delete(`/api/admin/teams/${team!.id}`), `${team!.name} deleted.`)) { navigate(list); refresh(); }
  };

  return (
    <div className='space-y-6'>
      <FormBlock back={{ to: list, label: 'All teams' }} title={team ? `Edit ${team.name}` : 'New team'} submit={team ? 'Save team' : 'Create team'} onSubmit={save}>
        <ImagePicker label='team logo' preview={logo?.base64 || team?.logoUrl || ''} onChange={setLogo} />
        <div className={columns}>
          <Input label='Team name' required maxLength={60} {...field('name')} />
          <Select label='Tier' required options={tiers.map(t => [t.id, `${t.name} (${teams.filter(x => x.tierId === t.id).length} of ${t.maxTeams} teams)`])} {...field('tierId')} />
          <CountrySelect label='Team country' required value={values.country} onChange={country => setValues(now => ({ ...now, country, region: regionOf(country) }))} />
          <Select label='Region' hint='Filled in from the country where one fits. You can change it.' options={[['', 'No region'], ...REGIONS.map(x => [x, x] as [string, string])]} {...field('region')} />
          <Select label='Status' options={[['active', 'Active'], ['inactive', 'Not active'], ['banned', 'Banned']]} {...field('status')} />
        </div>
        <div>
          <h2 className='text-xl font-bold text-fg'>Roster</h2>
          <p className='mt-1 text-muted'>One captain and 4 or 5 players, with up to 2 substitutes, a manager and a coach. A UID shows who a player is even after a new name or team, so a ban follows them. It is never shown on the public site.</p>
        </div>
        <ul className='space-y-3'>{roster.map((p, i) => {
          const who = p.inGameName || `person ${i + 1}`;
          return (
            <li key={p.key} className='bg-raised/50 p-4'>
              <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
                <ImagePicker label={`photo of ${who}`} preview={p.picture?.base64 || p.photoUrl || ''} onChange={picture => change(p.key, { picture })} />
                <Button aria-label={`Remove ${who}`} onClick={() => setRoster(all => all.filter(x => x.key !== p.key))}>Remove</Button>
              </div>
              {p.banned && <p className='mb-4 font-semibold text-accent'>Banned. See Integrity for the reason.</p>}
              <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
                <Input label='In-game name' maxLength={40} value={p.inGameName} onChange={inGameName => change(p.key, { inGameName })} />
                <Input label='UID' maxLength={40} autoComplete='off' value={p.uid || ''} onChange={uid => change(p.key, { uid })} />
                <Select label='Role' value={p.role} onChange={role => change(p.key, { role })} options={roles} />
                <Input label='Real name' maxLength={80} value={p.realName || ''} onChange={realName => change(p.key, { realName })} />
                <CountrySelect anywhere value={p.country || ''} onChange={country => change(p.key, { country })} />
              </div>
              {playsMatches(p.role) && <div className='mt-4'><WeaponRoles who={who} value={p.weaponRoles ?? []} onChange={weaponRoles => change(p.key, { weaponRoles })} /></div>}
            </li>
          );
        })}</ul>
        <div className='flex flex-wrap items-center gap-4'>
          <Button disabled={roster.length >= MAX_ROSTER} onClick={() => setRoster(all => [...all, blank('Player')])}>Add a person</Button>
          <p className={problem ? 'text-warn' : 'text-ok'}>{problem || 'The roster is complete.'}</p>
        </div>
      </FormBlock>
      {team && isOwner && <Block title='Delete this team' text='To keep its history, set the status to “Not active” instead.'><Button danger onClick={remove}>Delete team</Button></Block>}
    </div>
  );
}

function Tiers({ tiers, onSaved }: { tiers: Tier[]; onSaved: () => void }) {
  const { teams, run } = useAdmin();
  const [editing, setEditing] = useState<Tier | null>(null);
  const { values, field, setValues } = useForm({ name: '', maxTeams: '10' });
  const choose = (tier: Tier | null) => { setEditing(tier); setValues({ name: tier?.name ?? '', maxTeams: String(tier?.maxTeams ?? 10) }); };
  const save = async () => {
    const body = { name: values.name.trim(), maxTeams: Number(values.maxTeams) };
    if (await run(() => (editing ? api.put(`/api/admin/tiers/${editing.id}`, body) : api.post('/api/admin/tiers', body)), `${body.name} saved.`)) { choose(null); onSaved(); }
  };
  const remove = async (t: Tier) => { if (await confirm(`Delete ${t.name}?`)) run(() => api.delete(`/api/admin/tiers/${t.id}`), `${t.name} deleted.`).then(onSaved); };
  return (
    <Block title='Tiers' text={tiers.length ? 'The levels teams compete in.' : 'Teams are grouped into tiers, such as Tier 1 and Tier 2. Add at least one before you add teams.'}>
      {tiers.length > 0 && <Rows>{tiers.map(t => {
        const count = teams.filter(x => x.tierId === t.id).length;
        return <Row key={t.id} title={t.name} detail={`${count} of ${plural(t.maxTeams, 'team')}`}><Button aria-label={`Edit ${t.name}`} onClick={() => choose(t)}>Edit</Button>{!count && <Button danger aria-label={`Delete ${t.name}`} onClick={() => remove(t)}>Delete</Button>}</Row>;
      })}</Rows>}
      <form onSubmit={e => { e.preventDefault(); save(); }} className='mt-4 flex flex-wrap items-end gap-3'>
        <div className='min-w-0 flex-1 basis-44'><Input label={editing ? `New name for ${editing.name}` : 'New tier'} required maxLength={40} placeholder={editing ? undefined : `Tier ${tiers.length + 1}`} {...field('name')} /></div>
        <div className='w-36'><Input label='Most teams' type='number' min='1' required {...field('maxTeams')} /></div>
        <button className={plainButton}>{editing ? 'Save tier' : 'Add tier'}</button>
        {editing && <Button onClick={() => choose(null)}>Cancel</Button>}
      </form>
    </Block>
  );
}

// The public list of teams has no UIDs, so load the full team first.
function EditTeam({ id, tiers }: { id: string; tiers: Tier[] }) {
  const { data, failed, reload } = useLoad<{ team: Team }>(`/api/admin/teams/${id}`);
  return data ? <TeamForm team={data.team} tiers={tiers} /> : <Waiting failed={failed} onRetry={reload} />;
}

export function Teams({ id }: { id: string }) {
  const { teams, isOwner, loading, refresh } = useAdmin();
  const { data, failed, reload } = useLoad<{ tiers: Tier[] }>('/api/admin/tiers');
  const [search, setSearch] = useState('');
  if (!data || loading) return <Waiting failed={failed} onRetry={reload} />;
  const tiers = data.tiers.filter(t => t.active);
  const team = teams.find(t => t.id === id);
  if (tiers.length && id === 'new') return <TeamForm team={null} tiers={tiers} />;
  if (tiers.length && team) return <EditTeam key={id} id={id} tiers={tiers} />;
  const shown = teams.filter(t => includes(`${t.name} ${t.country || ''} ${t.region || ''} ${t.tier}`, search)).sort((a, b) => a.name.localeCompare(b.name));
  const tierBlock = isOwner && <Tiers tiers={tiers} onSaved={() => { reload(); refresh(); }} />;
  return (
    <div className='space-y-6'>
      {!tiers.length && (tierBlock || <Nothing>An owner needs to add a tier before teams can be added.</Nothing>)}
      <Block title='All teams' action={tiers.length > 0 && <Link to={adminPath('teams', 'new')} className='button'>New team</Link>}>
        {id && id !== 'new' && <p role='alert' className='mb-4 text-fg'>That team could not be found.</p>}
        {teams.length > 5 && <Search label='Search teams' value={search} onChange={setSearch} />}
        {shown.length ? <Rows>{shown.map(t => (
          <Row key={t.id} lead={<TeamAvatar team={t} />} title={t.name} detail={`${t.tier}, ${plural(t.roster?.length || 0, 'person', 'people')}, ${plural(t.points, 'point')}`}>
            {t.status && t.status !== 'active' && <Status status={t.status} />}
            <Link to={adminPath('teams', t.id)} aria-label={`Edit ${t.name}`} className={plainButton}>Edit</Link>
          </Row>
        ))}</Rows> : <Nothing>{teams.length ? 'No teams match your search.' : 'No teams yet.'}</Nothing>}
      </Block>
      {tiers.length > 0 && tierBlock}
    </div>
  );
}
