import { AccountPage } from './AccountPage';
import { BoardPage } from './BoardPage';
import { AwardsPage } from './AwardsPage';
import { BecomeAdminPage } from './BecomeAdminPage';
import { BracketPicksPage, BracketsPage } from './BracketPicksPage';
import { CalendarPage } from './CalendarPage';
import { ComparePage } from './ComparePage';
import { FantasyPage } from './FantasyPage';
import { GuidePage } from './GuidePage';
import { HostPage } from './HostPage';
import { DuelPage } from './DuelPage';
import { EmailUpdatesPage } from './EmailUpdatesPage';
import { MatchesPage } from './MatchesPage';
import { MatchPage } from './MatchPage';
import { MatchRoomPage } from './MatchRoomPage';
import { NotificationsPage } from './NotificationsPage';
import { PickBanPage } from './PickBanPage';
import { PlayerStatsPage } from './PlayerStatsPage';
import { PredictionsPage } from './PredictionsPage';
import { PuzzlePage } from './PuzzlePage';
import { RankingsGuidePage } from './RankingsGuidePage';
import { RoyaleDetail, RoyalePage } from './RoyalePage';
import { SoloDetail, SoloPage } from './SoloPage';
import { RatingsPage } from './RatingsPage';
import { RecordsPage } from './RecordsPage';
import { ReportPage } from './ReportPage';
import { RivalriesPage } from './RivalriesPage';
import { StatsPage } from './StatsPage';
import { WatchPage } from './WatchPage';
import { EmbedMatches, WidgetsPage } from './WidgetsPage';
import { YearPage } from './YearPage';
import type { PageProps } from './types';

export { PickBanNotice } from './PickBanPage';
export { PushInvite } from './NotificationsPage';

export { BracketInvite } from './BracketPicksPage';
export { PlayerStats, TeamStats, TournamentNumbers } from './ProfileStats';
export { SiteSearch } from './SiteSearch';
export { EmailUpdatesLink } from './EmailUpdatesPage';
export { StaffManager } from './StaffManager';

const PATHS = ['/matches', '/calendar', '/stats', '/compare', '/pick-and-ban', '/how-rankings-work', '/predictions', '/awards', '/widgets', '/account', '/run-a-tournament', '/become-an-admin', '/fantasy', '/find-a-team', '/watch', '/player-stats', '/guide', '/email-updates', '/notifications', '/battle-royale', '/solo', '/ratings', '/records', '/rivalries', '/report', '/year-in-review', '/head-to-head', '/brackets', '/guess-the-player'];

// Shown on its own inside other sites, without the header and footer.
export const EMBED_PATH = '/embed/matches';
export { EmbedMatches };

const ROOM = /^\/matches\/([^/]+)\/room$/;
export const isRoomPath = (path: string) => ROOM.test(path);
export const isFeaturePath = (path: string) => PATHS.includes(path) || isRoomPath(path) || /^\/(matches|solo|battle-royale|brackets)\/[^/]+$/.test(path);

// `isAdmin` is an owner. `sections` are the parts of the admin area the signed-in admin's role covers.
// `manager` is null until the site knows whether a team manager is signed in.
export function FeaturePage({ path, isAdmin, sections, manager, onSignIn, onNavigate }: PageProps & { path: string; isAdmin: boolean; sections: string[]; manager: boolean | null; onSignIn: () => void }) {
  const roomId = path.match(ROOM)?.[1];
  if (roomId) return <MatchRoomPage key={roomId} matchId={decodeURIComponent(roomId)} isStaff={isAdmin || sections.includes('matches')} manager={manager} onSignIn={onSignIn} />;
  const matchId = path.match(/^\/matches\/([^/]+)$/)?.[1];
  if (matchId) return <MatchPage key={matchId} matchId={decodeURIComponent(matchId)} isAdmin={isAdmin || sections.includes('matches')} onNavigate={onNavigate} />;
  const soloId = path.match(/^\/solo\/([^/]+)$/)?.[1];
  if (soloId) return <SoloDetail key={soloId} id={decodeURIComponent(soloId)} />;
  const royaleId = path.match(/^\/battle-royale\/([^/]+)$/)?.[1];
  if (royaleId) return <RoyaleDetail key={royaleId} id={decodeURIComponent(royaleId)} />;
  const bracketId = path.match(/^\/brackets\/([^/]+)$/)?.[1];
  if (bracketId) return <BracketPicksPage key={bracketId} id={decodeURIComponent(bracketId)} />;
  switch (path) {
    case '/brackets': return <BracketsPage />;
    case '/guess-the-player': return <PuzzlePage />;
    case '/solo': return <SoloPage />;
    case '/matches': return <MatchesPage onNavigate={onNavigate} />;
    case '/battle-royale': return <RoyalePage />;
    case '/calendar': return <CalendarPage onNavigate={onNavigate} />;
    case '/stats': return <StatsPage />;
    case '/head-to-head': return <DuelPage />;
    case '/ratings': return <RatingsPage />;
    case '/records': return <RecordsPage onNavigate={onNavigate} />;
    case '/rivalries': return <RivalriesPage />;
    case '/report': return <ReportPage />;
    case '/year-in-review': return <YearPage />;
    case '/compare': return <ComparePage onNavigate={onNavigate} />;
    case '/pick-and-ban': return <PickBanPage manager={manager} onSignIn={onSignIn} />;
    case '/how-rankings-work': return <RankingsGuidePage onNavigate={onNavigate} />;
    case '/predictions': return <PredictionsPage onNavigate={onNavigate} />;
    case '/awards': return <AwardsPage isAdmin={isAdmin || sections.includes('transfers')} />;
    case '/widgets': return <WidgetsPage />;
    case '/account': return <AccountPage onNavigate={onNavigate} />;
    case '/run-a-tournament': return <HostPage />;
    case '/become-an-admin': return <BecomeAdminPage />;
    case '/fantasy': return <FantasyPage />;
    case '/find-a-team': return <BoardPage isAdmin={isAdmin || sections.includes('tournaments')} />;
    case '/watch': return <WatchPage onNavigate={onNavigate} />;
    case '/player-stats': return <PlayerStatsPage onNavigate={onNavigate} />;
    case '/guide': return <GuidePage />;
    case '/email-updates': return <EmailUpdatesPage />;
    case '/notifications': return <NotificationsPage />;
    default: return null;
  }
}
