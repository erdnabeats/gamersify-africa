import { useState } from 'react';
import { DISPUTE_KINDS, MAX_SCREENSHOTS } from '../../backend/features/match-room-rules';
import { CameraIcon, CloseIcon } from '../components/icons';
import { api } from '../lib/api';

export const kindName = (kind: string) => DISPUTE_KINDS.find(([id]) => id === kind)?.[1] ?? 'Something else';

// Opens the full picture in a new tab.
export function Screenshots({ urls }: { urls: string[] }) {
  if (!urls?.length) return null;
  return <ul className='mt-3 flex flex-wrap gap-2'>{urls.map((url, i) => (
    <li key={url}><a href={url} target='_blank' rel='noopener noreferrer' className='block'><img src={url} alt={`Screenshot ${i + 1}`} loading='lazy' className='h-24 w-36 border border-line bg-ink object-cover' /></a></li>
  ))}</ul>;
}

// Wide enough to keep the small numbers of an end screen readable.
const LONGEST = 2400;

// Phone screenshots can be several megabytes, so they are made smaller before they are sent.
export async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { base64: canvas.toDataURL('image/jpeg', 0.9), contentType: 'image/jpeg' };
  } catch {
    throw new Error('This picture could not be opened. Choose a JPG, PNG or WebP picture.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type Shot = { path: string; url: string };

export function ScreenshotPicker({ matchId, shots, onChange, onBusy, max = MAX_SCREENSHOTS, label = 'Attach screenshots' }: { max?: number; label?: string; matchId: string; shots: Shot[]; onChange: (shots: Shot[]) => void; onBusy: (busy: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const add = async (files: File[]) => {
    if (!files.length) return;
    setFailed('');
    setBusy(true);
    onBusy(true);
    let next = shots;
    try {
      if (shots.length + files.length > max) throw new Error(`Attach up to ${max} screenshots.`);
      for (const file of files) {
        next = [...next, (await api.post<Shot>(`/api/manager/matches/${matchId}/screenshots`, await shrink(file))).data];
        onChange(next);
      }
    } catch (e) {
      setFailed((e as Error).message);
    }
    setBusy(false);
    onBusy(false);
  };
  return (
    <div>
      {shots.length > 0 && <ul className='mb-3 flex flex-wrap gap-3'>{shots.map((shot, i) => (
        <li key={shot.path} className='relative'>
          <img src={shot.url} alt={`Screenshot ${i + 1}`} className='h-24 w-36 border border-line bg-ink object-cover' />
          <button type='button' aria-label={`Remove screenshot ${i + 1}`} disabled={busy} onClick={() => onChange(shots.filter(s => s !== shot))} className='absolute end-0 top-0 grid h-11 w-11 place-items-center bg-ink/80 text-fg'><CloseIcon size={16} /></button>
        </li>
      ))}</ul>}
      {shots.length < max && (
        <label className={`button-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${busy ? 'opacity-60' : ''}`}>
          <CameraIcon size={18} /><span>{busy ? 'Uploading…' : label}</span>
          <input type='file' multiple disabled={busy} accept='image/jpeg,image/png,image/webp' className='sr-only' onChange={e => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </label>
      )}
      {failed && <p role='alert' className='mt-2 text-sm font-semibold text-accent'>{failed}</p>}
    </div>
  );
}
