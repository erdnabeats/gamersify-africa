import { useState } from 'react';
import { Input, Select } from '../components/ui';
import { Nothing, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatDay } from '../lib/format';
import { Block, Button, columns, FormBlock, Row, Rows, useAdmin, useForm } from './kit';

type Season = { id: string; name: string; startDate: string | null; endDate: string | null; status: string };
const statuses: [string, string][] = [['draft', 'Not started'], ['active', 'Active'], ['completed', 'Finished']];
const day = (value: string | null) => (value ? value.slice(0, 10) : '');

function SeasonForm({ season, onDone }: { season: Season | null; onDone: () => void }) {
  const { run, fail } = useAdmin();
  const { values, field } = useForm({ name: season?.name ?? '', startDate: day(season?.startDate ?? null), endDate: day(season?.endDate ?? null), status: season?.status ?? 'active' });
  const save = async () => {
    if (values.startDate && values.endDate && values.endDate < values.startDate) return fail('The end date must be after the start date.');
    const saved = await run(() => (season ? api.put(`/api/admin/seasons/${season.id}`, values) : api.post('/api/admin/seasons', values)), `${values.name} saved.`);
    if (saved) onDone();
  };
  return (
    <FormBlock title={season ? `Edit ${season.name}` : 'New season'} submit={season ? 'Save season' : 'Create season'} onSubmit={save}>
      <div className={columns}>
        <Input label='Season name' required maxLength={80} {...field('name')} />
        <Select label='Status' options={statuses} {...field('status')} />
        <Input label='Start date' type='date' hint='Battle Royale tournaments join a season by its dates' {...field('startDate')} />
        <Input label='End date' type='date' {...field('endDate')} />
      </div>
    </FormBlock>
  );
}

export function Seasons() {
  const { data, failed, reload } = useLoad<{ seasons: Season[] }>('/api/admin/seasons');
  const { tournaments } = useAdmin();
  const [editing, setEditing] = useState<Season | 'new' | null>(null);
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const done = () => { setEditing(null); reload(); };
  return (
    <div className='space-y-6'>
      {editing && <SeasonForm key={editing === 'new' ? 'new' : editing.id} season={editing === 'new' ? null : editing} onDone={done} />}
      <Block title='All seasons' action={editing ? <Button onClick={() => setEditing(null)}>Cancel editing</Button> : <Button onClick={() => setEditing('new')}>New season</Button>}>
        {data.seasons.length ? <Rows>{data.seasons.map(s => {
          const count = tournaments.filter(t => t.seasonId === s.id).length;
          return <Row key={s.id} title={s.name} detail={`${formatDay(s.startDate)} to ${formatDay(s.endDate)}. ${statuses.find(([id]) => id === s.status)?.[1] ?? s.status}, ${count} ${count === 1 ? 'tournament' : 'tournaments'}.`}><Button aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>Edit</Button></Row>;
        })}</Rows> : <Nothing>No seasons yet. Create one, then choose it when you set up a tournament.</Nothing>}
      </Block>
    </div>
  );
}
