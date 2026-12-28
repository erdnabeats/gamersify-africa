import { confirm } from '../components/confirm';
import { useState } from 'react';
import { Choices, Input, Select, TextArea } from '../components/ui';
import { Nothing, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { Block, Button, columns, FormBlock, Row, Rows, useAdmin, useForm } from './kit';

type Sponsor = { id: string; name: string; tier: string; logoUrl: string; website: string; description: string; active: boolean };
type Payout = { id: string; tournamentName: string; teamName: string; placement: string; amount: number; currency: string; status: string; reference: string; notes: string };
const statuses: [string, string][] = [['pending', 'To pay'], ['processing', 'Being paid'], ['paid', 'Paid'], ['failed', 'Failed'], ['cancelled', 'Cancelled']];
const money = (amount: number, currency: string) => `${currency} ${Number(amount || 0).toLocaleString()}`;
const same = (values: string[]) => values.map(x => [x, x] as [string, string]);

function PayoutForm({ payout: p, onDone }: { payout: Payout | null; onDone: () => void }) {
  const { teams, tournaments, run } = useAdmin();
  const { values, field } = useForm({ tournamentId: '', teamId: '', amount: p ? String(p.amount) : '', currency: p?.currency ?? 'NGN', placement: p?.placement ?? '', status: p?.status ?? 'pending', reference: p?.reference ?? '', notes: p?.notes ?? '' });
  const entered = tournaments.find(t => t.id === values.tournamentId)?.participants ?? [];
  const eligible = teams.filter(t => !entered.length || entered.includes(t.id));
  const save = async () => {
    const { tournamentId, teamId, ...rest } = values;
    const body = { ...rest, amount: Number(values.amount) };
    if (await run(() => (p ? api.put(`/api/admin/payouts/${p.id}`, body) : api.post('/api/admin/payouts', { ...body, tournamentId, teamId })), 'Payout saved.')) onDone();
  };
  return (
    <FormBlock title={p ? `${p.teamName}, ${p.tournamentName}` : 'New payout'} text='This keeps a record only. It does not move any money.' submit='Save payout' onSubmit={save}>
      <div className={columns}>
        {!p && <Select label='Tournament' required options={[['', 'Choose a tournament'], ...tournaments.map(t => [t.id, t.name] as [string, string])]} {...field('tournamentId')} />}
        {!p && <Select label='Team' required options={[['', 'Choose a team'], ...eligible.map(t => [t.id, t.name] as [string, string])]} {...field('teamId')} />}
        <Input label='Amount' type='number' min='0' step='any' required inputMode='decimal' {...field('amount')} />
        <Select label='Currency' options={same([...new Set(['NGN', 'USD', 'EUR', 'GBP', values.currency])])} {...field('currency')} />
        <Input label='Finish' maxLength={60} placeholder='Winner' {...field('placement')} />
        <Select label='Status' options={statuses} {...field('status')} />
        <Input label='Payment reference' maxLength={120} {...field('reference')} />
      </div>
      <TextArea label='Notes' rows={2} maxLength={1000} {...field('notes')} />
    </FormBlock>
  );
}

function Payouts() {
  const { isOwner, run } = useAdmin();
  const { data, failed, reload } = useLoad<{ payouts: Payout[] }>('/api/admin/payouts');
  const [editing, setEditing] = useState<Payout | 'new' | null>(null);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const owed = new Map<string, number>();
  data.payouts.filter(p => ['pending', 'processing', 'failed'].includes(p.status)).forEach(p => owed.set(p.currency, (owed.get(p.currency) || 0) + p.amount));
  const done = () => { setEditing(null); reload(); };
  return <>
    {editing && <PayoutForm key={editing === 'new' ? 'new' : editing.id} payout={editing === 'new' ? null : editing} onDone={done} />}
    <Block title='Prize payouts' text={owed.size ? `Still to pay: ${[...owed].map(([currency, amount]) => money(amount, currency)).join(', ')}` : undefined} action={<Button onClick={() => setEditing(editing ? null : 'new')}>{editing ? 'Cancel' : 'New payout'}</Button>}>
      {data.payouts.length ? <Rows>{data.payouts.map(p => (
        <Row key={p.id} title={`${p.teamName}, ${money(p.amount, p.currency)}`} detail={`${[p.tournamentName, p.placement].filter(Boolean).join(', ')}. ${statuses.find(([id]) => id === p.status)?.[1] ?? p.status}${p.reference ? `, reference ${p.reference}` : ''}.`}>
          {!['paid', 'cancelled'].includes(p.status) && <Button onClick={async () => { if (await confirm(`Mark ${money(p.amount, p.currency)} to ${p.teamName} as paid?`)) run(() => api.put(`/api/admin/payouts/${p.id}`, { status: 'paid' }), 'Marked as paid.').then(reload); }}>Mark as paid</Button>}
          <Button aria-label={`Edit payout to ${p.teamName}`} onClick={() => { setEditing(p); window.scrollTo({ top: 0 }); }}>Edit</Button>
          {isOwner && <Button danger aria-label={`Delete payout to ${p.teamName}`} onClick={async () => { if (await confirm('Delete this payout record?')) run(() => api.delete(`/api/admin/payouts/${p.id}`), 'Payout deleted.').then(reload); }}>Delete</Button>}
        </Row>
      ))}</Rows> : <Nothing>No payouts recorded yet.</Nothing>}
    </Block>
  </>;
}

function SponsorForm({ sponsor: s, onDone }: { sponsor: Sponsor | null; onDone: () => void }) {
  const { run } = useAdmin();
  const { values, field } = useForm({ name: s?.name ?? '', tier: s?.tier ?? 'Partner', website: s?.website ?? '', logoUrl: s?.logoUrl ?? '', description: s?.description ?? '', active: s?.active === false ? 'no' : 'yes' });
  const save = async () => {
    const body = { ...values, active: values.active === 'yes' };
    if (await run(() => (s ? api.put(`/api/admin/sponsors/${s.id}`, body) : api.post('/api/admin/sponsors', body)), 'Sponsor saved.')) onDone();
  };
  return (
    <FormBlock title={s ? `Edit ${s.name}` : 'New sponsor'} submit='Save sponsor' onSubmit={save}>
      <div className={columns}>
        <Input label='Name' required maxLength={100} {...field('name')} />
        <Select label='Level' options={same(['Title Sponsor', 'Gold', 'Silver', 'Partner'])} {...field('tier')} />
        <Input label='Website' type='url' placeholder='https://' {...field('website')} />
        <Input label='Logo link' type='url' placeholder='https://' {...field('logoUrl')} />
        <Select label='Status' options={[['yes', 'Active'], ['no', 'Not active']]} {...field('active')} />
      </div>
      <TextArea label='Notes' rows={2} maxLength={500} {...field('description')} />
    </FormBlock>
  );
}

function Sponsors() {
  const { run } = useAdmin();
  const { data, failed, reload } = useLoad<{ sponsors: Sponsor[] }>('/api/admin/sponsors');
  const [editing, setEditing] = useState<Sponsor | 'new' | null>(null);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const done = () => { setEditing(null); reload(); };
  return <>
    {editing && <SponsorForm key={editing === 'new' ? 'new' : editing.id} sponsor={editing === 'new' ? null : editing} onDone={done} />}
    <Block title='Sponsors' text='Kept as a record for now. The public site does not show sponsors yet.' action={<Button onClick={() => setEditing(editing ? null : 'new')}>{editing ? 'Cancel' : 'New sponsor'}</Button>}>
      {data.sponsors.length ? <Rows>{data.sponsors.map(s => (
        <Row key={s.id} title={s.name} detail={[s.tier, s.active === false ? 'not active' : '', s.website].filter(Boolean).join(', ')}>
          <Button aria-label={`Edit ${s.name}`} onClick={() => { setEditing(s); window.scrollTo({ top: 0 }); }}>Edit</Button>
          <Button danger aria-label={`Delete ${s.name}`} onClick={async () => { if (await confirm(`Delete ${s.name}?`)) run(() => api.delete(`/api/admin/sponsors/${s.id}`), `${s.name} deleted.`).then(reload); }}>Delete</Button>
        </Row>
      ))}</Rows> : <Nothing>No sponsors yet.</Nothing>}
    </Block>
  </>;
}

export function Commercial() {
  const [view, setView] = useState('payouts');
  return <div className='space-y-6'><Choices label='Show' value={view} onChange={setView} options={[['payouts', 'Prize payouts'], ['sponsors', 'Sponsors']]} />{view === 'payouts' ? <Payouts /> : <Sponsors />}</div>;
}
