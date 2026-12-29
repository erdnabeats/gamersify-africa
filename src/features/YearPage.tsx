import { useState } from 'react';
import { Select, type Option } from '../components/controls';
import { Choices } from '../components/ui';
import { t } from '../i18n';
import { useSearch } from '../lib/router';
import { siteUrl } from '../lib/site';
import { splitColors } from '../lib/team-colors';
import type { PlayerProfile, TeamProfile } from '../../backend/features/scene-stats';
import { share, statsPicture } from './share';
import { StatsTabs } from './stats-parts';
import { Heading, Nothing, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Named = { id: string; name: string };
type Year = { year: string; years: string[]; teams: Named[]; players: Named[]; team: (TeamProfile & { name: string }) | null; player: (PlayerProfile & { name: string; teamName: string }) | null };
type Card = { label: string; value: string | number; note?: string };

const card = (label: string, value: string | number | undefined, note?: string): Card[] => (value ? [{ label, value, note }] : []);
const won = (n: number, played: number) => `${Math.round((n / Math.max(played, 1)) * 100)}%`;

function teamCards(d: TeamProfile): Card[] {
  const [rival] = d.rivals;
  const [star] = d.leaders;
  const map = d.maps.filter(m => m.played > 1).sort((a, b) => b.won / b.played - a.won / a.played || b.played - a.played)[0];
  return [
    ...card('Matches won', `${d.won} of ${d.played}`), ...card('Win rate', won(d.won, d.played)), ...card('Titles', d.titles.length), ...card('Longest win streak', d.bestStreak),
    ...card('Biggest win', d.bestWin?.score, d.bestWin?.opponent), ...card('Best map', map && won(map.won, map.played), map && `${map.map}, ${map.mode}`),
    ...card('Played most against', rival?.name, rival && `${rival.won} of ${rival.played} won`), ...card('Best player', star?.name, star && `${star.impact} impact per map`),
  ];
}

function playerCards(d: PlayerProfile): Card[] {
  const [mate] = d.teammates;
  return [
    ...card('Kills', d.totals.kills), ...card('K/D', d.totals.kd), ...card('Matches won', `${d.won} of ${d.totals.matches}`), ...card('Titles', d.titles.length), ...card('Map MVPs', d.totals.mvps),
    ...card('Most kills on one map', d.best.kills?.value, d.best.kills?.map), ...card('Best mode', d.modes.length > 1 ? [...d.modes].sort((a, b) => b.kd - a.kd)[0].mode : ''),
    ...card('Most matches with', mate?.name, mate && `${mate.won} of ${mate.matches} won`),
  ];
}

export function YearPage() {
  const [show, setShow] = useSearch('show');
  const [id, setId] = useSearch('id');
  const [asked, setYear] = useSearch('year');
  const [message, setMessage] = useState('');
  const { data, failed, reload } = useLoad<Year>(`/api/public/year?${new URLSearchParams({ year: asked, id })}`);
  const players = show === 'players';
  const chosen = data && (data.player ?? data.team);
  const cards = !data ? [] : data.player ? playerCards(data.player) : data.team ? teamCards(data.team) : [];
  const list = data ? (players ? data.players : data.teams) : [];
  const title = data && chosen ? t(`${chosen.name} in ${data.year}`) : '';
  const picture = async (send: boolean) => {
    const blob = await statsPicture(title, cards.slice(0, 6));
    if (!blob) return setMessage('The picture could not be made.');
    if (send) return setMessage(await share(title, siteUrl(`/year-in-review?${new URLSearchParams({ ...(players && { show }), id, year: data!.year })}`), [new File([blob], 'gamersify-year.png', { type: 'image/png' })]));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'gamersify-year.png';
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <div>
      <Heading title='Year in review'>Choose a team or a player to see their year on Gamersify, and share it.</Heading>
      <StatsTabs current='/year-in-review' />
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !data.year ? <Nothing>The first year in review appears after the first match is played.</Nothing> : <>
        <div className='mb-8 flex flex-wrap items-end gap-4'>
          <Choices label='Show' value={players ? 'players' : 'teams'} onChange={v => { setId(''); setShow(v === 'players' ? v : ''); }} options={[['teams', 'Teams'], ['players', 'Players']]} />
          <Select className='w-full sm:w-72' label={players ? 'Player' : 'Team'} value={list.some(x => x.id === id) ? id : ''} onChange={next => { setMessage(''); setId(next); }} options={[['', players ? 'Choose a player' : 'Choose a team'], ...list.map(x => [x.id, x.name] as Option)]} />
          {data.years.length > 1 && <Select className='w-full sm:w-36' label='Year' value={data.year} onChange={setYear} options={data.years.map(y => [y, y] as Option)} />}
        </div>
        {!chosen ? <Nothing>{!list.length ? 'No player stats were recorded this year.' : id ? 'There are no results for this choice in this year.' : players ? 'Choose a player to begin.' : 'Choose a team to begin.'}</Nothing> : <section aria-label={title}>
          <div style={{ background: splitColors(data.player?.teamName || chosen.name, 115, 62) }} className='poster on-brand mb-3 p-6 sm:p-10'><p className='font-display text-6xl font-black tabular-nums sm:text-8xl'>{data.year}</p><h2 className='mt-6 font-display text-3xl font-black wrap-anywhere sm:text-5xl'>{chosen.name}</h2>{data.player?.teamName && <p className='mt-2 font-semibold'>{data.player.teamName}</p>}</div>
          <ul className='grid grid-cols-2 gap-3 lg:grid-cols-4'>{cards.map(c => <li key={c.label} className='flex min-h-36 min-w-0 flex-col justify-between gap-4 bg-panel p-4 sm:p-5'><span className='text-sm text-muted'>{c.label}</span><span className='min-w-0'><b className='block font-display text-xl font-black text-fg tabular-nums wrap-anywhere sm:text-3xl'>{c.value}</b>{c.note && <span className='mt-1 block text-sm text-muted wrap-anywhere'>{c.note}</span>}</span></li>)}</ul>
          <div className='mt-6 flex flex-wrap gap-3'><button type='button' onClick={() => picture(true)} className={primaryButton}>Share this year</button><button type='button' onClick={() => picture(false)} className={plainButton}>Save as a picture</button></div>
          {message && <p role='status' className='mt-3'>{message}</p>}
        </section>}
      </>}
    </div>
  );
}
