import { useState } from 'react';
import { FINISHES } from '../../backend/features/royale-ranking';
import { Choices, Input } from '../components/ui';
import { useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { FormBlock, useAdmin, useForm } from './kit';

type Settings = { multipliers: Record<string, number>; points: Record<string, number>; royalePoints: Record<string, number> };
const order = ['Champion', 'Final', 'Semifinal', 'Quarterfinal', 'Round of 16', 'Participation'];
const names: Record<string, string> = { Champion: 'Winner', Final: 'Runner-up', Semifinal: 'Out in the semifinal', Quarterfinal: 'Out in the quarterfinal', 'Round of 16': 'Out in the round of 16', Participation: 'Took part' };
const text = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));
const numbers = (values: Record<string, string>) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Number(value)]));

function PointsForm({ settings }: { settings: Settings }) {
  const { run, fail } = useAdmin();
  const points = useForm(text(settings.points));
  const multipliers = useForm(text(settings.multipliers));
  const rank = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  const save = () => {
    if (Number(multipliers.values.General) <= Number(multipliers.values['Tier 2 Only'])) return fail('The General multiplier must be higher than the Tier 2 Only one.');
    run(() => api.put('/api/admin/settings', { points: numbers(points.values), multipliers: numbers(multipliers.values) }), 'Ranking points saved.');
  };
  return (
    <FormBlock title='Multiplayer points for each finish' text='A team gets the points for its finish, times the multiplier for the type of tournament. Changes count for tournaments that finish from now on.' submit='Save ranking points' onSubmit={save}>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
        {Object.keys(points.values).sort((a, b) => rank(a) - rank(b)).map(key => <Input key={key} label={names[key] ?? key} type='number' min='0' step='any' required {...points.field(key)} />)}
      </div>
      <h2 className='pt-3 text-xl font-bold text-fg'>Multipliers</h2>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
        {Object.keys(multipliers.values).map(key => <Input key={key} label={`${key} tournaments`} type='number' min='0' step='any' required {...multipliers.field(key)} />)}
      </div>
    </FormBlock>
  );
}

function RoyalePointsForm({ settings }: { settings: Settings }) {
  const { run } = useAdmin();
  const points = useForm(text(settings.royalePoints));
  const save = () => run(() => api.put('/api/admin/settings', { royalePoints: numbers(points.values) }), 'Battle Royale points saved.');
  return (
    <FormBlock title='Battle Royale points for each final place' text='A team gets these for its final place in a Battle Royale tournament. Changes count for finished tournaments too, so the rankings move straight away.' submit='Save Battle Royale points' onSubmit={save}>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
        {FINISHES.map(({ name }) => <Input key={name} label={name} type='number' min='0' step='any' required {...points.field(name)} />)}
      </div>
    </FormBlock>
  );
}

function BothForms({ settings }: { settings: Settings }) {
  const [mode, setMode] = useState('multiplayer');
  // Both stay on the page, so changing mode loses nothing that was typed.
  return (
    <div className='space-y-6'>
      <Choices label='Game mode' value={mode} onChange={setMode} options={[['multiplayer', 'Multiplayer'], ['royale', 'Battle Royale']]} />
      <div hidden={mode !== 'multiplayer'}><PointsForm settings={settings} /></div>
      <div hidden={mode !== 'royale'}><RoyalePointsForm settings={settings} /></div>
    </div>
  );
}

export function RankingPoints() {
  const { data, failed, reload } = useLoad<{ settings: Settings }>('/api/admin/settings');
  return data ? <BothForms settings={data.settings} /> : <Waiting failed={failed} onRetry={reload} />;
}
