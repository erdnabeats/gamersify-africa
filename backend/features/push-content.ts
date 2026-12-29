import type { PushMessage } from '../lib/push';

// What people can be notified about, in the order it is shown.
export const PUSH_TOPICS: Record<string, string> = {
  live: 'Live results',
  results: 'Finished games of the day',
  news: 'Transfer news',
  rankings: 'Updated rankings',
  bans: 'Banned players',
};

// Notifications are written on the server, so their words are here and not in src/i18n.
const EN = {
  live: 'Live: {1}', nowLive: 'Now live: {1}', versus: '{1} vs {2}', final: 'Final: {1}', walkover: '{1} win by walkover', against: 'Against {1}. {2}',
  lobby: '{1}: Lobby {2} finished', updates: '{1} live results', oneGame: '1 game finished today', games: '{1} games finished today', more: 'And {1} more',
  rankings: 'The Africa rankings have changed', leads: '{1} is now number 1. See the full table.',
  banned: '{1} has been banned', bannedUntil: '{1} is banned until {2}', banTeam: 'Team: {1}', banText: 'A Gamersify decision.', freeAgent: 'Free agent',
};
type Words = typeof EN;
const WORDS: Record<string, Words> = {
  en: EN,
  fr: {
    live: 'En direct : {1}', nowLive: 'Ça commence : {1}', versus: '{1} contre {2}', final: 'Score final : {1}', walkover: '{1} gagne par forfait', against: 'Contre {1}. {2}',
    lobby: '{1} : partie {2} terminée', updates: '{1} résultats en direct', oneGame: '1 match terminé aujourd’hui', games: '{1} matchs terminés aujourd’hui', more: 'Et {1} de plus',
    rankings: 'Le classement africain a changé', leads: '{1} est maintenant numéro 1. Voir le classement complet.',
    banned: '{1} a été banni', bannedUntil: '{1} est banni jusqu’au {2}', banTeam: 'Équipe : {1}', banText: 'Une décision de Gamersify.', freeAgent: 'Joueur libre',
  },
  pt: {
    live: 'Em direto: {1}', nowLive: 'Começou agora: {1}', versus: '{1} contra {2}', final: 'Resultado final: {1}', walkover: '{1} vence por falta de comparência', against: 'Contra {1}. {2}',
    lobby: '{1}: partida {2} terminada', updates: '{1} resultados em direto', oneGame: '1 jogo terminado hoje', games: '{1} jogos terminados hoje', more: 'E mais {1}',
    rankings: 'A classificação africana mudou', leads: '{1} está agora em número 1. Veja a tabela completa.',
    banned: '{1} foi banido', bannedUntil: '{1} está banido até {2}', banTeam: 'Equipa: {1}', banText: 'Uma decisão da Gamersify.', freeAgent: 'Jogador livre',
  },
  ar: {
    live: 'مباشر: {1}', nowLive: 'بدأت الآن: {1}', versus: '{1} ضد {2}', final: 'النتيجة النهائية: {1}', walkover: 'فوز {1} بالانسحاب', against: 'ضد {1}. {2}',
    lobby: '{1}: انتهت الجولة {2}', updates: '{1} نتائج مباشرة', oneGame: 'انتهت مباراة واحدة اليوم', games: 'المباريات المنتهية اليوم: {1}', more: 'و{1} أخرى',
    rankings: 'تغيّر التصنيف الأفريقي', leads: '{1} في المركز الأول الآن. شاهد الجدول الكامل.',
    banned: 'تم حظر {1}', bannedUntil: '{1} محظور حتى {2}', banTeam: 'الفريق: {1}', banText: 'قرار من Gamersify.', freeAgent: 'لاعب حر',
  },
};
export const PUSH_LANGUAGES = Object.keys(WORDS);

export type Game = { a: string; b: string; scoreA: number; scoreB: number };
// Everything a notification says, gathered once and then written in each language.
export type News =
  | ({ kind: 'match'; state: 'live' | 'final' | 'walkover'; event: string; path: string; tag: string } & Game)
  | { kind: 'lobby'; event: string; lobby: number; top: string[]; path: string; tag: string }
  | { kind: 'day'; games: Game[]; total: number; path: string; tag: string }
  | { kind: 'story'; title: string; summary: string; player: string; from: string; to: string; path: string; tag: string }
  | { kind: 'rankings'; top: string[]; path: string; tag: string }
  | { kind: 'ban'; player: string; team: string; until: Date | null; path: string; tag: string };

const SHOWN = 4;
// Past this many at once, one notification covers them all.
export const TOGETHER_FROM = 4;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export function writePush(news: News, language: string): PushMessage {
  const words = WORDS[language] ?? EN;
  const say = (key: keyof Words, ...values: (string | number)[]) => words[key].replace(/\{(\d)\}/g, (_, n) => String(values[Number(n) - 1]));
  // Keeps a score in the same order as its names inside Arabic text.
  const inOrder = (text: string) => (language === 'ar' ? `\u2066${text}\u2069` : text);
  const score = (g: Game) => inOrder(`${g.a} ${g.scoreA}–${g.scoreB} ${g.b}`);
  const ranked = (names: string[]) => names.map((name, i) => inOrder(`${i + 1}. ${name}`)).join('\n');
  const { path, tag } = news;
  const message = (title: string, body: string) => ({ title: cut(title, 120), body: cut(body, 300), path, tag });

  switch (news.kind) {
    case 'match': {
      if (news.state === 'walkover') return message(say('walkover', news.a), say('against', news.b, news.event));
      if (news.state === 'final') return message(say('final', score(news)), news.event);
      return message(news.scoreA + news.scoreB ? say('live', score(news)) : say('nowLive', say('versus', news.a, news.b)), news.event);
    }
    case 'lobby': return message(say('lobby', news.event, news.lobby), ranked(news.top));
    case 'day': {
      const shown = news.games.slice(0, SHOWN);
      const rest = news.total - shown.length;
      return message(news.total === 1 ? say('oneGame') : say('games', news.total), [...shown.map(score), ...(rest && shown.length ? [say('more', rest)] : [])].join('\n'));
    }
    case 'story': {
      const move = news.from || news.to ? `${news.player ? `${news.player}: ` : ''}${inOrder(`${news.from || say('freeAgent')} → ${news.to || say('freeAgent')}`)}` : '';
      return message(news.title, [move, news.summary].filter(Boolean).join('\n'));
    }
    case 'rankings': return message(say('rankings'), news.top.length > 1 ? ranked(news.top) : say('leads', news.top[0]));
    case 'ban': {
      const until = news.until?.toLocaleDateString(language === 'ar' ? 'ar-u-nu-latn' : language === 'en' ? 'en-GB' : language, { timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric' });
      return message(until ? say('bannedUntil', news.player, until) : say('banned', news.player), news.team ? say('banTeam', news.team) : say('banText'));
    }
  }
}

// Many live results in the same minute become one notification.
export function writeTogether(all: News[], language: string): PushMessage {
  const words = WORDS[language] ?? EN;
  const titles = all.map(news => writePush(news, language).title);
  const rest = titles.length - SHOWN;
  return {
    title: words.updates.replace('{1}', String(all.length)),
    body: [...titles.slice(0, SHOWN).map(title => cut(title, 70)), ...(rest > 0 ? [words.more.replace('{1}', String(rest))] : [])].join('\n'),
    path: '/matches', tag: 'live',
  };
}
