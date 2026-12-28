import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';
import { auth } from './lib/auth';
import { formatDateTime, inPlayOrder, newestFirst, normalizeNews, withTeamNames, withTier } from './lib/format';
import { applyDirection, t } from './i18n';
import { pageTitle } from './lib/navigation';
import { Link, navigate, usePath } from './lib/router';
import type { Match, Person, Team, Tournament, TransferNews } from './lib/types';
import { SiteFooter, SiteHeader } from './components/SiteHeader';
import { BannerArt } from './components/Logo';
import { ScoreStrip } from './components/match-night';
import { Empty, Input, Loading, Select, TeamsContext } from './components/ui';
import { AdminArea, AdminSignIn } from './admin/AdminArea';
import type { Staff } from './admin/kit';
import { FeaturePage, isFeaturePath, PickBanNotice, SiteSearch } from './features';
import { Home } from './pages/Home';
import { About, Contact, NotFound } from './pages/Info';
import { Production } from './pages/Production';
import { Live } from './pages/Live';
import { News } from './pages/News';
import { PlayerDetail, Players } from './pages/Players';
import { Rankings } from './pages/Rankings';
import { TeamDetail, Teams } from './pages/Teams';
import { TournamentDetail, Tournaments } from './pages/Tournaments';
import { CloseIcon, MatchIcon, SignOutIcon, TeamsIcon } from './components/icons';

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
  const [adminMessage, setAdminMessage] = useState('');
  const [refereeSignedIn, setRefereeSignedIn] = useState(false);

  useEffect(() => { localStorage.setItem('gamersify_theme', darkMode ? 'dark' : 'light'); document.documentElement.classList.toggle('light', !darkMode); document.documentElement.style.colorScheme = darkMode ? 'dark' : 'light'; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', darkMode ? '#120538' : '#ffffff'); }, [darkMode]);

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

  useEffect(() => { applyDirection(); document.title = t(pageTitle(path)); }, [path]);

  // A failed part keeps what is already on screen.
  const loadPublic = useCallback(async () => {
    const results = await Promise.allSettled([
      api.get('/api/public/teams').then(r => setTeams((r.data.teams || []).map(withTier))),
      api.get('/api/public/tournaments').then(r => setTournaments(r.data.tournaments || [])),
      api.get('/api/public/transfer-news').then(r => setTransferNews(newestFirst((r.data.news || []).map(normalizeNews)))),
      api.get('/api/public/live').then(r => setLiveMatches(inPlayOrder(r.data.matches || []))),
    ]);
    setLoadFailed(results.some(result => result.status === 'rejected'));
    setPublicLoading(false);
  }, []);
  useEffect(() => { loadPublic(); }, [loadPublic]);

  const rankedTeams = useMemo(() => [...teams].sort((a, b) => b.points - a.points), [teams]);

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
        navigate('/admin');
      } else {
        const me = await api.get('/api/manager/me');

        if (!me.data?.user) {
          throw new Error('This account is not authorized as a Team Manager.');
        }

        setManagerSignedIn(true);
        setStaff(null);
        // An emailed pick and ban link opens that page, so stay on it.
        if (path !== '/pick-and-ban') navigate('/manager');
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
  const account = signedIn ? { label: staff?.role === 'Organiser' ? 'My events' as const : 'Admin' as const, open: openAdmin }
    : managerSignedIn ? { label: 'My team' as const, open: () => navigate('/manager') }
    : { label: 'Sign in' as const, open: signIn };

  const [section, id] = path.split('/').filter(Boolean).map(decodeURIComponent);
  const page = () => {
    if (isFeaturePath(path)) return <FeaturePage path={path} isAdmin={isOwner} sections={staff?.sections ?? []} manager={authReady ? managerSignedIn : null} onSignIn={signIn} onNavigate={navigate} />;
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
      case 'admin': return !authReady ? <Loading /> : staff ? <AdminArea staff={staff} path={path} teams={teams} tournaments={tournaments} loading={publicLoading} refresh={loadPublic} onSignOut={signOut} /> : <AdminSignIn onSignIn={signIn} />;
      default: return <NotFound />;
    }
  };

  return (
    <TeamsContext value={teams}>
    <div className='site flex min-h-screen flex-col bg-ink text-fg'>
      <a href='#main' className='skip-link'>Skip to content</a>
      <SiteHeader path={path} dark={darkMode} onToggleTheme={() => setDarkMode(v => !v)} account={account} search={<SiteSearch onNavigate={navigate} />} />

      {!['admin', 'manager', 'referee'].includes(section) && <ScoreStrip matches={liveMatches} />}

      <main id='main' tabIndex={-1} className='flex-1 outline-none'>
        {managerSignedIn && path !== '/pick-and-ban' && <PickBanNotice />}
        {loadFailed && (
          <div className='container pt-6'>
            <div role='alert' className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised px-5 py-4 text-warn'>
              <span>Some data could not be loaded. Check your connection.</span>
              <button type='button' onClick={() => window.location.reload()} className='button-quiet'>Try again</button>
            </div>
          </div>
        )}
        {section ? <div className='relative isolate'>{section !== 'admin' && <div className='page-stage'><BannerArt /></div>}<div className={`container ${section === 'admin' ? 'py-6 lg:py-10' : 'py-10 lg:py-16'}`}>{page()}</div></div>
          : <Home tournaments={tournaments} teams={rankedTeams} news={transferNews} matches={liveMatches} loading={publicLoading} />}
      </main>

      <SiteFooter onAdmin={openAdmin} adminLabel={signedIn ? account.label : 'Admin sign-in'} />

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
                  {passwordResetMode === 'reset' ? 'Then sign in with your email and this password.' : 'For Gamersify admins, organisers and team managers.'}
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
                <p className='text-sm leading-6 text-muted'>Set a new password for your Gamersify account.</p>
                <label className='block text-sm font-medium'>Email<input type='email' value={passwordResetEmail} onChange={e=>setPasswordResetEmail(e.target.value)} className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                <label className='block text-sm font-medium'>New password ({passwordMin}+ characters)<input type='password' value={passwordResetNew} onChange={e=>setPasswordResetNew(e.target.value)} autoComplete='new-password' className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                <label className='block text-sm font-medium'>Confirm new password<input type='password' value={passwordResetConfirm} onChange={e=>setPasswordResetConfirm(e.target.value)} autoComplete='new-password' className='mt-2 w-full rounded-xl border border-field bg-ink px-4 py-3 text-fg' /></label>
                {adminMessage && <div className='rounded-xl border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
                <button type='button' onClick={submitManagerPasswordReset} disabled={loginLoading} className='w-full rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-50'>{loginLoading?'Resetting...':'Set new password'}</button>
                <button type='button' onClick={()=>{setPasswordResetMode('login');setAdminMessage('');}} className='w-full rounded-xl border border-line px-4 py-3 text-sm font-semibold text-fg'>Back to sign in</button>
              </div>
            ) : passwordResetMode === 'forgot' ? (
              <div className='space-y-4'>
                <p className='text-sm leading-6 text-muted'>Team managers and organisers: enter your email and we’ll send a password reset link. Admins: ask a Gamersify owner for a new password link.</p>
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
                  <Link to='/run-a-tournament' onClick={closeLogin} className='text-link text-fg'>Run a tournament</Link>
                  <Link to='/account' onClick={closeLogin} className='text-link text-fg'>Fan account</Link>
                </div>
              </div>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
    </TeamsContext>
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

export default App;
