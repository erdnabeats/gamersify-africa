import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { BanIcon, CalendarIcon, ChevronDownIcon, ClipboardIcon, CloseIcon, DownloadIcon, MarkIcon, MatchIcon, MedalIcon, NewsIcon, PlayerIcon, RankingsIcon, SettingsIcon, ShieldIcon, SignOutIcon, StatsIcon, TargetIcon, TeamsIcon, TrophyIcon, type Icon } from '../components/icons';
import { StaffManager } from '../features/StaffManager';
import { panel, plainButton, primaryButton } from '../features/ui';
import { api } from '../lib/api';
import { adminNav, adminPath } from '../lib/navigation';
import { Link } from '../lib/router';
import type { AdminSection, Dashboard, Team, Tournament } from '../lib/types';
import { Activity } from './Activity';
import { Commercial } from './Commercial';
import { Disputes } from './Disputes';
import { Integrity } from './Integrity';
import { AdminProvider, type Staff } from './kit';
import { Managers } from './Managers';
import { Matches } from './Matches';
import { News } from './News';
import { Organisers } from './Organisers';
import { Overview } from './Overview';
import { AdminRankings } from './Rankings';
import { RankingPoints } from './RankingPoints';
import { Royale } from './Royale';
import { Seasons } from './Seasons';
import { Solo } from './Solo';
import { Teams } from './Teams';
import { Tournaments } from './Tournaments';

const icons: Record<AdminSection, Icon> = {
  overview: ClipboardIcon, teams: TeamsIcon, tournaments: TrophyIcon, solo: PlayerIcon, royale: TargetIcon, rankings: RankingsIcon, matches: MatchIcon, transfers: NewsIcon, seasons: CalendarIcon, settings: MedalIcon,
  managers: PlayerIcon, organisers: MarkIcon, admins: SettingsIcon, disputes: BanIcon, commercial: StatsIcon, integrity: ShieldIcon, audit: DownloadIcon,
};
const pages: Record<Exclude<AdminSection, 'overview'>, ComponentType<{ id: string }>> = {
  teams: Teams, tournaments: Tournaments, solo: Solo, royale: Royale, rankings: AdminRankings, matches: Matches, transfers: News, seasons: Seasons, settings: RankingPoints,
  managers: Managers, organisers: Organisers, admins: StaffManager, disputes: Disputes, commercial: Commercial, integrity: Integrity, audit: Activity,
};

export function AdminSignIn({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className={`${panel} mx-auto max-w-lg p-8 text-center`}>
      <ShieldIcon className='mx-auto mb-4 text-fg' size={42} />
      <h1 className='admin-title'>Admin area</h1>
      <p className='mt-3 text-muted'>Sign in with your Gamersify admin account.</p>
      <button type='button' onClick={onSignIn} className={`${primaryButton} mt-6`}>Sign in to admin</button>
      <p className='mt-4 text-sm text-muted'>Want to help run Gamersify? <Link to='/become-an-admin' className='text-link text-fg'>Become an admin</Link></p>
    </div>
  );
}

function Menu({ staff, section, attention, onChoose }: { staff: Staff; section: AdminSection; attention: Dashboard['attention']; onChoose: () => void }) {
  return (
    <nav aria-label='Admin' className='space-y-4'>
      {adminNav.map(group => ({ ...group, items: group.items.filter(item => staff.sections.includes(item.id)) })).filter(group => group.items.length).map(group => (
        <div key={group.title}>
          {group.title && <p className='px-3 pb-1 text-sm text-muted'>{group.title}</p>}
          {group.items.map(({ id, label }) => {
            const Shape = icons[id];
            const waiting = attention[id] || 0;
            return (
              <Link key={id} to={adminPath(id)} onClick={onChoose} aria-current={section === id ? 'page' : undefined} className='menu-link'>
                <Shape size={20} className='shrink-0' /><span className='flex-1'>{label}</span>
                {waiting > 0 && <span className='bg-brand px-2 py-0.5 text-xs font-bold tabular-nums text-white'>{waiting}<span className='sr-only'> waiting</span></span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

type Notice = { text: string; failed: boolean };

export function AdminArea({ staff, path, teams, tournaments: allTournaments, loading, refresh: refreshPublic, onSignOut }: {
  staff: Staff; path: string; teams: Team[]; tournaments: Tournament[]; loading: boolean; refresh: () => Promise<void>; onSignOut: () => void;
}) {
  const [, , requested = 'overview', id = ''] = path.split('/').map(decodeURIComponent);
  const item = adminNav.flatMap(group => group.items).find(entry => entry.id === requested && staff.sections.includes(entry.id));
  const section = item?.id ?? 'overview';
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardFailed, setDashboardFailed] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const isOwner = staff.role === 'Super Admin';
  const isOrganiser = staff.role === 'Organiser';
  const tournaments = useMemo(() => (isOrganiser ? allTournaments.filter(t => t.organiserId === staff.id) : allTournaments), [isOrganiser, allTournaments, staff.id]);

  const loadDashboard = useCallback(() => api.get<Dashboard>('/api/admin/dashboard')
    .then(r => { setDashboard(r.data); setDashboardFailed(''); }, (e: Error) => setDashboardFailed(e.message)), []);
  useEffect(() => { loadDashboard(); }, [section, loadDashboard]);

  // Say what page opened, except on the first one.
  const lastPath = useRef(path);
  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    setMenuOpen(false);
    title.current?.focus({ preventScroll: true });
  }, [path]);

  useEffect(() => {
    if (!notice || notice.failed) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const admin = useMemo(() => {
    const fail = (text: string) => setNotice({ text, failed: true });
    const refresh = async () => { await Promise.all([refreshPublic(), loadDashboard()]); };
    const run = async <T,>(action: () => Promise<T>, done = '') => {
      setBusy(true);
      setNotice(null);
      try {
        const result = await action();
        if (done) setNotice({ text: done, failed: false });
        return result;
      } catch (e) {
        const message = (e as Error).message;
        fail(message === 'Authentication required' ? 'Your sign-in has ended, so this was not saved. Sign in again in another tab, then try once more.' : message || 'This could not be saved.');
      } finally {
        setBusy(false);
      }
    };
    return { isOwner, isOrganiser, sections: staff.sections, teams, tournaments, loading, busy, fail, refresh, run };
  }, [isOwner, isOrganiser, staff.sections, teams, tournaments, loading, busy, refreshPublic, loadDashboard]);

  const Page = section === 'overview' ? null : pages[section];
  const label = item?.label ?? 'Overview';
  const attention = dashboard?.attention ?? {};
  const waiting = Object.values(attention).reduce((sum, count) => sum + count, 0);
  const menu = <Menu staff={staff} section={section} attention={attention} onChoose={() => setMenuOpen(false)} />;

  return (
    <AdminProvider value={admin}>
      <div className='admin grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8'>
        <aside className='lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto'>
          <div className='mb-3 flex items-center justify-between gap-3 lg:block lg:px-3'>
            <p className='min-w-0 text-sm text-muted'>Signed in as<b className='block truncate text-fg'>{staff.name || staff.email || 'Admin'}</b><span>{isOwner ? 'Owner' : staff.role}</span></p>
            <button type='button' onClick={onSignOut} className={`${plainButton} shrink-0 lg:mt-3`}><SignOutIcon size={16} />Sign out</button>
          </div>
          <button type='button' aria-expanded={menuOpen} aria-controls='admin-menu' onClick={() => setMenuOpen(open => !open)} className={`${panel} flex w-full items-center gap-3 px-4 font-semibold text-fg lg:hidden`}>
            <span className='flex-1 text-left'>Admin menu: {label}</span>
            {waiting > 0 && !menuOpen && <span className='bg-brand px-2 py-0.5 text-xs font-bold text-white'>{waiting}<span className='sr-only'> waiting</span></span>}
            <ChevronDownIcon size={16} className={`transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          </button>
          <div id='admin-menu' className={`${panel} mt-2 p-2 lg:mt-0 lg:block lg:py-4 ${menuOpen ? '' : 'hidden'}`}>{menu}</div>
        </aside>
        <div className='min-w-0'>
          <h1 ref={title} tabIndex={-1} className='admin-title outline-none'>{label}</h1>
          <p className='mt-2 mb-6 text-muted'>{item?.about ?? 'What needs doing now, and what is coming up.'}</p>
          {Page ? <Page id={id} /> : <Overview dashboard={dashboard} failed={dashboardFailed} onRetry={loadDashboard} />}
        </div>
      </div>
      <div aria-live='polite' className='admin-notice'>
        {notice && (
          <div role={notice.failed ? 'alert' : 'status'} className={`flex items-start gap-3 border bg-raised p-4 text-fg ${notice.failed ? 'border-accent' : 'border-ok'}`}>
            <p className='min-w-0 flex-1 self-center wrap-anywhere'>{notice.text}</p>
            <button type='button' aria-label='Dismiss message' onClick={() => setNotice(null)} className='icon-button -m-1.5'><CloseIcon size={16} /></button>
          </div>
        )}
      </div>
    </AdminProvider>
  );
}
