import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';
import { auth } from './lib/auth';
import { formatDateTime, formatDay, inPlayOrder, newestFirst, normalizeNews, toDateTimeInput, withTeamNames, withTier } from './lib/format';
import { pageTitle } from './lib/navigation';
import { Link, navigate, usePath } from './lib/router';
import type { AdminSection, Dashboard, Match, Person, Team, Tier, Tournament, TransferNews } from './lib/types';
import { SiteFooter, SiteHeader } from './components/SiteHeader';
import { BannerArt } from './components/Logo';
import { ScoreStrip } from './components/match-night';
import { Empty, Input, Loading, SafeImage, Select, TeamAvatar, TeamsContext } from './components/ui';
import { FeaturePage, isFeaturePath, SiteSearch, StaffManager } from './features';
import { Home } from './pages/Home';
import { About, Contact, NotFound } from './pages/Info';
import { Production } from './pages/Production';
import { Live } from './pages/Live';
import { News } from './pages/News';
import { PlayerDetail, Players } from './pages/Players';
import { Rankings } from './pages/Rankings';
import { TeamDetail, Teams } from './pages/Teams';
import { TournamentDetail, Tournaments } from './pages/Tournaments';
import { BanIcon, CalendarIcon, CameraIcon, ChevronRightIcon, ClipboardIcon, CloseIcon, DownloadIcon, EditIcon, LayersIcon, MatchIcon, NewsIcon, PlayerIcon, PlusIcon, RefreshIcon, SettingsIcon, ShieldIcon, SignOutIcon, StatsIcon, TeamsIcon, TrashIcon, TrophyIcon } from './components/icons';

// What the server says the signed-in admin can do. It checks every action itself too.
type Staff = { role: string; sections: AdminSection[] };
const OwnerContext = createContext(false);

function App() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('gamersify_theme') !== 'light');
  const path = usePath();
  const [teams, setTeams] = useState<Team[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [transferNews, setTransferNews] = useState<TransferNews[]>([]);
  const [liveMatches, setLiveMatches] = useState<Match[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [publicLoading, setPublicLoading] = useState(true);
  const [staff, setStaff] = useState<Staff | null>(null);
  const signedIn = Boolean(staff);
  const isOwner = staff?.role === 'Super Admin';
  const [managerSignedIn, setManagerSignedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [passwordResetMode, setPasswordResetMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [passwordResetAdmin, setPasswordResetAdmin] = useState(false);
  const [passwordResetToken, setPasswordResetToken] = useState('');
  const [passwordResetEmail, setPasswordResetEmail] = useState('');
  const [passwordResetNew, setPasswordResetNew] = useState('');
  const [passwordResetConfirm, setPasswordResetConfirm] = useState('');
  const [managerSignupOpen, setManagerSignupOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');
  const [refereeSignedIn, setRefereeSignedIn] = useState(false);

  useEffect(() => { localStorage.setItem('gamersify_theme', darkMode ? 'dark' : 'light'); document.documentElement.classList.toggle('light', !darkMode); document.documentElement.style.colorScheme = darkMode ? 'dark' : 'light'; }, [darkMode]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('resetPassword');
    const email = params.get('email');
    if (token && email) {
      setPasswordResetToken(token);
      setPasswordResetEmail(email);
      setPasswordResetMode('reset');
      setPasswordResetAdmin(params.get('account') === 'admin');
      setLoginOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);


  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const user = await auth.getUser();
        if (!user || !active) return;
        const isManager = user.role === 'Team Manager';
        const { data } = await api.get(isManager ? '/api/manager/me' : '/api/admin/me');
        if (!active || !data?.user) return;
        setStaff(isManager ? null : data.user);
        setManagerSignedIn(isManager);
      } catch {}
    };
    restoreSession().finally(() => { if (active) setAuthReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authReady || (!signedIn && !managerSignedIn)) return;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setAdminMessage('Your session is still active. Continue using the app to keep working securely.');
      }, 45 * 60 * 1000);
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(event => window.addEventListener(event, resetIdleTimer, { passive: true }));
    resetIdleTimer();
    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      events.forEach(event => window.removeEventListener(event, resetIdleTimer));
    };
  }, [authReady, signedIn, managerSignedIn]);

  useEffect(() => { document.title = pageTitle(path); }, [path]);

  useEffect(() => {
    const failed = () => setLoadFailed(true);
    Promise.allSettled([
      api.get('/api/public/teams').then(r => setTeams((r.data.teams || []).map(withTier))).catch(failed),
      api.get('/api/public/tournaments').then(r => setTournaments(r.data.tournaments || [])).catch(failed),
      api.get('/api/public/transfer-news').then(r => setTransferNews(newestFirst((r.data.news || []).map(normalizeNews)))).catch(failed),
      api.get('/api/public/live').then(r => setLiveMatches(inPlayOrder(r.data.matches || []))).catch(failed),
    ]).then(() => setPublicLoading(false));
  }, []);

  const rankedTeams = useMemo(() => [...teams].sort((a, b) => b.points - a.points), [teams]);

  const refreshPublic = async () => {
    const [teamResult, tournamentResult] = await Promise.all([
      api.get('/api/public/teams').catch(() => null),
      api.get('/api/public/tournaments').catch(() => null),
    ]);
    if (teamResult?.data?.teams) setTeams(teamResult.data.teams.map(withTier));
    if (tournamentResult?.data?.tournaments) setTournaments(tournamentResult.data.tournaments);
  };

  const submitLogin = async () => {
    if (!loginEmail.trim() || !loginPassword) {
      setAdminMessage('Email and password are required.');
      return;
    }

    setLoginLoading(true);
    setAdminMessage('');

    try {
      const user = await auth.login(loginEmail.trim(), loginPassword);

      if (user.role !== 'Team Manager') {
        const me = await api.get('/api/admin/me');

        if (!me.data?.user) {
          throw new Error('This account is not authorized as an administrator.');
        }

        setStaff(me.data.user);
        setManagerSignedIn(false);
        setAdminSection('overview');
        navigate('/admin');
      } else {
        const me = await api.get('/api/manager/me');

        if (!me.data?.user) {
          throw new Error('This account is not authorized as a Team Manager.');
        }

        setManagerSignedIn(true);
        setStaff(null);
        navigate('/manager');
      }

      setLoginOpen(false);
      setLoginPassword('');
    } catch (e: any) {
      await auth.signOut().catch(() => {});

      setAdminMessage(
        e?.message === 'Forbidden' ? 'This account cannot open the admin area.' : e?.message || 'Sign-in failed.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const signIn = () => {
    setLoginEmail('');
    setLoginPassword('');
    setAdminMessage('');
    setPasswordResetMode('login');
    setLoginOpen(true);
  };

  const signInReferee = async () => { setAdminMessage(''); try { await auth.signIn({ scope: 'openid email profile offline_access' }); await api.get('/api/referee/me'); setRefereeSignedIn(true); navigate('/referee'); } catch (e:any) { setAdminMessage(e?.message || 'Referee sign-in failed.'); } };

  const closeLogin = () => {
    setLoginOpen(false);
    setAdminMessage('');
    setLoginPassword('');
  };

  const requestManagerPasswordReset = async () => {
    if (!loginEmail.trim()) {
      setAdminMessage('Enter your manager email first.');
      return;
    }
    setLoginLoading(true);
    setAdminMessage('');
    try {
      const response = await api.post('/api/auth/forgot-password', { email: loginEmail.trim() });
      setAdminMessage(response.data?.message || 'If the account exists, a reset link has been sent.');
      if (response.data?.resetUrl && import.meta.env.DEV) {
        setAdminMessage(`Reset link generated for local development. ${response.data.resetUrl}`);
      }
    } catch (e: any) {
      setAdminMessage(e?.message || 'Could not request a password reset.');
    } finally {
      setLoginLoading(false);
    }
  };

  const passwordMin = passwordResetAdmin ? 12 : 8;
  const submitManagerPasswordReset = async () => {
    if (!passwordResetNew || !passwordResetConfirm) {
      setAdminMessage('Enter and confirm your new password.');
      return;
    }
    if (passwordResetNew.length < passwordMin) {
      setAdminMessage(`Password must be at least ${passwordMin} characters.`);
      return;
    }
    if (passwordResetNew !== passwordResetConfirm) {
      setAdminMessage('Passwords do not match.');
      return;
    }
    setLoginLoading(true);
    setAdminMessage('');
    try {
      const response = await api.post('/api/auth/reset-password', {
        token: passwordResetToken,
        email: passwordResetEmail,
        password: passwordResetNew,
        confirmPassword: passwordResetConfirm,
      });
      setAdminMessage(response.data?.message || 'Password reset successfully. You can now sign in.');
      setLoginEmail(passwordResetEmail);
      setLoginPassword('');
      setPasswordResetNew('');
      setPasswordResetConfirm('');
      setPasswordResetMode('login');
    } catch (e: any) {
      setAdminMessage(e?.message || 'Could not reset password.');
    } finally {
      setLoginLoading(false);
    }
  };

  const signOut = async () => {
    await auth.signOut();
    setStaff(null);
    setManagerSignedIn(false);
    setRefereeSignedIn(false);
    navigate('/');
  };

  const openAdmin = () => (signedIn ? navigate('/admin') : signIn());
  const account = signedIn ? { label: 'Admin' as const, open: openAdmin }
    : managerSignedIn ? { label: 'My team' as const, open: () => navigate('/manager') }
    : { label: 'Sign in' as const, open: signIn };

  const [section, id] = path.split('/').filter(Boolean).map(decodeURIComponent);
  const page = () => {
    if (isFeaturePath(path)) return <FeaturePage path={path} isAdmin={isOwner} sections={staff?.sections ?? []} onNavigate={navigate} />;
    switch (section) {
      case 'live': return <Live />;
      case 'rankings': return <Rankings />;
      case 'tournaments': return id ? <TournamentDetail id={id} /> : <Tournaments tournaments={tournaments} teams={teams} loading={publicLoading} />;
      case 'teams': return id ? <TeamDetail id={id} /> : <Teams teams={rankedTeams} loading={publicLoading} />;
      case 'players': return id ? <PlayerDetail id={id} teams={teams} /> : <Players />;
      case 'news': return <News news={transferNews} loading={publicLoading} />;
      case 'event-production': return <Production />;
      case 'about': return <About />;
      case 'contact': return <Contact />;
      case 'referee': return <RefereePortal signedIn={refereeSignedIn} onSignIn={signInReferee} onSignOut={signOut} />;
      case 'manager': return authReady ? <TeamManagerPortal teams={teams} signedIn={managerSignedIn} onSignIn={signIn} onSignOut={signOut} onSignUp={() => setManagerSignupOpen(true)} /> : <Loading />;
      case 'admin': return authReady ? <Admin staff={staff} onSignIn={signIn} onSignOut={signOut} section={adminSection} setSection={setAdminSection} teams={teams} tournaments={tournaments} matches={liveMatches} busy={busy} setBusy={setBusy} message={adminMessage} setMessage={setAdminMessage} refresh={refreshPublic} /> : <Loading />;
      default: return <NotFound />;
    }
  };

  return (
    <TeamsContext value={teams}><OwnerContext value={isOwner}>
    <div className='site flex min-h-screen flex-col bg-ink text-fg'>
      <a href='#main' className='skip-link'>Skip to content</a>
      <SiteHeader path={path} dark={darkMode} onToggleTheme={() => setDarkMode(v => !v)} account={account} search={<SiteSearch onNavigate={navigate} />} />

      {!['admin', 'manager', 'referee'].includes(section) && <ScoreStrip matches={liveMatches} />}

      <main id='main' tabIndex={-1} className='flex-1 outline-none'>
        {loadFailed && (
          <div className='container pt-6'>
            <div role='alert' className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised px-5 py-4 text-warn'>
              <span>Some data could not be loaded. Check your connection.</span>
              <button type='button' onClick={() => window.location.reload()} className='button-quiet'>Try again</button>
            </div>
          </div>
        )}
        {section ? <div className='relative isolate'><div className='page-stage'><BannerArt /></div><div className='container py-10 lg:py-16'>{page()}</div></div>
          : <Home tournaments={tournaments} teams={rankedTeams} news={transferNews} matches={liveMatches} loading={publicLoading} />}
      </main>

      <SiteFooter onAdmin={openAdmin} adminLabel={signedIn ? 'Admin' : 'Admin sign-in'} />

      {managerSignupOpen && <TeamManagerSignup onClose={() => setManagerSignupOpen(false)} />}
      {loginOpen && (
        <div className='overlay' onKeyDown={e => { if (e.key === 'Escape') closeLogin(); }}>
          <div role='dialog' aria-modal='true' aria-labelledby='login-title' className='w-full max-w-md rounded-2xl border border-line bg-panel p-6'>
            <div className='mb-6 flex items-start justify-between'>
              <div>
                <h2 id='login-title' className='font-display text-2xl font-bold text-fg'>
                  {passwordResetMode === 'reset' ? 'Choose a password' : 'Sign in'}
                </h2>
                <p className='mt-1 text-sm text-muted'>
                  {passwordResetMode === 'reset' ? 'Then sign in with your email and this password.' : 'For Gamersify admins and team managers.'}
                </p>
              </div>

              <button
                type='button'
                aria-label='Close'
                onClick={closeLogin}
                className='icon-button'
              >
                <CloseIcon size={20} />
              </button>
            </div>

            {passwordResetMode === 'reset' ? (
              <div className='space-y-4'>
                <p className='text-sm leading-6 text-muted'>Set a new password for your {passwordResetAdmin ? 'admin' : 'Team Manager'} account.</p>
                <label className='block text-sm font-medium'>Email<input type='email' value={passwordResetEmail} onChange={e=>setPasswordResetEmail(e.target.value)} className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                <label className='block text-sm font-medium'>New password ({passwordMin}+ characters)<input type='password' value={passwordResetNew} onChange={e=>setPasswordResetNew(e.target.value)} autoComplete='new-password' className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                <label className='block text-sm font-medium'>Confirm new password<input type='password' value={passwordResetConfirm} onChange={e=>setPasswordResetConfirm(e.target.value)} autoComplete='new-password' className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                {adminMessage && <div className='rounded-xl border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
                <button type='button' onClick={submitManagerPasswordReset} disabled={loginLoading} className='w-full rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-50'>{loginLoading?'Resetting...':'Set new password'}</button>
                <button type='button' onClick={()=>{setPasswordResetMode('login');setAdminMessage('');}} className='w-full rounded-xl border border-line px-4 py-3 text-sm font-semibold text-fg'>Back to sign in</button>
              </div>
            ) : passwordResetMode === 'forgot' ? (
              <div className='space-y-4'>
                <p className='text-sm leading-6 text-muted'>Team managers: enter your email and we’ll send a password reset link. Admins: ask a Gamersify owner for a new password link.</p>
                <label className='block text-sm font-medium'>Email<input type='email' value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} placeholder='you@example.com' autoComplete='email' className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                {adminMessage && <div className='rounded-xl border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
                <button type='button' onClick={requestManagerPasswordReset} disabled={loginLoading} className='w-full rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-50'>{loginLoading?'Sending...':'Send reset link'}</button>
                <button type='button' onClick={()=>{setPasswordResetMode('login');setAdminMessage('');}} className='w-full rounded-xl border border-line px-4 py-3 text-sm font-semibold text-fg'>Back to sign in</button>
              </div>
            ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitLogin();
              }}
              className='space-y-4'
            >
              <div>
                <label className='block text-sm font-medium text-fg'>Email
                  <input type='email' value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder='you@example.com' autoComplete='email' autoFocus className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' />
                </label>
              </div>
              <div>
                <label className='block text-sm font-medium text-fg'>Password
                  <input type='password' value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder='Enter your password' autoComplete='current-password' className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' />
                </label>
              </div>
              {adminMessage && <div className='rounded-xl border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
              <button type='submit' disabled={loginLoading} className='w-full rounded-xl bg-brand px-4 py-3 font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50'>{loginLoading ? 'Signing in...' : 'Sign in'}</button>
              <button type='button' onClick={()=>{setPasswordResetMode('forgot');setAdminMessage('');}} className='w-full text-center text-sm font-semibold text-accent hover:text-fg'>Forgot password?</button>
              <div className='border-t border-line pt-4 text-sm text-muted'>
                <p>No account yet?</p>
                <div className='flex flex-wrap gap-x-5'>
                  <Link to='/become-an-admin' onClick={closeLogin} className='text-link text-fg'>Become an admin</Link>
                  <button type='button' onClick={() => { closeLogin(); setManagerSignupOpen(true); }} className='text-link text-fg'>Manage a team</button>
                  <Link to='/account' onClick={closeLogin} className='text-link text-fg'>Fan account</Link>
                </div>
              </div>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
    </OwnerContext></TeamsContext>
  );
}

function RefereePortal({ signedIn, onSignIn, onSignOut }: { signedIn:boolean; onSignIn:()=>void; onSignOut:()=>void }) {
  const [matches,setMatches]=useState<any[]>([]); const [ref,setRef]=useState<any>(null); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const load=async()=>{try{const [a,b]=await Promise.all([api.get('/api/referee/me'),api.get('/api/referee/matches')]);setRef(a.data.referee);setMatches(b.data.matches||[]);}catch(e:any){setMessage(e?.message||'Could not load referee workspace.');}};
  useEffect(()=>{if(signedIn)load();},[signedIn]);
  const update=async(id:string,p:any)=>{setBusy(true);try{await api.put('/api/referee/matches/'+id+'/operations',p);setMessage('Match operations updated.');await load();}catch(e:any){setMessage(e?.message||'Update failed.');}finally{setBusy(false);}};
  const status=async(id:string,s:string)=>{setBusy(true);try{await api.put('/api/referee/matches/'+id+'/status',{status:s});await load();}catch(e:any){setMessage(e?.message||'Status update failed.');}finally{setBusy(false);}};
  if(!signedIn)return <div className='mx-auto max-w-lg rounded-2xl border border-line bg-panel p-8 text-center'><MatchIcon className='mx-auto mb-4 text-fg' size={42}/><h2 className='font-display text-2xl'>Referee Control Room</h2><p className='mt-3 text-muted'>Authorized match officials can manage lobbies, readiness, pauses and match status.</p><button onClick={onSignIn} className='mt-6 rounded-xl bg-brand text-white px-6 py-3 font-bold'>Referee sign in</button></div>;
  return <div className='space-y-5'><div className='rounded-2xl border border-line bg-panel p-6'><p className='text-xs font-bold text-accent'>Match Official</p><h1 className='font-display mt-2 text-3xl font-bold'>{ref?.name||'Referee'}</h1><p className='mt-1 text-sm text-muted'>Live tournament operations control.</p></div>{message&&<div className='rounded-xl border border-accent bg-raised p-3 text-sm'>{message}</div>}<div className='grid gap-4 xl:grid-cols-2'>{matches.map(m=><article key={m.id} className='rounded-2xl border border-line bg-panel p-5'><div className='flex justify-between'><span className='rounded-full bg-raised px-3 py-1 text-xs font-bold'>{m.status}</span><span className='text-xs text-muted'>{m.roundName}</span></div><div className='mt-5 text-center text-xl font-bold'>{m.teamAName||'TBD'} <span className='mx-2 text-muted'>VS</span> {m.teamBName||'TBD'}<div className='mt-2 text-3xl'>{m.scoreA??0} : {m.scoreB??0}</div></div><div className='mt-4 grid gap-2 sm:grid-cols-3'><input placeholder='Lobby ID' value={m.roomId||''} onChange={e=>setMatches(x=>x.map(v=>v.id===m.id?{...v,roomId:e.target.value}:v))} className='rounded-xl border px-3 py-2 text-sm'/><input placeholder='Password' value={m.roomPassword||''} onChange={e=>setMatches(x=>x.map(v=>v.id===m.id?{...v,roomPassword:e.target.value}:v))} className='rounded-xl border px-3 py-2 text-sm'/><button disabled={busy} onClick={()=>update(m.id,{roomId:m.roomId,roomPassword:m.roomPassword})} className='rounded-xl bg-violet text-white px-3 py-2 text-sm font-bold'>Save lobby</button></div><div className='mt-3 grid grid-cols-2 gap-2'><button disabled={busy} onClick={()=>update(m.id,{teamAReady:!m.teamAReady})} className='rounded-xl border border-line p-3 text-xs'>{m.teamAName}: {m.teamAReady?'READY':'NOT READY'}</button><button disabled={busy} onClick={()=>update(m.id,{teamBReady:!m.teamBReady})} className='rounded-xl border border-line p-3 text-xs'>{m.teamBName}: {m.teamBReady?'READY':'NOT READY'}</button></div><div className='mt-3 flex items-center justify-between rounded-xl border border-warn/50 p-3'><span className='text-xs'>{m.technicalPause?'Technical pause active':'Match running normally'}</span><button disabled={busy} onClick={()=>update(m.id,{technicalPause:!m.technicalPause,pauseReason:m.technicalPause?'':(window.prompt('Pause reason')||'')})} className='rounded-lg border border-line px-3 py-2 text-xs font-bold'>{m.technicalPause?'Resume':'Pause'}</button></div><div className='mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5'>{[['check-in','Check-in'],['ready','Ready'],['live','Live'],['completed','Complete'],['no-show','No-show']].map(([s,l])=><button key={s} disabled={busy} onClick={()=>status(m.id,s)} className='rounded-xl border border-line px-2 py-2 text-xs font-bold'>{l}</button>)}</div></article>)}{!matches.length&&<Empty text='No active matches assigned.'/>}</div><button onClick={onSignOut} className='rounded-xl border border-line px-4 py-2 text-sm'>Sign out</button></div>;
}


function DisputeManagerPro({ busy, setBusy, setMessage }: { busy:boolean; setBusy:(x:boolean)=>void; setMessage:(x:string)=>void }) {
  const [items,setItems]=useState<any[]>([]); const [loading,setLoading]=useState(true); const [saving,setSaving]=useState('');
  const [drafts,setDrafts]=useState<Record<string,{status:string;resolution:string}>>({});
  const load=async()=>{setLoading(true);try{const r=await api.get('/api/admin/disputes');const list=r.data.disputes||[];setItems(list);setDrafts(Object.fromEntries(list.map((d:any)=>[d.id,{status:d.status||'open',resolution:d.resolution||''}])));}catch(e:any){setMessage(e?.message||'Could not load disputes.');}finally{setLoading(false);}};
  useEffect(()=>{load();},[]);
  const update=async(d:any)=>{const v=drafts[d.id]||{status:d.status||'open',resolution:d.resolution||''};if(!v.resolution.trim()&&v.status!=='open')return setMessage('Add a resolution note before closing or escalating a dispute.');setSaving(d.id);setBusy(true);try{await api.put('/api/admin/disputes/'+d.id,v);setMessage('Dispute updated.');await load();}catch(e:any){setMessage(e?.message||'Could not update dispute.');}finally{setSaving('');setBusy(false);}};
  return <div className='space-y-5'><div className='border-b border-line pb-4'><p className='text-xs font-bold text-accent'>Match integrity</p><h3 className='mt-1 text-2xl font-bold'>Dispute desk</h3><p className='mt-1 text-sm text-muted'>Review match disputes raised by African team managers and record the decision.</p></div>{loading?<div className='rounded-2xl border border-line p-10 text-center text-muted'>Loading disputes...</div>:!items.length?<div className='rounded-2xl border border-dashed border-line p-12 text-center'><MatchIcon className='mx-auto text-fg' size={30}/><h4 className='mt-3 font-bold'>No disputes</h4><p className='mt-1 text-sm text-muted'>Open match disputes will appear here.</p></div>:<div className='space-y-3'>{items.map((d:any)=><article key={d.id} className='rounded-2xl border border-line bg-panel p-4 sm:p-5'><div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'><div className='min-w-0'><span className='text-xs font-bold text-accent'>DISPUTE · {d.status||'open'}</span><h4 className='mt-1 break-words text-lg font-bold'>Match {d.matchId}</h4><p className='mt-1 text-sm text-muted'>{d.reason||'No reason supplied.'}</p><p className='mt-2 text-xs text-muted'>{d.raisedBy||'Team Manager'} · {d.createdAt?new Date(d.createdAt).toLocaleString():''}</p>{d.evidenceUrl&&<a href={d.evidenceUrl} target='_blank' rel='noreferrer' className='mt-2 inline-block text-xs font-bold text-accent'>View evidence ↗</a>}</div><span className='shrink-0 rounded-full border border-accent px-3 py-1 text-xs font-bold text-accent'>{d.status||'open'}</span></div><div className='mt-4 grid gap-3 lg:grid-cols-[180px_1fr_auto] lg:items-end'><Select label='Decision' value={drafts[d.id]?.status||d.status||'open'} onChange={v=>setDrafts(x=>({...x,[d.id]:{...(x[d.id]||{}),status:v}}))} options={['open','resolved','rejected','escalated'].map(x=>[x,x])}/><Input label='Resolution / admin note' value={drafts[d.id]?.resolution||''} onChange={v=>setDrafts(x=>({...x,[d.id]:{...(x[d.id]||{}),resolution:v}}))}/><button disabled={busy||saving===d.id} onClick={()=>update(d)} className='rounded-xl bg-brand text-white px-4 py-3 text-sm font-bold'>{saving===d.id?'Saving...':'Save decision'}</button></div></article>)}</div>}</div>;
}

function Admin({ staff, onSignIn, onSignOut, section, setSection, teams, tournaments, matches, busy, setBusy, message, setMessage, refresh }: {
  staff: Staff | null; onSignIn: () => void; onSignOut: () => void; section: AdminSection; setSection: (x: AdminSection) => void; teams: Team[]; tournaments: Tournament[]; matches: Match[]; busy: boolean; setBusy: (x: boolean) => void; message: string; setMessage: (x: string) => void; refresh: () => Promise<void>;
}) {
  const isOwner = useContext(OwnerContext);
  if (!staff) return <div className='mx-auto max-w-lg rounded-2xl border border-line bg-panel p-8 text-center'><ShieldIcon className='mx-auto mb-4 text-fg' size={42} /><h2 className='font-display text-2xl'>Admin control room</h2><p className='mt-3 text-muted'>Sign in with your authorized Gamersify administrator account.</p><button onClick={onSignIn} className='mt-6 rounded-xl bg-brand px-6 py-3 font-bold text-white hover:bg-brand-hover'>Sign in securely</button><p className='mt-4 text-sm text-muted'>Want to help run Gamersify? <Link to='/become-an-admin' className='text-link text-fg'>Become an admin</Link></p></div>;
  const allSections: [AdminSection, string][] = [['overview','Overview'],['teams','Teams'],['tournaments','Tournaments'],['matches','Matches'],['transfers','Transfers'],['seasons','Seasons'],['settings','Settings'],['managers','Managers'],['admins','Admins'],['disputes','Disputes'],['commercial','Commercial'],['integrity','Integrity'],['audit','Audit & exports']];
  const nav = allSections.filter(([id]) => staff.sections.includes(id));
  const icons: Record<AdminSection, React.ReactNode> = { overview: <ClipboardIcon size={18}/>, teams: <TeamsIcon size={18}/>, tournaments: <TrophyIcon size={18}/>, matches: <MatchIcon size={18}/>, transfers: <NewsIcon size={18}/>, seasons: <CalendarIcon size={18}/>, settings: <SettingsIcon size={18}/>, managers: <PlayerIcon size={18}/>, admins: <ShieldIcon size={18}/>, disputes: <BanIcon size={18}/>, commercial: <StatsIcon size={18}/>, integrity: <ShieldIcon size={18}/>, audit: <DownloadIcon size={18}/> };
  const go = (id: AdminSection) => { setSection(id); setMessage(''); };
  const currentLabel = nav.find(([id]) => id === section)?.[1] || 'Overview';
  const content = <>{message && <div className='mb-5 flex items-start gap-3 rounded-2xl border border-accent bg-raised px-4 py-3 text-sm text-fg'><div className='mt-1 h-2 w-2 shrink-0 rounded-full bg-brand text-white'/><span className='min-w-0 flex-1'>{message}</span><button aria-label='Dismiss message' onClick={() => setMessage('')} className='shrink-0 rounded-lg p-1 hover:bg-raised'><CloseIcon size={16}/></button></div>}
  {section === 'overview' && <AdminOverviewPro sections={staff.sections} teams={teams} tournaments={tournaments} matches={matches} setSection={setSection} setMessage={setMessage} />}
  {section === 'teams' && <TeamManagerPro teams={teams} busy={busy} setBusy={setBusy} setMessage={setMessage} refresh={refresh} />}
  {section === 'tournaments' && <TournamentManagerPro teams={teams} tournaments={tournaments} busy={busy} setBusy={setBusy} setMessage={setMessage} refresh={refresh} />}
  {section === 'matches' && <MatchManagerPro teams={teams} tournaments={tournaments} busy={busy} setBusy={setBusy} setMessage={setMessage} refresh={refresh} />}
  {section === 'transfers' && <TransferManagerPro teams={teams} busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'seasons' && <SeasonManagerPro busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'settings' && <SettingsManagerPro busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'managers' && <ManagerAccountsPro teams={teams} busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'admins' && isOwner && <StaffManager />}
  {section === 'disputes' && <DisputeManagerPro busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'commercial' && <CommercialManagerPro teams={teams} tournaments={tournaments} busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'integrity' && <IntegrityManagerPro teams={teams} busy={busy} setBusy={setBusy} setMessage={setMessage} />}
  {section === 'audit' && <AuditManagerPro busy={busy} setBusy={setBusy} setMessage={setMessage} />}</>;
  return <div className='min-w-0 space-y-4 lg:space-y-5'>
    <div className='rounded-2xl border border-line bg-panel lg:rounded-2xl'>
      <div className='flex items-center justify-between gap-3 px-4 py-4 sm:px-5 lg:px-6 lg:py-5'>
        <div className='min-w-0'><p className='text-xs font-bold text-accent'>Gamersify Africa / Operations{!isOwner && `, ${staff.role}`}</p><h1 className='mt-1 truncate text-xl font-bold text-fg sm:text-2xl'>{currentLabel}</h1><p className='mt-1 hidden text-xs text-muted sm:block'>Africa circuit operations, competition control and competitive data</p></div>
        <button onClick={onSignOut} aria-label='Sign out' className='inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-fg hover:border-accent hover:text-fg'><SignOutIcon size={16}/><span className='hidden sm:inline'>Sign out</span></button>
      </div>
      <div className='hidden border-t border-line lg:block'><div className='grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-1 p-2'>{nav.map(([id,label]) => <button key={id} onClick={() => go(id)} className={`group flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-xs font-bold ${section===id ? 'bg-brand text-white' : 'text-muted hover:bg-raised hover:text-white'}`}>{icons[id]}<span>{label}</span></button>)}</div></div>
    </div>
    <div className='rounded-2xl border border-line bg-panel p-2 lg:hidden'><div className='flex snap-x gap-1 overflow-x-auto'>{nav.map(([id,label]) => <button key={id} onClick={() => go(id)} className={`flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-xl px-3.5 text-xs font-bold ${section===id ? 'bg-brand text-white' : 'text-muted hover:bg-raised hover:text-white'}`}>{icons[id]}<span>{label}</span></button>)}</div></div>
    <div className='min-w-0'>{content}</div>
  </div>;
}

function AdminOverview({ teams, tournaments, matches, setSection }: { teams: Team[]; tournaments: Tournament[]; matches: Match[]; setSection: (x: AdminSection) => void }) {
  const cards: [AdminSection, string, string, string][] = [
    ['teams', 'Teams', 'CRUD, tiers and rosters', String(teams.length)],
    ['tournaments', 'Tournaments', 'Create and seed events', String(tournaments.length)],
    ['matches', 'Matches', 'Scores and winners', String(matches.length)],
    ['settings', 'Settings', 'Points, tiers and multipliers', 'Configure'],
  ];
  return <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>{cards.map(([id, title, text, value], i) => <button key={id} onClick={() => setSection(id)} className='group rounded-2xl border border-line bg-panel p-5 text-left hover:-translate-y-0.5 hover:border-accent hover:bg-raised'><div className='flex items-center justify-between'><span className='grid h-10 w-10 place-items-center rounded-xl bg-raised text-fg'>{i === 0 ? <TeamsIcon size={20} /> : i === 1 ? <TrophyIcon size={20} /> : i === 2 ? <MatchIcon size={20} /> : <SettingsIcon size={20} />}</span><ChevronRightIcon size={17} className='text-muted group-hover:text-fg' /></div><b className='mt-4 block text-lg'>{title}</b><small className='text-muted'>{text}</small><strong className='mt-3 block text-accent'>{value}</strong></button>)}</div>;
}

function TeamManager({ teams, busy, setBusy, setMessage, refresh }: { teams: Team[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [name, setName] = useState('');
  const [tierId, setTierId] = useState('');
  const [captain, setCaptain] = useState('');
  const [players, setPlayers] = useState(['', '', '', '']);
  useEffect(() => { api.get('/api/admin/tiers').then(r => { const next = r.data.tiers || []; setTiers(next); if (next[0]) setTierId(next[0].id); }).catch(() => {}); }, []);
  const create = async () => {
    if (!name.trim() || !captain.trim() || players.some(p => !p.trim()) || !tierId) { setMessage('Team name, tier, captain and four main players are required.'); return; }
    setBusy(true);
    try {
      await api.post('/api/admin/teams', { name, tierId, roster: [{ inGameName: captain, role: 'Captain' }, ...players.map(p => ({ inGameName: p, role: 'Player' }))] });
      setMessage(`Team ${name} created successfully.`);
      setName(''); setCaptain(''); setPlayers(['', '', '', '']); await refresh();
    } catch (e: any) { setMessage(e?.message || 'Could not create team.'); } finally { setBusy(false); }
  };
  return <div className='grid gap-5 lg:grid-cols-[.85fr_1.15fr]'><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Create team</h3><p className='mt-1 text-sm text-muted'>Tier capacity and roster rules are enforced by the API.</p><div className='mt-5 space-y-3'><Input label='Team name' value={name} onChange={setName} /><Select label='Tier' value={tierId} onChange={setTierId} options={tiers.map(t => [t.id, `${t.name} • max ${t.maxTeams}`])} /><Input label='Captain IGN' value={captain} onChange={setCaptain} />{players.map((p, i) => <Input key={i} label={`Player ${i + 1} IGN`} value={p} onChange={v => setPlayers(players.map((x, j) => j === i ? v : x))} />)}<button disabled={busy} onClick={create} className='mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-bold text-white disabled:opacity-50'><PlusIcon size={17} /> {busy ? 'Creating...' : 'Create team'}</button></div></div><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Registered teams</h3><div className='mt-4 space-y-2'>{teams.map(t => <div key={t.id} className='flex items-center justify-between rounded-xl border border-line bg-panel p-3'><div><b>{t.name}</b><div className='text-xs text-muted'>{t.tier} • {t.roster?.length || 0} roster members</div></div><strong className='text-accent'>{t.points} pts</strong></div>)}</div></div></div>;
}

function TournamentManager({ teams, tournaments, busy, setBusy, setMessage, refresh }: { teams: Team[]; tournaments: Tournament[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('General');
  const [format, setFormat] = useState('Single Elimination');
  const [size, setSize] = useState('8');
  const [date, setDate] = useState('');
  const [selected, setSelected] = useState('');
  const create = async () => {
    if (!name.trim()) { setMessage('Tournament name is required.'); return; }
    setBusy(true);
    try { await api.post('/api/admin/tournaments', { name, type, format, bracketSize: Number(size), date, status: 'registration' }); setMessage(`Tournament ${name} created.`); setName(''); await refresh(); } catch (e: any) { setMessage(e?.message || 'Could not create tournament.'); } finally { setBusy(false); }
  };
  const register = async () => {
    if (!selected) return;
    const t = tournaments[0];
    if (!t) return;
    setBusy(true);
    try { await api.put(`/api/admin/tournaments/${t.id}/register`, { teamId: selected }); setMessage(`${teams.find(x => x.id === selected)?.name || 'Team'} registered.`); await refresh(); } catch (e: any) { setMessage(e?.message || 'Registration failed.'); } finally { setBusy(false); }
  };
  const generate = async (id: string) => {
    setBusy(true);
    try { await api.post(`/api/admin/tournaments/${id}/generate-bracket`); setMessage('Bracket generated successfully.'); await refresh(); } catch (e: any) { setMessage(e?.message || 'Bracket generation failed.'); } finally { setBusy(false); }
  };
  return <div className='space-y-5'><div className='grid gap-5 lg:grid-cols-[.8fr_1.2fr]'><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Create tournament</h3><div className='mt-5 space-y-3'><Input label='Tournament name' value={name} onChange={setName} /><Select label='Type' value={type} onChange={setType} options={['General', 'Tier 2 Only', 'Tier 1 Only'].map(x => [x, x])} /><Select label='Format' value={format} onChange={setFormat} options={['Single Elimination', 'Double Elimination', 'Round Robin'].map(x => [x, x])} /><Select label='Bracket size' value={size} onChange={setSize} options={['4', '8', '16', '32', '64'].map(x => [x, x])} /><Input label='Date / time' value={date} onChange={setDate} type='datetime-local' /><button disabled={busy} onClick={create} className='w-full rounded-xl bg-brand px-4 py-3 font-bold text-white disabled:opacity-50'>{busy ? 'Saving...' : 'Create tournament'}</button></div></div><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Tournament operations</h3><div className='mt-4 space-y-3'>{tournaments.map(t => <div key={t.id} className='rounded-xl border border-line p-4'><div className='flex items-start justify-between gap-3'><div><b>{t.name}</b><div className='text-xs text-muted'>{t.type} • {t.format} • {t.participants?.length || 0}/{t.bracketSize}</div></div><span className='rounded-full bg-raised px-2 py-1 text-xs text-fg'>{t.status}</span></div><div className='mt-3 flex flex-wrap gap-2'><button onClick={() => generate(t.id)} className='rounded-lg bg-violet text-white px-3 py-2 text-xs font-bold'>Generate bracket</button><select value={selected} onChange={e => setSelected(e.target.value)} className='rounded-lg border border-line bg-panel px-3 py-2 text-xs'><option value=''>Select team</option>{teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}</select><button disabled={!selected || busy} onClick={register} className='rounded-lg border border-accent px-3 py-2 text-xs font-bold text-accent'>Register</button></div></div>)}{!tournaments.length && <Empty text='Create your first tournament.' />}</div></div></div></div>;
}

function MatchManager({ tournaments, matches, busy, setBusy, setMessage, refresh }: { tournaments: Tournament[]; matches: Match[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) {
  const [scores, setScores] = useState<Record<string, [string, string]>>({});
  const save = async (m: Match) => {
    const pair = scores[m.id] || ['', ''];
    setBusy(true);
    try { await api.put(`/api/admin/matches/${m.id}`, { scoreA: Number(pair[0]), scoreB: Number(pair[1]), reason: 'Admin score update' }); setMessage(`Result saved for ${m.roundName} match.`); await refresh(); } catch (e: any) { setMessage(e?.message || 'Could not save match result.'); } finally { setBusy(false); }
  };
  return <div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Match scoring</h3><p className='mt-1 text-sm text-muted'>Enter non-tied scores to advance winners.</p><div className='mt-5 space-y-3'>{matches.map(m => { const pair = scores[m.id] || [String(m.scoreA ?? ''), String(m.scoreB ?? '')]; return <div key={m.id} className='grid gap-3 rounded-xl border border-line p-4 md:grid-cols-[1fr_auto_auto_auto] md:items-center'><div><b>{m.teamAName || m.teamAId || 'TBD'} <span className='text-muted'>vs</span> {m.teamBName || m.teamBId || 'TBD'}</b><div className='text-xs text-muted'>{m.roundName} • {m.status}</div></div><input value={pair[0]} onChange={e => setScores({ ...scores, [m.id]: [e.target.value, pair[1]] })} type='number' min='0' className='w-20 rounded-lg border border-line bg-ink px-3 py-2' placeholder='A' /><input value={pair[1]} onChange={e => setScores({ ...scores, [m.id]: [pair[0], e.target.value] })} type='number' min='0' className='w-20 rounded-lg border border-line bg-ink px-3 py-2' placeholder='B' /><button disabled={busy} onClick={() => save(m)} className='rounded-lg bg-brand text-white px-3 py-2 text-xs font-bold disabled:opacity-50'>Save</button></div>; })}{!matches.length && <Empty text='Generate a tournament bracket first, then matches will appear here.' />}</div><div className='mt-5 text-xs text-muted'>{tournaments.length} tournament(s) available</div></div>;
}

function SettingsManager({ busy, setBusy, setMessage }: { busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) {
  const [general, setGeneral] = useState('1.5');
  const [tier2, setTier2] = useState('1');
  const [champion, setChampion] = useState('3');
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { api.get('/api/admin/settings').then(r => { const s = r.data.settings; setGeneral(String(s.multipliers?.General ?? 1.5)); setTier2(String(s.multipliers?.['Tier 2 Only'] ?? 1)); setChampion(String(s.points?.Champion ?? 3)); setLoaded(true); }).catch(() => setLoaded(true)); }, []);
  const save = async () => { setBusy(true); try { await api.put('/api/admin/settings', { multipliers: { General: Number(general), 'Tier 2 Only': Number(tier2) }, points: { Participation: 1, 'Round of 16': 1, Quarterfinal: 1, Semifinal: 1, Final: 2, Champion: Number(champion) } }); setMessage('Ranking settings saved.'); } catch (e: any) { setMessage(e?.message || 'Could not save settings.'); } finally { setBusy(false); } };
  if (!loaded) return <div className='rounded-2xl border border-line p-6 text-muted'>Loading settings...</div>;
  return <div className='max-w-2xl rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Ranking configuration</h3><p className='mt-1 text-sm text-muted'>General must remain higher than Tier 2 Only.</p><div className='mt-5 grid gap-4 sm:grid-cols-3'><Input label='General multiplier' value={general} onChange={setGeneral} type='number' step='0.1' /><Input label='Tier 2 multiplier' value={tier2} onChange={setTier2} type='number' step='0.1' /><Input label='Champion base points' value={champion} onChange={setChampion} type='number' /></div><button disabled={busy} onClick={save} className='mt-5 rounded-xl bg-brand px-5 py-3 font-bold text-white disabled:opacity-50'>{busy ? 'Saving...' : 'Save settings'}</button></div>;
}

function AdminOverviewPro({ sections, teams, tournaments, matches, setSection, setMessage }: { sections: AdminSection[]; teams: Team[]; tournaments: Tournament[]; matches: Match[]; setSection: (x: AdminSection) => void; setMessage: (x: string) => void }) {
  const [d, setD] = useState<Dashboard | null>(null);
  const load = async () => { try { const r = await api.get('/api/admin/dashboard'); setD(r.data); } catch (e: any) { setMessage(e?.message || 'Could not load dashboard.'); } };
  useEffect(() => { load(); }, []);
  const c = d?.counts || { teams: teams.length, tournaments: tournaments.length, matches: matches.length, openMatches: matches.filter(m => m.status === 'scheduled').length };
  const cards: [AdminSection,string,string,number,React.ReactNode][] = [['teams','Teams','Active teams',c.teams,<TeamsIcon size={19}/>],['tournaments','Tournaments','Tournament records',c.tournaments,<TrophyIcon size={19}/>],['matches','Matches','Stored match records',c.matches,<MatchIcon size={19}/>],['matches','Open matches','Scheduled or pending',c.openMatches,<ClipboardIcon size={19}/>]];
  return <div className='space-y-5'><div className='flex items-center justify-between'><div><h3 className='text-xl font-bold'>League overview</h3><p className='text-sm text-muted'>Live counts and upcoming events.</p></div><button onClick={load} aria-label='Refresh overview' title='Refresh overview' className='grid h-11 w-11 place-items-center rounded-xl border border-line text-muted transition hover:border-accent hover:text-accent'><RefreshIcon size={15}/></button></div><div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>{cards.map(([id,title,sub,value,icon]) => <button key={title} disabled={!sections.includes(id)} onClick={() => setSection(id)} className='rounded-2xl border border-line bg-panel p-5 text-left enabled:hover:border-accent'><span className='grid h-10 w-10 place-items-center rounded-xl bg-raised text-fg'>{icon}</span><b className='mt-4 block'>{title}</b><span className='text-xs text-muted'>{sub}</span><strong className='mt-2 block text-2xl text-accent'>{value}</strong></button>)}</div><div className='grid gap-5 lg:grid-cols-2'><div className='rounded-2xl border border-line bg-panel p-5'><div className='flex items-center justify-between'><h3 className='font-bold'>Upcoming tournaments</h3>{sections.includes('tournaments') && <button onClick={() => setSection('tournaments')} className='text-sm text-accent'>Manage</button>}</div><div className='mt-4 space-y-2'>{(d?.upcomingTournaments || tournaments.slice(0,5)).map(t => <div key={t.id} className='flex items-center justify-between rounded-xl border border-line p-3'><div><b>{t.name}</b><div className='text-xs text-muted'>{formatDateTime(t.date)} • {t.status}</div></div><span className='text-xs text-muted'>{t.participants?.length || 0}/{t.bracketSize}</span></div>)}{!(d?.upcomingTournaments || tournaments).length && <Empty text='No upcoming tournaments.'/>}</div></div>{sections.includes('audit') && <div className='rounded-2xl border border-line bg-panel p-5'><div className='flex items-center justify-between'><h3 className='font-bold'>Recent activity</h3><button onClick={() => setSection('audit')} className='text-sm text-accent'>Audit log</button></div><div className='mt-4 space-y-2'>{(d?.recentActivity || []).slice(0,8).map((a,i) => <div key={a.id || i} className='rounded-xl border border-line p-3'><div className='flex justify-between gap-3'><b className='text-sm'>{a.action}</b><span className='text-xs text-muted'>{a.timestamp ? new Date(a.timestamp).toLocaleString() : ''}</span></div><div className='mt-1 text-xs text-muted'>{a.entity} • {a.entityId} {a.reason ? `• ${a.reason}` : ''}</div></div>)}{!(d?.recentActivity || []).length && <Empty text='No audit activity yet.'/>}</div></div>}</div></div>;
}

function TeamManagerPortal({ teams, signedIn, onSignIn, onSignOut, onSignUp }: { teams: Team[]; signedIn: boolean; onSignIn: () => void; onSignOut: () => void; onSignUp: () => void }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false); const [section,setSection]=useState<'team'|'tournaments'|'matches'>('team'); const [tournaments,setTournaments]=useState<any[]>([]); const [matches,setMatches]=useState<any[]>([]); const [saving,setSaving]=useState(false); const [readyBusy,setReadyBusy]=useState<Record<string,boolean>>({});
  const load = async () => { setLoading(true); try { const r = await api.get('/api/manager/me'); setTeam(r.data.team); const [tr,ma]=await Promise.all([api.get('/api/manager/tournaments'),api.get('/api/manager/matches')]); setTournaments(tr.data.tournaments||[]); setMatches(ma.data.matches||[]); } catch (e: any) { setMessage(e?.message || 'Could not load your team.'); } finally { setLoading(false); } };
  const register = async (id:string) => { setSaving(true); try { await api.post(`/api/manager/tournaments/${id}/register`); setMessage('Team registered for tournament.'); await load(); } catch(e:any){setMessage(e?.message||'Could not register team.');} finally{setSaving(false);} };
  const setReady = async (m:any) => { setReadyBusy(x=>({...x,[m.id]:true})); try { await api.put('/api/manager/matches/'+m.id+'/ready',{ready:!(m.teamAId===team?.id?m.teamAReady:m.teamBReady)}); setMessage('Match readiness updated.'); await load(); } catch(e:any){setMessage(e?.message||'Could not update readiness.');} finally{setReadyBusy(x=>({...x,[m.id]:false}));} };
  const saveScore = async (m:any, scoreA:string, scoreB:string, mapResults:any[]) => { if(!scoreA.trim()||!scoreB.trim())return setMessage('Enter both scores before submitting the result.'); if(Number(scoreA)===Number(scoreB))return setMessage('A completed match needs a winner, so the scores cannot be level.'); setSaving(true); try { await api.put(`/api/manager/matches/${m.id}`,{scoreA:Number(scoreA),scoreB:Number(scoreB),winnerId:Number(scoreA)>Number(scoreB)?m.teamAId:m.teamBId,status:'completed',mapResults}); setMessage('Match score saved.'); await load(); } catch(e:any){setMessage(e?.message||'Could not save score.');} finally{setSaving(false);} };
  useEffect(() => { if (signedIn) load(); }, [signedIn]);
  if (!signedIn) return <div className='mx-auto max-w-lg rounded-2xl border border-line bg-panel p-8 text-center'><TeamsIcon className='mx-auto mb-4 text-fg' size={42}/><h2 className='font-display text-2xl'>Team Manager Portal</h2><p className='mt-3 text-muted'>Already approved? Sign in. New here? Submit a manager application for your team.</p><div className='mt-6 grid gap-3 sm:grid-cols-2'><button onClick={onSignIn} className='rounded-xl bg-brand text-white px-6 py-3 font-bold'>Sign in</button><button onClick={onSignUp} className='rounded-xl border border-line bg-panel px-6 py-3 font-bold'>Sign up</button></div></div>;
  if (loading) return <div className='rounded-2xl border border-line bg-panel p-6 text-muted'>Loading team portal...</div>;
  return <div className='mx-auto w-full max-w-7xl min-w-0 space-y-4 overflow-x-hidden sm:space-y-5'><div className='flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-panel p-3 sm:flex-row sm:items-center sm:justify-between sm:p-5'><div className='min-w-0 max-w-full'><p className='text-xs font-bold text-accent'>Gamersify / Team Manager</p><h1 className='mt-1 break-words text-lg font-bold leading-tight sm:text-2xl'>{team?.name || 'Team portal'}</h1><p className='mt-1 max-w-full break-words text-xs leading-4 text-muted sm:text-sm'>Manage roster, tournament registrations and match results.</p></div><button onClick={onSignOut} className='inline-flex items-center gap-2 self-start rounded-xl border border-line px-3 py-2 text-sm font-semibold sm:self-auto'><SignOutIcon size={15}/>Sign out</button></div>{message&&<div className='rounded-xl border border-accent bg-raised p-3 text-sm'>{message}</div>}<div className='flex gap-2 overflow-x-auto'>{[['team','My Team'],['tournaments','Tournaments'],['matches','Matches']].map(([id,label])=><button key={id} onClick={()=>setSection(id as any)} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold ${section===id?'bg-brand text-white':'border border-line text-muted'}`}>{label}</button>)}</div>
  {section==='team'&&<TeamManagerRoster team={team} saving={saving} onSave={async(roster)=>{setSaving(true);try{const r=await api.put('/api/manager/team',{roster});setTeam(r.data.team);setMessage('Roster updated.');}catch(e:any){setMessage(e?.message||'Could not update roster.');}finally{setSaving(false);}}}/>} 
  {section==='tournaments'&&<div className='grid gap-3'>{tournaments.map(t=><div key={t.id} className='rounded-2xl border border-line bg-panel p-5'><div className='flex items-start justify-between gap-3'><div><b>{t.name}</b><p className='mt-1 text-xs text-muted'>{t.type} • {t.status} • {t.participants?.length||0}/{t.maxTeams||t.bracketSize} teams</p></div>{t.registered?<span className='rounded-full bg-raised px-3 py-1 text-xs text-ok'>Registered</span>:<button disabled={saving||!['draft','registration'].includes(t.status)} onClick={()=>register(t.id)} className='rounded-xl bg-brand text-white px-3 py-2 text-xs font-bold disabled:opacity-40'>Register team</button>} {t.registered&&['check-in','ongoing'].includes(t.status)&&<div className='mt-3 flex flex-wrap gap-2'><button disabled={saving} onClick={async()=>{setSaving(true);try{await api.post('/api/manager/tournaments/'+t.id+'/check-in',{checkedIn:true});setMessage('Team checked in.');await load();}catch(e:any){setMessage(e?.message||'Check-in failed.');}finally{setSaving(false);}}} className='rounded-xl border border-ok/40 px-3 py-2 text-xs font-bold text-ok'>{t.checkIns?.[team?.id || '']?.checkedIn?'Checked in':'Check in'}</button><button disabled={saving||Boolean(t.rosterLocks?.[team?.id || '']?.locked)} onClick={async()=>{setSaving(true);try{await api.post('/api/manager/tournaments/'+t.id+'/roster-lock');setMessage('Roster locked for this tournament.');await load();}catch(e:any){setMessage(e?.message||'Could not lock roster.');}finally{setSaving(false);}}} className='rounded-xl border border-accent px-3 py-2 text-xs font-bold text-accent'>{t.rosterLocks?.[team?.id || '']?.locked?'Roster locked':'Lock roster'}</button></div>}</div><p className='mt-3 text-xs text-muted'>{formatDateTime(t.date)} • {t.format}</p></div>)}{!tournaments.length&&<Empty text='No open tournaments.'/>}</div>}
  {section==='matches'&&<div className='grid gap-3'>{withTeamNames(matches,teams).map(m=><ManagerMatchCard key={m.id} match={m} tournamentName={tournaments.find(t=>t.id===m.tournamentId)?.name||''} teamId={team?.id||''} saving={saving} readyBusy={Boolean(readyBusy[m.id])} onReady={setReady} onSave={saveScore}/>)}{!matches.length&&<Empty text='No matches assigned to your team yet.'/>}</div>}
  </div>;
}

function TeamManagerRoster({ team, saving, onSave }: { team: Team|null; saving:boolean; onSave:(roster:Person[])=>Promise<void> }) { const [roster,setRoster]=useState<Person[]>(team?.roster||[]); useEffect(()=>setRoster(team?.roster||[]),[team?.id,team?.updatedAt]); const update=(i:number,k:keyof Person,v:string)=>setRoster(r=>r.map((p,idx)=>idx===i?{...p,[k]:v}:p)); return <div className='rounded-2xl border border-line bg-panel p-5'><div className='flex items-center justify-between gap-3'><div><h2 className='font-bold text-xl'>Roster</h2><p className='text-xs text-muted'>Edit IGN, real name, country, role and status.</p></div><button disabled={saving} onClick={()=>onSave(roster)} className='shrink-0 whitespace-nowrap rounded-xl bg-brand text-white px-4 py-2.5 text-sm font-bold'>{saving?'Saving...':'Save roster'}</button></div><div className='mt-4 space-y-3'>{roster.map((p,i)=><div key={i} className='grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 lg:grid-cols-4'><Input label='IGN' value={p.inGameName||''} onChange={v=>update(i,'inGameName',v)}/><Input label='Real name' value={p.realName||''} onChange={v=>update(i,'realName',v)}/><Input label='Country' value={p.country||''} onChange={v=>update(i,'country',v)}/><Select label='Role' value={p.role||'Player'} onChange={v=>update(i,'role',v)} options={['Captain','Player','Substitute','Manager','Coach'].map(x=>[x,x] as [string,string])}/></div>)}</div></div>; }

function ManagerMatchCard({ match, tournamentName, teamId, saving, readyBusy, onReady, onSave }: { match:any; tournamentName:string; teamId:string; saving:boolean; readyBusy:boolean; onReady:(m:any)=>Promise<void>; onSave:(m:any,a:string,b:string,maps:any[])=>Promise<void> }) { const [a,setA]=useState(String(match.scoreA??'')); const [b,setB]=useState(String(match.scoreB??'')); const [maps,setMaps]=useState<Record<string,[string,string]>>({}); const setMap=(mode:string,side:0|1,v:string)=>setMaps(x=>({...x,[mode]:[...(x[mode]||['',''])].map((n,i)=>i===side?v:n) as [string,string]})); const modes=['Hardpoint','Search and Destroy','Control']; return <div className='rounded-2xl border border-line bg-panel p-5'><div className='flex items-center justify-between gap-3'><div><b>{match.teamAName||match.teamAId} vs {match.teamBName||match.teamBId}</b><p className='mt-1 text-xs text-muted'>{match.roundName||'Match'} • {match.status}</p></div><span className='text-xs text-muted'>{tournamentName}</span></div><div className='mt-4 grid grid-cols-2 gap-3'><Input label='Team A score' value={a} onChange={setA} type='number'/><Input label='Team B score' value={b} onChange={setB} type='number'/></div><div className='mt-4 grid gap-2 sm:grid-cols-3'>{modes.map(mode=><div key={mode} className='rounded-xl border border-line p-3'><span className='text-xs font-bold text-muted'>{mode}</span><div className='mt-2 grid grid-cols-2 gap-2'><Input label='A' value={maps[mode]?.[0]||''} onChange={v=>setMap(mode,0,v)} type='number'/><Input label='B' value={maps[mode]?.[1]||''} onChange={v=>setMap(mode,1,v)} type='number'/></div></div>)}</div><div className='mt-4 flex flex-wrap gap-2'><button disabled={readyBusy} onClick={()=>onReady(match)} className='rounded-xl border border-accent px-4 py-2.5 text-sm font-bold text-accent'>{readyBusy?'Updating...':((match.teamAId===teamId&&match.teamAReady)||(match.teamBId===teamId&&match.teamBReady)?'Ready confirmed':'Mark ready')}</button><button disabled={saving} onClick={()=>onSave(match,a,b,modes.map(mode=>({mode,teamAWins:Number(maps[mode]?.[0]||0),teamBWins:Number(maps[mode]?.[1]||0)})).filter(x=>x.teamAWins+x.teamBWins>0))} className='rounded-xl bg-brand text-white px-4 py-2.5 text-sm font-bold'>{saving?'Saving...':'Submit result'}</button></div></div>; }

function TeamManagerSignup({ onClose }: { onClose: () => void }) {
  const [teams,setTeams]=useState<Team[]>([]); const [name,setName]=useState(''); const [email,setEmail]=useState(''); const [teamId,setTeamId]=useState(''); const [message,setMessage]=useState(''); const [done,setDone]=useState(false); const [busy,setBusy]=useState(false);
  useEffect(()=>{api.get('/api/public/teams').then(r=>setTeams(r.data.teams||[])).catch(()=>setMessage('Could not load teams.'));},[]);
  const submit=async()=>{if(!name.trim()||!email.trim()||!teamId)return setMessage('Name, email and team are required.');setBusy(true);try{await api.post('/api/public/team-manager-applications',{name,email,teamId});setDone(true);}catch(e:any){setMessage(e?.message||'Could not submit application.');}finally{setBusy(false);}};
  return <div className='overlay'><div role='dialog' aria-modal='true' aria-label='Apply for Team Manager access' className='w-full max-w-lg rounded-2xl border border-line bg-panel p-6 sm:p-8'><div className='flex items-start justify-between gap-4'><div><p className='text-xs font-bold text-accent'>Team Manager</p><h2 className='mt-1 text-2xl font-bold'>Apply for access</h2></div><button onClick={onClose} aria-label='Close' className='icon-button'><CloseIcon size={18}/></button></div>{done?<div className='mt-6 rounded-2xl border border-ok/40 bg-raised p-5'><h3 className='font-bold text-ok'>Application submitted</h3><p className='mt-2 text-sm leading-6 text-fg'>Your application is now pending Super Admin approval. Once approved, sign in with the same email to access your team portal.</p></div>:<><div className='mt-6 space-y-4'><Input label='Full name' value={name} onChange={setName}/><Input label='Email address' value={email} onChange={setEmail}/><Select label='Team' value={teamId} onChange={setTeamId} options={[['','Select your team'],...teams.filter(t=>t.status!=='banned').map(t=>[t.id,t.name]) as [string,string][]]}/>{message&&<p className='text-sm text-fg'>{message}</p>}</div><button disabled={busy} onClick={submit} className='mt-6 w-full rounded-xl bg-brand text-white px-5 py-3 font-bold disabled:opacity-50'>{busy?'Submitting...':'Submit application'}</button></>}</div></div>;
}

function ManagerAccountsPro({ teams, busy, setBusy, setMessage }: { teams: Team[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) {
  const [email,setEmail]=useState('');
  const [teamId,setTeamId]=useState('');
  const [password,setPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [managers,setManagers]=useState<any[]>([]);
  const [disabledManagers,setDisabledManagers]=useState<any[]>([]);

  const load=async()=>{
    try {
      const r=await api.get('/api/admin/team-managers');
      setManagers(r.data.managers||[]);
      setDisabledManagers(r.data.disabledManagers||[]);
    } catch(e:any) {
      setMessage(e?.message||'Could not load manager accounts.');
    }
  };
  useEffect(()=>{load();},[]);

  const create=async()=>{
    if(!email.trim()||!teamId)return setMessage('Manager email and team are required.');
    if(password.length<8)return setMessage('Initial password must be at least 8 characters.');
    if(password!==confirmPassword)return setMessage('Passwords do not match.');
    setBusy(true);
    try {
      await api.post('/api/admin/team-managers',{email,teamId,password,confirmPassword});
      setEmail('');setTeamId('');setPassword('');setConfirmPassword('');
      setMessage('Team Manager account created with the initial password.');
      await load();
    } catch(e:any) {
      setMessage(e?.message||'Could not create manager account.');
    } finally {setBusy(false);}
  };

  const disable=async(id:string)=>{
    if(!confirm('Disable this Team Manager account?'))return;
    setBusy(true);
    try {await api.post(`/api/admin/team-managers/${id}/disable`);setMessage('Manager account disabled.');await load();}
    catch(e:any){setMessage(e?.message||'Could not disable manager.');}
    finally{setBusy(false);}
  };

  const enable=async(id:string)=>{
    if(!confirm('Re-enable this Team Manager account?'))return;
    setBusy(true);
    try {await api.post(`/api/admin/team-managers/${id}/enable`);setMessage('Manager account re-enabled.');await load();}
    catch(e:any){setMessage(e?.message||'Could not re-enable manager.');}
    finally{setBusy(false);}
  };

  const remove=async(id:string)=>{
    if(!confirm('Permanently delete this Team Manager account? This cannot be undone.'))return;
    setBusy(true);
    try {await api.delete(`/api/admin/team-managers/${id}`);setMessage('Manager account permanently deleted.');await load();}
    catch(e:any){setMessage(e?.message||'Could not delete manager.');}
    finally{setBusy(false);}
  };

  const row=(m:any, actions:any)=><div key={m.id} className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3'>
    <div><b>{m.email}</b><p className='text-xs text-muted'>{m.teamName}</p></div>
    <div className='flex flex-wrap gap-2'>{actions}</div>
  </div>;

  return <div className='space-y-5'>
    <div><h3 className='text-xl font-bold'>Team Manager accounts</h3><p className='mt-1 text-sm text-muted'>Create manager accounts with an initial password. Disabled accounts are separated below and can be re-enabled.</p></div>
    <div className='grid gap-4 rounded-2xl border border-line bg-panel p-5 md:grid-cols-2'>
      <Input label='Manager email' value={email} onChange={setEmail}/>
      <Select label='Team' value={teamId} onChange={setTeamId} options={[['','Select a team'],...teams.map(t=>[t.id,t.name] as [string,string]) as [string,string][]]}/>
      <Input label='Initial password' value={password} onChange={setPassword} type='password'/>
      <Input label='Confirm password' value={confirmPassword} onChange={setConfirmPassword} type='password'/>
      <button disabled={busy} onClick={create} className='md:col-span-2 rounded-xl bg-brand text-white px-5 py-3 font-bold disabled:opacity-50'>{busy?'Saving...':'Create manager account'}</button>
    </div>
    <div className='rounded-2xl border border-line bg-panel p-5'>
      <h4 className='font-bold'>Active manager accounts</h4>
      <div className='mt-4 space-y-2'>
        {managers.map(m=>row(m,<><button onClick={()=>disable(m.id)} className='rounded-lg border border-warn/50 px-3 py-2 text-xs text-warn'>Disable</button><button onClick={()=>remove(m.id)} className='rounded-lg border border-accent/50 px-3 py-2 text-xs text-accent'>Delete</button></>))}
        {!managers.length&&<Empty text='No active Team Manager accounts.'/>}
      </div>
    </div>
    <div className='rounded-2xl border border-line bg-panel p-5'>
      <h4 className='font-bold'>Disabled manager accounts</h4>
      <div className='mt-4 space-y-2'>
        {disabledManagers.map(m=>row(m,<><button onClick={()=>enable(m.id)} className='rounded-lg border border-ok/40 px-3 py-2 text-xs text-ok'>Re-enable</button><button onClick={()=>remove(m.id)} className='rounded-lg border border-accent/50 px-3 py-2 text-xs text-accent'>Delete</button></>))}
        {!disabledManagers.length&&<Empty text='No disabled Team Manager accounts.'/>}
      </div>
    </div>
  </div>;
}

function TeamManagerPro({ teams, busy, setBusy, setMessage, refresh }: { teams: Team[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) {
  const isOwner=useContext(OwnerContext);
  const [tiers,setTiers]=useState<Tier[]>([]); const [editing,setEditing]=useState<Team|null>(null); const [name,setName]=useState(''); const [tierId,setTierId]=useState(''); const [region,setRegion]=useState('Nigeria'); const [status,setStatus]=useState('active'); const [roster,setRoster]=useState<Person[]>([]); const [logoPreview,setLogoPreview]=useState(''); const [logoFile,setLogoFile]=useState<File|null>(null); const [playerFiles,setPlayerFiles]=useState<Record<number,File>>({}); const [playerPreviews,setPlayerPreviews]=useState<Record<number,string>>({});
  const loadTiers=async()=>{try{const r=await api.get('/api/admin/tiers');const x=(r.data.tiers||[]).filter((t:Tier)=>t.active);setTiers(x);if(!tierId&&x[0])setTierId(x[0].id);}catch{}}; useEffect(()=>{loadTiers();},[]);
  const reset=()=>{setEditing(null);setName('');setTierId(tiers[0]?.id||'');setRegion('Nigeria');setStatus('active');setRoster([{inGameName:'',role:'Captain'},{inGameName:'',role:'Player'},{inGameName:'',role:'Player'},{inGameName:'',role:'Player'},{inGameName:'',role:'Player'}]);setLogoPreview('');setLogoFile(null);setPlayerFiles({});setPlayerPreviews({});};
  useEffect(()=>{if(!editing&&tiers.length&&!roster.length)reset();},[tiers.length]);
  const edit=(t:Team)=>{setEditing(t);setName(t.name);setTierId(t.tierId||tiers.find(x=>x.name===t.tier)?.id||'');setRegion(t.region||'Nigeria');setStatus(t.status||'active');setRoster(t.roster?.map(p=>({...p}))||[]);setLogoPreview(t.logoUrl||'');setLogoFile(null);setPlayerFiles({});setPlayerPreviews(Object.fromEntries((t.roster||[]).map((p,i)=>p.photoUrl?[i,p.photoUrl]:null).filter(Boolean) as [string,string][]));};
  const updatePerson=(i:number,key:keyof Person,value:string)=>setRoster(roster.map((p,j)=>j===i?{...p,[key]:value}:p));
  const removeMember=(i:number)=>{
    // Photos are keyed by position, so close the gap to keep each one with its player.
    const shift=<T,>(items:Record<number,T>)=>Object.fromEntries(Object.entries(items).filter(([k])=>Number(k)!==i).map(([k,v])=>[Number(k)>i?Number(k)-1:Number(k),v])) as Record<number,T>;
    setRoster(roster.filter((_,j)=>j!==i));setPlayerFiles(shift);setPlayerPreviews(shift);
  };
  const save=async()=>{const resolvedTierId=tierId||editing?.tierId||tiers.find(t=>t.name===editing?.tier)?.id||'';const valid=roster.filter(p=>p.inGameName.trim());if(!name.trim()||!resolvedTierId)return setMessage('Team name and tier are required. Please select a tier.');if(valid.filter(p=>p.role==='Captain').length!==1||valid.filter(p=>p.role==='Player').length<4||valid.filter(p=>p.role==='Player').length>5)return setMessage('Roster requires exactly 1 captain and 4 to 5 main players.');setBusy(true);try{const payload={name:name.trim(),tierId:resolvedTierId,tier:tiers.find(t=>t.id===resolvedTierId)?.name||editing?.tier||'',region,status,roster:valid};const r=editing?await api.put(`/api/admin/teams/${editing.id}`,payload):await api.post('/api/admin/teams',payload);const saved=r.data.team?.id;const savedRoster:Person[]=r.data.team?.roster||[];if(logoFile&&saved){const reader=new FileReader();const base64=await new Promise<string>((resolve,reject)=>{reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(logoFile);});await api.post(`/api/admin/teams/${saved}/logo`,{base64,contentType:logoFile.type});}if(saved){for(const [i,file] of Object.entries(playerFiles)){const ign=roster[Number(i)]?.inGameName.trim().toLowerCase();const idx=savedRoster.findIndex(p=>p.inGameName.toLowerCase()===ign);if(!ign||idx<0)continue;const reader=new FileReader();const base64=await new Promise<string>((resolve,reject)=>{reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});await api.post(`/api/admin/teams/${saved}/roster/${idx}/photo`,{base64,contentType:file.type});}}setMessage(editing?`${name} updated.`:`${name} created.`);reset();await refresh();}catch(e:any){setMessage(e?.message||'Could not save team.');}finally{setBusy(false);}};
  const remove=async(t:Team)=>{if(!confirm(`Permanently delete ${t.name}? This removes the team, roster, manager accounts and related team records. This cannot be undone.`))return;setBusy(true);try{await api.delete(`/api/admin/teams/${t.id}`);setMessage(`${t.name} deleted.`);await refresh();}catch(e:any){setMessage(e?.message||'Could not delete team.');}finally{setBusy(false);}};
  return (
    <div className='team-admin-workspace space-y-5'>
      <div className='team-admin-layout grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,.75fr)]'>
        <div className='team-editor rounded-2xl border border-line bg-panel p-4 sm:p-6 lg:p-7'>
          <div className='flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-start sm:justify-between'><div><p className='text-xs font-bold text-accent'>Team management</p><h3 className='mt-1 text-2xl font-bold text-fg'>{editing?'Edit team':'New team'}</h3><p className='mt-1 max-w-xl text-sm leading-6 text-muted'>Build the team identity first, then complete every player profile in a dedicated roster card.</p></div>{editing&&<button onClick={reset} className='self-start rounded-xl border border-line px-3 py-2 text-xs font-bold text-fg hover:border-accent hover:text-fg'>Cancel edit</button>}</div>
          <section className='team-identity-panel mt-6'><div className='team-section-heading'><div><span className='team-section-kicker'>01</span><div><h4>Team identity</h4><p>Name, tier, region, status and team branding.</p></div></div></div><div className='team-identity-grid'><div className='team-logo-card'><div className='team-logo-card-title'><div><b>Team logo</b><span>Square crop recommended</span></div><span className='team-media-status'>{logoPreview?'Ready':'Optional'}</span></div><ImageDropzone label='Team logo' hint='JPG, PNG or WebP • max 2MB' preview={logoPreview} onChange={(file,url)=>{setLogoFile(file);setLogoPreview(url);}} cropShape='square'/></div><div className='team-identity-fields'><Input label='Team name' value={name} onChange={setName}/><Select label='Tier' value={tierId} onChange={setTierId} options={tiers.map(t=>[t.id,`${t.name} • ${teams.filter(x=>x.tierId===t.id||x.tier===t.name).length}/${t.maxTeams}`])}/><Input label='Region' value={region} onChange={setRegion}/><Select label='Status' value={status} onChange={setStatus} options={['active','inactive','banned'].map(x=>[x,x])}/></div></div></section>
          <section className='roster-editor mt-7'><div className='team-section-heading'><div><span className='team-section-kicker'>02</span><div><h4>Roster & player details</h4><p>One clear profile card per player. Keep IGN and role visible at the top.</p></div></div><button onClick={()=>roster.length<8&&setRoster([...roster,{inGameName:'',role:'Player'}])} disabled={roster.length>=8} className='add-roster-button'><PlusIcon size={15}/> Add member</button></div><div className='roster-summary-bar'><span><TeamsIcon size={15}/> {roster.length} roster {roster.length===1?'member':'members'}</span><span>Required: 1 Captain + 4–5 Players</span></div><div className='player-card-list'>{roster.map((p,i)=><article key={i} className='player-editor-card'><div className='player-card-topline'><div className='player-number'>{String(i+1).padStart(2,'0')}</div><div className='player-card-heading'><span>Roster member {i+1}</span><strong>{p.inGameName||'New player'}</strong></div><div className='player-card-actions'><span className={`player-role-badge role-${p.role.toLowerCase()}`}>{p.role}</span><button type='button' onClick={()=>removeMember(i)} className='remove-player-button'><TrashIcon size={14}/> Remove</button></div></div><div className='player-card-body'><div className='player-photo-column'><ImageDropzone label='Profile photo' hint='JPG, PNG or WebP • max 2MB' preview={playerPreviews[i]||p.photoUrl||''} onChange={(file,url)=>{setPlayerFiles(prev=>({...prev,[i]:file}));setPlayerPreviews(prev=>({...prev,[i]:url}));}} cropShape='circle'/></div><div className='player-details-grid'><Input label='In-game name (IGN)' value={p.inGameName} onChange={v=>updatePerson(i,'inGameName',v)}/><Select label='Role' value={p.role} onChange={v=>updatePerson(i,'role',v)} options={['Captain','Manager','Coach','Player','Substitute'].map(x=>[x,x])}/><Input label='Real name' value={p.realName||''} onChange={v=>updatePerson(i,'realName',v)}/><Input label='Country' value={p.country||''} onChange={v=>updatePerson(i,'country',v)}/><Select label='Player status' value={p.status||'active'} onChange={v=>updatePerson(i,'status',v)} options={['active','inactive'].map(x=>[x,x])}/></div></div></article>)}</div></section>
          <div className='team-save-bar'><div><span>Ready to publish</span><small>Check the roster rules before saving.</small></div><button disabled={busy} onClick={save} className='team-save-button'>{busy?'Saving team...':editing?'Save team changes':'Create team'}</button></div>
        </div>
        <aside className='team-directory rounded-2xl border border-line bg-panel p-4 sm:p-5 lg:p-6'><div><p className='text-xs font-bold text-accent'>Directory</p><h3 className='mt-1 text-xl font-bold'>Registered teams</h3><p className='mt-1 text-sm leading-6 text-muted'>Edit or permanently delete teams without leaving the admin workspace.</p><div className='mt-5 space-y-2.5'>{teams.map(t=><div key={t.id} className='team-directory-row'><TeamAvatar team={t}/><div className='min-w-0 flex-1'><b className='block truncate'>{t.name}</b><div className='mt-0.5 text-xs text-muted'>{t.tier} • {t.roster?.length||0} members • {t.points} pts</div></div><div className='flex shrink-0 gap-1.5'><button aria-label={`Edit ${t.name}`} onClick={()=>edit(t)} className='directory-icon-button'><EditIcon size={14}/></button>{isOwner&&<button aria-label={`Delete ${t.name}`} onClick={()=>remove(t)} className='directory-icon-button danger'><TrashIcon size={14}/></button>}</div></div>)}{!teams.length&&<Empty text='No teams registered yet.'/>}</div></div></aside>
      </div>
      {isOwner && <TierManagerPro tiers={tiers} teams={teams} busy={busy} setBusy={setBusy} setMessage={setMessage} refresh={async()=>{await loadTiers();await refresh();}}/>}
    </div>
  );
}
function TierManagerPro({ tiers, teams, busy, setBusy, setMessage, refresh }: { tiers: Tier[]; teams: Team[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) { const [name,setName]=useState('');const [max,setMax]=useState('10');const [editing,setEditing]=useState<Tier|null>(null);const save=async()=>{if(!name.trim()||Number(max)<1)return setMessage('Tier name and capacity are required.');setBusy(true);try{if(editing)await api.put(`/api/admin/tiers/${editing.id}`,{name,maxTeams:Number(max)});else await api.post('/api/admin/tiers',{name,maxTeams:Number(max),active:true});setMessage(editing?`${name} updated.`:`${name} created.`);setEditing(null);setName('');setMax('10');await refresh();}catch(e:any){setMessage(e?.message||'Could not save tier.');}finally{setBusy(false);}};const remove=async(t:Tier)=>{if(!confirm(`Delete ${t.name}?`))return;setBusy(true);try{await api.delete(`/api/admin/tiers/${t.id}`);setMessage(`${t.name} deleted.`);await refresh();}catch(e:any){setMessage(e?.message||'Could not delete tier.');}finally{setBusy(false);}};return <div className='rounded-2xl border border-line bg-panel p-6'><div className='flex items-center gap-2'><LayersIcon className='text-fg' size={19}/><h3 className='text-xl font-bold'>Tier management</h3></div><div className='mt-4 grid gap-3 md:grid-cols-[1fr_150px_auto]'><Input label='Tier name' value={name} onChange={setName}/><Input label='Max teams' value={max} onChange={setMax} type='number'/><button onClick={save} disabled={busy} className='self-end rounded-xl bg-brand text-white px-4 py-2.5 font-bold'>{editing?'Save tier':'Add tier'}</button></div><div className='mt-5 grid gap-2 md:grid-cols-2'>{tiers.filter(t=>t.active).map(t=><div key={t.id} className='flex items-center gap-3 rounded-xl border border-line p-3'><div className='flex-1'><b>{t.name}</b><div className='text-xs text-muted'>{teams.filter(x=>x.tierId===t.id||x.tier===t.name).length}/{t.maxTeams} teams</div></div><button onClick={()=>{setEditing(t);setName(t.name);setMax(String(t.maxTeams));}} className='rounded-lg border border-line p-2'><EditIcon size={14}/></button><button onClick={()=>remove(t)} className='rounded-lg border border-line p-2 text-accent'><TrashIcon size={14}/></button></div>)}</div></div>; }

function TournamentManagerPro({ teams, tournaments, busy, setBusy, setMessage, refresh }: { teams: Team[]; tournaments: Tournament[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) { const isOwner=useContext(OwnerContext); const [editing,setEditing]=useState<Tournament|null>(null);const [name,setName]=useState('');const [type,setType]=useState('General');const [format,setFormat]=useState('Single Elimination');const [size,setSize]=useState('8');const [date,setDate]=useState('');const [status,setStatus]=useState('registration');const [multiplier,setMultiplier]=useState('1.5');const [selected,setSelected]=useState<Record<string,string>>({});const reset=()=>{setEditing(null);setName('');setType('General');setFormat('Single Elimination');setSize('8');setDate('');setStatus('registration');setMultiplier('1.5');};const edit=(t:Tournament)=>{setEditing(t);setName(t.name);setType(t.type);setFormat(t.format);setSize(String(t.bracketSize));setDate(toDateTimeInput(t.date));setStatus(t.status);setMultiplier(String(t.multiplier??1));};const save=async()=>{if(!name.trim())return setMessage('Tournament name is required.');setBusy(true);try{const p={name:name.trim(),type,format,bracketSize:Number(size),date:date?new Date(date).toISOString():editing?null:undefined,status,multiplier:Number(multiplier)};if(editing)await api.put(`/api/admin/tournaments/${editing.id}`,p);else await api.post('/api/admin/tournaments',p);setMessage(editing?`${name} updated.`:`${name} created.`);reset();await refresh();}catch(e:any){setMessage(e?.message||'Could not save tournament.');}finally{setBusy(false);}};const register=async(t:Tournament)=>{const teamId=selected[t.id];if(!teamId)return setMessage('Select a team first.');setBusy(true);try{await api.put(`/api/admin/tournaments/${t.id}/register`,{teamId});setMessage(`${teams.find(x=>x.id===teamId)?.name||'Team'} registered.`);setSelected({...selected,[t.id]:''});await refresh();}catch(e:any){setMessage(e?.message||'Registration failed.');}finally{setBusy(false);}};const generate=async(id:string)=>{setBusy(true);try{await api.post(`/api/admin/tournaments/${id}/generate-bracket`);setMessage('Bracket generated.');await refresh();}catch(e:any){setMessage(e?.message||'Bracket generation failed.');}finally{setBusy(false);}};const resetBracket=async(id:string)=>{if(!confirm('Reset this bracket? Match records will be cleared.'))return;setBusy(true);try{await api.post(`/api/admin/tournaments/${id}/reset-bracket`);setMessage('Bracket reset.');await refresh();}catch(e:any){setMessage(e?.message||'Could not reset bracket.');}finally{setBusy(false);}};const remove=async(t:Tournament)=>{if(!confirm(`Cancel ${t.name}?`))return;setBusy(true);try{await api.delete(`/api/admin/tournaments/${t.id}`);setMessage(`${t.name} cancelled.`);await refresh();}catch(e:any){setMessage(e?.message||'Could not cancel tournament.');}finally{setBusy(false);}};return <div className='space-y-5'><div className='grid gap-5 lg:grid-cols-[.8fr_1.2fr]'><div className='rounded-2xl border border-line bg-panel p-6'><div className='flex items-center justify-between'><h3 className='text-xl font-bold'>{editing?'Edit tournament':'Create tournament'}</h3>{editing&&<button onClick={reset} className='text-sm text-accent'>Cancel</button>}</div><div className='mt-5 space-y-3'><Input label='Name' value={name} onChange={setName}/><Select label='Type' value={type} onChange={setType} options={['General','Tier 2 Only','Tier 1 Only','Invitational','Custom'].map(x=>[x,x])}/><Select label='Format' value={format} onChange={setFormat} options={['Single Elimination','Double Elimination','Round Robin'].map(x=>[x,x])}/><Select label='Bracket size' value={size} onChange={setSize} options={['4','8','16','32','64'].map(x=>[x,x])}/><Input label='Date / time' value={date} onChange={setDate} type='datetime-local'/><Select label='Status' value={status} onChange={setStatus} options={['draft','registration','check-in','ongoing','completed','cancelled'].map(x=>[x,x])}/><Input label='Points multiplier' value={multiplier} onChange={setMultiplier} type='number' step='0.1'/><button disabled={busy} onClick={save} className='w-full rounded-xl bg-brand text-white px-4 py-3 font-bold'>{busy?'Saving...':editing?'Save changes':'Create tournament'}</button></div></div><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Tournament directory</h3><div className='mt-4 space-y-3'>{tournaments.map(t=><div key={t.id} className='rounded-xl border border-line p-4'><div className='flex items-start justify-between gap-3'><div className='min-w-0'><b className='block truncate'>{t.name}</b><div className='text-xs text-muted'>{t.type} • {t.format} • {t.participants?.length||0}/{t.bracketSize}</div></div><span className='rounded-full bg-raised px-2 py-1 text-xs'>{t.status}</span></div><div className='mt-3 flex flex-wrap gap-2'><button onClick={()=>edit(t)} className='inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs'><EditIcon size={13}/> Edit</button><button onClick={()=>generate(t.id)} disabled={busy} className='rounded-lg bg-violet text-white px-3 py-2 text-xs font-bold'>Generate</button><button onClick={()=>resetBracket(t.id)} disabled={busy} className='rounded-lg border border-line px-3 py-2 text-xs'>Reset</button>{isOwner&&<button onClick={()=>remove(t)} disabled={busy} className='rounded-lg border border-line px-3 py-2 text-xs text-accent'><TrashIcon size={13}/></button>}<select value={selected[t.id]||''} onChange={e=>setSelected({...selected,[t.id]:e.target.value})} className='rounded-lg border border-line bg-panel px-3 py-2 text-xs'><option value=''>Register team...</option>{teams.filter(team=>!(t.participants||[]).includes(team.id)).map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</select><button disabled={busy||!selected[t.id]} onClick={()=>register(t)} className='rounded-lg border border-accent px-3 py-2 text-xs font-bold text-accent'>Register</button></div></div>)}</div>{!tournaments.length&&<Empty text='Create your first tournament.'/>}</div></div></div>; }

function MatchManagerPro({ teams, tournaments, busy, setBusy, setMessage, refresh }: { teams: Team[]; tournaments: Tournament[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void; refresh: () => Promise<void> }) { const isOwner=useContext(OwnerContext); const [selected,setSelected]=useState('');const [local,setLocal]=useState<Match[]>([]);const [scores,setScores]=useState<Record<string,[string,string]>>({});const [statuses,setStatuses]=useState<Record<string,string>>({});const [maps,setMaps]=useState<Record<string,Record<string,[string,string]>>>({});const load=async(id:string)=>{setSelected(id);if(!id)return setLocal([]);try{const r=await api.get(`/api/public/tournaments/${id}/bracket`);setLocal(withTeamNames(inPlayOrder(r.data.matches||[]),teams));}catch(e:any){setMessage(e?.message||'Could not load matches.');}};// The status sent is always the one on screen; typing a score proposes 'completed'.
  const statusFor=(m:Match)=>statuses[m.id]||(scores[m.id]?'completed':m.status)||'scheduled';const finalStatuses=['completed','forfeit','no-show','disqualified'];const save=async(m:Match)=>{const status=statusFor(m);const p=scores[m.id]||[String(m.scoreA??''),String(m.scoreB??'')];const modeNames=['Hardpoint','Search and Destroy','Control'];const mapResults=modeNames.map(mode=>{const row=maps[m.id]?.[mode]||['',''] as [string,string];return {mode,teamAWins:Number(row[0]||0),teamBWins:Number(row[1]||0)}}).filter(x=>x.teamAWins+x.teamBWins>0);const isFinal=finalStatuses.includes(status);if(!window.confirm(`${isFinal?'Finalize':'Save'} ${m.teamAName||'Team A'} ${p[0]} - ${p[1]} ${m.teamBName||'Team B'} as ${status}?${isFinal?' This will advance the bracket and may finalize ranking points.':''}`))return;setBusy(true);try{await api.put(`/api/admin/matches/${m.id}`,{scoreA:Number(p[0]),scoreB:Number(p[1]),status,mapResults,reason:'Admin score update'});setMessage('Match result and map results saved.');await load(selected);await refresh();}catch(e:any){setMessage(e?.message||'Could not save match.');}finally{setBusy(false);}};const remove=async(m:Match)=>{if(!confirm('Cancel this match record?'))return;setBusy(true);try{await api.delete(`/api/admin/matches/${m.id}`);setMessage('Match record cancelled.');await load(selected);}catch(e:any){setMessage(e?.message||'Could not cancel match.');}finally{setBusy(false);}};return <div className='rounded-2xl border border-line bg-panel p-6'><div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'><div><h3 className='text-xl font-bold'>Match management</h3><p className='text-sm text-muted'>Update scores, forfeit/no-show status and cancel stale records.</p></div><div className='w-full sm:w-80'><Select label='Tournament' value={selected} onChange={load} options={[['','Select tournament'],...tournaments.map(t=>[t.id,t.name] as [string,string])]}/></div></div><div className='mt-5 space-y-3'>{local.map(m=>{const p=scores[m.id]||[String(m.scoreA??''),String(m.scoreB??'')];return <div key={m.id} className='rounded-xl border border-line p-4'><div className='grid gap-3 lg:grid-cols-[1fr_auto_auto_150px_auto] lg:items-center'><div><b>{m.teamAName||m.teamAId||'TBD'} <span className='text-muted'>vs</span> {m.teamBName||m.teamBId||'TBD'}</b><div className='text-xs text-muted'>{m.roundName} • {m.status}</div></div><input value={p[0]} onChange={e=>setScores({...scores,[m.id]:[e.target.value,p[1]]})} type='number' min='0' className='w-20 rounded-lg border border-line bg-ink px-3 py-2'/><input value={p[1]} onChange={e=>setScores({...scores,[m.id]:[p[0],e.target.value]})} type='number' min='0' className='w-20 rounded-lg border border-line bg-ink px-3 py-2'/><select value={statusFor(m)} onChange={e=>setStatuses({...statuses,[m.id]:e.target.value})} className='rounded-lg border border-line bg-ink px-3 py-2 text-sm'><option value='scheduled'>Scheduled</option><option value='check-in'>Check-in</option><option value='ready'>Ready</option><option value='live'>Live</option><option value='pending-result'>Pending result</option><option value='completed'>Completed</option><option value='forfeit'>Forfeit</option><option value='no-show'>No-show</option><option value='disqualified'>Disqualified</option><option value='disputed'>Disputed</option>{['bye','locked','cancelled'].includes(m.status)&&<option value={m.status}>{m.status}</option>}</select><div className='flex gap-2'><button disabled={busy} onClick={()=>save(m)} className='rounded-lg bg-brand text-white px-3 py-2 text-xs font-bold'>Save</button>{isOwner&&<button onClick={()=>remove(m)} className='rounded-lg border border-line p-2 text-accent'><TrashIcon size={14}/></button>}</div></div></div>})}{!local.length&&<Empty text='Select a tournament with a generated bracket.'/>}</div></div>; }

function TransferManagerPro({ teams, busy, setBusy, setMessage }: { teams: Team[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) {
  const [news,setNews]=useState<TransferNews[]>([]); const [editing,setEditing]=useState<TransferNews|null>(null); const [title,setTitle]=useState(''); const [category,setCategory]=useState('Transfer'); const [playerName,setPlayerName]=useState(''); const [fromTeam,setFromTeam]=useState(''); const [toTeam,setToTeam]=useState(''); const [summary,setSummary]=useState(''); const [body,setBody]=useState(''); const [status,setStatus]=useState('published');
  const load=async()=>{try{const r=await api.get('/api/admin/transfer-news');setNews((r.data.news||[]).map(normalizeNews));}catch(e:any){setMessage(e?.message||'Could not load transfer news.');}};
  useEffect(()=>{load();},[]);
  const reset=()=>{setEditing(null);setTitle('');setCategory('Transfer');setPlayerName('');setFromTeam('');setToTeam('');setSummary('');setBody('');setStatus('published');};
  const edit=(n:TransferNews)=>{setEditing(n);setTitle(n.title);setCategory(n.category||'Transfer');setPlayerName(n.playerName||'');setFromTeam(n.fromTeam||'');setToTeam(n.toTeam||'');setSummary(n.summary||'');setBody(n.body||'');setStatus(n.status||'draft');};
  const save=async()=>{if(!title.trim()||!summary.trim()||!body.trim())return setMessage('Title, summary and story body are required.');setBusy(true);try{const p={title:title.trim(),category:category.trim()||'Transfer',playerName:playerName.trim(),fromTeam:fromTeam.trim(),toTeam:toTeam.trim(),summary:summary.trim(),body:body.trim(),status};if(editing)await api.put(`/api/admin/transfer-news/${editing.id}`,p);else await api.post('/api/admin/transfer-news',p);setMessage(editing?'Transfer story updated.':'Transfer story published.');reset();await load();}catch(e:any){setMessage(e?.message||'Could not save transfer story.');}finally{setBusy(false);}};
  const remove=async(n:TransferNews)=>{if(!confirm(`Delete "${n.title}"?`))return;setBusy(true);try{await api.delete(`/api/admin/transfer-news/${n.id}`);setMessage('Transfer story deleted.');await load();}catch(e:any){setMessage(e?.message||'Could not delete transfer story.');}finally{setBusy(false);}};
  return <div className='space-y-5'><div className='grid gap-5 lg:grid-cols-[.85fr_1.15fr]'><div className='rounded-2xl border border-line bg-panel p-5 sm:p-6'><div className='flex items-center justify-between gap-3'><div><h3 className='text-xl font-bold'>{editing?'Edit transfer story':'Create transfer story'}</h3><p className='mt-1 text-sm text-muted'>Publish player moves, signings and roster changes.</p></div>{editing&&<button onClick={reset} className='text-sm text-accent'>Cancel</button>}</div><div className='mt-5 space-y-3'><Input label='Headline' value={title} onChange={setTitle}/><Input label='Category' value={category} onChange={setCategory}/><Input label='Player name' value={playerName} onChange={setPlayerName}/><div className='grid gap-3 sm:grid-cols-2'><Input label='From team' value={fromTeam} onChange={setFromTeam}/><Input label='To team' value={toTeam} onChange={setToTeam}/></div><Input label='Summary' value={summary} onChange={setSummary}/><label className='block text-sm'><span className='mb-1.5 block font-semibold text-fg'>Story body</span><textarea value={body} onChange={e=>setBody(e.target.value)} rows={7} className='w-full resize-y rounded-xl border border-line bg-ink px-3 py-2.5 text-fg outline-none focus:border-accent'/></label><Select label='Status' value={status} onChange={setStatus} options={['draft','published'].map(x=>[x,x])}/><button disabled={busy} onClick={save} className='w-full rounded-xl bg-brand text-white px-4 py-3 font-bold'>{busy?'Saving...':editing?'Save changes':status==='published'?'Publish transfer':'Save draft'}</button></div></div><div className='rounded-2xl border border-line bg-panel p-5 sm:p-6'><h3 className='text-xl font-bold'>Transfer stories</h3><div className='mt-4 space-y-3'>{news.map(n=><article key={n.id} className='rounded-xl border border-line p-4'><div className='flex items-start justify-between gap-3'><div className='min-w-0'><span className='text-xs font-bold text-accent'>{n.category||'Transfer'} • {n.status}</span><h4 className='mt-1 font-bold text-fg'>{n.title}</h4><p className='mt-1 text-xs text-muted'>{n.playerName||'Player'} • {n.fromTeam||'Free agent'} → {n.toTeam||'Free agent'}</p></div><div className='flex shrink-0 gap-1.5'><button onClick={()=>edit(n)} className='rounded-lg border border-line p-2'><EditIcon size={14}/></button><button onClick={()=>remove(n)} className='rounded-lg border border-line p-2 text-accent'><TrashIcon size={14}/></button></div></div><p className='mt-3 text-sm text-muted'>{n.summary}</p></article>)}{!news.length&&<Empty text='No transfer stories yet.'/>}</div></div></div></div>;
}
function SeasonManagerPro({ busy, setBusy, setMessage }: { busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) {
  const [seasons,setSeasons]=useState<any[]>([]); const [name,setName]=useState(''); const [startDate,setStartDate]=useState(''); const [endDate,setEndDate]=useState('');
  const load=async()=>{try{const r=await api.get('/api/admin/seasons');setSeasons(r.data.seasons||[]);}catch(e:any){setMessage(e?.message||'Could not load seasons.');}};
  useEffect(()=>{load();},[]);
  const create=async()=>{if(!name.trim())return setMessage('Season name is required.');if(startDate&&endDate&&endDate<startDate)return setMessage('The end date must be after the start date.');setBusy(true);try{await api.post('/api/admin/seasons',{name:name.trim(),startDate,endDate,status:'active'});setName('');setStartDate('');setEndDate('');setMessage('Season created.');await load();}catch(e:any){setMessage(e?.message||'Could not create season.');}finally{setBusy(false);}};
  return <div className='grid gap-5 lg:grid-cols-[.8fr_1.2fr]'><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Create season</h3><div className='mt-5 space-y-3'><Input label='Season name' value={name} onChange={setName}/><Input label='Start date' value={startDate} onChange={setStartDate} type='date'/><Input label='End date' value={endDate} onChange={setEndDate} type='date'/><button disabled={busy} onClick={create} className='w-full rounded-xl bg-brand text-white px-4 py-3 font-bold'>{busy?'Saving...':'Create season'}</button></div></div><div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Seasons</h3><div className='mt-4 space-y-2'>{seasons.map(s=><div key={s.id} className='rounded-xl border border-line p-4'><div className='flex items-center justify-between'><b>{s.name}</b><span className='text-xs text-muted'>{s.status}</span></div><p className='mt-1 text-xs text-muted'>{formatDay(s.startDate)} → {formatDay(s.endDate)}</p></div>)}{!seasons.length&&<Empty text='No seasons yet.'/>}</div></div></div>;
}

function SettingsManagerPro({ busy, setBusy, setMessage }: { busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) { const [s,setS]=useState<any>(null);const [general,setGeneral]=useState('1.5');const [tier2,setTier2]=useState('1');const [points,setPoints]=useState<Record<string,string>>({Participation:'1','Round of 16':'1',Quarterfinal:'1',Semifinal:'1',Final:'2',Champion:'3'});useEffect(()=>{api.get('/api/admin/settings').then(r=>{const x=r.data.settings;setS(x);setGeneral(String(x.multipliers?.General??1.5));setTier2(String(x.multipliers?.['Tier 2 Only']??1));setPoints(Object.fromEntries(Object.entries(x.points||{}).map(([k,v])=>[k,String(v)])));}).catch(()=>{});},[]);const save=async()=>{setBusy(true);try{await api.put('/api/admin/settings',{multipliers:{...(s?.multipliers||{}),General:Number(general),'Tier 2 Only':Number(tier2)},points:Object.fromEntries(Object.entries(points).map(([k,v])=>[k,Number(v)]))});setMessage('Ranking settings saved.');}catch(e:any){setMessage(e?.message||'Could not save settings.');}finally{setBusy(false);}};return <div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Ranking configuration</h3><p className='mt-1 text-sm text-muted'>General must remain higher than Tier 2 Only.</p><div className='mt-5 grid gap-4 sm:grid-cols-2'><Input label='General multiplier' value={general} onChange={setGeneral} type='number' step='0.1'/><Input label='Tier 2 multiplier' value={tier2} onChange={setTier2} type='number' step='0.1'/></div><div className='mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>{Object.keys(points).map(k=><Input key={k} label={`${k} points`} value={points[k]} onChange={v=>setPoints({...points,[k]:v})} type='number'/>)}</div><button disabled={busy} onClick={save} className='mt-5 rounded-xl bg-brand text-white px-5 py-3 font-bold'>Save settings</button></div>; }

function AuditManagerPro({ busy, setBusy, setMessage }: { busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) { const [logs,setLogs]=useState<any[]>([]);const [loading,setLoading]=useState(false);const load=async()=>{setLoading(true);try{const r=await api.get('/api/admin/audit');setLogs(r.data.logs||[]);}catch(e:any){setMessage(e?.message||'Could not load audit log.');}finally{setLoading(false);}};useEffect(()=>{load();},[]);const download=async(kind:string)=>{setBusy(true);try{const r=await api.get(`/api/admin/export/${kind}`);const blob=new Blob([r.data.csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=r.data.filename;a.click();URL.revokeObjectURL(url);setMessage(`${r.data.filename} exported.`);}catch(e:any){setMessage(e?.message||'Export failed.');}finally{setBusy(false);}};return <div className='space-y-5'><div className='rounded-2xl border border-line bg-panel p-6'><div className='flex items-center gap-2'><DownloadIcon className='text-fg' size={19}/><h3 className='text-xl font-bold'>CSV exports</h3></div><div className='mt-4 flex flex-wrap gap-2'>{['rankings','teams','tournaments','matches'].map(k=><button key={k} disabled={busy} onClick={()=>download(k)} className='rounded-xl border border-line px-4 py-2.5 text-sm font-bold hover:border-accent'>{k}.csv</button>)}</div></div><div className='rounded-2xl border border-line bg-panel p-6'><div className='flex items-center justify-between'><div><h3 className='text-xl font-bold'>Audit log</h3><p className='text-sm text-muted'>Admin actions with actor, entity, timestamp and reason.</p></div><button onClick={load} className='rounded-xl border border-line p-2'><RefreshIcon size={16}/></button></div><div className='mt-4 overflow-x-auto'><table className='w-full text-left text-sm'><thead className='text-xs text-muted'><tr><th className='p-3'>Time</th><th className='p-3'>Action</th><th className='p-3'>Entity</th><th className='p-3'>Admin</th><th className='p-3'>Reason</th></tr></thead><tbody>{logs.map((l,i)=><tr key={l.id||i} className='border-t border-line'><td className='p-3 whitespace-nowrap'>{l.timestamp?new Date(l.timestamp).toLocaleString():''}</td><td className='p-3 font-bold text-accent'>{l.action}</td><td className='p-3'>{l.entity}</td><td className='p-3 text-muted'>{l.adminEmail}</td><td className='p-3 text-muted'>{l.reason||'-'}</td></tr>)}</tbody></table>{loading&&<p className='p-5 text-center text-muted'>Loading...</p>}{!loading&&!logs.length&&<Empty text='No audit entries yet.'/>}</div></div></div>; }

// Crop offsets are measured in preview pixels and scaled up for the saved image.
const cropPreviewSize = 256;

function ImageDropzone({ label, hint, preview, onChange, cropShape = 'square' }: { label: string; hint: string; preview: string; onChange: (file: File, url: string) => void; cropShape?: 'square' | 'circle' }) { const [drag,setDrag]=useState(false); const [source,setSource]=useState(''); const [cropOpen,setCropOpen]=useState(false); const [fileError,setFileError]=useState(''); const [aspect,setAspect]=useState(1); const [zoom,setZoom]=useState(1); const [x,setX]=useState(0); const [y,setY]=useState(0); const inputId=useMemo(()=>`image-upload-${Math.random().toString(36).slice(2)}`,[]); const acceptFile=(file:File|null)=>{if(!file)return;setFileError('');if(!['image/jpeg','image/png','image/webp'].includes(file.type)){setFileError('Choose a JPG, PNG or WebP image.');return;}if(file.size>2*1024*1024){setFileError('This image is over 2MB. Choose a smaller one.');return;}const reader=new FileReader();reader.onload=()=>{setSource(String(reader.result));setZoom(1);setX(0);setY(0);setCropOpen(true);};reader.readAsDataURL(file);}; const finish=()=>{const img=new Image();img.onload=()=>{const size=800;const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,size,size);ctx.save();if(cropShape==='circle'){ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.clip();}const scale=Math.max(size/img.width,size/img.height)*zoom;const w=img.width*scale;const h=img.height*scale;const px=size/cropPreviewSize;ctx.drawImage(img,(size-w)/2+x*px,(size-h)/2+y*px,w,h);ctx.restore();canvas.toBlob(blob=>{if(!blob)return;const file=new File([blob],`${label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.webp`,{type:'image/webp'});onChange(file,URL.createObjectURL(blob));setCropOpen(false);},'image/webp',0.9);};img.src=source;}; return <div className='rounded-xl border border-line bg-panel p-4'><div className='mb-2 flex items-center justify-between'><div><b>{label}</b><p className='text-xs text-muted'>{hint}</p></div>{preview&&<span className='text-xs text-ok'>Ready</span>}</div><label htmlFor={inputId} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);acceptFile(e.dataTransfer.files?.[0]||null)}} className={`flex min-h-28 cursor-pointer flex-wrap items-center gap-4 rounded-xl border border-dashed px-4 py-4 transition ${drag?'border-accent bg-raised':'border-line bg-panel hover:border-accent hover:bg-raised'}`}><div className={`${cropShape==='circle'?'rounded-full':'rounded-xl'} grid h-20 w-20 shrink-0 place-items-center overflow-hidden bg-raised`}><SafeImage src={preview} alt='' className='h-full w-full object-cover' fallback={<CameraIcon size={26} aria-hidden='true' className='text-muted' />}/></div><div className='min-w-0 flex-1 basis-40'><b className='block text-sm'>{drag?'Drop image here':'Click to upload or drag image here'}</b><span className='text-xs text-muted'>Image opens in the crop editor before it is applied.</span></div><input id={inputId} type='file' accept='image/jpeg,image/png,image/webp' className='hidden' onChange={e=>{acceptFile(e.target.files?.[0]||null);e.target.value='';}}/></label>{fileError&&<p role='alert' className='mt-2 text-xs text-accent'>{fileError}</p>}{cropOpen&&<div className='mt-4 rounded-xl border border-line bg-ink p-4'><div className='mb-3 flex items-center justify-between'><b>Crop {label}</b><button type='button' onClick={()=>setCropOpen(false)} className='text-xs text-muted hover:text-fg'>Cancel</button></div><div className={`relative mx-auto overflow-hidden bg-ink ring-1 ring-white/10 ${cropShape==='circle'?'rounded-full':'rounded-xl'}`} style={{width:cropPreviewSize,height:cropPreviewSize}}><img src={source} alt='' onLoad={e=>setAspect(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight||1)} className='absolute left-1/2 top-1/2' style={{maxWidth:'none',width:cropPreviewSize*Math.max(1,aspect),height:cropPreviewSize*Math.max(1,1/aspect),transform:`translate(-50%, -50%) translate(${x}px, ${y}px) scale(${zoom})`}}/></div><div className='mt-4 grid gap-2 sm:grid-cols-3'><label className='text-xs text-muted'>Zoom<input type='range' min='1' max='3' step='0.05' value={zoom} onChange={e=>setZoom(Number(e.target.value))} className='w-full'/></label><label className='text-xs text-muted'>Horizontal<input type='range' min='-120' max='120' step='1' value={x} onChange={e=>setX(Number(e.target.value))} className='w-full'/></label><label className='text-xs text-muted'>Vertical<input type='range' min='-120' max='120' step='1' value={y} onChange={e=>setY(Number(e.target.value))} className='w-full'/></label></div><button type='button' onClick={finish} className='mt-4 w-full rounded-xl bg-brand text-white px-4 py-2.5 text-sm font-bold'>Apply crop</button></div>}</div>; }

// Falls back to the placeholder when an image is missing or cannot be decoded.
function CommercialManagerPro({ teams, tournaments, busy, setBusy, setMessage }: { teams: Team[]; tournaments: Tournament[]; busy: boolean; setBusy: (x: boolean) => void; setMessage: (x: string) => void }) {
  const [sponsors,setSponsors]=useState<any[]>([]);
  const [payouts,setPayouts]=useState<any[]>([]);
  const [name,setName]=useState('');
  const [tier,setTier]=useState('Partner');
  const [logoUrl,setLogoUrl]=useState('');
  const [website,setWebsite]=useState('');
  const [tournamentId,setTournamentId]=useState('');
  const [teamId,setTeamId]=useState('');
  const [amount,setAmount]=useState('');
  const [currency,setCurrency]=useState('NGN');
  const [placement,setPlacement]=useState('');
  const [payoutStatus,setPayoutStatus]=useState('pending');
  const load=async()=>{try{const [s,p]=await Promise.all([api.get('/api/admin/sponsors'),api.get('/api/admin/payouts')]);setSponsors(s.data.sponsors||[]);setPayouts(p.data.payouts||[]);}catch(e:any){setMessage(e?.message||'Could not load commercial records.');}};
  useEffect(()=>{load();},[]);
  const addSponsor=async()=>{if(!name.trim())return setMessage('Sponsor name is required.');setBusy(true);try{await api.post('/api/admin/sponsors',{name:name.trim(),tier,logoUrl,website});setMessage('Sponsor added.');setName('');setLogoUrl('');setWebsite('');await load();}catch(e:any){setMessage(e?.message||'Could not add sponsor.');}finally{setBusy(false);}};
  const addPayout=async()=>{if(!tournamentId||!teamId||!amount)return setMessage('Tournament, team and amount are required.');setBusy(true);try{await api.post('/api/admin/payouts',{tournamentId,teamId,amount:Number(amount),currency,placement,status:payoutStatus});setMessage('Prize payout recorded.');setAmount('');setPlacement('');await load();}catch(e:any){setMessage(e?.message||'Could not record payout.');}finally{setBusy(false);}};
  const updatePayout=async(id:string,status:string)=>{setBusy(true);try{await api.put('/api/admin/payouts/'+id,{status});await load();}catch(e:any){setMessage(e?.message||'Could not update payout.');}finally{setBusy(false);}};
  return <div className='space-y-5'>
    <div className='grid gap-5 lg:grid-cols-2'>
      <section className='rounded-2xl border border-line bg-panel p-6'>
        <div><p className='text-xs font-bold text-accent'>Partners</p><h3 className='mt-1 text-2xl font-bold'>Sponsor management</h3><p className='mt-1 text-sm text-muted'>Maintain the commercial partners displayed across Gamersify.</p></div>
        <div className='mt-5 space-y-3'><Input label='Sponsor name' value={name} onChange={setName}/><Select label='Tier' value={tier} onChange={setTier} options={['Title Sponsor','Gold','Silver','Partner'].map(x=>[x,x])}/><Input label='Logo URL' value={logoUrl} onChange={setLogoUrl}/><Input label='Website' value={website} onChange={setWebsite}/><button disabled={busy} onClick={addSponsor} className='w-full rounded-xl bg-brand text-white px-4 py-3 font-bold'>Add sponsor</button></div>
        <div className='mt-5 space-y-2'>{sponsors.map(s=><div key={s.id} className='flex items-center justify-between rounded-xl border border-line p-3'><div className='min-w-0'><b className='block truncate'>{s.name}</b><span className='text-xs text-muted'>{s.tier} {s.website?'• '+s.website:''}</span></div><span className={s.active===false?'text-xs text-muted':'text-xs text-ok'}>{s.active===false?'Inactive':'Active'}</span></div>)}{!sponsors.length&&<Empty text='No sponsors added yet.'/>}</div>
      </section>
      <section className='rounded-2xl border border-line bg-panel p-6'>
        <div><p className='text-xs font-bold text-accent'>Prize operations</p><h3 className='mt-1 text-2xl font-bold'>Payout ledger</h3><p className='mt-1 text-sm text-muted'>Track tournament prize awards from pending to paid.</p></div>
        <div className='mt-5 space-y-3'><Select label='Tournament' value={tournamentId} onChange={setTournamentId} options={[['','Select tournament'],...tournaments.map(t=>[t.id,t.name] as [string,string])]}/><Select label='Team' value={teamId} onChange={setTeamId} options={[['','Select team'],...teams.map(t=>[t.id,t.name] as [string,string])]}/><div className='grid grid-cols-2 gap-3'><Input label='Amount' value={amount} onChange={setAmount} type='number'/><Select label='Currency' value={currency} onChange={setCurrency} options={['NGN','USD','EUR','GBP'].map(x=>[x,x])}/></div><div className='grid grid-cols-2 gap-3'><Input label='Placement' value={placement} onChange={setPlacement}/><Select label='Status' value={payoutStatus} onChange={setPayoutStatus} options={['pending','processing','paid','failed','cancelled'].map(x=>[x,x])}/></div><button disabled={busy} onClick={addPayout} className='w-full rounded-xl bg-brand text-white px-4 py-3 font-bold'>Record payout</button></div>
        <div className='mt-5 space-y-2'>{payouts.map(p=><div key={p.id} className='rounded-xl border border-line p-3'><div className='flex items-start justify-between gap-3'><div className='min-w-0'><b className='block truncate'>{p.teamName}</b><span className='text-xs text-muted'>{p.tournamentName} • {p.placement||'Prize'}</span></div><strong className='shrink-0 text-accent'>{p.currency} {Number(p.amount||0).toLocaleString()}</strong></div><div className='mt-2 flex items-center justify-between'><span className='text-xs text-muted'>{p.status}</span><div className='flex gap-1'>{['processing','paid','failed'].map(s=><button key={s} onClick={()=>updatePayout(p.id,s)} disabled={busy||p.status===s} className='rounded-lg border border-line px-2 py-1 text-xs'>{s}</button>)}</div></div></div>)}{!payouts.length&&<Empty text='No payout records yet.'/>}</div>
      </section>
    </div>
  </div>;
}

function IntegrityManagerPro({ busy, setBusy, setMessage }: { teams: Team[]; busy: boolean; setBusy: (x:boolean)=>void; setMessage:(x:string)=>void }) {
  const [data,setData]=useState<any>({teams:[],players:[],sanctions:[],evidenceRequiredMatches:[]});
  const [subject,setSubject]=useState('');
  const [subjectType,setSubjectType]=useState('team');
  const [reason,setReason]=useState('');
  const [sanctionType,setSanctionType]=useState('warning');
  const load=async()=>{try{const r=await api.get('/api/admin/integrity');setData(r.data);}catch(e:any){setMessage(e?.message||'Could not load integrity records.');}};
  useEffect(()=>{load();},[]);
  const setTeamVerification=async(id:string,status:string)=>{setBusy(true);try{await api.put('/api/admin/integrity/team/'+id,{verificationStatus:status});await load();}catch(e:any){setMessage(e?.message||'Could not update team verification.');}finally{setBusy(false);}};
  const setPlayerVerification=async(id:string,status:string)=>{setBusy(true);try{await api.put('/api/admin/integrity/player/'+id,{verificationStatus:status});await load();}catch(e:any){setMessage(e?.message||'Could not update player verification.');}finally{setBusy(false);}};
  const addSanction=async()=>{if(!subject||!reason.trim())return setMessage('Select a subject and enter a reason.');const t=data.teams.find((x:any)=>x.id===subject);const p=data.players.find((x:any)=>x.id===subject);setBusy(true);try{await api.post('/api/admin/integrity/sanctions',{subjectType,subjectId:subject,subjectName:subjectType==='team'?t?.name:p?.inGameName,teamId:p?.teamId||t?.id||'',teamName:p?.teamName||t?.name||'',type:sanctionType,status:'active',reason:reason.trim()});setReason('');await load();}catch(e:any){setMessage(e?.message||'Could not create sanction.');}finally{setBusy(false);}};
  const addEvidence=async(id:string)=>{const url=window.prompt('Paste evidence URL (match recording, screenshot or cloud file):');if(!url)return;setBusy(true);try{await api.post('/api/admin/integrity/matches/'+id+'/evidence',{evidenceUrl:url});await load();}catch(e:any){setMessage(e?.message||'Could not save evidence.');}finally{setBusy(false);}};
  return <div className='space-y-5'>
    <section className='rounded-2xl border border-line bg-panel p-6'><p className='text-xs font-bold text-accent'>Competitive integrity</p><h3 className='mt-1 text-2xl font-bold'>Verification & sanctions</h3><p className='mt-1 text-sm text-muted'>Verify teams and players, document disciplinary actions and preserve match evidence.</p>
      <div className='mt-5 grid gap-5 lg:grid-cols-2'>
        <div className='rounded-2xl border border-line p-4'><h4 className='font-bold'>Team verification</h4><div className='mt-3 space-y-2'>{data.teams.map((t:any)=><div key={t.id} className='flex items-center gap-3 rounded-xl border border-line p-3'><div className='min-w-0 flex-1'><b className='block truncate'>{t.name}</b><span className='text-xs text-muted'>{t.tier||'Unranked'} • {t.verificationStatus}</span></div><select value={t.verificationStatus} onChange={e=>setTeamVerification(t.id,e.target.value)} disabled={busy} className='rounded-lg border border-line bg-panel px-2 py-2 text-xs'><option>unverified</option><option>pending</option><option>verified</option><option>rejected</option><option>suspended</option></select></div>)}</div></div>
        <div className='rounded-2xl border border-line p-4'><h4 className='font-bold'>Player verification</h4><div className='mt-3 max-h-[420px] space-y-2 overflow-auto'>{data.players.map((p:any)=><div key={p.id} className='flex items-center gap-3 rounded-xl border border-line p-3'><div className='min-w-0 flex-1'><b className='block truncate'>{p.inGameName}</b><span className='text-xs text-muted'>{p.playerId} • {p.teamName||'Free Agent'} • {p.verificationStatus}</span></div><select value={p.verificationStatus} onChange={e=>setPlayerVerification(p.id,e.target.value)} disabled={busy} className='rounded-lg border border-line bg-panel px-2 py-2 text-xs'><option>unverified</option><option>pending</option><option>verified</option><option>rejected</option><option>suspended</option></select></div>)}</div></div>
      </div>
    </section>
    <section className='grid gap-5 lg:grid-cols-2'>
      <div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Sanctions</h3><div className='mt-4 space-y-3'><div className='grid gap-2 sm:grid-cols-2'><Select label='Subject type' value={subjectType} onChange={v=>{setSubjectType(v);setSubject('');}} options={['team','player'].map(x=>[x,x])}/><Select label='Subject' value={subject} onChange={setSubject} options={[['','Select subject'],...(subjectType==='team'?data.teams.map((x:any)=>[x.id,x.name]):data.players.map((x:any)=>[x.id,x.inGameName]))]}/></div><div className='grid gap-2 sm:grid-cols-2'><Select label='Sanction' value={sanctionType} onChange={setSanctionType} options={['warning','yellow_card','suspension','disqualification','ban'].map(x=>[x,x])}/><Input label='Reason' value={reason} onChange={setReason}/></div><button disabled={busy} onClick={addSanction} className='w-full rounded-xl bg-brand text-white px-4 py-3 font-bold'>Issue sanction</button></div><div className='mt-4 space-y-2'>{data.sanctions.map((s:any)=><div key={s.id} className='rounded-xl border border-line p-3'><div className='flex items-center justify-between'><b>{s.subjectName}</b><span className='text-xs text-accent'>{s.type}</span></div><p className='mt-1 text-xs text-muted'>{s.reason}</p><div className='mt-2 flex items-center justify-between text-xs text-muted'><span>{s.status}</span><span>{s.issuedAt?new Date(s.issuedAt).toLocaleDateString():''}</span></div></div>)}{!data.sanctions.length&&<Empty text='No sanctions recorded.'/ >}</div></div>
      <div className='rounded-2xl border border-line bg-panel p-6'><h3 className='text-xl font-bold'>Evidence queue</h3><p className='mt-1 text-sm text-muted'>Matches awaiting a result review or dispute evidence.</p><div className='mt-4 space-y-2'>{data.evidenceRequiredMatches.map((m:any)=><div key={m.id} className='rounded-xl border border-line p-3'><div className='flex justify-between gap-3'><b>{m.teamAName||'TBD'} vs {m.teamBName||'TBD'}</b><span className='text-xs text-accent'>{m.status}</span></div><p className='mt-1 text-xs text-muted'>{m.roundName}</p><div className='mt-2 flex items-center justify-between'><span className='max-w-[70%] truncate text-xs text-muted'>{m.evidenceUrl||'No evidence attached'}</span><button onClick={()=>addEvidence(m.id)} disabled={busy} className='rounded-lg border border-line px-3 py-2 text-xs font-bold'>Attach</button></div></div>)}{!data.evidenceRequiredMatches.length&&<Empty text='No matches awaiting evidence.'/ >}</div></div>
    </section>
  </div>;
}

export default App;
