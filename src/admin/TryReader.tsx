import { useState } from 'react';
import type { Seen } from '../../backend/features/reading-schema';
import { CameraIcon } from '../components/icons';
import { shrink } from '../features/room-parts';
import { panel } from '../features/ui';
import { api } from '../lib/api';

// Shows what the reader makes of an end screen, so staff can check it without a match.
export function TryReader() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [seen, setSeen] = useState<Seen[]>([]);
  const read = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setFailed('');
    setSeen([]);
    try {
      for (const file of files) {
        const { data } = await api.post<Seen>('/api/admin/read-screenshot', await shrink(file));
        setSeen(all => [...all, data]);
      }
    } catch (e) {
      setFailed((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <section className={`${panel} p-5`} aria-labelledby='try-reader'>
      <h2 id='try-reader' className='font-display text-lg font-bold text-fg'>Try the screenshot reader</h2>
      <p className='mb-4 mt-1 text-muted'>Choose the end screen of one or more maps to see which player numbers are read. Nothing is saved.</p>
      <label className={`button-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${busy ? 'opacity-60' : ''}`}>
        <CameraIcon size={18} /><span>{busy ? 'Reading…' : 'Choose screenshots'}</span>
        <input type='file' multiple disabled={busy} accept='image/jpeg,image/png,image/webp' className='sr-only' onChange={e => { read([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </label>
      {failed && <p role='alert' className='mt-3 font-semibold text-accent'>{failed}</p>}
      {seen.map((s, i) => (
        <div key={i} className='relative mt-6 overflow-x-auto'>
          {s.isResult ? (
            <table className='w-full min-w-xl text-end tabular-nums'>
              <caption className='mb-2 text-start font-bold text-fg'>{s.mode} {s.map}, {s.leftScore ?? '?'} to {s.rightScore ?? '?'}</caption>
              <thead><tr className='text-muted'><th scope='col' className='py-2 text-start'>Player</th>{['Side', 'Score', 'Kills', 'Deaths', 'Assists', 'Time', 'MVP'].map(h => <th key={h} scope='col' className='px-2'>{h}</th>)}</tr></thead>
              <tbody>{s.players.map((p, n) => (
                <tr key={n} className='border-t border-line text-fg'><th scope='row' className='py-2 text-start font-semibold'>{p.name}</th>{[p.side, p.score, p.kills, p.deaths, p.assists, p.time, p.mvp === 'none' ? '' : p.mvp].map((v, c) => <td key={c} className='px-2'>{v ?? '–'}</td>)}</tr>
              ))}</tbody>
            </table>
          ) : <p className='text-fg'>No table of player numbers was found in screenshot {i + 1}.</p>}
        </div>
      ))}
    </section>
  );
}
