import { AccountPage } from './AccountPage';
import { AwardsPage } from './AwardsPage';
import { BecomeAdminPage } from './BecomeAdminPage';
import { CalendarPage } from './CalendarPage';
import { ComparePage } from './ComparePage';
import { EmailUpdatesPage } from './EmailUpdatesPage';
import { MatchesPage } from './MatchesPage';
import { MatchPage } from './MatchPage';
import { PickBanPage } from './PickBanPage';
import { PredictionsPage } from './PredictionsPage';
import { RankingsGuidePage } from './RankingsGuidePage';
import { SoloDetail, SoloPage } from './SoloPage';
import { StatsPage } from './StatsPage';
import { EmbedMatches, WidgetsPage } from './WidgetsPage';
import type { PageProps } from './types';

export { SiteSearch } from './SiteSearch';
export { EmailUpdatesLink } from './EmailUpdatesPage';
export { StaffManager } from './StaffManager';

const PATHS = ['/matches', '/calendar', '/stats', '/compare', '/pick-and-ban', '/how-rankings-work', '/predictions', '/awards', '/widgets', '/account', '/become-an-admin', '/email-updates', '/solo'];

// Shown on its own inside other sites, without the header and footer.
export const EMBED_PATH = '/embed/matches';
export { EmbedMatches };

export const isFeaturePath = (path: string) => PATHS.includes(path) || /^\/(matches|solo)\/[^/]+$/.test(path);

// `isAdmin` is an owner. `sections` are the parts of the admin area the signed-in admin's role covers.
export function FeaturePage({ path, isAdmin, sections, onNavigate }: PageProps & { path: string; isAdmin: boolean; sections: string[] }) {
  const matchId = path.match(/^\/matches\/([^/]+)$/)?.[1];
  if (matchId) return <MatchPage key={matchId} matchId={decodeURIComponent(matchId)} isAdmin={isAdmin || sections.includes('matches')} onNavigate={onNavigate} />;
  const soloId = path.match(/^\/solo\/([^/]+)$/)?.[1];
  if (soloId) return <SoloDetail key={soloId} id={decodeURIComponent(soloId)} />;
  switch (path) {
    case '/solo': return <SoloPage />;
    case '/matches': return <MatchesPage onNavigate={onNavigate} />;
    case '/calendar': return <CalendarPage onNavigate={onNavigate} />;
    case '/stats': return <StatsPage onNavigate={onNavigate} />;
    case '/compare': return <ComparePage onNavigate={onNavigate} />;
    case '/pick-and-ban': return <PickBanPage />;
    case '/how-rankings-work': return <RankingsGuidePage onNavigate={onNavigate} />;
    case '/predictions': return <PredictionsPage onNavigate={onNavigate} />;
    case '/awards': return <AwardsPage isAdmin={isAdmin || sections.includes('transfers')} />;
    case '/widgets': return <WidgetsPage />;
    case '/account': return <AccountPage onNavigate={onNavigate} />;
    case '/become-an-admin': return <BecomeAdminPage />;
    case '/email-updates': return <EmailUpdatesPage />;
    default: return null;
  }
}
