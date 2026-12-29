// Tournament rulesets, shared by the server and the pages. A host writes plain text:
// a line that starts with # is a section, and every other line is one rule. The numbers
// are worked out here, so a referee can point at "rule 3.2".

export const RULES_MAX = 20000;

export type RuleSection = { title: string; rules: string[] };
export type Ruleset = { intro: string; sections: RuleSection[] };

const HEADING = /^#+\s*/;

// Text pasted from a document often brings its own bullets and numbers.
const withoutMark = (line: string) => line.replace(/^([-*•]|\d+[.)])\s+/, '');
const hasNumber = (line: string, number: string) => line.startsWith(number) && /^[.)]?\s/.test(line.slice(number.length));

// Text with no sections, such as rules written before there were any, is all `intro`.
export function readRuleset(text: string): Ruleset {
  const intro: string[] = [];
  const sections: RuleSection[] = [];
  // Whether this section came with 1.1, 1.2. Its first rule tells, so "1.5 points for each kill" keeps its number.
  let numbered = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const section = sections[sections.length - 1];
    if (HEADING.test(line)) {
      const title = withoutMark(line.replace(HEADING, ''));
      if (title) sections.push({ title, rules: [] });
    } else if (!section) intro.push(raw);
    else if (line) {
      const own = `${sections.length}.${section.rules.length + 1}`;
      if (!section.rules.length) numbered = hasNumber(line, own);
      section.rules.push(numbered && hasNumber(line, own) ? line.slice(own.length + 1).trim() : withoutMark(line));
    }
  }
  return { intro: intro.join('\n').trim(), sections };
}

export type TournamentKind = 'team' | 'solo' | 'royale';

// Starting points for hosts. DRAFTS: Samuel has not approved this wording yet.
const FAIR_PLAY = `# Fair play
Cheats, hacks, scripts and modified versions of the game are not allowed.
Using a bug or glitch to gain an advantage is not allowed.
Play on your own account. Nobody may play in your place.
Treat opponents, hosts and viewers with respect. Hate speech, threats and harassment are not allowed.
Agreeing a result with an opponent before or during play is not allowed.`;

const DECISIONS = `# Penalties and decisions
The host can give a warning, take away a result, or remove an entrant who breaks these rules.
Anyone found cheating is removed from the tournament and cannot win a prize.
The host decides anything these rules do not cover.
If a rule has to change, the host updates this page and tells everyone who has entered.`;

export const STARTER_RULES: Record<TournamentKind, string> = {
  team: `# Teams and players
Only players on the team's Gamersify roster can play.
A team needs five players in the lobby to start a match.
A player can play for only one team in this tournament.

# Match day
Be online 15 minutes before your match starts.
A team that is not ready 15 minutes after the start time loses the match.
Ask the host before the start time if you need to move a match. Both teams have to agree.

# Lobby and settings
The maps and modes are the ones shown on this page or chosen in pick and ban.
Check the lobby settings before you start. Once a map is under way, its settings stand.
If a player disconnects, the map continues unless both teams agree to replay it.

# Results and disputes
Take a screenshot of the final scoreboard of every map.
Tell the host the result as soon as the match ends.
If you disagree with a result, report it straight after the match and send your screenshots or video.

${FAIR_PLAY}

${DECISIONS}`,

  solo: `# Entering
Enter once, with the in-game name you will play under.
Give a WhatsApp or Discord contact that you check on match day.

# Match day
Be online 10 minutes before your match starts.
A player who is not ready 10 minutes after the start time loses the match.

# Matches
Maps are played in the order shown on this page.
The player who wins most maps goes through. The loser is out.
Check the lobby settings before you start. Once a map is under way, its settings stand.
If a player disconnects, the host decides whether the map is replayed.

# Results and disputes
Take a screenshot of the final scoreboard of every map.
Send the result to the host as soon as the match ends.
If you disagree with a result, tell the host straight after the match and send your screenshots or video.

${FAIR_PLAY}

${DECISIONS}`,

  royale: `# Teams and players
Play with the same players in every lobby of a round, unless the host agrees to a change.
A player can play for only one team in this tournament.

# Lobbies
Join with the room details the host sends you, and do not share them with anyone.
Be in the room 10 minutes before it starts. A lobby starts without teams that are late.
Join only the lobbies your group is playing in.
A team that misses a lobby gets no points for it.
If a player disconnects, the lobby continues.

# Points
Points for each place and each kill are shown on this page.
Take a screenshot of your result at the end of every lobby.
If you think your points are wrong, tell the host before the next round starts.

${FAIR_PLAY}
Working together with another team in a lobby is not allowed.

${DECISIONS}`,
};
