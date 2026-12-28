import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { FanForm, useFan } from './fan';
import { field, Heading, panel, plainButton, primaryButton, Waiting } from './ui';
import type { PageProps } from './types';

export function AccountPage({ onNavigate }: PageProps) {
  const { fan, setFan, signOut } = useFan();
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get('reset'));
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);

  const reset = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await api.post('/api/fan/reset', { token: resetToken, password: new FormData(e.currentTarget).get('password') });
      onNavigate('/predictions');
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const remove = () => api.delete('/api/fan/me').then(() => { setFan(null); setConfirming(false); }, (err: Error) => setMessage(err.message));

  if (resetToken) return (
    <div className='max-w-lg'><Heading title='New password' /><form onSubmit={reset} className={`${panel} space-y-4 p-5`}><label className='block text-sm font-semibold text-fg'>New password (8 or more characters)<input name='password' type='password' required minLength={8} autoComplete='new-password' className={`${field} mt-1`} /></label>{message && <p role='alert' className='text-fg'>{message}</p>}<button className={primaryButton}>Save password</button></form></div>
  );
  if (fan === undefined) return <><Heading title='Fan account' /><Waiting failed='' onRetry={() => {}} /></>;
  if (!fan) return <div className='max-w-lg'><Heading title='Fan account' /><FanForm title='Join the fans' onDone={setFan}>Predict matches and vote in awards. It is free.</FanForm></div>;
  return (
    <div className='max-w-lg'>
      <Heading title={fan.displayName}>{fan.email}</Heading>
      <div className='flex flex-wrap gap-3'>
        <button type='button' onClick={() => onNavigate('/predictions')} className={primaryButton}>My predictions</button>
        <button type='button' onClick={signOut} className={plainButton}>Sign out</button>
        <button type='button' onClick={() => setConfirming(true)} className={plainButton}>Delete account</button>
      </div>
      {confirming && <div role='alert' className={`${panel} mt-5 p-5`}><p className='text-fg'>This removes your predictions, points and votes for good.</p><div className='mt-4 flex flex-wrap gap-3'><button type='button' onClick={remove} className={primaryButton}>Delete for good</button><button type='button' onClick={() => setConfirming(false)} className={plainButton}>Keep my account</button></div></div>}
      {message && <p role='alert' className='mt-4 text-fg'>{message}</p>}
    </div>
  );
}
