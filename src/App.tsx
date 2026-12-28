import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';
import { auth } from './lib/auth';
import { inPlayOrder, newestFirst, normalizeNews, withTier } from './lib/format';
import { applyDirection, t } from './i18n';
import { pageTitle } from './lib/navigation';
import { Link, navigate, usePath } from './lib/router';
import type { Match, Team, Tournament, TransferNews } from './lib/types';
import { SiteFooter, SiteHeader } from './components/SiteHeader';
import { BannerArt } from './components/Logo';
import { ScoreStrip } from './components/match-night';
import { Input, Loading, TeamsContext } from './components/ui';
import { AdminArea, AdminSignIn } from './admin/AdminArea';
import type { Staff } from './admin/kit';
import { FeaturePage, isFeaturePath, PickBanNotice, SiteSearch } from './features';
import { Home } from './pages/Home';
import { About, Contact, NotFound } from './pages/Info';
import { RefereePortal, TeamManagerPortal, TeamManagerSignup } from './pages/Portals';
import { Production } from './pages/Production';
import { Live } from './pages/Live';
import { News } from './pages/News';
import { PlayerDetail, Players } from './pages/Players';
import { Rankings } from './pages/Rankings';
import { TeamDetail, Teams } from './pages/Teams';
import { TournamentDetail, Tournaments } from './pages/Tournaments';
import { ConfirmDialog } from './components/confirm';
import { CloseIcon } from './components/icons';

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
      case 'rankings': return <Rankings tournaments={tournaments} />;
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
            <div role='alert' className='flex flex-wrap items-center justify-between gap-3 bg-raised px-5 py-4 text-warn'>
              <span>Some data could not be loaded. Check your connection.</span>
              <button type='button' onClick={() => window.location.reload()} className='button-quiet'>Try again</button>
            </div>
          </div>
        )}
        {section ? <div className='relative isolate'>{section !== 'admin' && <div className='page-stage'><BannerArt /></div>}<div className={`container ${section === 'admin' ? 'py-6 lg:py-10' : 'py-10 lg:py-16'}`}>{page()}</div></div>
          : <Home tournaments={tournaments} teams={rankedTeams} news={transferNews} matches={liveMatches} loading={publicLoading} />}
      </main>

      <SiteFooter onAdmin={openAdmin} adminLabel={signedIn ? account.label : 'Admin sign-in'} />

      <ConfirmDialog />
      {managerSignupOpen && <TeamManagerSignup onClose={() => setManagerSignupOpen(false)} />}
      {loginOpen && (
        <div className='overlay' onKeyDown={e => { if (e.key === 'Escape') closeLogin(); }}>
          <div role='dialog' aria-modal='true' aria-labelledby='login-title' className='w-full max-w-md border border-line bg-panel p-6'>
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
                <Input label='Email' type='email' value={passwordResetEmail} onChange={setPasswordResetEmail} />
                <Input label={`New password (${passwordMin}+ characters)`} type='password' value={passwordResetNew} onChange={setPasswordResetNew} autoComplete='new-password' />
                <Input label='Confirm new password' type='password' value={passwordResetConfirm} onChange={setPasswordResetConfirm} autoComplete='new-password' />
                {adminMessage && <div className='border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
                <button type='button' onClick={submitManagerPasswordReset} disabled={loginLoading} aria-busy={loginLoading} className='button w-full'>{loginLoading?'Resetting...':'Set new password'}</button>
                <button type='button' onClick={()=>{setPasswordResetMode('login');setAdminMessage('');}} className='button-quiet w-full'>Back to sign in</button>
              </div>
            ) : passwordResetMode === 'forgot' ? (
              <div className='space-y-4'>
                <p className='text-sm leading-6 text-muted'>Team managers and organisers: enter your email and we’ll send a password reset link. Admins: ask a Gamersify owner for a new password link.</p>
                <Input label='Email' type='email' value={loginEmail} onChange={setLoginEmail} placeholder='you@example.com' autoComplete='email' />
                {adminMessage && <div className='border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
                <button type='button' onClick={requestManagerPasswordReset} disabled={loginLoading} aria-busy={loginLoading} className='button w-full'>{loginLoading?'Sending...':'Send reset link'}</button>
                <button type='button' onClick={()=>{setPasswordResetMode('login');setAdminMessage('');}} className='button-quiet w-full'>Back to sign in</button>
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
                <Input label='Email' type='email' value={loginEmail} onChange={setLoginEmail} placeholder='you@example.com' autoComplete='email' autoFocus />
              </div>
              <div>
                <Input label='Password' type='password' value={loginPassword} onChange={setLoginPassword} placeholder='Enter your password' autoComplete='current-password' />
              </div>
              {adminMessage && <div className='border border-accent/50 bg-raised px-4 py-3 text-sm text-accent'>{adminMessage}</div>}
              <button type='submit' disabled={loginLoading} aria-busy={loginLoading} className='button w-full'>{loginLoading ? 'Signing in...' : 'Sign in'}</button>
              <button type='button' onClick={()=>{setPasswordResetMode('forgot');setAdminMessage('');}} className='text-link'>Forgot password?</button>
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


export default App;
