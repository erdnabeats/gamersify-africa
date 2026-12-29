import { useState } from 'react';
import { roomPath, Select, TextArea } from '../components/ui';
import { kindName, Screenshots } from '../features/room-parts';
import { formatDay, Nothing, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { adminPath } from '../lib/navigation';
import { Link } from '../lib/router';
import { Block, Button, useAdmin, useForm } from './kit';

type Dispute = {
  id: string; status: string; reason: string; resolution: string | null; resolvedBy: string | null; raisedBy: string; evidenceUrl: string | null; createdAt: string; matchId: string; game: number; kind: string; screenshots: string[];
  tournamentId: string; tournamentName: string; roundName: string; teamName: string; teamAName: string; teamBName: string; scoreA?: number; scoreB?: number;
};
const statuses: [string, string][] = [['open', 'Open'], ['escalated', 'Passed to an owner'], ['resolved', 'Settled'], ['rejected', 'Turned down']];
const isOpen = (d: Dispute) => ['open', 'escalated'].includes(d.status);

function DisputeCard({ dispute: d, onSaved }: { dispute: Dispute; onSaved: () => void }) {
  const { run, fail, sections } = useAdmin();
  const { values, field } = useForm({ status: d.status, resolution: d.resolution ?? '' });
  const save = async () => {
    if (values.status !== 'open' && !values.resolution.trim()) return fail('Write a short note about the decision first.');
    if (await run(() => api.put(`/api/admin/disputes/${d.id}`, values), 'Decision saved.')) onSaved();
  };
  return (
    <Block title={`${d.teamAName} against ${d.teamBName}`} text={`${d.tournamentName}, ${d.roundName}. Score now ${d.scoreA ?? 0} to ${d.scoreB ?? 0}.`}>
      <p className='mb-2 font-bold text-fg'>{kindName(d.kind)}, {d.game ? `map ${d.game}` : 'the whole match'}</p>
      <p className='text-fg wrap-anywhere whitespace-pre-line'>{d.reason}</p>
      <Screenshots urls={d.screenshots} />
      <p className='mt-1 text-sm text-muted wrap-anywhere'>Raised by {d.teamName}{d.raisedBy && ` (${d.raisedBy})`}, {formatDay(d.createdAt)}</p>
      <div className='flex flex-wrap gap-x-5'>
        {d.evidenceUrl && /^https?:/i.test(d.evidenceUrl) && <a href={d.evidenceUrl} target='_blank' rel='noopener noreferrer' className='text-link'>See the evidence</a>}
        <Link to={roomPath(d.matchId)} className='text-link'>See the match room and chat</Link>
        {sections.includes('matches') && <Link to={adminPath('matches', d.tournamentId)} className='text-link'>Change the match result</Link>}
      </div>
      <div className='mt-4 grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]'>
        <Select label='Decision' options={statuses} {...field('status')} />
        <TextArea label='Note about the decision' rows={2} maxLength={2000} {...field('resolution')} />
      </div>
      <div className='mt-4'><Button onClick={save}>Save decision</Button></div>
    </Block>
  );
}

export function Disputes() {
  const { refresh } = useAdmin();
  const { data, failed, reload } = useLoad<{ disputes: Dispute[] }>('/api/admin/disputes');
  const [closed, setClosed] = useState(false);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const saved = () => { reload(); refresh(); };
  const open = data.disputes.filter(isOpen), done = data.disputes.filter(d => !isOpen(d));
  return (
    <div className='space-y-6'>
      {open.map(d => <DisputeCard key={d.id} dispute={d} onSaved={saved} />)}
      {!open.length && <Nothing>No open disputes.</Nothing>}
      {done.length > 0 && <Button onClick={() => setClosed(show => !show)}>{closed ? 'Hide settled disputes' : `Show settled disputes (${done.length})`}</Button>}
      {closed && done.map(d => <DisputeCard key={d.id} dispute={d} onSaved={saved} />)}
    </div>
  );
}
