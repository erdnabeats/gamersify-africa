import { useState } from 'react';
import { Choices } from '../components/ui';
import { plainButton } from '../features/ui';
import { api } from '../lib/api';
import { saveCsv } from '../lib/csv';
import { Link } from '../lib/router';
import { useRankings, type RankedMode, type RankingView } from '../pages/Rankings';
import { Block, Button, useAdmin } from './kit';

function Board({ mode, view }: { mode: RankedMode; view: RankingView }) {
  const { tournaments } = useAdmin();
  const { filters, show } = useRankings(mode, tournaments);
  return <div className='space-y-6'>{filters}{show(view)}</div>;
}

export function AdminRankings() {
  const { run } = useAdmin();
  const [mode, setMode] = useState<RankedMode>('multiplayer');
  const [view, setView] = useState<RankingView>('teams');
  const royale = mode === 'royale';
  const download = () => run(async () => saveCsv((await api.get(`/api/admin/export/${royale ? 'battle-royale-rankings' : 'rankings'}`)).data), 'Your download has started.');
  return (
    <div className='space-y-6'>
      <Choices label='Game mode' value={mode} onChange={v => setMode(v as RankedMode)} options={[['multiplayer', 'Multiplayer'], ['royale', 'Battle Royale']]} />
      <Block title={royale ? 'Battle Royale rankings' : 'Multiplayer rankings'} text='Solo tournaments have no rankings.'
        action={<div className='flex flex-wrap gap-2'><Link to={royale ? '/rankings/battle-royale' : '/rankings'} className={plainButton}>Public page</Link><Button onClick={download}>Download</Button></div>}>
        <div className='mb-6'><Choices label='Show' value={view} onChange={v => setView(v as RankingView)} options={[['teams', 'Teams'], ['players', 'Players'], ['history', 'Points history']]} /></div>
        <Board key={mode} mode={mode} view={view} />
      </Block>
    </div>
  );
}
