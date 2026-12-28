import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Navigate } from './types';

type Hit = { id: string; name: string; detail: string };
type Results = { teams: Hit[]; players: Hit[]; tournaments: Hit[] };
const GROUPS = [['teams', 'Teams'], ['players', 'Players'], ['tournaments', 'Tournaments']] as const;

// A header button that opens the search box. Ctrl+K (or Cmd+K) opens it from anywhere.
export function SiteSearch({ onNavigate }: { onNavigate: Navigate }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Results | null>(null);
  const [failed, setFailed] = useState(false);
  const term = q.trim();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!dialog.current?.open) dialog.current?.showModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setResults(null);
    setFailed(false);
    if (term.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      api.get<Results>(`/api/public/search?q=${encodeURIComponent(term)}`)
        .then(r => { if (active) setResults(r.data); })
        .catch(() => { if (active) setFailed(true); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [term]);

  const open = (path: string) => { dialog.current?.close(); setQ(''); onNavigate(path); };
  const empty = results && GROUPS.every(([key]) => !results[key].length);
  return (
    <>
      <button type='button' aria-label='Search' title='Search (Ctrl+K)' onClick={() => dialog.current?.showModal()} className='grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line text-fg hover:bg-raised'><Search size={18} /></button>
      <dialog ref={dialog} aria-label='Search the site' onClick={e => { if (e.target === dialog.current) dialog.current?.close(); }} className='mx-auto mt-4 w-[calc(100%-2rem)] max-w-xl rounded-lg border border-line bg-panel p-0 text-fg backdrop:bg-black/60 sm:mt-24'>
        <div className='flex items-center gap-2 border-b border-line p-3'>
          <Search size={18} aria-hidden='true' className='shrink-0 text-muted' />
          <input autoFocus type='search' value={q} onChange={e => setQ(e.target.value)} placeholder='Team, player or tournament' aria-label='Search for a team, player or tournament' className='min-h-11 min-w-0 flex-1 bg-transparent px-1 text-base text-fg outline-none' />
          <button type='button' aria-label='Close search' onClick={() => dialog.current?.close()} className='grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-raised'><X size={18} /></button>
        </div>
        <div aria-live='polite' className='max-h-[60vh] overflow-y-auto p-3'>
          {term.length < 2 && <p className='p-2 text-muted'>Type at least two letters.</p>}
          {failed && <p className='p-2 text-fg'>Search is not working right now. Try again in a moment.</p>}
          {empty && <p className='p-2 text-muted'>Nothing matches “{term}”.</p>}
          {results && GROUPS.map(([key, label]) => results[key].length > 0 && <section key={key} className='mb-3'><h2 className='px-2 text-sm font-semibold text-muted'>{label}</h2>{results[key].map(hit => <button key={hit.id} type='button' onClick={() => open(`/${key}/${hit.id}`)} className='flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left hover:bg-raised'><span className='truncate font-semibold'>{hit.name}</span><span className='shrink-0 text-sm text-muted'>{hit.detail}</span></button>)}</section>)}
        </div>
      </dialog>
    </>
  );
}
