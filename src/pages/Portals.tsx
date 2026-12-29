import { entryProblem, MAX_ROSTER, type Mode } from '../../backend/features/roster-rules';
import { playsMatches } from '../../backend/features/team-options';
import { confirm } from '../components/confirm';
import { CountrySelect, DeviceFields, WeaponRoles } from '../components/player-fields';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { formatDateTime, withTeamNames } from '../lib/format';
import type { Person, Team } from '../lib/types';
import { CheckIcon, CloseIcon, SignOutIcon, TeamsIcon } from '../components/icons';
import { Empty, Input, roomPath, Select, Status, TeamAvatar } from '../components/ui';
import { Link } from '../lib/router';

// The room for team managers.
function Gate({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return <div className='mx-auto max-w-xl bg-panel p-8 text-center sm:p-12'>{icon}<h1 className='font-display text-2xl font-bold sm:text-3xl'>{title}</h1><p className='mt-3 text-muted'>{text}</p><div className='mt-7 flex flex-wrap justify-center gap-3'>{children}</div></div>;
}

function RoomHeader({ title, text, children, onSignOut }: { title: string; text: string; children?: ReactNode; onSignOut: () => void }) {
  return (
    <header className='flex flex-wrap items-center gap-4'>
      {children}
      <div className='min-w-0 flex-1 basis-60'><h1 className='font-display text-2xl font-bold wrap-anywhere sm:text-4xl'>{title}</h1><p className='mt-1 text-muted'>{text}</p></div>
      <button type='button' onClick={onSignOut} className='button-quiet'><SignOutIcon size={18} />Sign out</button>
    </header>
  );
}

const Notice = ({ children }: { children: string }) => (children ? <p role='status' className='bg-raised p-4 text-fg'>{children}</p> : null);

export function TeamManagerPortal({ teams, signedIn, onSignIn, onSignOut, onSignUp }: { teams: Team[]; signedIn: boolean; onSignIn: () => void; onSignOut: () => void; onSignUp: () => void }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false); const [section,setSection]=useState<'team'|'tournaments'|'matches'>('team'); const [tournaments,setTournaments]=useState<any[]>([]); const [royale,setRoyale]=useState<any[]>([]); const [matches,setMatches]=useState<any[]>([]); const [saving,setSaving]=useState(false); const [readyBusy,setReadyBusy]=useState<Record<string,boolean>>({});
  const load = async () => { setLoading(true); try { const r = await api.get('/api/manager/me'); setTeam(r.data.team); const [tr,ma,ro]=await Promise.all([api.get('/api/manager/tournaments'),api.get('/api/manager/matches'),api.get('/api/manager/royale')]); setRoyale(ro.data.tournaments||[]); setTournaments(tr.data.tournaments||[]); setMatches(ma.data.matches||[]); } catch (e: any) { setMessage(e?.message || 'Could not load your team.'); } finally { setLoading(false); } };
  const register = async (address:string) => { setSaving(true); try { await api.post(address); setMessage('Team registered for tournament.'); await load(); } catch(e:any){setMessage(e?.message||'Could not register team.');} finally{setSaving(false);} };
  const setReady = async (m:any) => { setReadyBusy(x=>({...x,[m.id]:true})); try { await api.put('/api/manager/matches/'+m.id+'/ready',{ready:!(m.teamAId===team?.id?m.teamAReady:m.teamBReady)}); setMessage('Match readiness updated.'); await load(); } catch(e:any){setMessage(e?.message||'Could not update readiness.');} finally{setReadyBusy(x=>({...x,[m.id]:false}));} };
  useEffect(() => { if (signedIn) load(); }, [signedIn]);
  const act = async (work: () => Promise<unknown>, done: string, failed: string) => {
    setSaving(true);
    try { await work(); setMessage(done); await load(); } catch (e: any) { setMessage(e?.message || failed); } finally { setSaving(false); }
  };
  if (!signedIn) return <Gate icon={<TeamsIcon className='mx-auto mb-4' size={42} />} title='Team Manager Portal' text='One sign-in for Multiplayer and Battle Royale. New here? Submit a manager application for your team.'><button type='button' onClick={onSignIn} className='button'>Sign in</button><button type='button' onClick={onSignUp} className='button-quiet'>Sign up</button></Gate>;
  if (loading) return <p role='status' className='bg-panel p-6 text-muted'>Loading team portal...</p>;
  return (
    <div className='min-w-0 space-y-6'>
      <RoomHeader title={team?.name || 'Team portal'} text='Your roster, tournaments and results for Multiplayer and Battle Royale.' onSignOut={onSignOut}>{team && <TeamAvatar team={team} size='h-16 w-16' />}</RoomHeader>
      <Notice>{message}</Notice>
      <div role='group' aria-label='Show' className='choices'>{([['team', 'My Team'], ['tournaments', 'Tournaments'], ['matches', 'Matches']] as const).map(([id, name]) => <button key={id} type='button' aria-pressed={section === id} onClick={() => setSection(id)} className='choice'>{name}</button>)}</div>
      {section === 'team' && <TeamManagerRoster team={team} saving={saving} onSave={async roster => { setSaving(true); try { const r = await api.put('/api/manager/team', { roster }); setTeam(r.data.team); setMessage('Roster updated.'); } catch (e: any) { setMessage(e?.message || 'Could not update roster.'); } finally { setSaving(false); } }} />}
      {section === 'tournaments' && team && <>
        <Mode mode='multiplayer' team={team} empty='No open Multiplayer tournaments.'>{tournaments.map(t => {
          const checkedIn = Boolean(t.checkIns?.[team.id]?.checkedIn);
          const locked = Boolean(t.rosterLocks?.[team.id]?.locked);
          return (
            <Entry key={t.id} mode='multiplayer' team={team} tournament={t} detail={`${formatDateTime(t.date)}, ${t.format}, ${t.participants?.length || 0}/${t.maxTeams || t.bracketSize} teams`} open={['draft', 'registration'].includes(t.status)} saving={saving} onRegister={() => register(`/api/manager/tournaments/${t.id}/register`)}>
              {['check-in', 'ongoing'].includes(t.status) && <>
                <button type='button' disabled={saving} onClick={() => act(() => api.post(`/api/manager/tournaments/${t.id}/check-in`, { checkedIn: true }), 'Team checked in.', 'Check-in failed.')} className='button-quiet'>{checkedIn ? 'Checked in' : 'Check in'}</button>
                <button type='button' disabled={saving || locked} onClick={() => act(() => api.post(`/api/manager/tournaments/${t.id}/roster-lock`), 'Roster locked for this tournament.', 'Could not lock roster.')} className='button-quiet'>{locked ? 'Roster locked' : 'Lock roster'}</button>
              </>}
            </Entry>
          );
        })}</Mode>
        <Mode mode='battle-royale' team={team} empty='No open Battle Royale tournaments.'>{royale.map(t => (
          <Entry key={t.id} mode='battle-royale' team={team} tournament={t} detail={`${formatDateTime(t.date)}, ${t.entered}/${t.teamCount} teams`} open={t.status === 'upcoming' && t.entered < t.teamCount} saving={saving} onRegister={() => register(`/api/manager/royale/${t.id}/register`)}>
            <Link to={`/battle-royale/${t.id}`} className='button-quiet'>Groups and results</Link>
          </Entry>
        ))}</Mode>
      </>}
      {section === 'matches' && (matches.length ? <ul className='space-y-5'>{withTeamNames(matches, teams).map(m => <ManagerMatchCard key={m.id} match={m} tournamentName={tournaments.find(t => t.id === m.tournamentId)?.name || ''} teamId={team?.id || ''} readyBusy={Boolean(readyBusy[m.id])} onReady={setReady} />)}</ul> : <Empty text='No matches assigned to your team yet.' />)}
    </div>
  );
}

const MODE_NAMES: Record<Mode, string> = { multiplayer: 'Multiplayer', 'battle-royale': 'Battle Royale' };

// The open tournaments of one mode, with what the team still needs before it can enter.
function Mode({ mode, team, empty, children }: { mode: Mode; team: Team; empty: string; children: ReactNode[] }) {
  const problem = entryProblem(team.roster, mode);
  return (
    <section aria-label={MODE_NAMES[mode]}>
      <h2 className='mb-3 text-xl font-bold'>{MODE_NAMES[mode]}</h2>
      {problem && children.length > 0 && <p className='mb-3 text-warn'>{problem}</p>}
      {children.length ? <ul className='divide-y divide-line bg-panel'>{children}</ul> : <Empty text={empty} />}
    </section>
  );
}

function Entry({ mode, team, tournament: t, detail, open, saving, onRegister, children }: { mode: Mode; team: Team; tournament: any; detail: string; open: boolean; saving: boolean; onRegister: () => void; children: ReactNode }) {
  return (
    <li className='flex flex-wrap items-center gap-4 p-5'>
      <div className='min-w-0 flex-1 basis-64'><div className='flex flex-wrap items-center gap-3'><b className='text-lg wrap-anywhere'>{t.name}</b><Status status={t.status} /></div><p className='mt-1 text-sm text-muted'>{detail}</p></div>
      {t.registered ? <><span className='flex items-center gap-2 font-semibold text-ok'><CheckIcon size={18} />Registered</span>{children}</>
        : <button type='button' aria-label={`Register for ${t.name}`} disabled={saving || !open || Boolean(entryProblem(team.roster, mode))} onClick={onRegister} className='button'>Register team</button>}
    </li>
  );
}

const ROLES = ['Captain', 'Player', 'Substitute', 'Manager', 'Coach'];
type Member = Person & { key: number };
let nextKey = 0;
// The captain first, then everyone else in the order of the role list.
const members = (team: Team | null): Member[] => [...(team?.roster || [])].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.inGameName.localeCompare(b.inGameName)).map(p => ({ ...p, key: nextKey++ }));

function TeamManagerRoster({ team, saving, onSave }: { team: Team | null; saving: boolean; onSave: (roster: Person[]) => Promise<void> }) {
  const [roster, setRoster] = useState<Member[]>(() => members(team));
  useEffect(() => setRoster(members(team)), [team]);
  const update = (key: number, values: Partial<Person>) => setRoster(all => all.map(p => (p.key === key ? { ...p, ...values } : p)));
  const remove = async (p: Member) => {
    if (p.playerId && !await confirm(`Remove ${p.inGameName} from the team?`)) return;
    setRoster(all => all.filter(x => x.key !== p.key));
  };
  const save = <button disabled={saving} aria-busy={saving} className='button'>{saving ? 'Saving...' : 'Save roster'}</button>;
  return (
    <form onSubmit={e => { e.preventDefault(); onSave(roster.map(({ key, ...p }) => p)); }} className='bg-panel'>
      <div className='flex flex-wrap items-center justify-between gap-3 p-5'><div className='min-w-0 flex-1 basis-72'><h2 className='text-xl font-bold'>Roster</h2><p className='max-w-[65ch] text-sm text-muted'>One roster for both modes. Battle Royale needs a captain and at least 3 players. Multiplayer needs a captain and 4 or 5 players.</p></div>{save}</div>
      <dl className='grid gap-x-6 gap-y-4 border-t border-line p-5 sm:grid-cols-2'>{(['multiplayer', 'battle-royale'] as const).map(mode => {
        const problem = entryProblem(roster, mode);
        return <div key={mode}><dt className='font-bold'>{MODE_NAMES[mode]}</dt><dd className={problem ? 'text-warn' : 'flex items-center gap-2 text-ok'}>{problem || <><CheckIcon size={18} />Ready to enter</>}</dd></div>;
      })}</dl>
      <ul className='divide-y divide-line border-t border-line'>{roster.map((p, i) => {
        const locked = Boolean(p.playerId && team?.roster.find(x => x.playerId === p.playerId)?.uid);
        const who = p.inGameName || `Player ${i + 1}`;
        return (
          <li key={p.key} className='grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3'>
            <Input label='IGN' required maxLength={40} value={p.inGameName || ''} onChange={inGameName => update(p.key, { inGameName })} />
            <Input label='UID' maxLength={40} autoComplete='off' readOnly={locked} hint={locked ? 'Only Gamersify can change this.' : 'Copy it from the CODM profile. The public never sees it.'} value={p.uid || ''} onChange={uid => update(p.key, { uid })} />
            <Select label='Role' value={p.role || 'Player'} onChange={role => update(p.key, { role })} options={ROLES.map(x => [x, x])} />
            {playsMatches(p.role) && <DeviceFields value={p} onChange={device => update(p.key, device)} />}
            <Input label='Real name' value={p.realName || ''} onChange={realName => update(p.key, { realName })} />
            <CountrySelect anywhere value={p.country || ''} onChange={country => update(p.key, { country })} />
            {playsMatches(p.role) && <div className='sm:col-span-2 lg:col-span-3'><WeaponRoles who={who} value={p.weaponRoles ?? []} onChange={weaponRoles => update(p.key, { weaponRoles })} /></div>}
            <div className='sm:col-span-2 lg:col-span-3'><button type='button' aria-label={`Remove ${who}`} onClick={() => remove(p)} className='button-quiet'>Remove</button></div>
          </li>
        );
      })}</ul>
      <div className='flex flex-wrap items-center justify-between gap-3 border-t border-line p-5'><button type='button' disabled={roster.length >= MAX_ROSTER} onClick={() => setRoster(all => [...all, { key: nextKey++, inGameName: '', role: 'Player' }])} className='button-quiet'>Add a person</button>{save}</div>
    </form>
  );
}

function ManagerMatchCard({ match, tournamentName, teamId, readyBusy, onReady }: { match: any; tournamentName: string; teamId: string; readyBusy: boolean; onReady: (m: any) => Promise<void> }) {
  const ready = (match.teamAId === teamId && match.teamAReady) || (match.teamBId === teamId && match.teamBReady);
  const waiting = ['scheduled', 'check-in', 'ready'].includes(match.status);
  return (
    <li className='bg-panel'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 bg-raised px-5 py-3'><b className='min-w-0 flex-1 text-lg wrap-anywhere'>{match.teamAName} vs {match.teamBName}</b><Status status={match.status} /><span className='w-full text-sm text-muted'>{match.roundName || 'Match'}{tournamentName && `, ${tournamentName}`}</span></div>
      <div className='flex flex-wrap gap-3 p-5'>
        {match.status !== 'bye' && <Link to={roomPath(match.id)} className='button'>Open match room</Link>}
        {waiting && <button type='button' aria-pressed={ready} disabled={readyBusy} onClick={() => onReady(match)} className='button-quiet'>{ready && <CheckIcon size={18} className='text-ok' />}{readyBusy ? 'Updating...' : ready ? 'Ready confirmed' : 'Mark ready'}</button>}
      </div>
    </li>
  );
}

export function TeamManagerSignup({ onClose }: { onClose: () => void }) {
  const [teams,setTeams]=useState<Team[]>([]); const [name,setName]=useState(''); const [email,setEmail]=useState(''); const [teamId,setTeamId]=useState(''); const [message,setMessage]=useState(''); const [done,setDone]=useState(false); const [busy,setBusy]=useState(false);
  useEffect(()=>{api.get('/api/public/teams').then(r=>setTeams(r.data.teams||[])).catch(()=>setMessage('Could not load teams.'));},[]);
  const submit=async()=>{if(!name.trim()||!email.trim()||!teamId)return setMessage('Name, email and team are required.');setBusy(true);try{await api.post('/api/public/team-manager-applications',{name,email,teamId});setDone(true);}catch(e:any){setMessage(e?.message||'Could not submit application.');}finally{setBusy(false);}};
  return (
    <div className='overlay'><div role='dialog' aria-modal='true' aria-label='Apply for Team Manager access' className='w-full max-w-lg border border-line bg-panel p-6 sm:p-8'>
      <div className='flex items-start justify-between gap-4'><h2 className='text-2xl font-bold'>Apply for access</h2><button type='button' onClick={onClose} aria-label='Close' className='icon-button'><CloseIcon size={18} /></button></div>
      {done ? <div role='status' className='mt-6 bg-raised p-5'><h3 className='flex items-center gap-2 font-bold text-ok'><CheckIcon size={18} />Application submitted</h3><p className='mt-2 text-fg'>Your application is now pending Super Admin approval. Once approved, sign in with the same email to access your team portal.</p></div> : (
        <form onSubmit={e => { e.preventDefault(); submit(); }} className='mt-6 space-y-5'>
          <Input label='Full name' value={name} onChange={setName} required autoComplete='name' />
          <Input label='Email address' type='email' value={email} onChange={setEmail} required autoComplete='email' />
          <Select label='Team' value={teamId} onChange={setTeamId} required options={[['', 'Select your team'], ...teams.filter(t => t.status !== 'banned').map(t => [t.id, t.name] as [string, string])]} />
          {message && <p role='alert' className='text-accent'>{message}</p>}
          <button disabled={busy} aria-busy={busy} className='button w-full'>{busy ? 'Submitting...' : 'Submit application'}</button>
        </form>
      )}
    </div></div>
  );
}
