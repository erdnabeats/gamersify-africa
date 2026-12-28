import { CalendarPage } from './CalendarPage';
import { ComparePage } from './ComparePage';
import { MatchesPage } from './MatchesPage';
import { MatchPage } from './MatchPage';
import { PickBanPage } from './PickBanPage';
import { RankingsGuidePage } from './RankingsGuidePage';
import { StatsPage } from './StatsPage';
import type { PageProps } from './types';

export { SiteSearch } from './SiteSearch';

const PATHS = ['/matches', '/calendar', '/stats', '/compare', '/pick-and-ban', '/how-rankings-work'];

export const isFeaturePath = (path: string) => PATHS.includes(path) || /^\/matches\/[^/]+$/.test(path);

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
