import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { field, formatDay, Heading, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Application = { id: string; name: string; email: string; phone: string; eventName: string; startDate: string; teams: number; details: string; status: string; createdAt: string };

const STATUS: Record<string, string> = { new: 'New', accepted: 'Accepted', declined: 'Declined' };
const label = 'block text-sm font-semibold text-fg';

function Applications() {
  const { data, failed, reload } = useLoad<{ applications: Application[] }>('/api/admin/organiser-applications');
  const [deleting, setDeleting] = useState('');
  const [message, setMessage] = useState('');
  const run = (action: Promise<unknown>) => { setMessage(''); return action.catch((e: Error) => setMessage(e.message)).then(reload); };
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  return (
    <section className='mb-10'>
      <h2 className='mb-4 font-display text-xl font-extrabold text-fg sm:text-2xl'>Applications</h2>
      {message && <p role='alert' className={`${panel} mb-4 p-4 text-fg`}>{message}</p>}
      {!data.applications.length && <Nothing>No applications yet.</Nothing>}
      <ul className='grid gap-4 lg:grid-cols-2'>{data.applications.map(a => {
        const url = `/api/admin/organiser-applications/${a.id}`;
        return <li key={a.id} className={`${panel} p-5 wrap-anywhere`}>
          <div className='flex flex-wrap items-baseline justify-between gap-x-4'><h3 className='font-display text-lg font-bold text-fg'>{a.eventName}</h3><span className={`text-sm font-semibold ${a.status === 'new' ? 'text-accent' : 'text-muted'}`}>{STATUS[a.status] ?? a.status}</span></div>
          <p className='mt-1 text-muted'>{a.teams} teams{a.startDate && `, starting ${formatDay(`${a.startDate}T12:00:00`)}`}</p>
          {a.details && <p className='mt-3 whitespace-pre-line text-fg'>{a.details}</p>}
          <p className='mt-3 text-fg'>{a.name}, <a href={`mailto:${a.email}?subject=${encodeURIComponent(a.eventName)}`} className='underline'>{a.email}</a>{a.phone && `, ${a.phone}`}</p>
          <p className='mt-1 text-sm text-muted'>Sent {formatDay(a.createdAt)}</p>
          <div className='mt-4 flex flex-wrap gap-3'>
            {a.status !== 'accepted' && <button type='button' onClick={() => run(api.put(url, { status: 'accepted' }))} className={plainButton}>Accept</button>}
            {a.status !== 'declined' && <button type='button' onClick={() => run(api.put(url, { status: 'declined' }))} className={plainButton}>Decline</button>}
            {deleting === a.id
              ? <button type='button' onClick={() => run(api.delete(url))} className={primaryButton}>Delete for good</button>
              : <button type='button' onClick={() => setDeleting(a.id)} className={plainButton}>Delete</button>}
          </div>
        </li>;
      })}</ul>
      {data.applications.length > 0 && <p className='mt-4 text-sm text-muted'>Accepting does not send an email or create the tournament. Email the organiser, then add it in the control room.</p>}
    </section>
  );
}

function ApplicationForm() {
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSending(true);
    setMessage('');
    try {
      await api.post('/api/public/organiser-applications', Object.fromEntries(new FormData(e.currentTarget)));
      setSent(true);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSending(false);
    }
  };
  if (sent) return <div role='status' className={`${panel} max-w-2xl p-6`}><h2 className='font-display text-xl font-extrabold text-fg'>Application sent</h2><p className='mt-2 text-muted'>We will read it and reply to the email address you gave.</p><button type='button' onClick={() => setSent(false)} className={`${plainButton} mt-4`}>Send another</button></div>;
  return (
    <form onSubmit={submit} className={`${panel} grid max-w-2xl gap-4 p-5 sm:grid-cols-2 sm:p-6`}>
      <label className={`${label} sm:col-span-2`}>Tournament name<input name='eventName' required maxLength={100} className={`${field} mt-1`} /></label>
      <label className={label}>Number of teams<input name='teams' type='number' inputMode='numeric' required min={2} max={512} defaultValue={16} className={`${field} mt-1`} /></label>
      <label className={label}>Start date (optional)<input name='startDate' type='date' className={`${field} mt-1`} /></label>
      <label className={`${label} sm:col-span-2`}>About the tournament (optional)<textarea name='details' rows={5} maxLength={2000} placeholder='Format, prizes, and what you have run before' className={`${field} mt-1 py-2`} /></label>
      <label className={label}>Your name<input name='name' required maxLength={80} autoComplete='name' className={`${field} mt-1`} /></label>
      <label className={label}>Email<input name='email' type='email' required maxLength={200} autoComplete='email' className={`${field} mt-1`} /></label>
      <label className={`${label} sm:col-span-2`}>Phone or WhatsApp (optional)<input name='phone' type='tel' maxLength={30} autoComplete='tel' className={`${field} mt-1`} /></label>
      <div className='sm:col-span-2'><button disabled={sending} className={primaryButton}>{sending ? 'Sending…' : 'Send application'}</button><p className='mt-3 text-sm text-muted'>Only Gamersify admins can see your contact details.</p>{message && <p role='alert' className='mt-3 text-fg'>{message}</p>}</div>
    </form>
  );
}

export function HostPage({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div>
      <Heading title='Run a tournament'>Have a Call of Duty: Mobile tournament in mind? Tell us about it. Accepted tournaments get a page, a bracket and live scores on Gamersify.</Heading>
      {isAdmin && <Applications />}
      <ApplicationForm />
    </div>
  );
}
