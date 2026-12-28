import { splitColors } from '../lib/team-colors';
import { Nothing, panel } from './ui';

export type FanRow = { rank: number; fanId: string; name: string; points: number; note?: string };

// Top three on a podium, everyone else in a list, and the signed-in fan's own row if it falls outside.
export function FanTable({ top, me, fanId, empty }: { top: FanRow[]; me: FanRow | null; fanId?: string; empty: string }) {
  if (!top.length) return <Nothing>{empty}</Nothing>;
  const line = (r: FanRow) => <li key={r.fanId} className={`flex items-center gap-4 px-4 py-3 ${r.fanId === fanId ? 'bg-raised' : ''}`}><span className='w-8 font-display text-lg font-bold text-muted'>{r.rank}</span><span className='min-w-0 flex-1'><strong className='block truncate text-fg'>{r.name}{r.fanId === fanId && ' (you)'}</strong>{r.note && <span className='text-sm text-muted'>{r.note}</span>}</span><strong className='text-lg text-fg'>{r.points}</strong></li>;
  return <>
    {top.length > 2 && <ol aria-label='Top three' className='podium mx-auto mb-4 max-w-3xl'>{top.slice(0, 3).map((r, i) => <li key={r.fanId} className={`podium-${i + 1}`}><b className='mb-3 block px-1 text-center text-sm text-fg wrap-anywhere sm:text-xl'>{r.name}{r.fanId === fanId && ' (you)'}</b><span className='podium-step' style={{ background: splitColors(r.name, 160, 62) }}><b className='font-display text-4xl leading-none font-black sm:text-8xl'><span className='sr-only'>Rank </span>{r.rank}</b><span className='text-center text-sm font-semibold sm:text-base'><b className='block font-display text-sm whitespace-nowrap tabular-nums sm:text-2xl'>{r.points} {r.points === 1 ? 'pt' : 'pts'}</b>{r.note && <span className='sr-only sm:not-sr-only'>{r.note}</span>}</span></span></li>)}</ol>}
    {top.length !== 3 && <ol className={`${panel} divide-y divide-line overflow-hidden`}>{top.slice(top.length > 2 ? 3 : 0).map(line)}</ol>}
    {me && !top.some(r => r.fanId === me.fanId) && <ol className={`${panel} mt-3 overflow-hidden`}>{line(me)}</ol>}
  </>;
}
