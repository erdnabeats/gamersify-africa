import { useState } from 'react';
import { buildVeto, DEFAULT_POOLS, gamesPerMode, MODE_ORDER, playVeto, type Mode, type Pools } from './veto';
import { field, Heading, panel, plainButton, primaryButton } from './ui';

const POOL_KEY = 'gamersify_map_pools';
const MODES = Object.keys(DEFAULT_POOLS) as Mode[];
const VERB = { ban: 'bans', pick: 'picks', side: 'chooses a side on' };

const toText = (pools: Pools) => Object.fromEntries(MODES.map(m => [m, pools[m].join(', ')])) as Record<Mode, string>;
const fromText = (text: Record<Mode, string>) => Object.fromEntries(MODES.map(m => [m, [...new Set(text[m].split(',').map(x => x.trim()).filter(Boolean))]])) as Pools;

function savedPools() {
  try {
    const saved = JSON.parse(localStorage.getItem(POOL_KEY) ?? 'null');
    return MODES.every(m => typeof saved?.[m] === 'string') ? saved as Record<Mode, string> : toText(DEFAULT_POOLS);
  } catch {
    return toText(DEFAULT_POOLS);
  }
}

export function PickBanPage() {
  const [names, setNames] = useState(['', '']);
  const [bestOf, setBestOf] = useState(5);
  const [poolText, setPoolText] = useState(savedPools);
  const [choices, setChoices] = useState<string[]>([]);
  const [started, setStarted] = useState(false);
  const [copied, setCopied] = useState('');

  const pools = fromText(poolText);
  const teams = [names[0].trim() || 'Team 1', names[1].trim() || 'Team 2'];
  const short = MODES.filter(m => pools[m].length < gamesPerMode(bestOf, m));

  if (!started) {
    const start = () => { localStorage.setItem(POOL_KEY, JSON.stringify(poolText)); setChoices([]); setCopied(''); setStarted(true); };
    return (
      <div className='max-w-3xl'>
        <Heading title='Pick and ban'>Settle the maps before a match. Both captains take turns on this one screen, so share it on a call or sit together.</Heading>
        <div className='flex flex-col gap-4 sm:flex-row'>{[0, 1].map(i => <label key={i} className='min-w-0 flex-1 text-sm font-semibold text-fg'>{i ? 'Second team' : 'Team that goes first'}<input value={names[i]} maxLength={40} placeholder={`Team ${i + 1}`} onChange={e => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} className={`${field} mt-1`} /></label>)}</div>
        <fieldset className='mt-5'><legend className='mb-1 text-sm font-semibold text-fg'>Match length</legend><div className='flex flex-wrap gap-2'>{Object.keys(MODE_ORDER).map(Number).map(n => <button key={n} type='button' aria-pressed={bestOf === n} onClick={() => setBestOf(n)} className='choice'>Best of {n}</button>)}</div></fieldset>
        <details className={`${panel} mt-5 p-4`}><summary className='min-h-8 cursor-pointer font-semibold text-fg'>Change the map pool</summary>
          <p className='mt-2 text-sm text-muted'>Separate maps with commas. Check them against your tournament's rules.</p>
          {MODES.map(m => <label key={m} className='mt-3 block text-sm font-semibold text-fg'>{m}<input value={poolText[m]} onChange={e => setPoolText({ ...poolText, [m]: e.target.value })} className={`${field} mt-1`} /></label>)}
          <button type='button' onClick={() => setPoolText(toText(DEFAULT_POOLS))} className={`${plainButton} mt-4`}>Reset maps</button>
        </details>
        {short.length > 0 && <p role='alert' className='mt-4 text-accent'>Add more maps for {short.join(' and ')}.</p>}
        <button type='button' disabled={short.length > 0} onClick={start} className={`${primaryButton} mt-6`}>Start</button>
      </div>
    );
  }

  const steps = buildVeto(bestOf, pools);
  const { next, available, games, log } = playVeto(steps, pools, choices);
  const mapFor = (game: number) => games.find(g => g.game === game)?.map;
  const summary = [`${teams[0]} vs ${teams[1]}, best of ${bestOf}`, ...games.map(g => `Game ${g.game}: ${g.mode}, ${g.map}${g.sideBy === null ? '' : ` (${teams[g.sideBy]}: ${g.side})`}`)].join('\n');
  const copy = () => navigator.clipboard.writeText(summary).then(() => setCopied('Copied.'), () => setCopied('Copying is blocked in this browser.'));

  return (
    <div className='max-w-3xl'>
      <Heading title={`${teams[0]} vs ${teams[1]}`} />
      {next ? <section className={`${panel} p-5`}>
        <p className='text-sm text-muted'>{next.mode}</p>
        <h2 aria-live='polite' className='text-xl font-display font-bold text-fg'>{teams[next.team]} {VERB[next.action]} {next.action === 'side' ? mapFor(next.game) : 'a map'}</h2>
        <div className='mt-4 flex flex-wrap gap-3'>{available.map(option => <button key={option} type='button' onClick={() => setChoices([...choices, option])} className={`${plainButton} min-h-14 flex-1 basis-36`}>{option}</button>)}</div>
      </section> : <section className={`${panel} p-5`}>
        <h2 className='text-xl font-display font-bold text-fg'>Maps are set</h2>
        <ol className='mt-3 divide-y divide-line'>{games.map(g => <li key={g.game} className='flex flex-wrap justify-between gap-x-4 py-3'><span className='font-semibold text-fg'>Game {g.game}: {g.map}</span><span className='text-muted'>{g.mode}{g.sideBy !== null && `, ${teams[g.sideBy]} on ${g.side}`}</span></li>)}</ol>
        <button type='button' onClick={copy} className={`${primaryButton} mt-4`}>Copy result</button>{copied && <span role='status' className='ms-3 text-sm text-muted'>{copied}</span>}
      </section>}
      <div className='mt-4 flex flex-wrap gap-3'>
        <button type='button' disabled={!choices.length} onClick={() => { setChoices(choices.slice(0, -1)); setCopied(''); }} className={plainButton}>Undo</button>
        <button type='button' onClick={() => setStarted(false)} className={plainButton}>Start over</button>
      </div>
      {log.length > 0 && <section className='mt-8'><h2 className='mb-2 text-lg font-display font-bold text-fg'>So far</h2><ol className='space-y-1 text-muted'>{log.map(({ step, choice, automatic }, i) => <li key={i}>{automatic ? `${choice} is the last ${step.mode} map left` : step.action === 'side' ? `${teams[step.team]} takes ${choice} on ${mapFor(step.game)}` : `${teams[step.team]} ${VERB[step.action]} ${choice} (${step.mode})`}</li>)}</ol></section>}
    </div>
  );
}
