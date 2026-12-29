import { useState } from 'react';
import { stateOf, type PickBan, type Step } from '../../backend/features/pick-ban-rules';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { roomPath } from '../components/ui';
import { Heading, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type TeamPickBan = PickBan & { tournamentName: string; roundName: string };
type Loaded = { teamId: string; pickBans: TeamPickBan[] };

const MINE = '/api/manager/pick-bans';
const VERB = { ban: 'bans', pick: 'picks', side: 'chooses a side on' };
const MY_TURN = { ban: 'Your turn: ban a map', pick: 'Your turn: pick a map', side: 'Your turn: choose your side on' };

export function SetMaps({ pickBan: { teams, ...rest } }: { pickBan: PickBan }) {
  return <ol className='divide-y divide-line'>{stateOf(rest).games.map(g => (
    <li key={g.game} className='flex flex-wrap justify-between gap-x-4 py-3'><span className='font-semibold text-fg'>Game {g.game}: {g.map}</span><span className='text-muted'>{g.mode}{g.sideBy !== null && `, ${teams[g.sideBy].name} on ${g.side}`}</span></li>
  ))}</ol>;
}

// `inRoom` leaves out what the match room already says above it.
export function Board({ pickBan, teamId, inRoom = false, onChange }: { pickBan: TeamPickBan; teamId: string; inRoom?: boolean; onChange: () => void }) {
  const [selected, setSelected] = useState({ turn: 0, option: '' });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const [copied, setCopied] = useState('');
  const { teams, choices } = pickBan;
  // Dropped when the turn moves on, for example from another device.
  const chosen = selected.turn === choices.length ? selected.option : '';
  const { next, available, games, log } = stateOf(pickBan);
  const mapFor = (game: number) => games.find(g => g.game === game)?.map;
  const mine = Boolean(next) && teams[next!.team].id === teamId;

  const save = async () => {
    setSaving(true);
    setFailed('');
    try {
      await api.post(`${MINE}/${pickBan.id}/choices`, { turn: choices.length, choice: chosen });
    } catch (e) {
      setFailed((e as Error).message);
    }
    setSelected({ turn: 0, option: '' });
    setSaving(false);
    onChange();
  };
  const summary = [`${teams[0].name} vs ${teams[1].name}, best of ${pickBan.bestOf}`, ...games.map(g => `Game ${g.game}: ${g.mode}, ${g.map}${g.sideBy === null ? '' : ` (${teams[g.sideBy].name}: ${g.side})`}`)].join('\n');
  const copy = () => navigator.clipboard.writeText(summary).then(() => setCopied('Copied.'), () => setCopied('Copying is blocked in this browser.'));
  const said = (step: Step, choice: string, automatic: boolean) => automatic ? `${choice} is the last ${step.mode} map left`
    : step.action === 'side' ? `${teams[step.team].name} takes ${choice} on ${mapFor(step.game)}` : `${teams[step.team].name} ${VERB[step.action]} ${choice} (${step.mode})`;

  return (
    <article className={`${panel} p-5 sm:p-6`}>
      {!inRoom && <div className='mb-5 border-b border-line pb-5'>
        <h2 className='font-display text-xl font-bold text-fg wrap-anywhere'>{teams[0].name} vs {teams[1].name}</h2>
        <p className='mt-1 text-muted'>{pickBan.tournamentName}, {pickBan.roundName}, best of {pickBan.bestOf}</p>
      </div>}
      <div>
        {!next ? <>
          <h3 className='font-display text-lg font-bold text-fg'>Maps are set</h3>
          <SetMaps pickBan={pickBan} />
          <button type='button' onClick={copy} className={`${plainButton} mt-3`}>Copy result</button>{copied && <span role='status' className='ms-3 text-sm text-muted'>{copied}</span>}
        </> : <>
          <p className='text-sm text-muted'>{next.mode}</p>
          <h3 aria-live='polite' className='font-display text-lg font-bold text-fg wrap-anywhere'>
            {mine ? `${MY_TURN[next.action]}${next.action === 'side' ? ` ${mapFor(next.game)}` : ''}` : `${teams[next.team].name} ${VERB[next.action]} ${next.action === 'side' ? mapFor(next.game) : 'a map'}`}
          </h3>
          {!teamId ? null : mine ? <>
            <div className='mt-4 flex flex-wrap gap-3'>{available.map(option => <button key={option} type='button' disabled={saving} aria-pressed={chosen === option} onClick={() => setSelected({ turn: choices.length, option })} className={`${chosen === option ? primaryButton : plainButton} min-h-14 flex-1 basis-36`}>{option}</button>)}</div>
            <button type='button' disabled={!chosen || saving} onClick={save} className={`${primaryButton} mt-5 w-full sm:w-auto`}>{saving ? 'Saving…' : chosen ? `Confirm ${chosen}` : 'Choose one, then confirm'}</button>
            <p className='mt-2 text-sm text-muted'>You cannot change it after you confirm.</p>
          </> : <p className='mt-2 text-muted'>Waiting for the other team. This page updates by itself.</p>}
        </>}
        {failed && <p role='alert' className='mt-3 text-accent'>{failed}</p>}
      </div>
      {log.length > 0 && next && <div className='mt-6'><h3 className='mb-2 font-display font-bold text-fg'>So far</h3><ol className='space-y-1 text-muted'>{log.map(({ step, choice, automatic }, i) => <li key={i}>{said(step, choice, automatic)}</li>)}</ol></div>}
    </article>
  );
}

function MyPickBans() {
  const { data, failed, reload } = useLoad<Loaded>(MINE, 4000);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  if (!data.pickBans.length) return <Nothing>No pick and ban is open for your team. We email you when one goes live, and it appears here.</Nothing>;
  return <div className='space-y-6'>
    {failed && <p role='alert' className='text-accent'>{failed}</p>}
    {data.pickBans.map(p => <Board key={p.id} pickBan={p} teamId={data.teamId} onChange={reload} />)}
  </div>;
}

export function PickBanPage({ manager, onSignIn }: { manager: boolean | null; onSignIn: () => void }) {
  return (
    <div className='max-w-3xl'>
      <Heading title='Pick and ban'>Team managers take turns to ban and pick the maps before a match, each on their own device.</Heading>
      {manager === null ? <Waiting failed='' onRetry={() => {}} /> : manager ? <MyPickBans /> : (
        <section className={`${panel} p-5 sm:p-6`}>
          <h2 className='font-display text-xl font-bold text-fg'>For team managers</h2>
          <p className='mt-2 max-w-[60ch] text-muted'>Sign in with your team’s manager account to take your turn. When a pick and ban goes live, we email the managers of both teams.</p>
          <p className='mt-2 max-w-[60ch] text-muted'>Only the two teams can see it while it is open. The maps appear on the match page once they are set.</p>
          <div className='mt-5 flex flex-wrap gap-3'><button type='button' onClick={onSignIn} className={primaryButton}>Team manager sign-in</button><Link to='/manager' className={plainButton}>Apply for an account</Link></div>
        </section>
      )}
    </div>
  );
}

// Shown to a signed-in manager on every other page while a pick and ban is open.
export function PickBanNotice() {
  const { data } = useLoad<Loaded>(MINE, 20000);
  const open = (data?.pickBans ?? []).filter(p => !p.done);
  if (!open.length) return null;
  return (
    <div className='container pt-6'>
      <ul role='status' className='space-y-3'>{open.map(p => {
        const { next } = stateOf(p);
        return (
          <li key={p.id} className={`${panel} flex flex-wrap items-center justify-between gap-3 border border-accent px-5 py-4`}>
            <span className='min-w-0 flex-1 basis-56 wrap-anywhere text-fg'><b>Pick and ban is live</b><br />{p.teams[0].name} vs {p.teams[1].name}{p.teams[next!.team].id === data!.teamId && ', your turn'}</span>
            <Link to={roomPath(p.matchId)} className='button'>Open pick and ban</Link>
          </li>
        );
      })}</ul>
    </div>
  );
}
