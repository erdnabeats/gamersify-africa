import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../lib/api';
import { field, panel, plainButton, primaryButton } from './ui';

export type Fan = { id: string; displayName: string; email: string };

// undefined while the first check runs, null when nobody is signed in.
export function useFan() {
  const [fan, setFan] = useState<Fan | null | undefined>(undefined);
  const load = useCallback(() => api.get<{ fan: Fan | null }>('/api/fan/me').then(r => setFan(r.data.fan), () => setFan(null)), []);
  useEffect(() => { load(); }, [load]);
  const signOut = () => api.post('/api/fan/logout').then(() => setFan(null));
  return { fan, setFan, signOut };
}

type Mode = 'signup' | 'login' | 'forgot';
const SUBMIT: Record<Mode, string> = { signup: 'Create account', login: 'Sign in', forgot: 'Send reset link' };
const PATHS: Record<Mode, string> = { signup: '/api/fan/signup', login: '/api/fan/login', forgot: '/api/fan/forgot' };

export function FanForm({ title, children, onDone }: { title: string; children?: ReactNode; onDone: (fan: Fan) => void }) {
  const [mode, setMode] = useState<Mode>('signup');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const section = useRef<HTMLElement>(null);
  // The button that opens this form can be far down the page.
  useEffect(() => { section.current?.scrollIntoView({ block: 'center' }); }, []);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post(PATHS[mode], values);
      if (mode === 'forgot') setMessage(data.message);
      else onDone(data.fan);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const change = (next: Mode) => { setMode(next); setMessage(''); };
  const label = 'block text-sm font-semibold text-fg';
  return (
    <section ref={section} className={`${panel} p-5 sm:p-6`}>
      <h2 className='font-display text-xl font-bold text-fg'>{title}</h2>
      {children && <p className='mt-1 text-muted'>{children}</p>}
      <form onSubmit={submit} className='mt-4 space-y-4'>
        {mode === 'signup' && <label className={label}>Name shown on the leaderboard<input name='displayName' required minLength={3} maxLength={24} autoComplete='nickname' className={`${field} mt-1`} /></label>}
        <label className={label}>Email<input name='email' type='email' required autoComplete='email' className={`${field} mt-1`} /></label>
        {mode !== 'forgot' && <label className={label}>Password{mode === 'signup' && ' (8 or more characters)'}<input name='password' type='password' required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className={`${field} mt-1`} /></label>}
        {message && <p role='alert' className='text-fg'>{message}</p>}
        <button disabled={busy} className={`${primaryButton} w-full`}>{SUBMIT[mode]}</button>
      </form>
      <div className='mt-3 flex flex-wrap gap-3'>
        <button type='button' onClick={() => change(mode === 'signup' ? 'login' : 'signup')} className={plainButton}>{mode === 'signup' ? 'I have an account' : 'Create an account'}</button>
        {mode === 'login' && <button type='button' onClick={() => change('forgot')} className={plainButton}>Forgot password</button>}
      </div>
    </section>
  );
}
