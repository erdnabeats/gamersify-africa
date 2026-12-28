import { CalendarPage } from './CalendarPage';
import { ComparePage } from './ComparePage';
import { MatchesPage } from './MatchesPage';
import { MatchPage } from './MatchPage';
import { PickBanPage } from './PickBanPage';
import { RankingsGuidePage } from './RankingsGuidePage';
import { StatsPage } from './StatsPage';
import type { PageProps } from './types';

export { SiteSearch } from './SiteSearch';

// Menu order and labels for the pages in this folder.
export const FEATURE_PAGES = [
  { path: '/matches', label: 'Matches' },
  { path: '/calendar', label: 'Calendar' },
  { path: '/stats', label: 'Stats' },
  { path: '/compare', label: 'Compare teams' },
  { path: '/pick-and-ban', label: 'Pick and ban' },
  { path: '/how-rankings-work', label: 'How rankings work' },
];

export const isFeaturePath = (path: string) => FEATURE_PAGES.some(p => p.path === path) || /^\/matches\/[^/]+$/.test(path);

export function FeaturePage({ path, isAdmin, onNavigate }: PageProps & { path: string; isAdmin: boolean }) {
  const matchId = path.match(/^\/matches\/([^/]+)$/)?.[1];
  if (matchId) return <MatchPage key={matchId} matchId={decodeURIComponent(matchId)} isAdmin={isAdmin} onNavigate={onNavigate} />;
  switch (path) {
    case '/matches': return <MatchesPage onNavigate={onNavigate} />;
    case '/calendar': return <CalendarPage onNavigate={onNavigate} />;
    case '/stats': return <StatsPage onNavigate={onNavigate} />;
    case '/compare': return <ComparePage onNavigate={onNavigate} />;
    case '/pick-and-ban': return <PickBanPage />;
    case '/how-rankings-work': return <RankingsGuidePage onNavigate={onNavigate} />;
    default: return null;
  }
}
