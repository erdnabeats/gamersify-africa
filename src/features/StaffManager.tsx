import { useState } from 'react';
import { CopyLink, InviteLink, useAdmin, type Invite } from '../admin/kit';
import { api } from '../lib/api';
import { siteUrl } from '../lib/site';
import type { StaffRole } from './BecomeAdminPage';
import { field, formatDay, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Application = { id: string; name: string; email: string; phone: string; role: string; about: string; createdAt: string };
type StaffMember = { id: string; name: string; email: string; role: string; notes: string; ready: boolean };

const heading = 'mb-3 font-display text-xl font-extrabold text-fg';

function RolePicker({ label, value, roles, onChange }: { label: string; value: string; roles: StaffRole[]; onChange: (role: string) => void }) {
  return (
    <label className='block text-sm font-semibold text-fg'>{label}
      <select value={value} onChange={e => onChange(e.target.value)} className={`${field} mt-1`}>{roles.map(r => <option key={r.name}>{r.name}</option>)}</select>
      <span className='mt-1 block font-normal text-muted'>{roles.find(r => r.name === value)?.summary}</span>
    </label>
  );
}

// Where an owner answers applications and chooses what each admin can do.
export function StaffManager() {
  const { data, failed, reload } = useLoad<{ roles: StaffRole[]; applications: Application[]; admins: StaffMember[] }>('/api/admin/staff');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [invite, setInvite] = useState<Invite | null>(null);
  const { busy, run: save, refresh } = useAdmin();

  const run = async (action: () => Promise<{ data: any }>, done = '') => {
    setInvite(null);
    const result = await save(action, done);
    if (result?.data.link) setInvite(result.data);
    reload();
    refresh();
  };

  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  return (
    <div className='space-y-8'>
      {invite && <InviteLink invite={invite} />}

      <section>
        <h2 className={heading}>Applications</h2>
        {!data.applications.length && <Nothing>No applications waiting. Share the application page to invite people.</Nothing>}
        <ul className='grid gap-4 lg:grid-cols-2'>{data.applications.map(a => {
          const role = chosen[a.id] ?? a.role;
          const url = `/api/admin/admin-applications/${a.id}`;
          return (
            <li key={a.id} className={`${panel} p-5 wrap-anywhere`}>
              <h3 className='font-display text-lg font-bold text-fg'>{a.name}</h3>
              <p className='text-fg'><a href={`mailto:${a.email}`} className='underline'>{a.email}</a>{a.phone && `, ${a.phone}`}</p>
              <p className='mt-1 text-sm text-muted'>Asked to be {a.role}, {formatDay(a.createdAt)}</p>
              <p className='my-4 whitespace-pre-line text-fg'>{a.about}</p>
              <RolePicker label='Role to give' value={role} roles={data.roles} onChange={next => setChosen({ ...chosen, [a.id]: next })} />
              <div className='mt-4 flex flex-wrap gap-3'>
                <button type='button' disabled={busy} onClick={() => run(() => api.post(`${url}/accept`, { role }))} className={primaryButton}>Accept</button>
                <button type='button' disabled={busy} onClick={() => { if (confirm(`Decline and delete the application from ${a.name}?`)) run(() => api.delete(url), `Application from ${a.name} declined.`); }} className={plainButton}>Decline</button>
              </div>
            </li>
          );
        })}</ul>
        <div className='mt-4'><CopyLink link={siteUrl('/become-an-admin')} text='Copy application page link' /></div>
      </section>

      <section>
        <h2 className={heading}>Admins</h2>
        <p className='mb-4 text-muted'>Owners like you can do everything and are not listed. A new role takes effect straight away.</p>
        {!data.admins.length && <Nothing>No other admins yet.</Nothing>}
        <ul className='grid gap-4 lg:grid-cols-2'>{data.admins.map(a => {
          const url = `/api/admin/staff/${a.id}`;
          const name = a.name || a.email;
          return (
            <li key={a.id} className={`${panel} p-5 wrap-anywhere`}>
              <h3 className='font-display text-lg font-bold text-fg'>{name}</h3>
              <p className='text-fg'><a href={`mailto:${a.email}`} className='underline'>{a.email}</a></p>
              <p className='mb-4 mt-1 text-sm text-muted'>{a.ready ? 'Can sign in' : 'Has not set a password yet'}</p>
              <RolePicker label='Role' value={a.role} roles={data.roles} onChange={role => run(() => api.put(url, { role }), `${name} is now ${role}.`)} />
              {a.notes && <details className='mt-3 text-sm text-muted'><summary className='min-h-8'>Their application</summary><p className='whitespace-pre-line'>{a.notes}</p></details>}
              <div className='mt-4 flex flex-wrap gap-3'>
                <button type='button' disabled={busy} onClick={() => run(() => api.post(`${url}/link`))} className={plainButton}>New password link</button>
                <button type='button' disabled={busy} onClick={() => { if (confirm(`Remove ${name}? They are signed out and can no longer sign in.`)) run(() => api.delete(url), `${name} is no longer an admin.`); }} className={plainButton}>Remove</button>
              </div>
            </li>
          );
        })}</ul>
      </section>
    </div>
  );
}
