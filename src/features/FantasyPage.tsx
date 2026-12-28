import { useState } from 'react';
import { t as translate } from '../i18n';
import { api } from '../lib/api';
import { siteUrl } from '../lib/site';
import { splitColors } from '../lib/team-colors';
import { FANTASY_POINTS, MAX_PER_TEAM, SQUAD_SIZE, type SquadStanding } from '../../backend/features/player-rules';
import { FanForm, useFan, type Fan } from './fan';
import { FanTable } from './FanTable';
import { share, squadPicture } from './share';
import { formatDay, Heading, Logo, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

type Team = { id: string; name: string; logoUrl: string; players: { id: string; name: string; role: string }[] };
type Tournament = { id: string; name: string; date: string | null; open: boolean; squads: number; mine: string[] | null; teams: Team[] };
type Standings = { scored: boolean; top: SquadStanding[]; me: SquadStanding | null; players: { id: string; name: string; points: number }[] };

function Builder({ tournament: t, fan, onFan, onSaved }: { tournament: Tournament; fan: Fan | null | undefined; onFan: (fan: Fan) => void; onSaved: () => void }) {
  const [picked, setPicked] = useState<string[]>(t.mine ?? []);
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState('');
  const all = t.teams.flatMap(team => team.players.map(p => ({ ...p, team: team.name, teamId: team.id })));
  // A player who has left the tournament drops out of the squad being edited.
  const squad = picked.flatMap(id => all.find(p => p.id === id) ?? []);
  const saved = t.mine?.length === squad.length && squad.every(p => t.mine!.includes(p.id));
  const toggle = (p: (typeof all)[number]) => { setMessage(''); setPicked(squad.some(x => x.id === p.id) ? squad.filter(x => x.id !== p.id).map(x => x.id) : [...squad.map(x => x.id), p.id]); };
  const save = async () => {
    try {
      await api.put(`/api/fan/fantasy/${t.id}`, { playerIds: squad.map(p => p.id) });
      onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const picture = async (send: boolean) => {
    const blob = await squadPicture(fan!.displayName, t.name, squad.map(p => ({ name: p.name, team: p.team })));
    if (!blob) return;
    if (send) return setMessage(await share(translate(`My Gamersify fantasy squad for ${t.name}`), siteUrl('/fantasy'), [new File([blob], 'gamersify-squad.png', { type: 'image/png' })]));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'gamersify-squad.png';
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return <>
    <section aria-label='Your squad' className={`${panel} mb-6 p-4 sm:p-6`}>
      <div className='mb-4 flex flex-wrap items-baseline justify-between gap-2'><h2 className='font-display text-xl font-extrabold text-fg'>Your squad</h2><span className='text-muted'>{squad.length} of {SQUAD_SIZE} players</span></div>
      <ol className='grid gap-2 sm:grid-cols-5'>{Array.from({ length: SQUAD_SIZE }, (_, i) => { const p = squad[i]; return <li key={i}>{p
        ? <button type='button' onClick={() => toggle(p)} aria-label={`Remove ${p.name}`} style={{ background: splitColors(p.team, 160, 62) }} className='flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl p-4 text-start text-white sm:min-h-40 sm:flex-col sm:items-start'><b className='font-display wrap-anywhere'>{p.name}</b><span className='text-sm font-semibold'>{p.team}</span></button>
        : <span className='grid min-h-16 w-full place-items-center rounded-2xl border-2 border-dashed border-line text-muted sm:min-h-40'>Player {i + 1}</span>}</li>; })}</ol>
      <div className='mt-4 flex flex-wrap gap-3'>
        <button type='button' disabled={squad.length !== SQUAD_SIZE || saved} onClick={() => (fan ? save() : setJoining(true))} className={primaryButton}>{saved ? 'Squad saved' : 'Save squad'}</button>
        {fan && saved && <><button type='button' onClick={() => picture(true)} className={plainButton}>Share my squad</button><button type='button' onClick={() => picture(false)} className={plainButton}>Save as a picture</button></>}
      </div>
      {(message || saved) && <p role='status' className='mt-3 text-fg'>{message || 'You can change your squad until the first match starts.'}</p>}
    </section>
    {joining && !fan && <div className='mb-6 max-w-lg'><FanForm title='Save your squad' onDone={next => { onFan(next); setJoining(false); save(); }}>A free account keeps your squad and puts you on the table.</FanForm></div>}
    <div className='grid gap-4 md:grid-cols-2'>{t.teams.map(team => {
      const count = squad.filter(p => p.teamId === team.id).length;
      return <section key={team.id} className={`${panel} min-w-0 p-4`}>
        <h3 className='mb-3 flex items-center gap-3 font-display font-bold text-fg'><Logo name={team.name} url={team.logoUrl} /><span className='min-w-0 truncate'>{team.name}</span></h3>
        <div className='flex flex-wrap gap-2'>{team.players.map(p => { const on = squad.some(x => x.id === p.id); return <button key={p.id} type='button' aria-pressed={on} disabled={!on && (squad.length >= SQUAD_SIZE || count >= MAX_PER_TEAM)} onClick={() => toggle(all.find(x => x.id === p.id)!)} className={`min-h-11 max-w-full truncate rounded-xl px-4 font-semibold disabled:opacity-40 ${on ? 'bg-brand text-white' : 'bg-raised text-fg hover:outline-2 hover:outline-line'}`}>{p.name}</button>; })}</div>
      </section>;
    })}</div>
  </>;
}

function Table({ tournament: t, fanId }: { tournament: Tournament; fanId?: string }) {
  const { data, failed, reload } = useLoad<Standings>(`/api/public/fantasy/${t.id}`, 60000);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  return <>
    {!data.scored && <p className={`${panel} mb-4 p-4 text-muted`}>Points appear once player stats from the first match are in.</p>}
    {data.players.length > 0 && <section className={`${panel} mb-6 p-5`}><h2 className='font-display text-lg font-bold text-fg'>Your squad</h2><ul className='mt-3 divide-y divide-line'>{data.players.map(p => <li key={p.id} className='flex justify-between gap-3 py-2 text-fg'><span className='truncate'>{p.name}</span><b className='tabular-nums'>{p.points}</b></li>)}</ul></section>}
    <FanTable top={data.top} me={data.me} fanId={fanId} empty='Nobody has picked a squad yet. Be the first.' />
  </>;
}

export function FantasyPage() {
  const { fan, setFan } = useFan();
  const { data, failed, reload } = useLoad<{ tournaments: Tournament[] }>('/api/public/fantasy');
  const [chosen, setChosen] = useState('');
  const [view, setView] = useState<'squad' | 'table' | null>(null);
  const t = data?.tournaments.find(x => x.id === chosen) ?? data?.tournaments[0];
  const showing = t && !t.open ? 'table' : view ?? 'squad';
  return (
    <div>
      <Heading title='Fantasy'>Pick five real players before a tournament starts. They score for you in every match they play. Free to play.</Heading>
      <dl className='mb-6 flex flex-wrap gap-2'>{[['Kill', FANTASY_POINTS.kill], ['Assist', FANTASY_POINTS.assist], ['Death', FANTASY_POINTS.death]].map(([k, v]) => <div key={k} className={`${panel} flex items-baseline gap-2 px-4 py-2`}><dt className='text-muted'>{k}</dt><dd className='font-display font-bold text-fg'>{Number(v) > 0 && '+'}{v}</dd></div>)}<div className={`${panel} px-4 py-2 text-muted`}>Up to {MAX_PER_TEAM} players from one team</div></dl>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !t ? <Nothing>Squads open here as soon as a tournament has teams with players.</Nothing> : <>
        <div className='mb-6 flex flex-wrap items-end gap-3'>
          {data.tournaments.length > 1 ? <div role='group' aria-label='Tournament' className='flex flex-wrap gap-2'>{data.tournaments.map(x => <button key={x.id} type='button' aria-pressed={x.id === t.id} onClick={() => { setChosen(x.id); setView(null); }} className='choice max-w-full truncate'>{x.name}</button>)}</div> : <h2 className='font-display text-xl font-bold text-fg'>{t.name}</h2>}
        </div>
        <p className='mb-4 text-muted'>{t.open ? `Squads lock when the first match starts${t.date ? `. The tournament begins ${formatDay(t.date)}` : ''}.` : 'Squads are locked for this tournament.'} <span>{t.squads} {t.squads === 1 ? 'fan has' : 'fans have'} picked a squad.</span></p>
        {t.open && <div role='group' aria-label='Show' className='mb-6 flex flex-wrap gap-2'>{([['squad', 'Pick my squad'], ['table', 'Leaderboard']] as const).map(([k, v]) => <button key={k} type='button' aria-pressed={showing === k} onClick={() => setView(k)} className='choice'>{v}</button>)}</div>}
        {showing === 'squad' ? <Builder key={`${t.id}-${t.mine}`} tournament={t} fan={fan} onFan={setFan} onSaved={reload} /> : <Table key={t.id} tournament={t} fanId={fan?.id} />}
      </>}
    </div>
  );
}
