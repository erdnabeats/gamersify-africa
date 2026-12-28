import { confirm } from '../components/confirm';
import { useState } from 'react';
import { Input, Select } from '../components/ui';
import { formatDay, Nothing, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { Block, Button, columns, FormBlock, InviteLink, Row, Rows, useAdmin, useForm, type Invite } from './kit';

type Account = { id: string; name: string | null; email: string; teamId: string; teamName: string; ready: boolean };
type Application = { id: string; name: string; email: string; teamName: string; message: string; createdAt: string };

function NewAccount({ onDone }: { onDone: () => void }) {
  const { teams, run, fail } = useAdmin();
  const { values, field } = useForm({ email: '', teamId: '', password: '', confirmPassword: '' });
  const save = async () => {
    if (values.password !== values.confirmPassword) return fail('The two passwords do not match.');
    if (await run(() => api.post('/api/admin/team-managers', values), 'Team manager account created. Tell them their email and first password.')) onDone();
  };
  return (
    <FormBlock title='New team manager' text='You choose the first password and pass it on.' submit='Create account' onSubmit={save}>
      <div className={columns}>
        <Input label='Email' type='email' required autoComplete='off' {...field('email')} />
        <Select label='Team' required options={[['', 'Choose a team'], ...teams.map(t => [t.id, t.name] as [string, string])]} {...field('teamId')} />
        <Input label='First password (8 or more characters)' type='password' required minLength={8} autoComplete='new-password' {...field('password')} />
        <Input label='Same password again' type='password' required minLength={8} autoComplete='new-password' {...field('confirmPassword')} />
      </div>
    </FormBlock>
  );
}

export function Managers() {
  const { run, busy, refresh } = useAdmin();
  const accounts = useLoad<{ managers: Account[]; disabledManagers: Account[] }>('/api/admin/team-managers');
  const waiting = useLoad<{ applications: Application[] }>('/api/admin/team-manager-applications');
  const [adding, setAdding] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const reload = () => { accounts.reload(); waiting.reload(); refresh(); };
  const act = async (action: () => Promise<{ data: any }>, done = '') => {
    setInvite(null);
    const result = await run(action, done);
    if (result?.data?.link) setInvite(result.data);
    reload();
  };
  if (!accounts.data || !waiting.data) return <Waiting failed={accounts.failed || waiting.failed} onRetry={reload} />;
  const url = (a: { id: string }, action = '') => `/api/admin/team-managers/${a.id}${action}`;
  const remove = async (a: Account) => { if (await confirm(`Delete the account of ${a.email}? This cannot be undone. The team itself stays.`)) act(() => api.delete(url(a)), 'Account deleted.'); };
  const { managers, disabledManagers } = accounts.data;
  const { applications } = waiting.data;

  return (
    <div className='space-y-6'>
      {invite && <InviteLink invite={invite} />}
      <Block title='Applications'>
        {applications.length ? <ul className='grid gap-3 xl:grid-cols-2'>{applications.map(a => (
          <li key={a.id} className='rounded-xl bg-raised/50 p-4 wrap-anywhere'>
            <h3 className='text-lg font-bold text-fg'>{a.name}</h3>
            <p className='text-fg'>Wants to manage {a.teamName}</p>
            <p className='text-sm text-muted'><a href={`mailto:${a.email}`} className='underline'>{a.email}</a>, {formatDay(a.createdAt)}</p>
            {a.message && <p className='mt-3 whitespace-pre-line text-fg'>{a.message}</p>}
            <div className='mt-4 flex flex-wrap gap-2'>
              <button type='button' disabled={busy} onClick={() => act(() => api.post(`/api/admin/team-manager-applications/${a.id}/approve`))} className='button disabled:opacity-50'>Approve</button>
              <Button onClick={async () => { if (await confirm(`Decline and delete the application from ${a.name}?`)) act(() => api.post(`/api/admin/team-manager-applications/${a.id}/reject`), `Application from ${a.name} declined.`); }}>Decline</Button>
            </div>
          </li>
        ))}</ul> : <Nothing>No applications waiting. People apply from the Team Manager portal.</Nothing>}
      </Block>
      {adding && <NewAccount onDone={() => { setAdding(false); reload(); }} />}
      <Block title='Accounts' action={<Button onClick={() => setAdding(open => !open)}>{adding ? 'Cancel' : 'New account'}</Button>}>
        {managers.length ? <Rows>{managers.map(a => (
          <Row key={a.id} title={a.name || a.email} detail={<>{a.teamName}{a.name && <>, {a.email}</>}{!a.ready && <>. Has not set a password yet</>}</>}>
            <Button onClick={() => act(() => api.post(url(a, '/link')))}>New password link</Button>
            <Button onClick={async () => { if (await confirm(`Disable ${a.email}? They are signed out and cannot sign in until you re-enable them.`)) act(() => api.post(url(a, '/disable')), 'Account disabled.'); }}>Disable</Button>
            <Button danger onClick={() => remove(a)}>Delete</Button>
          </Row>
        ))}</Rows> : <Nothing>No team manager accounts yet.</Nothing>}
      </Block>
      {disabledManagers.length > 0 && <Block title='Disabled accounts'>
        <Rows>{disabledManagers.map(a => (
          <Row key={a.id} title={a.name || a.email} detail={a.teamName}>
            <Button onClick={() => act(() => api.post(url(a, '/enable')), 'Account re-enabled.')}>Re-enable</Button>
            <Button danger onClick={() => remove(a)}>Delete</Button>
          </Row>
        ))}</Rows>
      </Block>}
    </div>
  );
}
