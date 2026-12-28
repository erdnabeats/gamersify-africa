import { ChevronRightIcon } from '../components/icons';
import { Status } from '../components/ui';
import { Nothing, Waiting } from '../features/ui';
import { formatDateTime } from '../lib/format';
import { adminPath } from '../lib/navigation';
import { Link } from '../lib/router';
import type { AdminSection, Dashboard } from '../lib/types';
import { ActivityList } from './Activity';
import { Block, plural, Row, Rows, useAdmin } from './kit';

const tasks: [AdminSection, (count: number) => string][] = [
  ['disputes', n => `${plural(n, 'dispute')} to settle`],
  ['matches', n => `${plural(n, 'match', 'matches')} waiting for a decision on the result`],
  ['tournaments', n => `${plural(n, 'tournament')} past the start time with no bracket drawn`],
  ['managers', n => `${plural(n, 'team manager application')} to answer`],
  ['organisers', n => `${plural(n, 'tournament application')} to answer`],
  ['admins', n => `${plural(n, 'admin application')} to answer`],
];

function Task({ to, children }: { to: string; children: string }) {
  return <li><Link to={to} className='flex min-h-14 items-center gap-3 rounded-xl bg-raised px-4 py-3 font-semibold text-fg hover:underline'><span className='flex-1'>{children}</span><ChevronRightIcon size={16} className='shrink-0' /></Link></li>;
}

export function Overview({ dashboard, failed, onRetry }: { dashboard: Dashboard | null; failed: string; onRetry: () => void }) {
  const { isOwner, isOrganiser, sections } = useAdmin();
  if (!dashboard) return <Waiting failed={failed} onRetry={onRetry} />;
  const { counts, attention, upcomingTournaments, recentActivity } = dashboard;
  const waiting = tasks.filter(([id]) => attention[id]);
  const setup = [
    isOwner && !counts.tiers && ['Add your first tier, such as Tier 1', adminPath('teams')],
    sections.includes('teams') && counts.tiers > 0 && !counts.teams && ['Add your first team', adminPath('teams', 'new')],
    sections.includes('tournaments') && !counts.tournaments && ['Create your first tournament', adminPath('tournaments', 'new')],
  ].filter(Boolean) as [string, string][];
  const figures = ([['Teams', counts.teams, 'teams'], ['Tournaments', counts.tournaments, 'tournaments'], ['Matches ready to play', counts.openMatches, 'matches']] as [string, number, AdminSection][]).filter(([, , id]) => !isOrganiser || sections.includes(id));

  return (
    <div className='space-y-6'>
      <Block title='Waiting for you'>
        {waiting.length ? <ul className='space-y-2'>{waiting.map(([id, text]) => <Task key={id} to={adminPath(id)}>{text(attention[id]!)}</Task>)}</ul>
          : <p className='text-muted'>Nothing right now. {isOrganiser ? 'Disputes' : 'New applications, disputes'} and unsettled results show up here.</p>}
      </Block>
      {setup.length > 0 && <Block title={isOrganiser ? 'Start here' : 'Set up the league'}><ul className='space-y-2'>{setup.map(([text, to]) => <Task key={text} to={to}>{text}</Task>)}</ul></Block>}
      <dl className={`grid gap-3 ${isOrganiser ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {figures.map(([label, value, id]) => {
          const body = <><dt className='text-sm text-muted'>{label}</dt><dd className='mt-1 font-display text-2xl font-extrabold tabular-nums sm:text-4xl'>{value}</dd></>;
          const box = 'flex h-full flex-col justify-between rounded-2xl bg-panel p-4 text-fg';
          return <div key={label}>{sections.includes(id) ? <Link to={adminPath(id)} className={`${box} hover:bg-raised`}>{body}</Link> : <div className={box}>{body}</div>}</div>;
        })}
      </dl>
      <div className={`grid items-start gap-6 ${isOwner ? 'xl:grid-cols-2' : ''}`}>
        <Block title='Open tournaments'>
          {upcomingTournaments.length ? <Rows>{upcomingTournaments.map(t => (
            <Row key={t.id} title={sections.includes('tournaments') ? <Link to={adminPath('tournaments', t.id)} className='text-link'>{t.name}</Link> : t.name} detail={`${formatDateTime(t.date)}, ${t.participants?.length || 0} of ${t.bracketSize} teams`}><Status status={t.status} /></Row>
          ))}</Rows> : <Nothing>No tournaments are open.</Nothing>}
        </Block>
        {isOwner && <Block title='Latest changes' action={<Link to={adminPath('audit')} className='text-link'>See all</Link>}><ActivityList logs={recentActivity.slice(0, 6)} /></Block>}
      </div>
    </div>
  );
}
