import { confirm } from '../components/confirm';
import { useState, type FormEvent } from 'react';
import { Choices, Input, Select } from '../components/ui';
import { Nothing, plainButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatDay } from '../lib/format';
import { Block, Button, columns, FormBlock, includes, Row, Rows, useAdmin, useForm } from './kit';

type Subject = { id: string; name?: string; inGameName?: string; uid?: string; banned?: boolean; tier?: string; teamId?: string; teamName?: string; verificationStatus: string };
type Sanction = { id: string; subjectName: string; teamName: string; uid: string; type: string; status: string; reason: string; issuedAt: string; expiresAt: string | null };
type Evidence = { id: string; teamAName?: string; teamBName?: string; status: string; roundName: string; evidenceUrl: string };
type Data = { teams: Subject[]; players: Subject[]; sanctions: Sanction[]; evidenceRequiredMatches: Evidence[] };

const checks: [string, string][] = [['unverified', 'Not checked'], ['pending', 'Being checked'], ['verified', 'Verified'], ['rejected', 'Failed the check'], ['suspended', 'Suspended']];
const sanctionTypes: [string, string][] = [['warning', 'Warning'], ['yellow_card', 'Yellow card'], ['suspension', 'Suspension'], ['disqualification', 'Disqualification'], ['ban', 'Ban']];
const nameOf = (s: Subject) => s.name || s.inGameName || '';
const PAGE = 50;

function Checks({ kind, items, onSaved }: { kind: 'team' | 'player'; items: Subject[]; onSaved: () => void }) {
  const { run, busy } = useAdmin();
  const [search, setSearch] = useState('');
  const [only, setOnly] = useState('');
  const shown = items.filter(s => (!only || s.verificationStatus === only) && includes(`${nameOf(s)} ${s.teamName || ''} ${s.uid || ''}`, search));
  const save = (s: Subject, status: string) => run(() => api.put(`/api/admin/integrity/${kind}/${s.id}`, { verificationStatus: status }), `${nameOf(s)}: ${checks.find(([id]) => id === status)?.[1].toLowerCase()}.`).then(onSaved);
  return (
    <Block title={kind === 'team' ? 'Team checks' : 'Player checks'}>
      <div className={`${columns} mb-4 max-w-2xl items-end`}>
        <Input label={kind === 'team' ? 'Search' : 'Search by name, team or UID'} type='search' value={search} onChange={setSearch} />
        <Select label='Show' value={only} onChange={setOnly} options={[['', 'All'], ...checks]} />
      </div>
      {shown.length ? <Rows>{shown.slice(0, PAGE).map(s => (
        <Row key={s.id} title={nameOf(s)} detail={kind === 'team' ? s.tier || 'No tier' : `${s.teamName || 'Free agent'}, ${s.uid ? `UID ${s.uid}` : 'no UID yet'}`}>
          {s.banned && <b className='text-accent'>Banned</b>}
          <Select hideLabel className='w-44' label={`Check for ${nameOf(s)}`} value={s.verificationStatus} disabled={busy} onChange={value => save(s, value)} options={checks.map(([id, label]) => [id, label])} />
        </Row>
      ))}</Rows> : <Nothing>Nothing to show.</Nothing>}
      {shown.length > PAGE && <p className='mt-4 text-muted'>Showing the first {PAGE} of {shown.length}. Search to find the others.</p>}
    </Block>
  );
}

function SanctionForm({ data, onDone }: { data: Data; onDone: () => void }) {
  const { run } = useAdmin();
  const { values, field, setValues } = useForm({ subjectType: 'team', subjectId: '', type: 'warning', reason: '', expiresAt: '' });
  const subjects = values.subjectType === 'team' ? data.teams : data.players;
  const save = async () => {
    const subject = subjects.find(s => s.id === values.subjectId);
    if (!subject) return;
    const isTeam = values.subjectType === 'team';
    const body = { ...values, subjectName: nameOf(subject), teamId: isTeam ? subject.id : subject.teamId || '', teamName: isTeam ? nameOf(subject) : subject.teamName || '' };
    if (await run(() => api.post('/api/admin/integrity/sanctions', body), 'Sanction issued.')) onDone();
  };
  return (
    <FormBlock title='New sanction' text='A banned player cannot be added to another team with the same UID. To stop a team from entering tournaments, also change its status in Teams.' submit='Issue sanction' onSubmit={save}>
      <div className={columns}>
        <Select label='For a' options={[['team', 'Team'], ['player', 'Player']]} value={values.subjectType} onChange={subjectType => setValues(v => ({ ...v, subjectType, subjectId: '' }))} />
        <Select label={values.subjectType === 'team' ? 'Team' : 'Player'} required options={[['', 'Choose'], ...subjects.map(s => [s.id, values.subjectType === 'player' && s.teamName ? `${nameOf(s)} (${s.teamName})` : nameOf(s)] as [string, string])]} {...field('subjectId')} />
        <Select label='Sanction' options={sanctionTypes} {...field('type')} />
        <Input label='Ends on' type='date' hint='Leave empty if it has no end date' {...field('expiresAt')} />
      </div>
      <Input label='Reason' required maxLength={500} {...field('reason')} />
    </FormBlock>
  );
}

function Sanctions({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const { run } = useAdmin();
  const [adding, setAdding] = useState(false);
  const state = (s: Sanction) => (s.status !== 'active' ? 'Lifted' : s.expiresAt && Date.parse(s.expiresAt) < Date.now() ? `Ended ${formatDay(s.expiresAt)}` : s.expiresAt ? `Until ${formatDay(s.expiresAt)}` : 'In force');
  const lift = async (s: Sanction) => { if (await confirm(`Lift this sanction on ${s.subjectName}?`)) run(() => api.put(`/api/admin/integrity/sanctions/${s.id}`, { status: 'lifted' }), 'Sanction lifted.').then(onSaved); };
  return <>
    {adding && <SanctionForm data={data} onDone={() => { setAdding(false); onSaved(); }} />}
    <Block title='Sanctions' action={<Button onClick={() => setAdding(v => !v)}>{adding ? 'Cancel' : 'New sanction'}</Button>}>
      {data.sanctions.length ? <Rows>{data.sanctions.map(s => (
        <Row key={s.id} title={`${s.subjectName}, ${sanctionTypes.find(([id]) => id === s.type)?.[1].toLowerCase() ?? s.type}`} detail={<>{s.uid && <>UID {s.uid}<br /></>}{s.reason}<br />{state(s)}. Issued {formatDay(s.issuedAt)}.</>}>
          {s.status === 'active' && <Button aria-label={`Lift sanction on ${s.subjectName}`} onClick={() => lift(s)}>Lift</Button>}
        </Row>
      ))}</Rows> : <Nothing>No sanctions.</Nothing>}
    </Block>
  </>;
}

function EvidenceRow({ match: m, onSaved }: { match: Evidence; onSaved: () => void }) {
  const { run } = useAdmin();
  const [url, setUrl] = useState(m.evidenceUrl);
  const save = (e: FormEvent) => { e.preventDefault(); run(() => api.post(`/api/admin/integrity/matches/${m.id}/evidence`, { evidenceUrl: url }), 'Evidence saved.').then(onSaved); };
  return (
    <li className='bg-raised/50 p-4'>
      <b className='text-fg wrap-anywhere'>{m.teamAName || 'TBD'} against {m.teamBName || 'TBD'}</b><p className='text-sm text-muted'>{m.roundName}, {m.status === 'disputed' ? 'disputed' : 'awaiting result'}</p>
      <form onSubmit={save} className='mt-3 flex flex-wrap items-end gap-3'>
        <div className='min-w-0 flex-1 basis-60'><Input label='Link to a recording or screenshot' type='url' required placeholder='https://' value={url} onChange={setUrl} /></div>
        <button className={plainButton}>Save link</button>
        {/^https?:/i.test(m.evidenceUrl) && <a href={m.evidenceUrl} target='_blank' rel='noopener noreferrer' className='text-link'>Open</a>}
      </form>
    </li>
  );
}

export function Integrity() {
  const { data, failed, reload } = useLoad<Data>('/api/admin/integrity');
  const [view, setView] = useState('teams');
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  return (
    <div className='space-y-6'>
      <Choices label='Show' value={view} onChange={setView} options={[['teams', 'Teams'], ['players', 'Players'], ['sanctions', 'Sanctions'], ['evidence', 'Match evidence']]} />
      {view === 'teams' && <Checks key='team' kind='team' items={data.teams} onSaved={reload} />}
      {view === 'players' && <Checks key='player' kind='player' items={data.players} onSaved={reload} />}
      {view === 'sanctions' && <Sanctions data={data} onSaved={reload} />}
      {view === 'evidence' && <Block title='Match evidence' text='Matches that are disputed or waiting for a result.'>
        {data.evidenceRequiredMatches.length ? <ul className='space-y-2'>{data.evidenceRequiredMatches.map(m => <EvidenceRow key={m.id} match={m} onSaved={reload} />)}</ul> : <Nothing>No matches need evidence.</Nothing>}
      </Block>}
    </div>
  );
}
