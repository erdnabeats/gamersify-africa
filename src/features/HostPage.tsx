import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { field, Heading, panel, plainButton, primaryButton } from './ui';

const label = 'block text-sm font-semibold text-fg';
const STEPS = [
  ['Apply', 'Tell us about your tournament. We read every application and answer by email.'],
  ['Get your sign-in', 'If we accept it, you get a private link to choose a password.'],
  ['Run it yourself', 'Create the tournament, register teams, draw the bracket, set match times and stream links, and enter the results.'],
];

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
    <form onSubmit={submit} className={`${panel} grid gap-4 p-5 sm:grid-cols-2 sm:p-6`}>
      <h2 className='font-display text-xl font-extrabold text-fg sm:col-span-2'>Apply</h2>
      <label className={`${label} sm:col-span-2`}>Tournament name<input name='eventName' required maxLength={100} className={`${field} mt-1`} /></label>
      <label className={label}>Number of teams<input name='teams' type='number' inputMode='numeric' required min={2} max={64} defaultValue={16} className={`${field} mt-1`} /></label>
      <label className={label}>Start date (optional)<input name='startDate' type='date' className={`${field} mt-1`} /></label>
      <label className={`${label} sm:col-span-2`}>About the tournament (optional)<textarea name='details' rows={5} maxLength={2000} placeholder='Format, prizes, and what you have run before' className={`${field} mt-1 py-2`} /></label>
      <label className={label}>Your name<input name='name' required maxLength={80} autoComplete='name' className={`${field} mt-1`} /></label>
      <label className={label}>Email<input name='email' type='email' required maxLength={200} autoComplete='email' className={`${field} mt-1`} /></label>
      <label className={label}>Community or brand (optional)<input name='organisation' maxLength={80} autoComplete='organization' aria-describedby='organisation-hint' className={`${field} mt-1`} /></label>
      <label className={label}>Phone or WhatsApp (optional)<input name='phone' type='tel' maxLength={30} autoComplete='tel' className={`${field} mt-1`} /></label>
      <p id='organisation-hint' className='text-sm text-muted sm:col-span-2'>Your tournament pages show your community or brand as the organiser, or your own name if you leave it empty. Only the Gamersify owners can see your email and phone number.</p>
      <div className='sm:col-span-2'><button disabled={sending} className={primaryButton}>{sending ? 'Sending…' : 'Send application'}</button>{message && <p role='alert' className='mt-3 text-fg'>{message}</p>}</div>
    </form>
  );
}

export function HostPage() {
  return (
    <div>
      <Heading title='Run a tournament'>Host your own Call of Duty: Mobile tournament on Gamersify, with its own page, bracket and live scores.</Heading>
      <div className='grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]'>
        <div>
          <ol className='space-y-5'>{STEPS.map(([title, text], i) => (
            <li key={title} className='flex gap-4'><span aria-hidden='true' className='font-display text-3xl leading-none font-black text-accent'>{i + 1}</span><div><h2 className='font-display text-lg font-bold text-fg'>{title}</h2><p className='mt-1 text-muted'>{text}</p></div></li>
          ))}</ol>
          <h2 className='mt-8 font-display text-lg font-bold text-fg'>Ranking points</h2>
          <p className='mt-1 text-muted'>Your tournament gives no ranking points unless Gamersify confirms that it does. Its page says which.</p>
          <p className='mt-6 text-muted'>Already accepted? Use the Sign in button at the top of the page.</p>
        </div>
        <ApplicationForm />
      </div>
    </div>
  );
}
