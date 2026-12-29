import { confirm } from '../components/confirm';
import { useState } from 'react';
import { BackLink, Bracket, Choices, Empty, Input, Loading, PageHead, PlayerAvatar, SectionHead, Status } from '../components/ui';
import { Countdown, TournamentPoster } from '../components/match-night';
import { Facts, ModeNav } from '../components/page-parts';
import { RulesetLink, RulesetSection } from '../components/ruleset';
import { t as translate } from '../i18n';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { FanForm, useFan } from './fan';
import { asMatch, mapLabel, matchLength, type SoloMap, type SoloMatch, type SoloPlayer, type SoloTournament } from './solo';
import { panel, plainButton, primaryButton, useLoad, Waiting } from './ui';

const stages: Record<string, string> = { open: 'registration', playing: 'ongoing', finished: 'completed' };

// Places left empty no longer matter once the bracket is drawn.
const placesIn = (t: SoloTournament) => (t.status === 'registration' ? t.maxPlayers : t.playerCount);

export function SoloPage() {
  const [stage, setStage] = useState('all');
  const { data, failed, reload } = useLoad<{ tournaments: SoloTournament[] }>('/api/public/solo');
  const shown = data?.tournaments.filter(t => stage === 'all' || t.status === stages[stage]) ?? [];
  return (
    <div>
      <ModeNav mode='solo' path='/solo' />
      <PageHead title='Solo tournaments' subtitle='One player against one player. Lose a match and you are out; win them all and you are champion.'>
        <Choices label='Stage' value={stage} onChange={setStage} options={[['all', 'All'], ['open', 'Open to enter'], ['playing', 'In progress'], ['finished', 'Finished']]} />
      </PageHead>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : shown.length ? (
        <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
          {shown.map(t => (
            <li key={t.id} className='grid'>
              <TournamentPoster to={`/solo/${t.id}`} unit='players' tournament={{ ...t, format: `1v1 knockout, ${matchLength(t.maps.every).toLowerCase()}`, bracketSize: placesIn(t), participants: Array(t.playerCount).fill(0) }} />
            </li>
          ))}
        </ul>
      ) : <Empty text={data.tournaments.length ? 'No solo tournaments at this stage.' : 'New solo tournaments are listed here when they open.'} />}
    </div>
  );
}

function Entry({ tournament: t, entered, onChange }: { tournament: SoloTournament; entered: SoloPlayer | undefined; onChange: () => void }) {
  const { fan, setFan } = useFan();
  const [values, setValues] = useState({ inGameName: '', uid: '', contact: '', country: '' });
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof values) => ({ value: values[key], onChange: (value: string) => setValues(v => ({ ...v, [key]: value })) });
  const send = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage('');
    try { await action(); } catch (e) { setMessage((e as Error).message); }
    setBusy(false);
    onChange();
  };
  const url = `/api/fan/solo/${t.id}/enter`;
  const problem = message && <p role='alert' className='text-fg'>{message}</p>;
  if (entered) {
    return (
      <section className={`${panel} space-y-3 p-5 sm:p-6`}>
        <h2 className='font-display text-xl font-bold text-fg'>You are in, {entered.inGameName}</h2>
        <p className='text-muted'>Your first opponent appears here once the host draws the bracket.</p>
        {problem}
        <button type='button' disabled={busy} onClick={async () => { if (await confirm(translate(`Leave ${t.name}? Someone else can take your place.`), 'Leave')) send(() => api.delete(url)); }} className={plainButton}>Leave the tournament</button>
      </section>
    );
  }
  if (t.playerCount >= t.maxPlayers) return <section className={`${panel} p-5 sm:p-6`}><h2 className='font-display text-xl font-bold text-fg'>Every place is taken</h2><p className='mt-1 text-muted'>Check back, because the host can add more places before the bracket is drawn.</p></section>;
  if (fan === undefined) return null;
  if (!fan && !joining) return <button type='button' onClick={() => setJoining(true)} className={primaryButton}>Enter this tournament</button>;
  if (!fan) return <FanForm title='Sign in to enter' onDone={next => { setFan(next); onChange(); }}>Enter with your free Gamersify fan account.</FanForm>;
  return (
    <section className={`${panel} p-5 sm:p-6`}>
      <h2 className='font-display text-xl font-bold text-fg'>Enter this tournament</h2>
      <form onSubmit={e => { e.preventDefault(); send(() => api.post(url, values)); }} className='mt-4 space-y-4'>
        <div className='grid gap-4 sm:grid-cols-2'>
          <Input label='In-game name' required maxLength={30} autoComplete='off' {...field('inGameName')} />
          <Input label='CODM player UID (optional)' maxLength={40} autoComplete='off' {...field('uid')} />
          <Input label='WhatsApp or Discord' required maxLength={80} hint={t.organiserName ? `Only ${t.organiserName} and Gamersify see this` : 'Only the host sees this'} {...field('contact')} />
          <Input label='Country (optional)' maxLength={40} autoComplete='country-name' {...field('country')} />
        </div>
        {problem}
        <button disabled={busy} className={primaryButton}>{busy ? 'Entering…' : 'Enter tournament'}</button>
      </form>
    </section>
  );
}

function MapList({ title, maps }: { title: string; maps: SoloMap[] }) {
  return (
    <div className={`${panel} p-5`}>
      <h3 className='font-display text-lg font-bold text-fg'>{title}</h3>
      <p className='text-sm text-muted'>{matchLength(maps)}</p>
      <ol className='mt-3 space-y-2'>{maps.map((m, i) => <li key={i} className='flex gap-3'><span className='w-5 shrink-0 font-display font-bold tabular-nums text-muted'>{i + 1}</span><span className='min-w-0 wrap-anywhere'><b className='text-fg'>{m.map}</b>{m.mode && <span className='text-muted'>, {m.mode}</span>}</span></li>)}</ol>
    </div>
  );
}

type Detail = { tournament: SoloTournament; players: SoloPlayer[]; matches: SoloMatch[]; myPlayerId: string | null };

export function SoloDetail({ id }: { id: string }) {
  const { data, failed, reload } = useLoad<Detail>(`/api/public/solo/${encodeURIComponent(id)}`, 30000);
  const back = <BackLink to='/solo'>All solo tournaments</BackLink>;
  if (!data) return <>{back}{failed ? <Empty text={failed} /> : <Loading text='Loading tournament' />}</>;
  const { tournament: t, players, matches, myPlayerId } = data;
  const me = players.find(p => p.id === myPlayerId);
  const final = matches[matches.length - 1];
  const champion = t.status === 'completed' && players.find(p => p.id === final?.winnerId);
  const mine = matches.filter(m => myPlayerId && [m.playerAId, m.playerBId].includes(myPlayerId));
  const next = mine.find(m => m.status === 'scheduled');
  const opponent = next && (next.playerAId === myPlayerId ? next.playerBName : next.playerAName);
  const facts: [string, string][] = [['Starts', formatDateTime(t.date)], ['Players', t.status === 'registration' ? `${players.length} of ${t.maxPlayers}` : String(players.length)], ['Format', '1v1 knockout'], ['Each match', matchLength(t.maps.every)]];
  if (t.prizePool) facts.push(['Prize', t.prizePool]);
  if (t.organiserName) facts.push(['Organiser', t.organiserName]);
  const played = new Map(matches.map(m => [m.id, m.results?.map(r => `${r.map} ${r.scoreA}–${r.scoreB}`).join(', ')]));
  return (
    <div className='space-y-14'>
      <div>
        {back}
        <div><Status status={t.status} /></div>
        <h1 className='mt-3 font-display text-4xl font-bold wrap-anywhere sm:text-5xl lg:text-6xl'>{t.name}</h1>
        {t.organiserName && <p className='mt-4 max-w-[70ch] text-muted'>This tournament is run by {t.organiserName}, not by Gamersify.</p>}
        {champion && <p className='mt-4 text-xl text-fg'>Champion: <b>{champion.inGameName}</b></p>}
        {t.status === 'registration' && t.date && <div className='on-brand mt-8 max-w-lg'><Countdown to={t.date} /></div>}
        <div className='mt-8'><Facts items={facts} /></div>
        {t.rules && <div className='mt-4'><RulesetLink text={t.rules} /></div>}
      </div>

      {t.status === 'registration' && <div className='max-w-2xl'><Entry tournament={t} entered={me} onChange={reload} /></div>}
      {next && (
        <section className={`${panel} max-w-2xl p-5 sm:p-6`}>
          <h2 className='font-display text-xl font-bold text-fg'>{opponent ? `Your next match: ${opponent}` : 'You are through'}</h2>
          <p className='mt-1 text-muted'>{opponent ? `${next.roundName}. ${matchLength(next.maps)}: ${next.maps.map(mapLabel).join('; ')}.` : `Your ${next.roundName.toLowerCase()} opponent is still being decided.`}</p>
        </section>
      )}

      <section>
        <SectionHead title='Maps' />
        <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-3'>
          <MapList title={t.maps.semi || t.maps.final ? 'Other rounds' : 'Every round'} maps={t.maps.every} />
          {t.maps.semi && <MapList title='Semi-finals' maps={t.maps.semi} />}
          {t.maps.final && <MapList title='Final' maps={t.maps.final} />}
        </div>
      </section>

      <section>
        <SectionHead title='Bracket' />
        <Bracket matches={matches.map(asMatch)} note={m => played.get(m.id) && <p className='mt-2 text-sm text-muted wrap-anywhere'>{played.get(m.id)}</p>} />
      </section>

      <section>
        <SectionHead title='Players' />
        {players.length ? (
          <ul className='grid gap-x-4 bg-panel p-2 sm:grid-cols-2 lg:grid-cols-3'>
            {players.map(p => (
              <li key={p.id} className='flex min-w-0 items-center gap-3 p-3'>
                <PlayerAvatar player={{ inGameName: p.inGameName, role: '' }} /><b className='min-w-0 flex-1 truncate'>{p.inGameName}</b><span className='truncate text-sm text-muted'>{p.country}</span>
              </li>
            ))}
          </ul>
        ) : <Empty text='Nobody has entered yet.' />}
      </section>

      <RulesetSection text={t.rules} />
    </div>
  );
}
