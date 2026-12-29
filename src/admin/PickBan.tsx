import { confirm } from '../components/confirm';
import { useState } from 'react';
import { DEFAULT_POOLS, MODES, stateOf, type Mode, type PickBan, type Pools } from '../../backend/features/pick-ban-rules';
import { Input, Select } from '../components/ui';
import { SetMaps } from '../features/PickBanPage';
import { plainButton, primaryButton } from '../features/ui';
import { api } from '../lib/api';
import { adminPath } from '../lib/navigation';
import { Link } from '../lib/router';
import type { Match, Tournament } from '../lib/types';
import { Block, Button, useAdmin, useForm } from './kit';

export type PickBans = { on: boolean; pickBans: PickBan[] };
type Told = { name: string; told: 'emailed' | 'email-failed' | 'no-manager' };

const toText = (pools: Pools) => Object.fromEntries(MODES.map(mode => [mode, pools[mode].join(', ')])) as Record<Mode, string>;

// Whether a tournament uses pick and ban, and the maps teams choose from.
export function PickBanSettings({ tournament: t }: { tournament: Tournament }) {
  const { run, refresh, busy } = useAdmin();
  const { values, field, setValues } = useForm(toText(t.mapPools ?? DEFAULT_POOLS));
  const on = Boolean(t.mapPools);
  const save = async (pools: Record<string, string[]> | null, done: string) => { if (await run(() => api.put(`/api/admin/tournaments/${t.id}/map-pools`, { pools }), done)) refresh(); };
  const turnOn = () => save(Object.fromEntries(MODES.map(mode => [mode, values[mode].split(',')])), on ? 'Maps saved. Pick and bans that are already open keep their maps.' : 'Pick and ban is on for this tournament.');
  return (
    <Block title={on ? 'Pick and ban is on' : 'Pick and ban is off'} text={on ? 'Team managers open it from their match in the bracket, or you can open it from the Matches section. They take turns from their own accounts.' : 'Turn it on to let the two team managers choose the maps before each match.'}>
      <form onSubmit={e => { e.preventDefault(); turnOn(); }} className='space-y-4'>
        <p className='text-sm text-muted'>Separate maps with commas.</p>
        {MODES.map(mode => <Input key={mode} label={mode} required {...field(mode)} />)}
        <div className='flex flex-wrap gap-2'>
          <button disabled={busy} className={on ? plainButton : primaryButton}>{on ? 'Save maps' : 'Turn on pick and ban'}</button>
          <Button onClick={() => setValues(toText(DEFAULT_POOLS))}>Use the usual maps</Button>
          {on && <Button danger onClick={async () => { if (await confirm('Turn off pick and ban for this tournament? Ones that are already open carry on.')) save(null, 'Pick and ban is off for this tournament.'); }}>Turn off</Button>}
        </div>
      </form>
    </Block>
  );
}

function told(teams: Told[]) {
  const names = (kind: Told['told']) => teams.filter(t => t.told === kind).map(t => t.name).join(' and ');
  return [
    names('emailed') && `We emailed the manager of ${names('emailed')}.`,
    names('no-manager') && `${names('no-manager')} has no team manager account, so nobody can choose for that team. An owner can add one under Team managers.`,
    names('email-failed') && `The email to ${names('email-failed')} did not go out. Tell them to sign in and open Pick and ban.`,
  ].filter(Boolean).join(' ');
}

// Opens the pick and ban of one match, and shows how far it is.
export function MatchPickBan({ match: m, state, onChange }: { match: Match; state: PickBans; onChange: () => void }) {
  const { run, sections } = useAdmin();
  const [first, setFirst] = useState('');
  const [notice, setNotice] = useState('');
  const pickBan = state.pickBans.find(p => p.matchId === m.id);
  const beforePlay = ['scheduled', 'check-in', 'ready'].includes(m.status);
  if (!pickBan && (!beforePlay || !state.on)) {
    return beforePlay && sections.includes('tournaments') ? <p className='text-sm text-muted'>This tournament does not use pick and ban. <Link to={adminPath('tournaments', m.tournamentId)} className='text-link'>Turn it on</Link></p> : null;
  }
  const open = async () => {
    if (pickBan && !await confirm('Start this pick and ban again? The choices made so far are cleared, and both managers are emailed again.')) return;
    const result = await run(() => api.post<{ teams: Told[] }>(`/api/admin/matches/${m.id}/pick-ban`, { first }), 'Pick and ban is live.');
    if (!result) return;
    setNotice(told(result.data.teams));
    onChange();
  };
  const close = async () => {
    if (!await confirm('Close this pick and ban? The choices are deleted.')) return;
    if (await run(() => api.delete(`/api/admin/matches/${m.id}/pick-ban`), 'Pick and ban closed.')) { setNotice(''); onChange(); }
  };
  const next = pickBan && stateOf(pickBan).next;
  return (
    <section className='space-y-4'>
      <div>
        <h3 className='font-bold text-fg'>Pick and ban</h3>
        <p className='mt-1 text-muted'>{!pickBan ? 'Not open yet. Either team manager can open it from the match room, or you can. Opening it here emails both.' : next ? `Live. Waiting for ${pickBan.teams[next.team].name}.` : 'The maps are set.'}</p>
      </div>
      {notice && <p role='status' className='border border-line p-3 text-fg'>{notice}</p>}
      {pickBan?.done && <SetMaps pickBan={pickBan} />}
      {beforePlay && <div className='flex flex-wrap items-end gap-3'>
        <div className='min-w-0 flex-1 basis-52 sm:max-w-xs'><Select label='Who goes first' value={first} onChange={setFirst} options={[['', 'Coin toss'], [m.teamAId!, m.teamAName!], [m.teamBId!, m.teamBName!]]} /></div>
        <Button onClick={open}>{pickBan ? 'Start again' : 'Open pick and ban'}</Button>
        {pickBan && <Button danger onClick={close}>Close it</Button>}
      </div>}
    </section>
  );
}
