import { useState, type FormEvent } from 'react';
import { MailIcon } from '../components/icons';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { field, Heading, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Topic = { id: string; label: string };
type Saved = { email: string; topics: string[]; confirmed: boolean };

const HINTS: Record<string, string> = {
  tournaments: 'When a new event is announced.',
  news: 'Each new transfer story.',
  rankings: 'The new top 10, at most once a day.',
};

// Placed on the pages people can get by email.
export const EmailUpdatesLink = () => <Link to='/email-updates' className='button-quiet'><MailIcon size={18} aria-hidden='true' />Get updates by email</Link>;

export function EmailUpdatesPage() {
  const [key, setKey] = useState(() => new URLSearchParams(window.location.search).get('key'));
  const { data: options, failed, reload } = useLoad<{ open: boolean; topics: Topic[] }>('/api/public/email-updates');
  const { data: saved, failed: badKey } = useLoad<Saved>(key && `/api/public/email-updates/${encodeURIComponent(key)}`);
  const [done, setDone] = useState<{ title: string; text: string } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>, title: string, text: string) => {
    setBusy(true);
    setMessage('');
    try {
      await work();
      setDone({ title, text });
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const stop = () => run(() => api.put(`/api/public/email-updates/${key}`, { topics: [] }), 'Emails stopped', 'We have removed your address. You will not get any more updates.');
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const topics = form.getAll('topics');
    if (!topics.length) return setMessage(saved ? 'Choose at least one kind of update, or use Stop all emails.' : 'Choose at least one kind of update.');
    if (saved) return run(() => api.put(`/api/public/email-updates/${key}`, { topics }), saved.confirmed ? 'Choices saved' : 'You are signed up', `Updates will go to ${saved.email}.`);
    const email = String(form.get('email'));
    return run(() => api.post('/api/public/email-updates', { email, topics }), 'Check your inbox', `We sent a link to ${email}. Open it to finish. If it is not there in a few minutes, look in your spam folder.`);
  };

  const page = () => {
    if (done) return <div role='status' className={`${panel} p-6`}><h2 className='font-display text-xl font-extrabold text-fg'>{done.title}</h2><p className='mt-2 text-muted wrap-anywhere'>{done.text}</p></div>;
    if (badKey) return <div role='alert' className={`${panel} p-6`}><p className='text-fg'>{badKey}</p><button type='button' onClick={() => setKey(null)} className={`${plainButton} mt-4`}>Enter my email address</button></div>;
    if (!options || (key && !saved)) return <Waiting failed={failed} onRetry={reload} />;
    if (!options.open && !saved) return <div className={`${panel} p-6`}><h2 className='font-display text-xl font-extrabold text-fg'>Opening soon</h2><p className='mt-2 text-muted'>Email updates are not open yet. Please check back soon.</p></div>;
    return (
      <form onSubmit={submit} className={`${panel} space-y-5 p-5 sm:p-6`}>
        <fieldset>
          <legend className='text-sm font-semibold text-fg'>{saved ? <span className='wrap-anywhere'>Send to {saved.email}</span> : 'What would you like to get?'}</legend>
          <div className='mt-2 grid gap-2'>{options.topics.map(topic => (
            <label key={topic.id} className='flex cursor-pointer gap-3 rounded-lg border border-field p-3 has-checked:border-accent has-checked:bg-raised'>
              <input type='checkbox' name='topics' value={topic.id} defaultChecked={!saved || saved.topics.includes(topic.id)} className='mt-1 h-4 w-4 shrink-0 accent-brand' />
              <span><b className='block text-fg'>{topic.label}</b><span className='text-sm text-muted'>{HINTS[topic.id]}</span></span>
            </label>
          ))}</div>
        </fieldset>
        {!saved && <label className='block text-sm font-semibold text-fg'>Email<input name='email' type='email' required maxLength={200} autoComplete='email' className={`${field} mt-1`} /></label>}
        {message && <p role='alert' className='text-fg'>{message}</p>}
        <div className='flex flex-wrap gap-3'>
          <button disabled={busy} className={primaryButton}>{!saved ? 'Get updates' : saved.confirmed ? 'Save choices' : 'Confirm my email updates'}</button>
          {saved?.confirmed && <button type='button' disabled={busy} onClick={stop} className={plainButton}>Stop all emails</button>}
        </div>
        {!saved && <p className='text-sm text-muted'>We only use your address for these updates. Every email has a link to stop them.</p>}
      </form>
    );
  };
  return <div className='max-w-lg'><Heading title='Email updates'>Tournaments, transfers and rankings, sent to your inbox.</Heading>{page()}</div>;
}
