import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { field, Heading, panel, primaryButton, useLoad, Waiting } from './ui';

export type StaffRole = { name: string; summary: string };

const label = 'block text-sm font-semibold text-fg';

export function BecomeAdminPage() {
  const { data, failed, reload } = useLoad<{ roles: StaffRole[] }>('/api/public/admin-roles');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSending(true);
    setMessage('');
    try {
      await api.post('/api/public/admin-applications', Object.fromEntries(new FormData(e.currentTarget)));
      setSent(true);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSending(false);
    }
  };
  return (
    <div>
      <Heading title='Become an admin'>Help run Gamersify. Choose the work you would like to do and tell us why you are right for it.</Heading>
      {sent ? (
        <div role='status' className={`${panel} max-w-2xl p-6`}><h2 className='font-display text-xl font-extrabold text-fg'>Application sent</h2><p className='mt-2 text-muted'>If you are accepted, we will contact you with a private link to set your password.</p></div>
      ) : !data ? <Waiting failed={failed} onRetry={reload} /> : (
        <form onSubmit={submit} className={`${panel} grid max-w-2xl gap-5 p-5 sm:grid-cols-2 sm:p-6`}>
          <fieldset className='sm:col-span-2'>
            <legend className={label}>What would you like to do?</legend>
            <div className='mt-2 grid gap-2'>{data.roles.map(role => (
              <label key={role.name} className='flex cursor-pointer gap-3 rounded-lg border border-field p-3 has-checked:border-accent has-checked:bg-raised'>
                <input type='radio' name='role' value={role.name} required className='mt-1 h-4 w-4 shrink-0 accent-brand' />
                <span><b className='block text-fg'>{role.name}</b><span className='text-sm text-muted'>{role.summary}</span></span>
              </label>
            ))}</div>
          </fieldset>
          <label className={label}>Your name<input name='name' required maxLength={80} autoComplete='name' className={`${field} mt-1`} /></label>
          <label className={label}>Email<input name='email' type='email' required maxLength={200} autoComplete='email' className={`${field} mt-1`} /></label>
          <label className={`${label} sm:col-span-2`}>Phone or WhatsApp<input name='phone' type='tel' required maxLength={30} autoComplete='tel' className={`${field} mt-1`} /></label>
          <label className={`${label} sm:col-span-2`}>About you<textarea name='about' required rows={5} maxLength={2000} placeholder='Your experience, and when you are free to help' className={`${field} mt-1 py-2`} /></label>
          <div className='sm:col-span-2'><button disabled={sending} className={primaryButton}>{sending ? 'Sending…' : 'Send application'}</button><p className='mt-3 text-sm text-muted'>Only the Gamersify owners can see your application.</p>{message && <p role='alert' className='mt-3 text-fg'>{message}</p>}</div>
        </form>
      )}
    </div>
  );
}
