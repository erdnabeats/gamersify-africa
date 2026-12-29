import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DISPUTE_KINDS, gamesToPlay, MAX_MAP_SCREENSHOTS, MAX_MESSAGE, MAX_REASON, modesFor, type Room } from '../../backend/features/match-room-rules';
import { stateOf } from '../../backend/features/pick-ban-rules';
import { MAP_SCORE_LIMITS } from '../../backend/features/player-rules';
import { confirm } from '../components/confirm';
import { Input, Select, TextArea } from '../components/controls';
import { BackLink } from '../components/ui';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { Link } from '../lib/router';
import { versusColors } from '../lib/team-colors';
import { Board } from './PickBanPage';
import { kindName, ScreenshotPicker, Screenshots, type Shot } from './room-parts';
import { likeness } from '../../backend/features/reading-rules';
import { MapReader, SentNumbers, useReadings, type Reading } from './MapReading';
import { Logo, panel, plainButton, primaryButton, statusLabel, useLoad, Waiting } from './ui';

type PartProps = { room: Room; reload: () => void };

const title = 'mb-3 font-display text-xl font-bold text-fg sm:text-2xl';
const isOpen = (d: { status: string }) => ['open', 'escalated'].includes(d.status);
const DECISION: Record<string, string> = { open: 'Waiting for an admin', escalated: 'Waiting for an admin', resolved: 'Settled', rejected: 'Turned down' };

// Sends one change, then loads the room again so everyone's screen agrees.
function useSend(reload: () => void) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const send = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setFailed('');
    try {
      await action();
      return true;
    } catch (e) {
      setFailed((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      reload();
    }
  };
  return { busy, failed, send, problem: failed && <p role='alert' className='mt-3 font-semibold text-accent'>{failed}</p> };
}

function Maps({ room, reload }: PartProps) {
  const { busy, send, problem } = useSend(reload);
  const { match: m, pickBan } = room;
  if (pickBan) return <Board inRoom pickBan={pickBan} teamId={room.teamId ?? ''} onChange={reload} />;
  const text = !m.teamA || !m.teamB ? 'Pick and ban opens once both teams are known.'
    : !room.pickBanOn ? 'Pick and ban is off for this tournament. The organisers tell you which maps to play.'
    : room.canStartPickBan ? 'Start when you are ready. A coin toss decides who goes first, and we email the other manager.'
    : 'This match was played without a pick and ban.';
  return (
    <div className={`${panel} p-5 sm:p-6`}>
      <p className='text-muted'>{text}</p>
      {room.canStartPickBan && room.teamId && <button type='button' disabled={busy} onClick={() => send(() => api.post(`/api/manager/matches/${m.id}/pick-ban`))} className={`${primaryButton} mt-4`}>{busy ? 'Starting…' : 'Start pick and ban'}</button>}
      {problem}
    </div>
  );
}

function Games({ room, games }: { room: Room; games: { game: number; mode: string; map: string; scoreA: number; scoreB: number }[] }) {
  return <ol style={versusColors(room.match.teamA!.name, room.match.teamB!.name)} className='mode-scores'>{games.map(g => (
    <li key={g.game} className='mode-score bg-raised!'><strong className={g.scoreA > g.scoreB ? '' : 'text-muted'}>{g.scoreA}</strong><span className='mode bg-panel!'><span>{g.map || `Map ${g.game}`}<span className='block text-sm font-normal'>{g.mode}</span></span></span><strong className={g.scoreB > g.scoreA ? '' : 'text-muted'}>{g.scoreB}</strong></li>
  ))}</ol>;
}

type Line = { map: string; a: string; b: string; shots: Shot[]; read?: Reading };
const number = (text: string) => (text.trim() === '' ? null : Number(text));

function ScoreForm({ room, reload, onDone }: PartProps & { onDone: () => void }) {
  const { busy, send, problem } = useSend(reload);
  const { match: m, submission } = room;
  const [nameA, nameB] = [m.teamA!.name, m.teamB!.name];
  const modes = modesFor(m.bestOf);
  const picked = room.pickBan?.done ? stateOf(room.pickBan).games : [];
  const [lines, setLines] = useState<Line[]>(() => modes.map((_, i) => {
    const old = submission?.games[i];
    return { map: old?.map ?? '', a: old ? String(old.scoreA) : '', b: old ? String(old.scoreB) : '', shots: (submission?.paths[i] ?? []).map((path, n) => ({ path, url: old!.screenshots[n] })) };
  }));
  const [uploads, setUploads] = useState(0);
  const readings = useReadings(m.id);
  const scores = lines.map(l => ({ scoreA: number(l.a), scoreB: number(l.b) }));
  const count = gamesToPlay(m.bestOf, scores);
  const wins = (a: boolean) => scores.slice(0, count).filter(({ scoreA, scoreB }) => scoreA !== null && scoreB !== null && (a ? scoreA > scoreB : scoreB > scoreA)).length;
  const set = (i: number, change: Partial<Line>) => setLines(all => all.map((l, n) => (n === i ? { ...l, ...change } : l)));
  // The screenshot fills in what the manager has not typed yet.
  const fill = (i: number, found: { scoreA: number | null; scoreB: number | null; map: string }) => setLines(all => all.map((l, n) => (n === i ? {
    ...l,
    ...(l.a === '' && l.b === '' && found.scoreA !== null && found.scoreB !== null && { a: String(found.scoreA), b: String(found.scoreB) }),
    map: l.map || (room.pools[modes[i]].find(x => likeness(found.map, x) > 0.75) ?? ''),
  } : l)));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const games = lines.slice(0, count).map((l, i) => ({ map: l.map, ...scores[i], screenshots: l.shots.map(s => s.path) }));
    const sendAll = async () => {
      for (const [i, { read }] of lines.slice(0, count).entries()) if (read) await api.put(`/api/manager/matches/${m.id}/readings/${i + 1}`, { screenshots: games[i].screenshots, lines: read.lines });
      await api.put(`/api/manager/matches/${m.id}/result`, { games });
    };
    if (await send(sendAll)) onDone();
  };
  return (
    <form onSubmit={save} className='space-y-6'>
      <ol className='divide-y divide-line'>{modes.slice(0, count).map((mode, i) => {
        const set1 = picked.find(g => g.game === i + 1)?.map;
        const limit = MAP_SCORE_LIMITS[mode];
        return (
          <li key={i} className='py-5 first:pt-0'>
            <fieldset className='min-w-0'>
              <legend className='mb-3 font-bold text-fg'>Map {i + 1}: {set1 ? `${set1}, ` : ''}{mode} <span className='font-normal text-muted'>(up to {limit})</span></legend>
              <div className={`grid grid-cols-2 gap-4 ${set1 ? '' : 'sm:grid-cols-3'}`}>
                {!set1 && <Select label='Map' className='col-span-2 sm:col-span-1' value={lines[i].map} onChange={map => set(i, { map })} options={[['', 'Not listed'], ...room.pools[mode].map(x => [x, x] as [string, string])]} />}
                <Input label={nameA} type='number' inputMode='numeric' min={0} max={limit} required value={lines[i].a} onChange={a => set(i, { a })} />
                <Input label={nameB} type='number' inputMode='numeric' min={0} max={limit} required value={lines[i].b} onChange={b => set(i, { b })} />
              </div>
              <div className='mt-4'>
                <ScreenshotPicker matchId={m.id} shots={lines[i].shots} max={MAX_MAP_SCREENSHOTS} label='Add result screenshot' onChange={shots => set(i, { shots })} onBusy={on => setUploads(n => n + (on ? 1 : -1))} />
                {!lines[i].shots.length && <p className='mt-2 text-sm text-muted'>The end screen of this map, with every player's numbers.</p>}
                <MapReader matchId={m.id} game={i + 1} teams={[m.teamA!, m.teamB!]} known={readings} shots={lines[i].shots} value={lines[i].read} onChange={read => set(i, { read })} onFound={found => fill(i, found)} />
              </div>
            </fieldset>
          </li>
        );
      })}</ol>
      <p className='bg-raised p-4 text-fg' aria-live='polite'><b className='tabular-nums'>{nameA} {wins(true)}, {nameB} {wins(false)}</b><br /><span className='text-sm text-muted'>Maps won, worked out from the scores above.</span></p>
      <div>
        <div className='flex flex-wrap gap-3'>
          <button disabled={busy || uploads > 0} aria-busy={busy} className={primaryButton}>{busy ? 'Sending…' : 'Send result'}</button>
          {submission && <button type='button' onClick={onDone} className={plainButton}>Cancel</button>}
        </div>
        <p className='mt-2 text-sm text-muted'>The other manager confirms it, and then it is final.</p>
        {problem}
      </div>
    </form>
  );
}

function Result({ room, reload, onDispute }: PartProps & { onDispute: () => void }) {
  const { busy, send, problem } = useSend(reload);
  const [editing, setEditing] = useState(false);
  const { match: m, submission: sent, teamId } = room;
  const known = useReadings(m.id, !teamId, sent?.version);
  const rules = <p className='mb-5 text-muted'>Highest score on one map: Hardpoint {MAP_SCORE_LIMITS.Hardpoint}, Search and Destroy {MAP_SCORE_LIMITS['Search and Destroy']}, Control {MAP_SCORE_LIMITS.Control}.</p>;
  if (!m.teamA || !m.teamB) return <p className='text-muted'>Results open once both teams are known.</p>;
  const total = <p className='mb-4 font-display text-lg font-bold text-fg wrap-anywhere'>{m.teamA.name} <span className='tabular-nums'>{m.scoreA}</span>, {m.teamB.name} <span className='tabular-nums'>{m.scoreB}</span></p>;
  const pictures = sent && <div className='flex flex-wrap gap-x-6'>{sent.games.map(g => <div key={g.game} className='mt-4'><h3 className='text-sm font-bold text-fg'>Map {g.game}</h3><Screenshots urls={g.screenshots} /><SentNumbers game={g.game} teams={[m.teamA!, m.teamB!]} known={known} /></div>)}</div>;
  if (room.final) return <>{total}<Games room={room} games={room.games} />{pictures}<p className='mt-4 text-muted'>This result is final.</p></>;
  if (sent && !editing) {
    const [own, other] = sent.teamId === m.teamA.id ? [m.teamA.name, m.teamB.name] : [m.teamB.name, m.teamA.name];
    const mine = sent.teamId === teamId;
    const disputed = m.status === 'disputed' || room.disputes.some(isOpen);
    const accept = async () => {
      if (!await confirm(`Confirm ${m.teamA!.name} ${m.scoreA}, ${m.teamB!.name} ${m.scoreB}? The result becomes final.`, 'Confirm')) return;
      await send(() => api.post(`/api/manager/matches/${m.id}/confirm`, { version: sent.version }));
    };
    return (
      <>
        {total}
        <Games room={room} games={sent.games} />
        {pictures}
        <p className='mt-4 text-fg'>{disputed ? 'An admin is looking at a dispute about this match. The score waits until they decide.' : mine ? `Waiting for ${other} to confirm your score.` : teamId ? `${own} sent this score. Is it right?` : `${own} sent this score. Waiting for ${other} to confirm it.`}</p>
        {!disputed && teamId && <div className='mt-4 flex flex-wrap gap-3'>
          {mine ? <button type='button' onClick={() => setEditing(true)} className={plainButton}>Change the score</button> : <>
            <button type='button' disabled={busy} onClick={accept} className={primaryButton}>{busy ? 'Saving…' : 'Confirm score'}</button>
            <button type='button' onClick={onDispute} className={plainButton}>It is wrong</button>
          </>}
        </div>}
        {problem}
      </>
    );
  }
  if (!teamId) return <p className='text-muted'>No score has been sent yet.</p>;
  if (!room.canReport) return <p className='text-muted'>{room.ongoing ? 'Scores are closed for this match.' : 'You can send scores while the tournament is being played.'}</p>;
  return <>{rules}<ScoreForm room={room} reload={reload} onDone={() => setEditing(false)} /></>;
}

function DisputeForm({ room, reload, onDone }: PartProps & { onDone: () => void }) {
  const { busy, send, problem } = useSend(reload);
  const { match: m } = room;
  const [game, setGame] = useState('0');
  const [kind, setKind] = useState('');
  const [reason, setReason] = useState('');
  const [shots, setShots] = useState<Shot[]>([]);
  const [uploading, setUploading] = useState(false);
  const known: { game: number; map: string }[] = room.final ? room.games : room.submission?.games ?? (room.pickBan?.done ? stateOf(room.pickBan).games : []);
  const maps = modesFor(m.bestOf).map((mode, i) => [String(i + 1), `Map ${i + 1}: ${[known.find(g => g.game === i + 1)?.map, mode].filter(Boolean).join(', ')}`] as [string, string]);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (await send(() => api.post(`/api/manager/matches/${m.id}/disputes`, { game: Number(game), kind, reason, screenshots: shots.map(s => s.path) }))) onDone();
  };
  return (
    <form onSubmit={save} className='space-y-5'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <Select label='What is the problem?' required value={kind} onChange={setKind} options={[['', 'Choose'], ...DISPUTE_KINDS]} />
        <Select label='Which map?' value={game} onChange={setGame} options={[['0', 'The whole match'], ...maps]} />
      </div>
      <TextArea label='What happened?' required rows={4} maxLength={MAX_REASON} value={reason} onChange={setReason} hint='Name the player, and the item if one was used.' />
      <ScreenshotPicker matchId={m.id} shots={shots} onChange={setShots} onBusy={setUploading} />
      <div>
        <div className='flex flex-wrap gap-3'>
          <button disabled={busy || uploading} aria-busy={busy} className={primaryButton}>{busy ? 'Sending…' : 'Send dispute'}</button>
          <button type='button' onClick={onDone} className={plainButton}>Cancel</button>
        </div>
        {problem}
      </div>
    </form>
  );
}

function Disputes({ room, reload, open, setOpen }: PartProps & { open: boolean; setOpen: (open: boolean) => void }) {
  const canRaise = Boolean(room.teamId && room.match.teamA && room.match.teamB) && !['bye', 'locked', 'cancelled'].includes(room.match.status) && !room.disputes.some(d => d.teamId === room.teamId && isOpen(d));
  return (
    <div className='mt-6 border-t border-line pt-6'>
      <h3 className='mb-3 font-display text-lg font-bold text-fg'>Disputes</h3>
      {room.disputes.length > 0 && <ul className='mb-5 divide-y divide-line'>{room.disputes.map(d => (
        <li key={d.id} className='py-4 first:pt-0'>
          <p className='flex flex-wrap items-center justify-between gap-2'><b className='text-fg'>{kindName(d.kind)}, {d.game ? `map ${d.game}` : 'the whole match'}</b><span className={`tag bg-raised ${isOpen(d) ? 'text-warn' : 'text-muted'}`}>{DECISION[d.status] ?? d.status}</span></p>
          <p className='mt-1 text-sm text-muted'>{d.teamName}, {formatDateTime(d.createdAt)}</p>
          <p translate='no' className='mt-2 whitespace-pre-line text-fg wrap-anywhere'>{d.reason}</p>
          <Screenshots urls={d.screenshots} />
          {d.resolution && <div className='mt-3 bg-raised p-3 text-fg wrap-anywhere'><b>Admin’s decision</b><p translate='no' className='whitespace-pre-line'>{d.resolution}</p></div>}
        </li>
      ))}</ul>}
      {open && canRaise ? <DisputeForm room={room} reload={reload} onDone={() => setOpen(false)} /> : canRaise ? <>
        <p className='mb-4 text-muted'>Wrong score, a banned item, or a player who should not have played? Tell the admins and attach your screenshots.</p>
        <button type='button' onClick={() => setOpen(true)} className={plainButton}>Raise a dispute</button>
      </> : !room.disputes.length && <p className='text-muted'>No disputes about this match.</p>}
    </div>
  );
}

function Chat({ room, reload }: PartProps) {
  const { busy, send, problem } = useSend(reload);
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const { match: m, messages, teamId } = room;
  const last = messages[messages.length - 1]?.id;
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [last]);
  const nameOf = (id: string) => (m.teamA?.id === id ? m.teamA.name : m.teamB?.name) ?? '';
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() && await send(() => api.post(`/api/manager/matches/${m.id}/messages`, { body: text }))) setText('');
  };
  return (
    <div className={`${panel} flex flex-col`}>
      {/* Reachable by keyboard, so it can be scrolled. */}
      <ol ref={list} tabIndex={0} aria-label='Messages' aria-live='polite' className='flex h-96 flex-col gap-3 overflow-y-auto p-4'>
        {!messages.length && <li className='m-auto text-center text-muted'>No messages yet.</li>}
        {messages.map(x => (
          <li key={x.id} className={`max-w-[85%] p-3 ${x.teamId === teamId ? 'self-end bg-violet text-white' : 'self-start bg-raised text-fg'}`}>
            <p className='text-sm font-bold wrap-anywhere'>{nameOf(x.teamId)}</p>
            <p translate='no' className='whitespace-pre-line wrap-anywhere'>{x.body}</p>
            <p className='mt-1 text-xs opacity-80'>{formatDateTime(x.createdAt)}</p>
          </li>
        ))}
      </ol>
      <div className='border-t border-line p-4'>
        {teamId && m.teamA && m.teamB && <form onSubmit={submit} className='flex items-end gap-2'>
          <Input label='Message' hideLabel placeholder='Message the other manager' className='flex-1' maxLength={MAX_MESSAGE} autoComplete='off' value={text} onChange={setText} />
          <button disabled={busy || !text.trim()} className={primaryButton}>Send</button>
        </form>}
        {problem}
        <p className='mt-2 text-sm text-muted'>Only the two managers and the tournament’s admins can read this.</p>
      </div>
    </div>
  );
}

function RoomView({ matchId, staff }: { matchId: string; staff: boolean }) {
  const { data: room, failed, reload } = useLoad<Room>(`/api/${staff ? 'admin' : 'manager'}/matches/${encodeURIComponent(matchId)}/room`, 4000);
  const [view, setView] = useState<'match' | 'chat'>('match');
  const [disputing, setDisputing] = useState(false);
  const seen = useRef('');
  const dispute = useRef<HTMLDivElement>(null);
  if (!room) return <Waiting failed={failed} onRetry={reload} />;
  const { match: m, messages, teamId } = room;
  const last = messages[messages.length - 1];
  if (view === 'chat' && last) seen.current = last.id;
  // What was there when the page opened is not new.
  if (!seen.current) seen.current = last?.id ?? 'none';
  const unread = Boolean(last && last.id !== seen.current && last.teamId !== teamId);
  const side = (team: Room['match']['teamA']) => <div className='flex min-w-0 flex-1 flex-col items-center gap-3 text-center'><Logo name={team?.name ?? 'TBD'} url={team?.logoUrl} size='h-16 w-16 sm:h-20 sm:w-20' /><b className='w-full font-display text-sm wrap-anywhere sm:text-xl'>{team?.name ?? 'TBD'}</b></div>;
  const scored = room.final || Boolean(room.submission);
  return (
    <>
      <BackLink to={`/tournaments/${m.tournamentId}`}>{m.tournamentName}</BackLink>
      <section style={versusColors(m.teamA?.name, m.teamB?.name)} className='versus on-brand mb-6 p-5 text-fg sm:p-8'>
        <h1 className='text-center font-display text-xl font-bold sm:text-3xl'>Match room</h1>
        <p className='mt-1 mb-6 text-center'>{m.roundName}, best of {m.bestOf}{m.scheduledAt && <><br />{formatDateTime(m.scheduledAt)}</>}</p>
        <div className='flex items-start justify-between gap-3'>
          {side(m.teamA)}
          <div className='shrink-0 pt-4 text-center'><p className='font-display text-3xl font-extrabold tabular-nums uppercase sm:text-5xl'>{scored ? `${m.scoreA} : ${m.scoreB}` : 'vs'}</p><p className='mt-2 text-sm font-bold'>{statusLabel(m.status)}</p></div>
          {side(m.teamB)}
        </div>
      </section>
      {failed && <p role='alert' className='mb-4 font-semibold text-accent'>{failed}</p>}
      <div role='group' aria-label='Show' className='choices mb-6 lg:hidden!'>
        <button type='button' aria-pressed={view === 'match'} onClick={() => setView('match')} className='choice'>Maps and result</button>
        <button type='button' aria-pressed={view === 'chat'} onClick={() => setView('chat')} className='choice'>{unread ? 'Chat, new message' : 'Chat'}</button>
      </div>
      <div className='gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start'>
        <div className={`min-w-0 space-y-8 ${view === 'match' ? '' : 'hidden lg:block'}`}>
          <section aria-label='Pick and ban'><h2 className={title}>Pick and ban</h2><Maps room={room} reload={reload} /></section>
          <section aria-label='Result'><h2 className={title}>Result</h2>
            <div className={`${panel} p-5 sm:p-6`}>
              <Result room={room} reload={reload} onDispute={() => { setDisputing(true); dispute.current?.scrollIntoView({ block: 'start' }); }} />
              <div ref={dispute} className='scroll-mt-28'><Disputes room={room} reload={reload} open={disputing} setOpen={setDisputing} /></div>
            </div>
          </section>
          <Link to={`/matches/${m.id}`} className='text-link'>Public match page</Link>
        </div>
        <section aria-label='Chat' className={view === 'chat' ? '' : 'hidden lg:block'}><h2 className={title}>Chat</h2><Chat room={room} reload={reload} /></section>
      </div>
    </>
  );
}

// `manager` is null until the site knows who is signed in.
export function MatchRoomPage({ matchId, isStaff, manager, onSignIn }: { matchId: string; isStaff: boolean; manager: boolean | null; onSignIn: () => void }) {
  if (manager === null) return <Waiting failed='' onRetry={() => {}} />;
  if (manager || isStaff) return <RoomView matchId={matchId} staff={!manager} />;
  return (
    <section className={`${panel} max-w-3xl p-5 sm:p-8`}>
      <h1 className='font-display text-2xl font-bold text-fg sm:text-4xl'>Match room</h1>
      <p className='mt-3 max-w-[60ch] text-muted'>The two team managers pick and ban maps, chat, send the score of each map and raise disputes here. Sign in with your team’s manager account.</p>
      <div className='mt-5 flex flex-wrap gap-3'><button type='button' onClick={onSignIn} className={primaryButton}>Team manager sign-in</button><Link to={`/matches/${matchId}`} className={plainButton}>Public match page</Link></div>
    </section>
  );
}
