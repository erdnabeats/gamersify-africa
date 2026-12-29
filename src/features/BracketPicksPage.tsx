import { useMemo, useState } from 'react';
import { knockoutOf } from '../../backend/features/stages';
import { bracketOpen, canPick, pointsForMatch, resolve, tidy, toPick, winnerOf, type BracketMatch, type BracketRow, type Picks } from '../../backend/features/bracket-pick-rules';
import { CheckIcon } from '../components/icons';
import { BackLink } from '../components/ui';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { FanForm, useFan } from './fan';
import { FanTable } from './FanTable';
import { PlayTabs } from './play-tabs';
import { formatDay, formatTime, Heading, Logo, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Listed = { id: string; name: string; open: boolean; closesAt: string | null; entries: number; mine: boolean };
type Team = { id: string; name: string; logoUrl: string };
type Detail = {
  tournament: { id: string; name: string }; open: boolean; closesAt: string | null; matches: BracketMatch[]; teams: Team[]; picks: Picks | null; redrawn: boolean;
  entries: number; champions: { teamId: string; count: number }[]; top: BracketRow[]; me: BracketRow | null;
};

const closes = (at: string | null) => (at ? `Closes ${formatDay(at)}, ${formatTime(at)}` : 'Closes when the first match starts');
const entered = (n: number) => (n === 1 ? '1 bracket entered' : `${n} brackets entered`);

export function BracketsPage() {
  const { data, failed, reload } = useLoad<{ brackets: Listed[] }>('/api/public/brackets');
  return (
    <div className='max-w-4xl'>
      <Heading title='Whole brackets'>Call every match of a tournament before it starts, all the way to the champion. Free to play.</Heading>
      <PlayTabs current='/brackets' />
      {!data ? <Waiting failed={failed} onRetry={reload} />
        : !data.brackets.length ? <Nothing>No bracket is open right now. Come back when the next tournament is drawn.</Nothing>
          : <ul className={`${panel} divide-y divide-line`}>{data.brackets.map(b => (
            <li key={b.id}><Link to={`/brackets/${b.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto] px-4'>
              <span className='min-w-0'><b className='block text-lg text-fg wrap-anywhere'>{b.name}</b><span className='block text-sm text-muted'>{b.open ? closes(b.closesAt) : 'Closed'}</span><span className='block text-sm text-muted'>{entered(b.entries)}</span></span>
              <span className={`tag bg-raised ${b.open && !b.mine ? 'text-ok' : 'text-muted'}`}>{b.mine ? 'Entered' : b.open ? 'Open' : 'See the table'}</span>
            </Link></li>
          ))}</ul>}
    </div>
  );
}

// Shown on a tournament page while its bracket can still be called.
export function BracketInvite({ id, status, matches }: { id: string; status: string; matches: unknown[] }) {
  const list = knockoutOf(matches as BracketMatch[]);
  if (!bracketOpen(status, list) || !canPick(list)) return null;
  return <Link to={`/brackets/${id}`} className='button'>Predict this bracket</Link>;
}

type BoardProps = { matches: BracketMatch[]; teams: Map<string, Team>; picks: Picks; onPick?: (match: BracketMatch, team: string) => void };

function PickBoard({ matches, teams, picks, onPick }: BoardProps) {
  const list = useMemo(() => toPick(matches), [matches]);
  const known = useMemo(() => resolve(matches, picks), [matches, picks]);
  const rounds = [...new Map(list.map(m => [`${m.bracket}-${m.round}`, m.roundName]))];
  const [chosen, setChosen] = useState(rounds[0][0]);
  const at = rounds.findIndex(([key]) => key === chosen);
  const inRound = (key: string) => list.filter(m => `${m.bracket}-${m.round}` === key);
  const left = (key: string) => inRound(key).filter(m => !picks[m.matchKey!]).length;

  const card = (m: BracketMatch) => {
    const winner = onPick ? null : winnerOf(m, matches);
    const pick = picks[m.matchKey!];
    const points = pointsForMatch(m, matches);
    return (
      <article key={m.id} className={`${panel} w-full p-3`}>
        <p className='mb-2 flex justify-between gap-2 text-sm text-muted'><span>Match {m.matchNumber}</span>
          {winner ? <b className={pick === winner ? 'text-ok' : 'text-accent'}>{pick === winner ? `+${points}` : 'Wrong'}</b> : <span>{points} {points === 1 ? 'pt' : 'pts'}</span>}</p>
        <div className='space-y-1.5'>{([0, 1] as const).map(slot => {
          const team = teams.get(known.get(m.matchKey!)?.sides[slot] ?? '');
          const on = Boolean(team) && pick === team!.id;
          return (
            <button key={slot} type='button' disabled={!team || !onPick} aria-pressed={on} aria-label={team ? `${team.name} to win match ${m.matchNumber}` : undefined} onClick={() => onPick?.(m, team!.id)} className='toggle w-full justify-start! gap-3 px-2! text-start disabled:opacity-100!'>
              {team ? <Logo name={team.name} url={team.logoUrl} size='h-7 w-7' /> : <span className='h-7 w-7 shrink-0 bg-raised' />}
              <span className={`min-w-0 flex-1 truncate ${team ? '' : 'font-normal text-muted'}`}>{team?.name ?? 'Your earlier pick'}</span>
              {on && <CheckIcon size={16} className='shrink-0' />}
            </button>
          );
        })}</div>
        {winner && pick !== winner && <p className='mt-2 text-sm text-muted'>{teams.get(winner)?.name ?? 'TBD'} won</p>}
      </article>
    );
  };

  return (
    <div>
      <div className='sm:hidden'>
        <div role='group' aria-label='Bracket rounds' className='choices mb-4'>{rounds.map(([key, name]) => <button key={key} type='button' aria-pressed={key === chosen} onClick={() => setChosen(key)} className='choice shrink-0'>{name}</button>)}</div>
        <div className='space-y-3'>{inRound(chosen).map(card)}</div>
        {onPick && rounds[at + 1] && <button type='button' disabled={left(chosen) > 0} onClick={() => setChosen(rounds[at + 1][0])} className={`${plainButton} mt-4 w-full disabled:opacity-50`}>{left(chosen) ? `${left(chosen)} left in this round` : 'Next round'}</button>}
      </div>
      {/* Reachable by keyboard, so it can be scrolled. */}
      <div tabIndex={0} role='region' aria-label='Bracket' className='hidden overflow-x-auto pb-2 sm:flex'>
        {rounds.map(([key, name], i) => {
          const [own, next] = [inRound(key), rounds[i + 1] ? inRound(rounds[i + 1][0]) : []];
          const feeds = next[0]?.bracket === own[0].bracket && own.length === next.length * 2;
          return (
            <div key={key} className='flex w-[280px] shrink-0 flex-col'>
              <h2 className='mb-3 truncate pe-8 font-display text-sm font-bold text-fg'>{name}</h2>
              <div className='flex flex-1 flex-col'>{own.map(m => <div key={m.id} className={`bracket-slot ${feeds ? 'bracket-feeds' : ''}`}>{card(m)}</div>)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BracketPicksPage({ id }: { id: string }) {
  const { fan, setFan } = useFan();
  const { data, failed, reload } = useLoad<Detail>(`/api/public/brackets/${encodeURIComponent(id)}`);
  const [draft, setDraft] = useState<Picks | null>(null);
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const teams = useMemo(() => new Map((data?.teams ?? []).map(t => [t.id, t])), [data]);
  const back = <BackLink to='/brackets'>All brackets</BackLink>;
  if (!data) return <>{back}<Waiting failed={failed} onRetry={reload} /></>;

  const { matches, open, entries } = data;
  const picks = draft ?? data.picks ?? {};
  const total = toPick(matches).length;
  const done = Object.keys(picks).length;
  const save = async () => {
    setBusy(true);
    setMessage('');
    try {
      await api.put(`/api/fan/brackets/${data.tournament.id}`, { picks });
      setDraft(null);
      setMessage('Your bracket is saved. You can change it until the first match starts.');
    } catch (err) {
      setMessage((err as Error).message);
    }
    setBusy(false);
    reload();
  };
  // Changing an early winner clears the later picks that team was in.
  const pick = (match: BracketMatch, team: string) => { setMessage(''); setDraft(tidy(matches, { ...picks, [match.matchKey!]: team })); };
  const champion = (teamId: string) => teams.get(teamId)?.name ?? 'TBD';

  return (
    <div>
      {back}
      <Heading title={data.tournament.name}>{open ? 'Tap the winner of every match. A right winner is worth 1 point in the first round and double in each round after. Losers bracket matches are worth 1 point.' : 'Predictions are closed for this bracket.'}</Heading>
      <p className='mb-6 text-muted'>{open && <>{closes(data.closesAt)}<br /></>}{entered(entries)}</p>
      {data.redrawn && open && !draft && <p role='alert' className={`${panel} mb-6 p-4 text-fg`}>The bracket was drawn again after you called it, so your old picks no longer fit. Pick again.</p>}
      {fan === null && joining && <div className='mb-6 max-w-lg'><FanForm title='Save your bracket' onDone={next => { setFan(next); setJoining(false); save(); }}>Create a free account to keep your picks and climb the table.</FanForm></div>}

      {open ? <>
        <PickBoard matches={matches} teams={teams} picks={picks} onPick={pick} />
        <div className={`${panel} sticky bottom-[4.5rem] z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-violet p-4 lg:bottom-0`}>
          <p className='font-semibold text-fg'>{done} of {total} picked</p>
          <button type='button' disabled={busy || done < total || !draft} aria-busy={busy} onClick={() => (fan ? save() : setJoining(true))} className={primaryButton}>{busy ? 'Saving…' : data.picks && !draft ? 'Saved' : 'Save my bracket'}</button>
          {message && <p role='alert' className='w-full text-fg'>{message}</p>}
        </div>
      </> : (
        <div className='space-y-12'>
          <section>
            <h2 className='mb-4 font-display text-2xl font-bold text-fg'>Leaderboard</h2>
            <FanTable fanId={fan?.id} empty='Nobody called this bracket.' top={data.top.map(r => ({ ...r, note: `${r.right} of ${r.decided} right` }))} me={data.me && { ...data.me, note: `${data.me.right} of ${data.me.decided} right` }} />
          </section>
          {data.champions.length > 0 && <section>
            <h2 className='mb-4 font-display text-2xl font-bold text-fg'>Who fans picked to win</h2>
            <ul className={`${panel} space-y-4 p-5`}>{data.champions.map(({ teamId, count }) => { const share = Math.round((count / entries) * 100); return (
              <li key={teamId}><p className='mb-1.5 flex justify-between gap-3 font-semibold text-fg'><span className='min-w-0 truncate'>{champion(teamId)}</span><span>{share}%</span></p><div aria-hidden='true' className='h-2 bg-raised'><div className='h-full bg-violet' style={{ width: `${share}%` }} /></div></li>
            ); })}</ul>
          </section>}
          {data.picks && <section><h2 className='mb-4 font-display text-2xl font-bold text-fg'>Your bracket</h2><PickBoard matches={matches} teams={teams} picks={data.picks} /></section>}
        </div>
      )}
      <p className='mt-8'><Link to={`/tournaments/${data.tournament.id}`} className='text-link'>Tournament page</Link></p>
    </div>
  );
}
