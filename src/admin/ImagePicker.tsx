import { useState } from 'react';
import { CameraIcon } from '../components/icons';
import { SafeImage } from '../components/ui';
import { plainButton } from '../features/ui';

const PREVIEW = 256, SAVED = 800, MOVE = 128;
const MAX_FILE = 20 * 1024 * 1024, MAX_SAVED = 2 * 1024 * 1024;
export type Picture = { base64: string; contentType: string };

const encode = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.9));
const read = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('This image could not be read.'));
  reader.readAsDataURL(blob);
});

// Pick a picture and crop it to a square. It is made smaller here, so photos straight from a phone are fine.
export function ImagePicker({ label, preview, round = false, onChange }: { label: string; preview: string; round?: boolean; onChange: (picture: Picture) => void }) {
  const [source, setSource] = useState('');
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const [message, setMessage] = useState('');

  const open = async (file?: File) => {
    if (!file) return;
    setMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setMessage('Choose a JPG, PNG or WebP picture.');
    if (file.size > MAX_FILE) return setMessage('This picture is over 20 MB. Choose a smaller one.');
    setView({ zoom: 1, x: 0, y: 0 });
    setSource(await read(file));
  };
  const apply = async () => {
    const image = new Image();
    image.src = source;
    try { await image.decode(); } catch { setSource(''); return setMessage('This picture could not be opened.'); }
    const canvas = Object.assign(document.createElement('canvas'), { width: SAVED, height: SAVED });
    const scale = Math.max(SAVED / image.width, SAVED / image.height) * view.zoom;
    const px = SAVED / PREVIEW;
    canvas.getContext('2d')!.drawImage(image, (SAVED - image.width * scale) / 2 + view.x * px, (SAVED - image.height * scale) / 2 + view.y * px, image.width * scale, image.height * scale);
    // Browsers that cannot write WebP give back a PNG, which can be too big for a photo.
    let blob = await encode(canvas, 'image/webp');
    if (blob && blob.size > MAX_SAVED) blob = await encode(canvas, 'image/jpeg');
    if (!blob) return setMessage('This picture could not be saved.');
    onChange({ base64: await read(blob), contentType: blob.type });
    setSource('');
  };

  const shape = round ? 'rounded-full' : 'rounded-xl';
  const fit = Math.max(PREVIEW / size.width, PREVIEW / size.height);
  const slider = (name: string, key: keyof typeof view, min: number, max: number, step: number) => (
    <label className='block text-sm text-muted'>{name}<input type='range' min={min} max={max} step={step} value={view[key]} onChange={e => setView(v => ({ ...v, [key]: Number(e.target.value) }))} className='block h-11 w-full accent-brand' /></label>
  );
  return (
    <div>
      <label className={`flex w-fit cursor-pointer items-center gap-3 ${shape} has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`}>
        <span className={`grid h-16 w-16 shrink-0 place-items-center overflow-hidden bg-raised ${shape}`}><SafeImage src={preview} alt='' className='h-full w-full object-cover' fallback={<CameraIcon size={24} className='text-muted' />} /></span>
        <span className='text-sm font-semibold text-fg underline underline-offset-4'>{preview ? 'Change' : 'Add'} {label}</span>
        <input type='file' accept='image/jpeg,image/png,image/webp' className='sr-only' onChange={e => { open(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {message && <p role='alert' className='mt-2 text-sm text-accent'>{message}</p>}
      {source && (
        <div className='mt-3 max-w-xs rounded-xl bg-ink p-4'>
          <div className={`relative mx-auto overflow-hidden bg-raised ${shape}`} style={{ width: PREVIEW, height: PREVIEW, maxWidth: '100%' }}>
            <img src={source} alt='' onLoad={e => setSize({ width: e.currentTarget.naturalWidth || 1, height: e.currentTarget.naturalHeight || 1 })} className='absolute left-1/2 top-1/2' style={{ maxWidth: 'none', width: size.width * fit, height: size.height * fit, transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }} />
          </div>
          <div className='mt-3'>{slider('Zoom', 'zoom', 1, 3, 0.05)}{slider('Left and right', 'x', -MOVE, MOVE, 1)}{slider('Up and down', 'y', -MOVE, MOVE, 1)}</div>
          <div className='mt-2 flex flex-wrap gap-2'><button type='button' onClick={apply} className={plainButton}>Use picture</button><button type='button' onClick={() => setSource('')} className={plainButton}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}
