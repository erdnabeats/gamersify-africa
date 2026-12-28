import { useEffect, useState } from 'react';
import { field, formatDay, formatTime, Heading, isFinished, isLive, Logo, panel, primaryButton, statusLabel, useLoad, Waiting } from './ui';
import { siteUrl, withBase } from '../lib/site';
import type { PublicMatch } from './types';

// The small page that other sites show inside a frame.
export function EmbedMatches() {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const { data, failed, reload } = useLoad<{ matches: PublicMatch[] }>('/api/public/matches', 30000);
  const light = params.get('theme') === 'light';
  useEffect(() => {
    document.documentElement.classList.toggle('light', light);
    document.documentElement.style.colorScheme = light ? 'light' : 'dark';
  }, [light]);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const id = params.get('tournament');
  const matches = data.matches.filter(m => !id || m.tournamentId === id);
  const list = [
    ...matches.filter(isLive),
    ...matches.filter(m => m.status === 'scheduled').slice(0, 5),
    ...matches.filter(isFinished).reverse().slice(0, 5),
  ];
  return (
    <div className='min-h-screen bg-ink p-3 text-fg'>
      <a href={withBase(id ? `/tournaments/${encodeURIComponent(id)}` : '/matches')} target='_blank' rel='noopener' className='mb-2 flex min-h-11 items-center justify-between gap-3 font-bold'><span className='truncate'>{(id && matches[0]?.tournamentName) || 'Matches'}</span><span className='shrink-0 text-sm text-muted'>Gamersify</span></a>
      {list.map(m => (
        <a key={m.id} href={withBase(`/matches/${m.id}`)} target='_blank' rel='noopener' className={`${panel} mb-2 block p-3 hover:bg-raised`}>
          <span className={`text-sm font-semibold ${m.status === 'live' ? 'text-accent' : 'text-muted'}`}>{m.status === 'scheduled' ? (m.scheduledAt ? `${formatDay(m.scheduledAt)}, ${formatTime(m.scheduledAt)}` : 'Time to be set') : statusLabel(m.status)}</span>
          {([[m.teamAName, m.teamALogo, m.scoreA], [m.teamBName, m.teamBLogo, m.scoreB]] as const).map(([name, logo, score], i) => <span key={i} className='mt-2 flex items-center gap-3'><Logo name={name} url={logo} size='h-7 w-7 text-[.6rem]' /><span className='min-w-0 flex-1 truncate'>{name}</span>{m.status !== 'scheduled' && <strong className='tabular-nums'>{score}</strong>}</span>)}
        </a>
      ))}
      {!list.length && <p className='py-8 text-center text-muted'>No matches yet.</p>}
    </div>
  );
}

export function WidgetsPage() {
  const { data } = useLoad<{ tournaments: { id: string; name: string; status: string }[] }>('/api/public/tournaments');
  const [tournament, setTournament] = useState('');
  const [theme, setTheme] = useState('dark');
  const [copied, setCopied] = useState('');
  const query = new URLSearchParams({ ...(tournament && { tournament }), theme });
  const src = `${siteUrl('/embed/matches')}?${query}`;
  const code = `<iframe src="${src.replace(/&/g, '&amp;')}" title="Gamersify scores" width="100%" height="520" loading="lazy" style="border:0;border-radius:12px;max-width:420px"></iframe>`;
  const copy = () => navigator.clipboard.writeText(code).then(() => setCopied('Copied.'), () => setCopied('Select the code and copy it.'));
  const label = 'block text-sm font-semibold text-fg';
  return (
    <div>
      <Heading title='Score widgets'>Show live Gamersify scores on your own site. Pick a tournament, copy the code and paste it into your page.</Heading>
      <div className='flex flex-col gap-8 lg:flex-row'>
        <div className='min-w-0 flex-1 space-y-5'>
          <label className={label}>Tournament<select value={tournament} onChange={e => { setTournament(e.target.value); setCopied(''); }} className={`${field} mt-1`}><option value=''>All tournaments</option>{(data?.tournaments ?? []).filter(t => t.status !== 'draft').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label className={label}>Colours<select value={theme} onChange={e => { setTheme(e.target.value); setCopied(''); }} className={`${field} mt-1`}><option value='dark'>Dark</option><option value='light'>Light</option></select></label>
          <label className={label}>Code<textarea readOnly rows={6} value={code} onFocus={e => e.target.select()} className={`${field} mt-1 py-2 font-mono text-sm`} /></label>
          <button type='button' onClick={copy} className={primaryButton}>Copy code</button>{copied && <span role='status' className='ml-3 text-muted'>{copied}</span>}
          <p className='text-muted'>The widget updates itself every 30 seconds.</p>
        </div>
        <iframe key={src} src={src} title='Widget preview' className='h-[520px] w-full max-w-[420px] rounded-xl border border-line' />
      </div>
    </div>
  );
}
