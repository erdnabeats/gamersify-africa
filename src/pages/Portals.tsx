import { playsMatches } from '../../backend/features/team-options';
import { CountrySelect, WeaponRoles } from '../components/player-fields';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { formatDateTime, withTeamNames } from '../lib/format';
import type { Person, Team } from '../lib/types';
import { CheckIcon, CloseIcon, MatchIcon, SignOutIcon, TeamsIcon } from '../components/icons';
import { Empty, Input, Select, Status, TeamAvatar } from '../components/ui';

// The rooms for match officials and team managers.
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

export function RefereePortal({ signedIn, onSignIn, onSignOut }: { signedIn:boolean; onSignIn:()=>void; onSignOut:()=>void }) {
  const [matches,setMatches]=useState<any[]>([]); const [ref,setRef]=useState<any>(null); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const load=async()=>{try{const [a,b]=await Promise.all([api.get('/api/referee/me'),api.get('/api/referee/matches')]);setRef(a.data.referee);setMatches(b.data.matches||[]);}catch(e:any){setMessage(e?.message||'Could not load referee workspace.');}};
  useEffect(()=>{if(signedIn)load();},[signedIn]);
  const update=async(id:string,p:any)=>{setBusy(true);try{await api.put('/api/referee/matches/'+id+'/operations',p);setMessage('Match operations updated.');await load();}catch(e:any){setMessage(e?.message||'Update failed.');}finally{setBusy(false);}};
  const status=async(id:string,s:string)=>{setBusy(true);try{await api.put('/api/referee/matches/'+id+'/status',{status:s});await load();}catch(e:any){setMessage(e?.message||'Status update failed.');}finally{setBusy(false);}};
  if (!signedIn) return <Gate icon={<MatchIcon className='mx-auto mb-4' size={42} />} title='Referee Control Room' text='Authorized match officials can manage lobbies, readiness, pauses and match status.'><button type='button' onClick={onSignIn} className='button'>Referee sign in</button></Gate>;
  return (
    <div className='space-y-6'>
      <RoomHeader title={ref?.name || 'Referee'} text='Live tournament operations control.' onSignOut={onSignOut} />
      <Notice>{message}</Notice>
      <div className='grid gap-5 xl:grid-cols-2'>{matches.map(m => <RefereeMatch key={m.id} match={m} busy={busy} onChange={next => setMatches(all => all.map(v => (v.id === m.id ? { ...v, ...next } : v)))} onUpdate={changes => update(m.id, changes)} onStatus={next => status(m.id, next)} />)}</div>
      {!matches.length && <Empty text='No active matches assigned.' />}
    </div>
  );
}

function RefereeMatch({ match: m, busy, onChange, onUpdate, onStatus }: { match: any; busy: boolean; onChange: (next: any) => void; onUpdate: (changes: any) => void; onStatus: (status: string) => void }) {
  const [reason, setReason] = useState('');
  const steps = [['check-in', 'Check-in'], ['ready', 'Ready'], ['live', 'Live'], ['completed', 'Complete'], ['no-show', 'No-show']];
  const readiness = (name: string, ready: boolean, change: any) => (
    <button type='button' aria-pressed={ready} disabled={busy} onClick={() => onUpdate(change)} className='button-quiet w-full min-w-0'>{ready && <CheckIcon size={18} className='text-ok' />}<span className='min-w-0 truncate'>{name}: {ready ? 'ready' : 'not ready'}</span></button>
  );
  return (
    <article className='min-w-0 bg-panel'>
      <header className='flex items-center justify-between gap-3 bg-raised px-5 py-3'><span className='font-semibold'>{m.roundName}</span><Status status={m.status} /></header>
      <div className='space-y-6 p-5'>
        <div className='grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 font-display font-bold'><span className='truncate text-end'>{m.teamAName || 'TBD'}</span><span className='text-3xl font-extrabold tabular-nums'>{m.scoreA ?? 0} : {m.scoreB ?? 0}</span><span className='truncate'>{m.teamBName || 'TBD'}</span></div>
        <div role='group' aria-label='Match status' className='choices'>{steps.map(([id, name]) => <button key={id} type='button' aria-pressed={m.status === id} disabled={busy} onClick={() => onStatus(id)} className='choice'>{name}</button>)}</div>
        <div className='grid gap-2 sm:grid-cols-2'>{readiness(m.teamAName, m.teamAReady, { teamAReady: !m.teamAReady })}{readiness(m.teamBName, m.teamBReady, { teamBReady: !m.teamBReady })}</div>
        <form onSubmit={e => { e.preventDefault(); onUpdate({ roomId: m.roomId, roomPassword: m.roomPassword }); }} className='grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]'>
          <Input label='Lobby ID' value={m.roomId || ''} onChange={roomId => onChange({ roomId })} />
          <Input label='Lobby password' value={m.roomPassword || ''} onChange={roomPassword => onChange({ roomPassword })} />
          <button disabled={busy} className='button'>Save lobby</button>
        </form>
        <form onSubmit={e => { e.preventDefault(); onUpdate({ technicalPause: !m.technicalPause, pauseReason: m.technicalPause ? '' : reason }); setReason(''); }} className='flex flex-wrap items-end gap-3'>
          {m.technicalPause ? <p className='min-w-0 flex-1 self-center font-semibold text-warn'>Technical pause active{m.pauseReason && `: ${m.pauseReason}`}</p> : <Input label='Reason for a technical pause' className='flex-1 basis-52' value={reason} onChange={setReason} />}
          <button disabled={busy} className='button-quiet'>{m.technicalPause ? 'Resume' : 'Pause'}</button>
        </form>
      </div>
    </article>
  );
}

export function TeamManagerPortal({ teams, signedIn, onSignIn, onSignOut, onSignUp }: { teams: Team[]; signedIn: boolean; onSignIn: () => void; onSignOut: () => void; onSignUp: () => void }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false); const [section,setSection]=useState<'team'|'tournaments'|'matches'>('team'); const [tournaments,setTournaments]=useState<any[]>([]); const [matches,setMatches]=useState<any[]>([]); const [saving,setSaving]=useState(false); const [readyBusy,setReadyBusy]=useState<Record<string,boolean>>({});
  const load = async () => { setLoading(true); try { const r = await api.get('/api/manager/me'); setTeam(r.data.team); const [tr,ma]=await Promise.all([api.get('/api/manager/tournaments'),api.get('/api/manager/matches')]); setTournaments(tr.data.tournaments||[]); setMatches(ma.data.matches||[]); } catch (e: any) { setMessage(e?.message || 'Could not load your team.'); } finally { setLoading(false); } };
  const register = async (id:string) => { setSaving(true); try { await api.post(`/api/manager/tournaments/${id}/register`); setMessage('Team registered for tournament.'); await load(); } catch(e:any){setMessage(e?.message||'Could not register team.');} finally{setSaving(false);} };
  const setReady = async (m:any) => { setReadyBusy(x=>({...x,[m.id]:true})); try { await api.put('/api/manager/matches/'+m.id+'/ready',{ready:!(m.teamAId===team?.id?m.teamAReady:m.teamBReady)}); setMessage('Match readiness updated.'); await load(); } catch(e:any){setMessage(e?.message||'Could not update readiness.');} finally{setReadyBusy(x=>({...x,[m.id]:false}));} };
  const saveScore = async (m:any, scoreA:string, scoreB:string, mapResults:any[]) => { if(!scoreA.trim()||!scoreB.trim())return setMessage('Enter both scores before submitting the result.'); if(Number(scoreA)===Number(scoreB))return setMessage('A completed match needs a winner, so the scores cannot be level.'); setSaving(true); try { await api.put(`/api/manager/matches/${m.id}`,{scoreA:Number(scoreA),scoreB:Number(scoreB),winnerId:Number(scoreA)>Number(scoreB)?m.teamAId:m.teamBId,status:'completed',mapResults}); setMessage('Match score saved.'); await load(); } catch(e:any){setMessage(e?.message||'Could not save score.');} finally{setSaving(false);} };
  useEffect(() => { if (signedIn) load(); }, [signedIn]);
  const act = async (work: () => Promise<unknown>, done: string, failed: string) => {
    setSaving(true);
    try { await work(); setMessage(done); await load(); } catch (e: any) { setMessage(e?.message || failed); } finally { setSaving(false); }
  };
  if (!signedIn) return <Gate icon={<TeamsIcon className='mx-auto mb-4' size={42} />} title='Team Manager Portal' text='Already approved? Sign in. New here? Submit a manager application for your team.'><button type='button' onClick={onSignIn} className='button'>Sign in</button><button type='button' onClick={onSignUp} className='button-quiet'>Sign up</button></Gate>;
  if (loading) return <p role='status' className='bg-panel p-6 text-muted'>Loading team portal...</p>;
  return (
    <div className='min-w-0 space-y-6'>
      <RoomHeader title={team?.name || 'Team portal'} text='Manage roster, tournament registrations and match results.' onSignOut={onSignOut}>{team && <TeamAvatar team={team} size='h-16 w-16' />}</RoomHeader>
      <Notice>{message}</Notice>
      <div role='group' aria-label='Show' className='choices'>{([['team', 'My Team'], ['tournaments', 'Tournaments'], ['matches', 'Matches']] as const).map(([id, name]) => <button key={id} type='button' aria-pressed={section === id} onClick={() => setSection(id)} className='choice'>{name}</button>)}</div>
      {section === 'team' && <TeamManagerRoster team={team} saving={saving} onSave={async roster => { setSaving(true); try { const r = await api.put('/api/manager/team', { roster }); setTeam(r.data.team); setMessage('Roster updated.'); } catch (e: any) { setMessage(e?.message || 'Could not update roster.'); } finally { setSaving(false); } }} />}
      {section === 'tournaments' && (tournaments.length ? <ul className='divide-y divide-line bg-panel'>{tournaments.map(t => {
        const checkedIn = Boolean(t.checkIns?.[team?.id || '']?.checkedIn);
        const locked = Boolean(t.rosterLocks?.[team?.id || '']?.locked);
        return (
          <li key={t.id} className='flex flex-wrap items-center gap-4 p-5'>
            <div className='min-w-0 flex-1 basis-64'><div className='flex flex-wrap items-center gap-3'><b className='text-lg wrap-anywhere'>{t.name}</b><Status status={t.status} /></div><p className='mt-1 text-sm text-muted'>{formatDateTime(t.date)}, {t.format}, {t.participants?.length || 0}/{t.maxTeams || t.bracketSize} teams</p></div>
            {!t.registered ? <button type='button' disabled={saving || !['draft', 'registration'].includes(t.status)} onClick={() => register(t.id)} className='button'>Register team</button> : <>
              <span className='flex items-center gap-2 font-semibold text-ok'><CheckIcon size={18} />Registered</span>
              {['check-in', 'ongoing'].includes(t.status) && <>
                <button type='button' disabled={saving} onClick={() => act(() => api.post(`/api/manager/tournaments/${t.id}/check-in`, { checkedIn: true }), 'Team checked in.', 'Check-in failed.')} className='button-quiet'>{checkedIn ? 'Checked in' : 'Check in'}</button>
                <button type='button' disabled={saving || locked} onClick={() => act(() => api.post(`/api/manager/tournaments/${t.id}/roster-lock`), 'Roster locked for this tournament.', 'Could not lock roster.')} className='button-quiet'>{locked ? 'Roster locked' : 'Lock roster'}</button>
              </>}
            </>}
          </li>
        );
      })}</ul> : <Empty text='No open tournaments.' />)}
      {section === 'matches' && (matches.length ? <div className='space-y-5'>{withTeamNames(matches, teams).map(m => <ManagerMatchCard key={m.id} match={m} tournamentName={tournaments.find(t => t.id === m.tournamentId)?.name || ''} teamId={team?.id || ''} saving={saving} readyBusy={Boolean(readyBusy[m.id])} onReady={setReady} onSave={saveScore} />)}</div> : <Empty text='No matches assigned to your team yet.' />)}
    </div>
  );
}

const ROLES = ['Captain', 'Player', 'Substitute', 'Manager', 'Coach'];

function TeamManagerRoster({ team, saving, onSave }: { team: Team|null; saving:boolean; onSave:(roster:Person[])=>Promise<void> }) {
  const [roster, setRoster] = useState<Person[]>(team?.roster || []);
  useEffect(() => setRoster(team?.roster || []), [team?.id, team?.updatedAt]);
  const update = (i: number, k: keyof Person, v: string | string[]) => setRoster(r => r.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)));
  return (
    <form onSubmit={e => { e.preventDefault(); onSave(roster); }} className='bg-panel'>
      <div className='flex flex-wrap items-center justify-between gap-3 p-5'><div><h2 className='text-xl font-bold'>Roster</h2><p className='text-sm text-muted'>Edit each person’s name, UID, country, role and weapon roles.</p></div><button disabled={saving} aria-busy={saving} className='button'>{saving ? 'Saving...' : 'Save roster'}</button></div>
      <ul className='divide-y divide-line border-t border-line'>{roster.map((p, i) => (
        <li key={i} className='grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3'><Input label='IGN' value={p.inGameName || ''} onChange={v => update(i, 'inGameName', v)} /><Input label='UID' maxLength={40} autoComplete='off' readOnly={Boolean(team?.roster?.[i]?.uid)} hint={team?.roster?.[i]?.uid ? 'Only Gamersify can change this.' : 'Copy it from the CODM profile. The public never sees it.'} value={p.uid || ''} onChange={v => update(i, 'uid', v)} /><Input label='Real name' value={p.realName || ''} onChange={v => update(i, 'realName', v)} /><CountrySelect anywhere value={p.country || ''} onChange={v => update(i, 'country', v)} /><Select label='Role' value={p.role || 'Player'} onChange={v => update(i, 'role', v)} options={ROLES.map(x => [x, x])} />{playsMatches(p.role) && <div className='sm:col-span-2 lg:col-span-3'><WeaponRoles who={p.inGameName || `Player ${i + 1}`} value={p.weaponRoles ?? []} onChange={v => update(i, 'weaponRoles', v)} /></div>}</li>
      ))}</ul>
    </form>
  );
}

const MODES = ['Hardpoint', 'Search and Destroy', 'Control'];

function ManagerMatchCard({ match, tournamentName, teamId, saving, readyBusy, onReady, onSave }: { match:any; tournamentName:string; teamId:string; saving:boolean; readyBusy:boolean; onReady:(m:any)=>Promise<void>; onSave:(m:any,a:string,b:string,maps:any[])=>Promise<void> }) {
  const [a, setA] = useState(String(match.scoreA ?? ''));
  const [b, setB] = useState(String(match.scoreB ?? ''));
  const [maps, setMaps] = useState<Record<string, [string, string]>>({});
  const setMap = (mode: string, side: 0 | 1, v: string) => setMaps(x => ({ ...x, [mode]: [...(x[mode] || ['', ''])].map((n, i) => (i === side ? v : n)) as [string, string] }));
  const nameA = match.teamAName || match.teamAId;
  const nameB = match.teamBName || match.teamBId;
  const ready = (match.teamAId === teamId && match.teamAReady) || (match.teamBId === teamId && match.teamBReady);
  const results = () => MODES.map(mode => ({ mode, teamAWins: Number(maps[mode]?.[0] || 0), teamBWins: Number(maps[mode]?.[1] || 0) })).filter(x => x.teamAWins + x.teamBWins > 0);
  return (
    <form onSubmit={e => { e.preventDefault(); onSave(match, a, b, results()); }} className='bg-panel'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 bg-raised px-5 py-3'><b className='min-w-0 flex-1 text-lg wrap-anywhere'>{nameA} vs {nameB}</b><Status status={match.status} /><span className='w-full text-sm text-muted'>{match.roundName || 'Match'}{tournamentName && `, ${tournamentName}`}</span></div>
      <div className='space-y-6 p-5'>
        <div className='grid grid-cols-2 gap-4'><Input label={nameA} value={a} onChange={setA} type='number' min='0' inputMode='numeric' /><Input label={nameB} value={b} onChange={setB} type='number' min='0' inputMode='numeric' /></div>
        <div className='grid gap-5 md:grid-cols-3'>{MODES.map(mode => (
          <fieldset key={mode} className='min-w-0'><legend className='mb-1.5 font-semibold'>{mode}</legend><div className='grid grid-cols-2 gap-2'>{[nameA, nameB].map((name, side) => (
            <input key={side} type='number' min='0' max='5' inputMode='numeric' aria-label={`${mode}, ${name}`} value={maps[mode]?.[side] || ''} onChange={e => setMap(mode, side as 0 | 1, e.target.value)} className='control text-center' />
          ))}</div></fieldset>
        ))}</div>
        <div className='flex flex-wrap gap-3'><button disabled={saving} aria-busy={saving} className='button'>{saving ? 'Saving...' : 'Submit result'}</button><button type='button' aria-pressed={ready} disabled={readyBusy} onClick={() => onReady(match)} className='button-quiet'>{ready && <CheckIcon size={18} className='text-ok' />}{readyBusy ? 'Updating...' : ready ? 'Ready confirmed' : 'Mark ready'}</button></div>
      </div>
    </form>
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
