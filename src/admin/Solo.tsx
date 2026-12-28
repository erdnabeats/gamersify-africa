import { confirm } from '../components/confirm';
import { useState } from 'react';
import { ChevronDownIcon } from '../components/icons';
import { BackLink, Input, Select, Status, TextArea } from '../components/ui';
import { mapLabel, matchLength, type SoloMap, type SoloMaps, type SoloMatch, type SoloPlayer, type SoloTournament } from '../features/solo';
import { Nothing, plainButton, primaryButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatDateTime, toDateTimeInput } from '../lib/format';
import { adminPath } from '../lib/navigation';
import { Link, navigate } from '../lib/router';
import { Block, Button, columns, FormBlock, includes, plural, Row, Rows, Search, useAdmin, useForm } from './kit';

const list = adminPath('solo');
const MAX_PLAYERS = 512;
const MORE = 8;
const isOpen = (t: SoloTournament) => ['draft', 'registration'].includes(t.status);

// Suggestions only: hosts can type any map or mode.
const mapNames = ['Killhouse', 'Shipment', 'Rust', 'Nuketown', 'Crash', 'Crossfire', 'Standoff', 'Firing Range', 'Raid', 'Summit', 'Takeoff', 'Hijacked', 'Players choose'];
const modeNames = ['Team Deathmatch', 'Gunfight', 'Search and Destroy', 'Hardpoint', 'Snipers only'];
const newMaps: SoloMaps = { every: ['Killhouse', 'Shipment', 'Nuketown'].map(map => ({ map, mode: 'Team Deathmatch' })), semi: null, final: null };

function MapRows({ title, maps, onChange }: { title: string; maps: SoloMap[]; onChange: (maps: SoloMap[]) => void }) {
  const set = (i: number, part: Partial<SoloMap>) => onChange(maps.map((m, at) => (at === i ? { ...m, ...part } : m)));
  const resize = (count: number) => onChange(Array.from({ length: count }, (_, i) => maps[i] ?? { map: '', mode: maps[maps.length - 1]?.mode ?? '' }));
  return (
    <fieldset className='min-w-0 space-y-4 rounded-xl bg-raised/50 p-3 sm:p-4'>
      <legend className='sr-only'>{title}</legend>
      <div className='max-w-xs'><Select label={`Maps per match, ${title}`} value={String(maps.length)} onChange={value => resize(Number(value))} options={[1, 3, 5, 7, 9].map(n => [String(n), n === 1 ? '1 map' : `${n} maps, first to ${(n + 1) / 2}`])} /></div>
      <ol className='space-y-3'>{maps.map((m, i) => (
        <li key={i} className='grid grid-cols-2 gap-3'>
          <Input label={`Map ${i + 1}`} required maxLength={40} list='solo-maps' value={m.map} onChange={map => set(i, { map })} />
          <Input label={`Mode ${i + 1}`} maxLength={40} list='solo-modes' value={m.mode} onChange={mode => set(i, { mode })} />
        </li>
      ))}</ol>
    </fieldset>
  );
}

function MapSetup({ maps, onChange }: { maps: SoloMaps; onChange: (maps: SoloMaps) => void }) {
  const own = (stage: 'semi' | 'final', title: string) => <>
    <label className='flex min-h-11 items-center gap-3 font-semibold text-fg'>
      <input type='checkbox' className='h-5 w-5' checked={Boolean(maps[stage])} onChange={e => onChange({ ...maps, [stage]: e.target.checked ? maps.every : null })} />
      Different maps in {title}
    </label>
    {maps[stage] && <MapRows title={title} maps={maps[stage]} onChange={next => onChange({ ...maps, [stage]: next })} />}
  </>;
  return (
    <div className='space-y-3'>
      <h3 className='text-lg font-bold text-fg'>Maps, in the order they are played</h3>
      <datalist id='solo-maps'>{mapNames.map(name => <option key={name} value={name} />)}</datalist>
      <datalist id='solo-modes'>{modeNames.map(name => <option key={name} value={name} />)}</datalist>
      <MapRows title='every round' maps={maps.every} onChange={every => onChange({ ...maps, every })} />
      {own('semi', 'the semi-finals')}
      {own('final', 'the final')}
    </div>
  );
}

function SetupForm({ tournament: t, onSaved }: { tournament?: SoloTournament; onSaved?: () => void }) {
  const { run } = useAdmin();
  const { values, field } = useForm({ name: t?.name ?? '', date: toDateTimeInput(t?.date), maxPlayers: String(t?.maxPlayers ?? 16), status: t?.status ?? 'registration', prizePool: t?.prizePool ?? '', rules: t?.rules ?? '' });
  const [maps, setMaps] = useState(t?.maps ?? newMaps);
  const open = !t || isOpen(t);
  const save = async () => {
    const { maxPlayers, status, date, ...rest } = values;
    const body = { ...rest, maps, date: date ? new Date(date).toISOString() : null, ...(open && { status, maxPlayers: Number(maxPlayers) }) };
    if (t) { if (await run(() => api.put(`/api/admin/solo/${t.id}`, body), 'Tournament saved.')) onSaved?.(); return; }
    const saved = await run(() => api.post<{ id: string }>('/api/admin/solo', body), 'Tournament created. Players can enter from its public page.');
    if (saved) navigate(adminPath('solo', saved.data.id), { replace: true });
  };
  return (
    <FormBlock back={t ? undefined : { to: list, label: 'All solo tournaments' }} title={t ? 'Details' : 'New solo tournament'} text={open ? undefined : 'New maps apply to matches not played yet. To change the number of players, reopen entries.'} submit={t ? 'Save details' : 'Create tournament'} onSubmit={save}>
      <div className={columns}>
        <Input label='Name' required maxLength={100} {...field('name')} />
        <Input label='Start, in your time zone' type='datetime-local' {...field('date')} />
        {open && <Input label='Number of players' type='number' required min='2' max={MAX_PLAYERS} inputMode='numeric' hint='Any number works. You can raise it until the bracket is drawn.' {...field('maxPlayers')} />}
        {open && <Select label='Entries' options={[['registration', 'Open'], ['draft', 'Not open yet, hidden from visitors']]} {...field('status')} />}
        <Input label='Prize' maxLength={120} placeholder='₦50,000' {...field('prizePool')} />
      </div>
      <MapSetup maps={maps} onChange={setMaps} />
      <TextArea label='Rules' rows={5} maxLength={5000} placeholder='Allowed weapons, perks, and how long to wait for a late player' {...field('rules')} />
    </FormBlock>
  );
}

function Players({ tournament: t, players, onSaved }: { tournament: SoloTournament; players: SoloPlayer[]; onSaved: () => void }) {
  const { run } = useAdmin();
  const { values, field, setValues } = useForm({ inGameName: '', contact: '' });
  const act = async (action: () => Promise<unknown>, done: string) => { const ok = await run(action, done); onSaved(); return ok; };
  const full = players.length >= t.maxPlayers;
  const more = Math.min(MAX_PLAYERS, t.maxPlayers + MORE);
  const add = async () => { if (await act(() => api.post(`/api/admin/solo/${t.id}/players`, values), `${values.inGameName} added.`)) setValues({ inGameName: '', contact: '' }); };
  return (
    <Block title={`Players, ${players.length} of ${t.maxPlayers}`} text={isOpen(t) ? (full ? 'Every place is taken.' : 'Players enter from the public page. You can also add them here.') : undefined}
      action={isOpen(t) && more > t.maxPlayers && <Button onClick={() => act(() => api.put(`/api/admin/solo/${t.id}`, { maxPlayers: more }), `There are now ${more} places.`)}>Add {more - t.maxPlayers} places</Button>}>
      {isOpen(t) && !full && (
        <form onSubmit={e => { e.preventDefault(); add(); }} className='mb-4 flex flex-wrap items-end gap-3'>
          <div className='min-w-0 flex-1 basis-44'><Input label='In-game name' required maxLength={30} {...field('inGameName')} /></div>
          <div className='min-w-0 flex-1 basis-44'><Input label='WhatsApp or Discord (optional)' maxLength={80} {...field('contact')} /></div>
          <button className={plainButton}>Add player</button>
        </form>
      )}
      {players.length ? <Rows>{players.map(p => (
        <Row key={p.id} title={p.inGameName} detail={[p.contact, p.uid && `UID ${p.uid}`, p.country].filter(Boolean).join(', ')}>
          {isOpen(t) && <Button aria-label={`Remove ${p.inGameName}`} onClick={async () => { if (await confirm(`Remove ${p.inGameName} from ${t.name}?`)) act(() => api.delete(`/api/admin/solo/${t.id}/players/${p.id}`), `${p.inGameName} removed.`); }}>Remove</Button>}
        </Row>
      ))}</Rows> : <Nothing>Nobody has entered yet.</Nothing>}
    </Block>
  );
}

function ResultForm({ url, match: m, onSaved }: { url: string; match: SoloMatch; onSaved: () => void }) {
  const { run, fail, busy } = useAdmin();
  const [scores, setScores] = useState(() => m.maps.map((_, i) => [String(m.results?.[i]?.scoreA ?? ''), String(m.results?.[i]?.scoreB ?? '')]));
  const names = [m.playerAName, m.playerBName];
  const act = async (action: () => Promise<unknown>, done: string) => { if (await run(action, done)) onSaved(); };
  const save = () => {
    const last = scores.map(pair => pair.some(Boolean)).lastIndexOf(true);
    const played = scores.slice(0, last + 1);
    if (played.some(pair => pair.includes(''))) return fail('Enter both scores for each map that was played.');
    act(() => api.put(url, { scores: played.map(pair => pair.map(Number)) }), 'Result saved.');
  };
  const walkover = async (id: string, name: string) => { if (await confirm(`Put ${name} through without playing?`)) act(() => api.put(url, { walkoverTo: id }), `${name} goes through.`); };
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} className='space-y-4 p-3 pt-2 sm:p-5'>
      <p className='text-muted'>{matchLength(m.maps)}. Leave maps that were not needed empty.</p>
      {m.maps.map((map, i) => (
        <fieldset key={i} className='min-w-0'>
          <legend className='mb-1.5 font-semibold text-fg wrap-anywhere'>Map {i + 1}: {mapLabel(map)}</legend>
          <div className='grid max-w-md grid-cols-2 gap-3'>{names.map((name, side) => (
            <label key={side} className='min-w-0 text-sm text-muted'><span className='block truncate'>{name}</span>
              <input type='number' min='0' max='999' inputMode='numeric' value={scores[i][side]} onChange={e => setScores(all => all.map((pair, at) => (at === i ? pair.map((old, s) => (s === side ? e.target.value : old)) : pair)))} className='control mt-1' />
            </label>
          ))}</div>
        </fieldset>
      ))}
      <button disabled={busy} className={primaryButton}>{busy ? 'Saving…' : 'Save result'}</button>
      <div className='flex flex-wrap gap-2'>
        <Button onClick={() => walkover(m.playerAId!, names[0])}>Walkover to {names[0]}</Button>
        <Button onClick={() => walkover(m.playerBId!, names[1])}>Walkover to {names[1]}</Button>
        {m.winnerId && <Button danger onClick={async () => { if (await confirm('Clear this result?')) act(() => api.delete(`${url}/result`), 'Result cleared.'); }}>Clear result</Button>}
      </div>
    </form>
  );
}

function MatchItem({ url, match: m, onSaved }: { url: string; match: SoloMatch; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const name = (value: string) => value || 'To be decided';
  const score = (value: number) => m.status === 'completed' && <span className='tabular-nums'>{value}</span>;
  const summary = <>
    <span className='min-w-0 flex-1 basis-52 text-left wrap-anywhere'>
      <b className='block text-fg'>{name(m.playerAName)} {score(m.scoreA)} <span className='font-normal text-muted'>against</span> {name(m.playerBName)} {score(m.scoreB)}</b>
      {m.winnerId && <span className='text-sm text-muted'>{m.winnerId === m.playerAId ? m.playerAName : m.playerBName} won</span>}
    </span>
    <Status status={m.status} />
  </>;
  if (!m.playerAId || !m.playerBId) return <li className='flex flex-wrap items-center gap-3 rounded-xl bg-raised/50 p-3'>{summary}</li>;
  return (
    <li className='rounded-xl bg-raised/50'>
      <button type='button' aria-expanded={open} onClick={() => setOpen(v => !v)} className='flex w-full flex-wrap items-center gap-3 rounded-xl p-3 hover:bg-raised'>{summary}<ChevronDownIcon size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} /></button>
      {open && <ResultForm url={`${url}/matches/${m.id}`} match={m} onSaved={() => { setOpen(false); onSaved(); }} />}
    </li>
  );
}

type Detail = { tournament: SoloTournament; players: SoloPlayer[]; matches: SoloMatch[]; canDelete: boolean };

function Manage({ id }: { id: string }) {
  const { run, busy, isOrganiser } = useAdmin();
  const url = `/api/admin/solo/${encodeURIComponent(id)}`;
  const { data, failed, reload } = useLoad<Detail>(url);
  if (!data) return <><BackLink to={list}>All solo tournaments</BackLink><Waiting failed={failed} onRetry={reload} /></>;
  const { tournament: t, players, matches, canDelete } = data;
  const act = async (question: string, action: () => Promise<unknown>, done: string) => {
    if (!await confirm(question)) return false;
    const ok = await run(action, done);
    reload();
    return Boolean(ok);
  };
  const remove = async () => { if (await confirm(`Delete ${t.name}, with its players and results? This cannot be undone.`) && await run(() => api.delete(url), `${t.name} deleted.`)) navigate(list); };
  const count = players.length;
  const enough = count >= 2;
  const played = matches.some(m => ['completed', 'walkover'].includes(m.status));
  const champion = t.status === 'completed' && players.find(p => p.id === matches[matches.length - 1]?.winnerId)?.inGameName;
  const next = isOpen(t)
    ? { title: enough ? 'Ready to draw the bracket' : 'Waiting for at least two players', text: enough ? `${plural(count, 'player')} entered. The draw is random, closes entries and starts play.` : 'You can draw the bracket after that.' }
    : champion ? { title: `${champion} is the champion`, text: 'Every match has been played.' }
    : { title: 'Play is under way', text: 'Enter each result below and the winners move through the bracket on their own.' };
  const rounds = [...new Set(matches.map(m => m.round))];
  return (
    <div className='space-y-6'>
      <div>
        <BackLink to={list}>All solo tournaments</BackLink>
        <div className='flex flex-wrap items-center gap-3'><h2 className='text-2xl font-bold text-fg wrap-anywhere'>{t.name}</h2><Status status={t.status} /></div>
        <p className='mt-1 text-muted'>{formatDateTime(t.date)}, 1v1 knockout{t.organiserName && !isOrganiser && `, run by ${t.organiserName}`}</p>
      </div>
      <Block title={next.title} text={next.text}>
        <div className='flex flex-wrap gap-2'>
          {isOpen(t) && <button type='button' disabled={busy || !enough} onClick={() => act(`Draw the bracket for ${plural(count, 'player')}? Entries close and play starts.`, () => api.post(`${url}/draw`), 'Bracket drawn.')} className={primaryButton}>Draw the bracket</button>}
          {t.status !== 'draft' && <Link to={`/solo/${t.id}`} className={plainButton}>Public page</Link>}
          {!isOpen(t) && <Button danger={played} onClick={() => act(played ? 'Reopen entries? The bracket and every result in it are deleted. This cannot be undone.' : 'Reopen entries? You draw the bracket again afterwards.', () => api.post(`${url}/reopen`), 'Entries are open again.')}>Reopen entries</Button>}
        </div>
      </Block>
      {rounds.map(round => {
        const inRound = matches.filter(m => m.round === round);
        const real = inRound.filter(m => m.status !== 'bye');
        const byes = inRound.length - real.length;
        return <Block key={round} title={inRound[0].roundName} text={byes ? `${plural(byes, 'player')} went straight to the next round.` : undefined}><ul className='space-y-2'>{real.map(m => <MatchItem key={m.id} url={url} match={m} onSaved={reload} />)}</ul></Block>;
      })}
      <Players tournament={t} players={players} onSaved={reload} />
      <SetupForm key={`${t.status}${t.maxPlayers}`} tournament={t} onSaved={reload} />
      {canDelete && <Block title='Delete this tournament' text='It disappears from the site, with its players and results.'><Button danger onClick={remove}>Delete tournament</Button></Block>}
    </div>
  );
}

function SoloList() {
  const { isOrganiser } = useAdmin();
  const [search, setSearch] = useState('');
  const { data, failed, reload } = useLoad<{ tournaments: SoloTournament[] }>('/api/admin/solo');
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const shown = data.tournaments.filter(t => includes(t.name, search));
  return (
    <Block title={plural(data.tournaments.length, 'solo tournament')} action={<Link to={adminPath('solo', 'new')} className='button'>New solo tournament</Link>}>
      {data.tournaments.length > 5 && <Search label='Search solo tournaments' value={search} onChange={setSearch} />}
      {shown.length ? <Rows>{shown.map(t => (
        <Row key={t.id} title={t.name} detail={`${formatDateTime(t.date)}, ${t.playerCount} of ${t.maxPlayers} players${t.organiserName && !isOrganiser ? `, run by ${t.organiserName}` : ''}`}><Status status={t.status} /><Link to={adminPath('solo', t.id)} className={plainButton} aria-label={`Open ${t.name}`}>Open</Link></Row>
      ))}</Rows> : <Nothing>{search ? 'No solo tournament has that name.' : 'No solo tournaments yet.'}</Nothing>}
    </Block>
  );
}

export function Solo({ id }: { id: string }) {
  if (id === 'new') return <SetupForm />;
  return id ? <Manage key={id} id={id} /> : <SoloList />;
}
