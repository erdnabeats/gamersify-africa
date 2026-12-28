import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { splitColors } from '../lib/team-colors';
import { FanForm, useFan } from './fan';
import { dayKey, field, formatDay, formatTime, Heading, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Kind = 'player' | 'team' | 'scrim';
type Post = { id: string; kind: Kind; title: string; role: string; country: string; details: string; playAt: string | null; createdAt: string; by: string; mine: boolean; contact: string | null };

const KINDS: Record<Kind, { tab: string; option: string; title: string; empty: string }> = {
  player: { tab: 'Players looking for a team', option: 'I am looking for a team', title: 'Your in-game name', empty: 'No players are looking for a team right now.' },
  team: { tab: 'Teams looking for players', option: 'My team needs a player', title: 'Team name', empty: 'No teams are looking for players right now.' },
  scrim: { tab: 'Practice matches', option: 'My team wants a practice match', title: 'Team name', empty: 'Nobody is looking for a practice match right now.' },
};
const ROLES = ['Slayer', 'Objective', 'Support', 'Anchor', 'Flex', 'Coach', 'Substitute'];
const label = 'block text-sm font-semibold text-fg';

function PostForm({ start, onSaved, onCancel }: { start: Kind; onSaved: (kind: Kind) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<Kind>(start);
  const [message, setMessage] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      await api.post('/api/fan/board', { ...values, playAt: values.playAt && new Date(values.playAt).toISOString() });
      onSaved(kind);
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  return (
    <form onSubmit={submit} className={`${panel} mb-6 grid max-w-2xl gap-4 p-5 sm:grid-cols-2 sm:p-6`}>
      <label className={`${label} sm:col-span-2`}>What are you looking for?<select name='kind' value={kind} onChange={e => setKind(e.target.value as Kind)} className={`${field} mt-1`}>{(Object.keys(KINDS) as Kind[]).map(k => <option key={k} value={k}>{KINDS[k].option}</option>)}</select></label>
      <label className={label}>{KINDS[kind].title}<input name='title' required maxLength={60} className={`${field} mt-1`} /></label>
      <label className={label}>Your Discord username<input name='contact' required maxLength={40} className={`${field} mt-1`} /></label>
      {kind === 'scrim'
        ? <label className={label}>Date and time<input name='playAt' type='datetime-local' required min={`${dayKey(new Date())}T00:00`} className={`${field} mt-1`} /></label>
        : <label className={label}>Role (optional)<select name='role' className={`${field} mt-1`}><option value=''>Any role</option>{ROLES.map(r => <option key={r}>{r}</option>)}</select></label>}
      <label className={label}>Country (optional)<input name='country' maxLength={40} autoComplete='country-name' className={`${field} mt-1`} /></label>
      <label className={`${label} sm:col-span-2`}>More details (optional)<textarea name='details' rows={3} maxLength={400} placeholder={kind === 'scrim' ? 'Best of 5, all modes' : 'Rank, experience and when you play'} className={`${field} mt-1 py-2`} /></label>
      <div className='sm:col-span-2'><p className='mb-3 text-sm text-muted'>Anyone signed in to Gamersify can see your Discord username. {kind === 'scrim' ? 'The post comes down once the match time passes.' : 'The post comes down after 30 days.'}</p>
        <div className='flex flex-wrap gap-3'><button className={primaryButton}>Post it</button><button type='button' onClick={onCancel} className={plainButton}>Cancel</button></div>
        {message && <p role='alert' className='mt-3 text-fg'>{message}</p>}</div>
    </form>
  );
}

export function BoardPage({ isAdmin }: { isAdmin: boolean }) {
  const { fan, setFan } = useFan();
  const { data, failed, reload } = useLoad<{ posts: Post[] }>('/api/public/board');
  const [kind, setKind] = useState<Kind>('player');
  const [open, setOpen] = useState<'post' | 'contact' | null>(null);
  const [message, setMessage] = useState('');
  const remove = (url: string) => { setMessage(''); return api.delete(url).catch((e: Error) => setMessage(e.message)).then(reload); };
  const posts = data?.posts.filter(p => p.kind === kind) ?? [];
  return (
    <div>
      <Heading title='Find a team'>Look for a team, recruit a player, or set up a practice match against another team.</Heading>
      {open && !fan ? <div className='mb-6 max-w-lg'><FanForm title={open === 'post' ? 'Sign in to post' : 'Sign in to get in touch'} onDone={next => { setFan(next); reload(); if (open === 'contact') setOpen(null); }}>A free account keeps spam off the board.</FanForm></div>
        : open === 'post' ? <PostForm start={kind} onCancel={() => setOpen(null)} onSaved={next => { setKind(next); setOpen(null); reload(); }} />
          : <button type='button' onClick={() => setOpen('post')} className={`${primaryButton} mb-6`}>Post on the board</button>}
      <div role='group' aria-label='Show' className='mb-6 flex flex-wrap gap-2'>{(Object.keys(KINDS) as Kind[]).map(k => <button key={k} type='button' aria-pressed={kind === k} onClick={() => setKind(k)} className='choice'>{KINDS[k].tab}</button>)}</div>
      {message && <p role='alert' className={`${panel} mb-4 p-4 text-fg`}>{message}</p>}
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !posts.length ? <Nothing>{KINDS[kind].empty} Post on the board to be the first.</Nothing> : (
        <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{posts.map(p => <li key={p.id} className={`${panel} flex flex-col overflow-hidden wrap-anywhere`}>
          <div style={{ background: splitColors(p.title) }} className='p-5 text-white'><h2 className='font-display text-xl font-extrabold'>{p.title}</h2><p className='mt-1 font-semibold'>{[p.role, p.country].filter(Boolean).join(', ') || (kind === 'scrim' ? 'Practice match' : 'Any role')}</p></div>
          <div className='flex flex-1 flex-col gap-3 p-5'>
            {p.playAt && <p className='font-semibold text-fg'>{formatDay(p.playAt)}, {formatTime(p.playAt)}</p>}
            {p.details && <p className='whitespace-pre-line text-fg'>{p.details}</p>}
            <p className='text-sm text-muted'>Posted by {p.by}, {formatDay(p.createdAt)}</p>
            <div className='mt-auto flex flex-wrap items-center gap-3'>
              {p.contact ? <p className='text-fg'>Discord: <b>{p.contact}</b></p> : <button type='button' onClick={() => { setOpen('contact'); }} className={plainButton}>Get in touch</button>}
              {p.mine ? <button type='button' onClick={() => remove(`/api/fan/board/${p.id}`)} className={plainButton}>Remove my post</button> : isAdmin && <button type='button' onClick={() => remove(`/api/admin/board/${p.id}`)} className={plainButton}>Remove (admin)</button>}
            </div>
          </div>
        </li>)}</ul>
      )}
    </div>
  );
}
