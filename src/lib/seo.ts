// What search engines and shared links show for each page. vite.config.ts writes
// these into the page files, and the browser tab uses the same titles.
// Say only what the page really has: made-up claims and lists of keywords rank worse.

// The code from Search Console's "HTML tag" check, without the rest of the tag.
export const GOOGLE_VERIFICATION = '';

const seo: Record<string, { title: string; description: string }> = {
  '/': { title: 'CODM tournaments and African esports | Gamersify Africa', description: 'Call of Duty: Mobile (CODM) tournaments, live scores, team rankings and player stats from across Africa, plus esports event production and live streaming.' },
  '/live': { title: 'Live CODM scores in Africa', description: 'Follow African Call of Duty: Mobile matches as they are played, with live scores and team readiness from Gamersify tournaments.' },
  '/tournaments': { title: 'CODM tournaments in Africa', description: 'Find African Call of Duty: Mobile tournaments. Enter an open event, follow brackets and results, or look up past winners.' },
  '/rankings': { title: 'African CODM team rankings', description: 'See how African Call of Duty: Mobile teams rank in Multiplayer, by points earned across Gamersify tournaments.' },
  '/rankings/players': { title: 'African CODM player rankings', description: 'See how players on African Call of Duty: Mobile teams rank in Multiplayer, by the points their team has earned on Gamersify.' },
  '/rankings/battle-royale': { title: 'CODM battle royale team rankings', description: 'African Call of Duty: Mobile battle royale teams, ranked by where they finished in each tournament, with lobbies won and kills.' },
  '/rankings/battle-royale/players': { title: 'CODM battle royale player rankings', description: 'See how players on African Call of Duty: Mobile battle royale teams rank, by the points their team has earned in battle royale tournaments.' },
  '/teams': { title: 'African CODM teams', description: 'Browse the Call of Duty: Mobile teams registered on Gamersify, with their rosters, results and ranking points.' },
  '/players': { title: 'African CODM players', description: 'Look up Call of Duty: Mobile players on African teams, with their rosters and match records.' },
  '/predictions': { title: 'CODM match predictions', description: 'Predict African Call of Duty: Mobile matches for free, score points for right answers and climb the leaderboard.' },
  '/fantasy': { title: 'Fantasy CODM esports', description: 'Pick five real Call of Duty: Mobile players before a tournament starts and score points in every match they play. Free to play.' },
  '/awards': { title: 'African CODM awards', description: 'Vote for the best players and teams in African Call of Duty: Mobile. One vote for each award.' },
  '/find-a-team': { title: 'Find a CODM team in Africa', description: 'Look for a Call of Duty: Mobile team, recruit a player, or set up a practice match against another African team.' },
  '/guide': { title: 'Guides to playing CODM tournaments', description: 'Step-by-step help with Gamersify: joining tournaments, managing a team, following matches and more.' },
  '/brackets': { title: 'CODM bracket predictions', description: 'Call every match of an African Call of Duty: Mobile tournament before it starts, and see how your bracket ranks against other fans.' },
  '/guess-the-player': { title: 'Guess the CODM player', description: 'A daily puzzle: find the African Call of Duty: Mobile player in six guesses, using their team, region, country, tier and role.' },
  '/account': { title: 'Fan account', description: 'Sign in to your Gamersify fan account.' },
  '/notifications': { title: 'CODM live score notifications', description: 'Get African Call of Duty: Mobile live results, daily scores, transfer news, rankings and bans as notifications on your phone or computer.' },
  '/email-updates': { title: 'CODM tournament news by email', description: 'Get new African Call of Duty: Mobile tournaments, player transfers and rankings in your inbox.' },
  '/matches': { title: 'CODM fixtures and results in Africa', description: 'Fixtures, live games and results from African Call of Duty: Mobile tournaments, in your own time zone.' },
  '/solo': { title: 'CODM 1v1 tournaments', description: 'Enter Solo 1v1 Call of Duty: Mobile knockouts on Gamersify and follow the brackets. No team needed.' },
  '/battle-royale': { title: 'CODM battle royale tournaments', description: 'Follow Call of Duty: Mobile battle royale tournaments in Africa, with lobbies, points for every place and overall standings.' },
  '/watch': { title: 'Watch African CODM esports', description: 'Watch live streams and full replays of Call of Duty: Mobile matches from Gamersify tournaments.' },
  '/calendar': { title: 'African CODM esports calendar', description: 'See every Gamersify tournament start and scheduled Call of Duty: Mobile match, in your own time zone.' },
  '/player-stats': { title: 'CODM player stats', description: 'Compare kills, deaths, assists and K/D of African Call of Duty: Mobile players, by map mode.' },
  '/stats': { title: 'CODM stats in Africa', description: 'Matches, maps, top teams and top players across African Call of Duty: Mobile tournaments on Gamersify, month by month.' },
  '/ratings': { title: 'CODM team and player ratings', description: 'How strong each African Call of Duty: Mobile team and player is, rated from every result and the strength of who they faced.' },
  '/records': { title: 'CODM records', description: 'The most kills, best K/D, longest win streaks and biggest upsets in African Call of Duty: Mobile tournaments on Gamersify.' },
  '/head-to-head': { title: 'Compare two CODM players', description: 'Put two African Call of Duty: Mobile players side by side: rating, K/D, damage, MVPs and every match where they faced each other.' },
  '/rivalries': { title: 'African CODM rivalries', description: 'Which African Call of Duty: Mobile teams and players keep meeting, who leads each rivalry, and the latest revenge wins.' },
  '/report': { title: 'Monthly African CODM report', description: 'One month of African Call of Duty: Mobile on Gamersify: matches, most played maps, regions and top-rated teams and players.' },
  '/year-in-review': { title: 'CODM year in review', description: 'See and share one African Call of Duty: Mobile team or player’s year on Gamersify, from kills and wins to their best map.' },
  '/compare': { title: 'Compare CODM teams', description: 'Put two African Call of Duty: Mobile teams side by side and see every time they have met.' },
  '/how-rankings-work': { title: 'How CODM team rankings work', description: 'How Gamersify ranks African Call of Duty: Mobile teams, with the points for each finish and how ties are broken.' },
  '/news': { title: 'African CODM transfer news', description: 'Player moves, signings and roster changes across African Call of Duty: Mobile teams.' },
  '/run-a-tournament': { title: 'Host a CODM tournament in Africa', description: 'Run your own Call of Duty: Mobile tournament on Gamersify, with its own page, bracket and live scores.' },
  '/pick-and-ban': { title: 'CODM map pick and ban tool', description: 'Team managers take turns to ban and pick Call of Duty: Mobile maps before a match, each on their own device.' },
  '/widgets': { title: 'Live CODM score widgets', description: 'Show live African Call of Duty: Mobile scores on your own website. Pick a tournament, copy the code and paste it in.' },
  '/event-production': { title: 'Esports event production and live streaming', description: 'Gamersify is an African esports organisation that plans and runs gaming events and streams them live, with commentary and on-screen scores. Email us about yours.' },
  '/become-an-admin': { title: 'Help run African CODM tournaments', description: 'Apply to help run Gamersify. Choose the work you would like to do and tell us why you are right for it.' },
  '/about': { title: 'About Gamersify, African esports since 2023', description: 'Gamersify was founded in 2023 to develop African esports talent through representation, coaching, brand partnerships, event production and creator support.' },
  '/contact': { title: 'Contact us', description: 'Contact Gamersify about African esports talent, event production, sponsorship, brand partnerships or media.' },
};

export const pageSeo = (path: string) => {
  const page = seo[path];
  return page && { ...page, title: page.title.includes(' | ') ? page.title : `${page.title} | Gamersify` };
};

// Sign-in screens have nothing for a searcher.
const HIDDEN = ['/account', '/manager', '/embed/matches', '/admin'];
export const isSearchable = (path: string) => !HIDDEN.some(hidden => path === hidden || path.startsWith(`${hidden}/`));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// GitHub Pages sends /about on to /about/, so that is the address to give out.
export const publicUrl = (site: string, path: string) => `${site.replace(/\/+$/, '')}${path === '/' ? '' : path}/`;

export function headTags(site: string, path: string) {
  const page = pageSeo(path);
  if (!page || !isSearchable(path)) return `<title>${escape(page?.title ?? 'Gamersify')}</title>\n    <meta name="robots" content="noindex" />`;
  const url = publicUrl(site, path);
  const home = publicUrl(site, '/');
  const meta = (kind: 'name' | 'property', name: string, content: string) => `<meta ${kind}="${name}" content="${escape(content)}" />`;
  const about = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${home}#site`, url: home, name: 'Gamersify Africa', alternateName: 'Gamersify', publisher: { '@id': `${home}#organisation` } },
      {
        '@type': 'Organization', '@id': `${home}#organisation`, url: home, name: 'Gamersify Africa', alternateName: 'Gamersify',
        logo: `${home}icon-512.png`, description: seo['/about'].description, foundingDate: '2023', email: 'gamersifyaf@gmail.com',
        areaServed: { '@type': 'Place', name: 'Africa' },
        sameAs: ['https://www.instagram.com/gamersify', 'https://x.com/GamersifyAF'],
      },
    ],
  };
  return [
    `<title>${escape(page.title)}</title>`,
    meta('name', 'description', page.description),
    `<link rel="canonical" href="${escape(url)}" />`,
    meta('property', 'og:site_name', 'Gamersify Africa'),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:title', page.title),
    meta('property', 'og:description', page.description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', `${home}share.png`),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', 'The Gamersify logo'),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:site', '@GamersifyAF'),
    ...(path === '/' && GOOGLE_VERIFICATION ? [meta('name', 'google-site-verification', GOOGLE_VERIFICATION)] : []),
    ...(path === '/' ? [`<script type="application/ld+json">${JSON.stringify(about).replace(/</g, '\\u003c')}</script>`] : []),
  ].join('\n    ');
}
