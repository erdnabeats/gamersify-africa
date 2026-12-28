import { confirm } from '../components/confirm';
import { useState } from 'react';
import { Status } from '../components/ui';
import { formatDay, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { adminPath } from '../lib/navigation';
import { Link } from '../lib/router';
import { siteUrl } from '../lib/site';
import { CopyLink, InviteLink, plural, useAdmin, type Invite } from './kit';

type Application = { id: string; name: string; organisation: string; email: string; phone: string; eventName: string; startDate: string; teams: number; details: string; status: string; createdAt: string };
type Organiser = { id: string; name: string; email: string; notes: string; ready: boolean; tournaments: { id: string; name: string; status: string }[] };
type Answer = { name: string; emailed: boolean; link?: string | null; days?: number };

const heading = 'mb-3 font-display text-xl font-extrabold text-fg';

// People from outside Gamersify who run their own tournaments here.
export function Organisers() {
  const { data, failed, reload } = useLoad<{ applications: Application[]; organisers: Organiser[] }>('/api/admin/organisers');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [note, setNote] = useState('');
  const { busy, run: save, refresh } = useAdmin();

  const run = async (action: () => Promise<{ data: any }>, done = '', after?: (answer: Answer) => void) => {
    setInvite(null);
    setNote('');
    const result = await save(action, done);
    if (result) after?.(result.data);
    reload();
    refresh();
  };
  const accepted = (a: Answer) => {
    if (a.link) setInvite({ link: a.link, name: a.name, days: a.days!, emailed: a.emailed });
    else setNote(a.emailed ? `${a.name} already had an organiser account, and has been told by email.` : `${a.name} already has an organiser account, but the email could not be sent. Let them know yourself.`);
  };
  const declined = (a: Answer) => setNote(a.emailed ? `Declined. ${a.name} has been told by email.` : `Declined. The email could not be sent, so let ${a.name} know yourself.`);

  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  return (
    <div className='space-y-8'>
      {invite && <InviteLink invite={invite} />}
      {note && <p role='status' className={`${panel} p-4 text-fg`}>{note}</p>}

      <section>
        <h2 className={heading}>Applications</h2>
        {!data.applications.length && <Nothing>No applications waiting. Share the application page to invite organisers.</Nothing>}
        <ul className='grid gap-4 lg:grid-cols-2'>{data.applications.map(a => {
          const url = `/api/admin/organiser-applications/${a.id}`;
          return (
            <li key={a.id} className={`${panel} p-5 wrap-anywhere`}>
              <h3 className='font-display text-lg font-bold text-fg'>{a.eventName}</h3>
              <p className='text-muted'>{plural(a.teams, 'team')}{a.startDate && `, starting ${formatDay(`${a.startDate}T12:00:00`)}`}</p>
              {a.details && <p className='mt-3 whitespace-pre-line text-fg'>{a.details}</p>}
              <p className='mt-3 text-fg'>{a.name}{a.organisation && `, ${a.organisation}`}</p>
              <p className='text-fg'><a href={`mailto:${a.email}?subject=${encodeURIComponent(a.eventName)}`} className='underline'>{a.email}</a>{a.phone && `, ${a.phone}`}</p>
              <p className='mt-1 text-sm text-muted'>{a.status === 'declined' ? 'Declined. ' : ''}Sent {formatDay(a.createdAt)}</p>
              <div className='mt-4 flex flex-wrap gap-3'>
                <button type='button' disabled={busy} onClick={() => run(() => api.post(`${url}/accept`), '', accepted)} className={primaryButton}>Accept</button>
                {a.status === 'declined'
                  ? <button type='button' disabled={busy} onClick={async () => { if (await confirm(`Delete the application for ${a.eventName}?`)) run(() => api.delete(url), 'Application deleted.'); }} className={plainButton}>Delete</button>
                  : <button type='button' disabled={busy} onClick={async () => { if (await confirm(`Decline ${a.eventName}? ${a.name} is told by email.`)) run(() => api.post(`${url}/decline`), '', declined); }} className={plainButton}>Decline</button>}
              </div>
            </li>
          );
        })}</ul>
        <div className='mt-4'><CopyLink link={siteUrl('/run-a-tournament')} text='Copy application page link' /></div>
      </section>

      <section>
        <h2 className={heading}>Organisers</h2>
        <p className='mb-4 text-muted'>They can only change their own tournaments. Those give no ranking points unless you turn that on for a tournament.</p>
        {!data.organisers.length && <Nothing>No organisers yet.</Nothing>}
        <ul className='grid gap-4 lg:grid-cols-2'>{data.organisers.map(o => {
          const url = `/api/admin/organisers/${o.id}`;
          const name = o.name || o.email;
          return (
            <li key={o.id} className={`${panel} p-5 wrap-anywhere`}>
              <h3 className='font-display text-lg font-bold text-fg'>{name}</h3>
              <p className='text-fg'><a href={`mailto:${o.email}`} className='underline'>{o.email}</a></p>
              <p className='mt-1 text-sm text-muted'>{o.ready ? 'Can sign in' : 'Has not set a password yet'}</p>
              {o.tournaments.length > 0 && <ul className='mt-3 space-y-1'>{o.tournaments.map(t => <li key={t.id} className='flex flex-wrap items-center gap-x-3'><Link to={adminPath('tournaments', t.id)} className='text-link'>{t.name}</Link><Status status={t.status} /></li>)}</ul>}
              {o.notes && <details className='mt-3 text-sm text-muted'><summary className='min-h-8'>Their application</summary><p className='whitespace-pre-line'>{o.notes}</p></details>}
              <div className='mt-4 flex flex-wrap gap-3'>
                <button type='button' disabled={busy} onClick={() => run(() => api.post(`${url}/link`), '', a => setInvite(a as Invite))} className={plainButton}>New password link</button>
                <button type='button' disabled={busy} onClick={async () => { if (await confirm(`Remove ${name}? They can no longer sign in. Their tournaments stay on the site for you to finish or delete.`)) run(() => api.delete(url), `${name} is no longer an organiser.`); }} className={plainButton}>Remove</button>
              </div>
            </li>
          );
        })}</ul>
      </section>
    </div>
  );
}
