import { confirm } from '../components/confirm';
import { useState } from 'react';
import { Input, Select, Status, TextArea } from '../components/ui';
import { Nothing, plainButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatNewsDate, newestFirst, normalizeNews } from '../lib/format';
import { adminPath } from '../lib/navigation';
import { Link, navigate } from '../lib/router';
import type { TransferNews } from '../lib/types';
import { Block, Button, columns, FormBlock, includes, Row, Rows, Search, useAdmin, useForm } from './kit';

const list = adminPath('transfers');

function StoryForm({ story }: { story: TransferNews | null }) {
  const { teams, run, refresh } = useAdmin();
  const { values, field } = useForm({
    title: story?.title ?? '', category: story?.category || 'Transfer', playerName: story?.playerName ?? '', fromTeam: story?.fromTeam ?? '', toTeam: story?.toTeam ?? '',
    summary: story?.summary ?? '', body: story?.body ?? '', status: story?.status ?? 'published',
  });
  const published = values.status === 'published';
  const save = async () => {
    const saved = await run(() => (story ? api.put(`/api/admin/transfer-news/${story.id}`, values) : api.post('/api/admin/transfer-news', values)), published ? 'Story published.' : 'Draft saved. Visitors cannot see it.');
    if (!saved) return;
    navigate(list);
    refresh();
  };
  return (
    <FormBlock back={{ to: list, label: 'All stories' }} title={story ? 'Edit story' : 'New story'} submit={published ? (story?.status === 'published' ? 'Save changes' : 'Publish story') : 'Save draft'} onSubmit={save}>
      <Input label='Headline' required maxLength={160} {...field('title')} />
      <div className={columns}>
        <Input label='Player' maxLength={80} {...field('playerName')} />
        <Input label='Category' maxLength={40} hint='For example Transfer, Signing or Release' {...field('category')} />
        <Input label='From team' list='team-names' maxLength={80} hint='Leave empty for a free agent' {...field('fromTeam')} />
        <Input label='To team' list='team-names' maxLength={80} hint='Leave empty for a free agent' {...field('toTeam')} />
      </div>
      <datalist id='team-names'>{teams.map(t => <option key={t.id} value={t.name} />)}</datalist>
      <TextArea label='Summary' required rows={2} maxLength={300} hint='One or two sentences for the news list' {...field('summary')} />
      <TextArea label='Story' required rows={9} {...field('body')} />
      <Select label='Who can see it' options={[['published', 'Everyone (published)'], ['draft', 'Only admins (draft)']]} {...field('status')} />
    </FormBlock>
  );
}

export function News({ id }: { id: string }) {
  const { run, refresh } = useAdmin();
  // Loaded again after each form, because the address changes.
  return <Stories key={id} id={id} run={run} refresh={refresh} />;
}

function Stories({ id, run, refresh }: { id: string } & Pick<ReturnType<typeof useAdmin>, 'run' | 'refresh'>) {
  const { data, failed, reload } = useLoad<{ news: TransferNews[] }>('/api/admin/transfer-news');
  const [search, setSearch] = useState('');
  if (id === 'new') return <StoryForm story={null} />;
  if (!data) return <Waiting failed={failed} onRetry={reload} />;
  const news = newestFirst(data.news.map(normalizeNews));
  const story = news.find(n => n.id === id);
  if (story) return <StoryForm story={story} />;
  const remove = async (n: TransferNews) => {
    if (!await confirm(`Delete “${n.title}”?`)) return;
    await run(() => api.delete(`/api/admin/transfer-news/${n.id}`), 'Story deleted.');
    reload();
    refresh();
  };
  const shown = news.filter(n => includes(`${n.title} ${n.playerName} ${n.fromTeam} ${n.toTeam}`, search));
  return (
    <Block title='Stories' action={<div className='flex flex-wrap gap-2'><Link to='/awards' className={plainButton}>Awards votes</Link><Link to={adminPath('transfers', 'new')} className='button'>New story</Link></div>}>
      {news.length > 5 && <Search label='Search stories' value={search} onChange={setSearch} />}
      {shown.length ? <Rows>{shown.map(n => (
        <Row key={n.id} title={n.title} detail={[n.playerName, n.status === 'published' ? formatNewsDate(n.publishedAt) : ''].filter(Boolean).join(', ')}>
          <Status status={n.status} />
          <Link to={adminPath('transfers', n.id)} aria-label={`Edit ${n.title}`} className={plainButton}>Edit</Link>
          <Button danger aria-label={`Delete ${n.title}`} onClick={() => remove(n)}>Delete</Button>
        </Row>
      ))}</Rows> : <Nothing>{news.length ? 'No stories match your search.' : 'No stories yet.'}</Nothing>}
    </Block>
  );
}
