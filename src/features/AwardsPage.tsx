import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { splitColors } from '../lib/team-colors';
import { FanForm, useFan } from './fan';
import { field, Heading, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Nominee = { id: string; name: string; detail: string; votes: number | null };
type Award = { id: string; title: string; description: string; status: string; myVote: string | null; nominees: Nominee[] };

function NewAward({ onSaved }: { onSaved: () => void }) {
  const [message, setMessage] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api.post('/api/admin/awards', Object.fromEntries(new FormData(form)));
      form.reset();
      setMessage('Award added. Voting is open.');
      onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const label = 'block text-sm font-semibold text-fg';
  return (
    <details className={`${panel} mb-6 p-5`}><summary className='min-h-8 font-semibold text-fg'>Add an award (admin only)</summary>
      <form onSubmit={submit} className='mt-4 space-y-4'>
        <label className={label}>Award title<input name='title' required maxLength={100} placeholder='Player of the year' className={`${field} mt-1`} /></label>
        <label className={label}>Description (optional)<input name='description' maxLength={300} className={`${field} mt-1`} /></label>
        <label className={label}>Nominees, one on each line. Add a team after a comma.<textarea name='nominees' required rows={5} placeholder={'Player name, Team name'} className={`${field} mt-1 py-2`} /></label>
        <button className={primaryButton}>Add award</button>{message && <p role='status' className='text-fg'>{message}</p>}
      </form>
    </details>
  );
}

export function AwardsPage({ isAdmin }: { isAdmin: boolean }) {
  const { fan, setFan } = useFan();
  const { data, failed, reload } = useLoad<{ awards: Award[] }>('/api/public/awards');
  const [waiting, setWaiting] = useState<{ awardId: string; nomineeId: string } | null>(null);
  const [deleting, setDeleting] = useState('');
  const [message, setMessage] = useState('');
  const run = (action: Promise<unknown>) => { setMessage(''); return action.catch((e: Error) => setMessage(e.message)).then(reload); };
  const save = (v: { awardId: string; nomineeId: string }) => run(api.put(`/api/fan/awards/${v.awardId}/vote`, { nomineeId: v.nomineeId }));
  if (!data) return <><Heading title='Awards' /><Waiting failed={failed} onRetry={reload} /></>;

  return (
    <div>
      <Heading title='Awards'>Vote for the best in African Call of Duty: Mobile. One vote for each award, and you can change it until voting closes.</Heading>
      {isAdmin && <NewAward onSaved={reload} />}
      {message && <p role='alert' className={`${panel} mb-4 p-4 text-fg`}>{message}</p>}
      {waiting && fan === null && <div className='mb-6 max-w-lg'><FanForm title='Save your vote' onDone={next => { setFan(next); save(waiting); setWaiting(null); }}>A free account keeps voting fair.</FanForm></div>}
      {!data.awards.length && <Nothing>No awards are open yet. Check back soon.</Nothing>}
      <div className='space-y-6'>{data.awards.map(a => {
        const closed = a.status === 'closed';
        const total = a.nominees.reduce((sum, n) => sum + (n.votes ?? 0), 0);
        const best = Math.max(...a.nominees.map(n => n.votes ?? 0));
        const nominees = closed ? [...a.nominees].sort((x, y) => (y.votes ?? 0) - (x.votes ?? 0)) : a.nominees;
        const picked = waiting?.awardId === a.id ? waiting.nomineeId : a.myVote;
        return <section key={a.id} className={`${panel} p-5 sm:p-6`}>
          <div className='flex flex-wrap items-baseline justify-between gap-x-4'><h2 className='font-display text-xl font-extrabold text-fg wrap-anywhere sm:text-3xl'>{a.title}</h2><span className='text-sm font-semibold text-muted'>{closed ? `Voting closed, ${total} ${total === 1 ? 'vote' : 'votes'}` : 'Voting open'}</span></div>
          {a.description && <p className='mt-1 text-muted'>{a.description}</p>}
          <div className='mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>{nominees.map(n => {
            const winner = closed && best > 0 && n.votes === best;
            const text = <><strong className='block font-display text-lg leading-tight wrap-anywhere sm:text-xl'>{n.name}</strong>{n.detail && <span className='mt-1 block text-sm font-semibold'>{n.detail}</span>}</>;
            return closed
              ? <div key={n.id} style={winner ? { background: splitColors(n.name) } : undefined} className={`flex flex-col justify-end rounded-2xl p-5 ${winner ? 'min-h-44 text-white sm:col-span-2 lg:col-span-3' : 'min-h-28 bg-raised text-fg'}`}>{text}<span className='mt-1 block text-sm'>{winner ? 'Winner, ' : ''}{total ? Math.round(((n.votes ?? 0) / total) * 100) : 0}%</span></div>
              : <button key={n.id} type='button' aria-pressed={picked === n.id} onClick={() => { const v = { awardId: a.id, nomineeId: n.id }; if (fan) save(v); else setWaiting(v); }} style={{ background: splitColors(n.name) }} className={`flex min-h-36 flex-col justify-end rounded-2xl p-5 text-start text-white ${picked === n.id ? 'outline-4 -outline-offset-4 outline-white' : ''}`}>{text}{a.myVote === n.id && <span className='mt-3 self-start rounded-full bg-white px-3 py-1 text-sm font-bold text-[#b51d27]'>Your vote</span>}</button>;
          })}</div>
          {isAdmin && <div className='mt-5 flex flex-wrap gap-3'>
            <button type='button' onClick={() => run(api.put(`/api/admin/awards/${a.id}`, { status: closed ? 'open' : 'closed' }))} className={plainButton}>{closed ? 'Reopen voting' : 'Close voting and show the winner'}</button>
            {deleting === a.id ? <button type='button' onClick={() => run(api.delete(`/api/admin/awards/${a.id}`))} className={primaryButton}>Delete award and its votes</button> : <button type='button' onClick={() => setDeleting(a.id)} className={plainButton}>Delete</button>}
          </div>}
        </section>;
      })}</div>
    </div>
  );
}
