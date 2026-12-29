import { teamPlace } from '../lib/format';
import { useEffect, useState } from 'react';
import { locale } from '../i18n';
import { Link } from '../lib/router';
import { splitColors, versusColors } from '../lib/team-colors';
import type { Match, Team, Tournament } from '../lib/types';
import { Status, TeamAvatar } from './ui';

// Two teams face to face: the biggest way to show a match.
export function Versus({ match, title }: { match: Match; title?: string }) {
  const played = match.status !== 'scheduled';
  const side = (id: string | undefined, name: string | undefined, right: boolean) => (
    <div className={`flex min-w-0 flex-col items-center gap-3 text-center sm:gap-5 ${right ? 'sm:flex-row-reverse sm:text-end' : 'sm:flex-row sm:text-start'}`}>
      <TeamAvatar team={{ id: id || '', name: name || 'TBD' } as Team} size='h-16 w-16 sm:h-20 sm:w-20 lg:h-24 lg:w-24' />
      <strong className='line-clamp-2 w-full font-display text-sm leading-tight font-bold wrap-anywhere sm:text-xl lg:text-2xl'>{name || 'TBD'}</strong>
    </div>
  );
  return (
    <Link to={`/tournaments/${match.tournamentId}`} style={versusColors(match.teamAName, match.teamBName)} className='versus on-brand block text-fg'>
      <span className='flex items-center justify-between gap-3 px-4 pt-4 text-sm sm:px-7 sm:pt-5'>
        <span className='min-w-0 truncate font-semibold'>{title && <b>{title}: </b>}{[match.tournamentName, match.roundName].filter(Boolean).join(', ')}</span>
        <Status status={match.status} />
      </span>
      <span className='grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 pt-4 pb-6 sm:gap-6 sm:px-7 sm:pb-8'>
        {side(match.teamAId, match.teamAName, false)}
        <span className='font-display text-4xl font-extrabold tabular-nums sm:text-6xl lg:text-7xl'>
          {played ? <>{match.scoreA ?? 0}<span aria-hidden='true' className='mx-1 text-[.6em] opacity-60 sm:mx-3'>:</span><span className='sr-only'> to </span>{match.scoreB ?? 0}</> : 'VS'}
        </span>
        {side(match.teamBId, match.teamBName, true)}
      </span>
    </Link>
  );
}

// Scores that stay in reach on every page.
export function ScoreStrip({ matches }: { matches: Match[] }) {
  const shown = matches.filter(m => m.teamAId && m.teamBId).sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live')).slice(0, 12);
  if (!shown.length) return null;
  return (
    <nav aria-label='Scores' className='score-strip chrome'>
      <div className='container flex overflow-x-auto'>
        {shown.map(m => (
          <Link key={m.id} to={`/tournaments/${m.tournamentId}`} className='score-chip'>
            {m.status === 'live' ? <span className='label text-accent'>Live</span> : <span className='label text-muted'>Next</span>}
            {([[m.teamAName, m.scoreA], [m.teamBName, m.scoreB]] as const).map(([name, score], i) => (
              <span key={i} className='flex min-w-0 items-center justify-between gap-3'><span className='min-w-0 truncate font-semibold'>{name}</span>{m.status !== 'scheduled' && <b className='text-base tabular-nums'>{score ?? 0}</b>}</span>
            ))}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function Podium({ teams }: { teams: Team[] }) {
  return (
    <ol className='podium'>
      {teams.slice(0, 3).map((t, i) => {
        return (
          <li key={t.id} className={`podium-${i + 1}`}>
            <Link to={`/teams/${t.id}`} className='group flex h-full flex-col justify-end'>
              <span className='mb-4 flex flex-col items-center gap-2 px-1 text-center'>
                <TeamAvatar team={t} size={i ? 'h-14 w-14 sm:h-20 sm:w-20' : 'h-20 w-20 sm:h-28 sm:w-28'} />
                <b className='line-clamp-2 text-sm leading-tight wrap-anywhere sm:text-xl'>{t.name}</b>
                <span className='hidden text-sm text-muted sm:block'>{teamPlace(t)}</span>
              </span>
              <span className='podium-step' style={{ background: splitColors(t.name, 160, 62) }}>
                <span className='sr-only'>Rank </span><b className='font-display text-5xl leading-none font-black sm:text-8xl'>{i + 1}</b>
                <span className='font-display text-sm font-bold tabular-nums sm:text-2xl'>{t.points}<span className='font-sans text-xs font-semibold sm:text-base'> pts</span></span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

const openTo = ['registration', 'check-in'];

export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(() => Date.now());
  const end = Date.parse(to);
  const over = !(end > now);
  useEffect(() => {
    if (over) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [over]);
  if (over) return null;
  const seconds = Math.floor((end - now) / 1000);
  const parts: [string, number][] = [['days', Math.floor(seconds / 86400)], ['hours', Math.floor(seconds / 3600) % 24], ['min', Math.floor(seconds / 60) % 60], ['sec', seconds % 60]];
  return (
    <div role='timer' aria-label='Time until the start' className='flex gap-2 sm:gap-3'>
      {parts.map(([unit, value]) => (
        <span key={unit} className='flex min-w-0 flex-1 flex-col items-center bg-black/35 px-1 py-3 sm:max-w-28 sm:py-4'>
          <b className='font-display text-2xl font-extrabold tabular-nums sm:text-4xl'>{String(value).padStart(2, '0')}</b><span className='text-sm'>{unit}</span>
        </span>
      ))}
    </div>
  );
}

function Slots({ taken, size, unit }: { taken: number; size: number; unit: string }) {
  const left = Math.max(0, size - taken);
  return (
    <span className='block'>
      <span className='flex justify-between gap-3 text-sm font-semibold'><span>{taken} of {size} {unit} in</span>{left > 0 && <span>{left} {left === 1 ? 'place' : 'places'} left</span>}</span>
      <span className='mt-2 block h-2 overflow-hidden bg-black/35'><span className='block h-full bg-white' style={{ width: `${Math.min(100, (taken / size) * 100)}%` }} /></span>
    </span>
  );
}

// Every tournament gets its own poster, coloured from its name.
type PosterEvent = Pick<Tournament, 'id' | 'name' | 'status' | 'format' | 'bracketSize' | 'organiserName'> & { date: string | null; participants?: unknown[] };

// `to` and `unit` are for events that players enter alone, which have pages of their own.
export function TournamentPoster({ tournament: t, feature = false, to = `/tournaments/${t.id}`, unit = 'teams' }: { tournament: PosterEvent; feature?: boolean; to?: string; unit?: string }) {
  const date = t.date ? new Date(t.date) : null;
  const dated = date && !Number.isNaN(date.getTime()) ? date : null;
  const art = (
    <svg viewBox='0 0 400 400' preserveAspectRatio='xMaxYMid slice' aria-hidden='true' className='absolute inset-0 h-full w-full'>
      <g fill='none' stroke='#fff' opacity='.13'>
        {[34, 60, 86, 112].map(w => <path key={w} strokeWidth='11' d={`M200 200C${200 + w * 1.4} ${200 - w * 1.5} ${380 + w * .2} ${200 - w * 1.5} ${380 + w * .2} 200S${200 + w * 1.4} ${200 + w * 1.5} 200 200 ${20 - w * .2} ${200 + w * 1.5} ${20 - w * .2} 200s${180 - w * 1.2}-${w * 1.5} ${180 + w * .2} 0Z`} />)}
      </g>
    </svg>
  );
  const heading = (
    <>
      <span className='flex items-start justify-between gap-4'>
        <span className='font-display leading-none font-black'>
          {dated ? <><span className={`block ${feature ? 'text-6xl sm:text-8xl' : 'text-5xl'}`}>{dated.getDate()}</span><span className='mt-1 block text-lg font-bold'>{dated.toLocaleDateString(locale(), { month: 'long' })}</span></> : <span className='text-2xl'>Date to be set</span>}
        </span>
        <Status status={t.status} />
      </span>
    </>
  );
  const style = { background: splitColors(`${t.name} poster`, 125, 56) };
  if (feature) {
    return (
      <div style={style} className='poster on-brand p-6 sm:p-10'>
        {art}
        <div className='relative grid items-end gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-14'>
          <div>
            {heading}
            <h2 className='mt-8 font-display text-3xl font-extrabold wrap-anywhere sm:text-5xl'>{t.name}</h2>
            <p className='mt-3 font-semibold'>{t.format}{dated ? `, starts ${dated.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
          </div>
          <div className='space-y-6'>
            {dated && <Countdown to={t.date!} />}
            <Slots taken={t.participants?.length || 0} size={t.bracketSize} unit={unit} />
            <div className='flex flex-wrap gap-3'>
              {openTo.includes(t.status) && <Link to='/manager' className='button button-light'>Enter your team</Link>}
              <Link to={to} className='button-quiet border-white/70'>See the tournament</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <Link to={to} style={style} className='poster on-brand flex min-h-80 flex-col justify-between gap-8 p-6'>
      {art}
      <span className='relative block'>{heading}</span>
      <span className='relative block'>
        <b className='block font-display text-2xl leading-tight font-extrabold wrap-anywhere'>{t.name}</b>
        <span className='mt-2 mb-5 block font-semibold wrap-anywhere'>{t.format}{t.organiserName && `, run by ${t.organiserName}`}</span>
        <Slots taken={t.participants?.length || 0} size={t.bracketSize} unit={unit} />
      </span>
    </Link>
  );
}
