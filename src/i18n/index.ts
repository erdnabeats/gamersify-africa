// The site is written in English. Every other language is a list from the English
// words to the translated ones, in fr.json, pt.json and ar.json. jsx-runtime.ts looks
// up each piece of text as it is drawn, so pages need no changes, and anything
// not in the list stays in English.
//
// A key can hold values: "Follow {1}" also translates "Follow Lagos Lions".

export const LANGUAGES = { en: 'English', fr: 'Français', pt: 'Português', ar: 'العربية' } as const;
export type Language = keyof typeof LANGUAGES;

type Words = Record<string, string>;
type Pattern = { test: RegExp; order: string[]; to: string };

const STORE = 'gamersify_language';
const files: Record<Exclude<Language, 'en'>, () => Promise<{ default: Words }>> = {
  fr: () => import('./fr.json'),
  pt: () => import('./pt.json'),
  ar: () => import('./ar.json'),
};

let language: Language = 'en';
let words = new Map<string, string>();
let patterns: Pattern[] = [];
let cache = new Map<string, string>();

const isLanguage = (code: unknown): code is Language => typeof code === 'string' && Object.keys(LANGUAGES).includes(code);

// The reader's own choice, or else the first of their browser's languages we have.
export function preferredLanguage(saved: string | null, browser: readonly string[]): Language {
  if (isLanguage(saved)) return saved;
  return browser.map(code => code.slice(0, 2).toLowerCase()).find(isLanguage) ?? 'en';
}

// The control rooms have their own wording that is only written in English.
const onStaffPage = () => /\/(admin|referee)(\/|$)/.test(window.location.pathname);
export const pageLanguage = (): Language => (language === 'en' || onStaffPage() ? 'en' : language);

// For dates. Arabic keeps the digits used everywhere else on the site.
export const locale = () => {
  const code = pageLanguage();
  return code === 'en' ? undefined : code === 'ar' ? 'ar-u-nu-latn' : code;
};

export function applyDirection() {
  document.documentElement.lang = pageLanguage();
  document.documentElement.dir = pageLanguage() === 'ar' ? 'rtl' : 'ltr';
}

// These only take numbers. "Team {1}" is for "Team 2", not for a team called "Team Lagos".
const NUMBERED = /^((Team|Player|Match|Round|Round of|Upcoming|Live|Results|Lobby|Place|Map|Won|Lost|Rating|Score under) \{1\}|\{1\} (of \{2\}( right| picked)?|pts?|points|players|brackets entered|left in this round|teams|maps?|titles?|wins?|kills?|votes?|matches|meetings|tournaments|performance|K\/D)|of \{1\}|Guess \{1\} of \{2\}|Got it in \{1\} guesses|\{1\} kills in (1 map|\{2\} maps)|Up \{1\} since last week)$/;

function toPattern([key, to]: [string, string]): Pattern {
  const order: string[] = [];
  const source = key.split(/(\{\d\})/).map((part, i, all) => {
    if (i % 2 === 0) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    order.push(part);
    if (NUMBERED.test(key)) return '([A-Z]?\\d[\\d.–-]*)';
    // A value stuck to the word before it, as in "Password{1}", can be missing.
    return /[^\s(“]$/.test(all[i - 1]) ? '(.*?)' : '(.+?)';
  }).join('');
  return { test: new RegExp(`^${source}$`, 's'), order, to };
}

export function useWords(code: Language, list: Words) {
  language = code;
  words = new Map(Object.entries(list));
  cache = new Map();
  const letters = (key: string) => key.replace(/\{\d\}/g, '').length;
  patterns = Object.entries(list).filter(([key]) => key.includes('{1}')).sort(([a], [b]) => letters(b) - letters(a)).map(toPattern);
}

const comma = () => (language === 'ar' ? '، ' : ', ');

function find(text: string, depth: number): string | undefined {
  const whole = words.get(text);
  if (whole !== undefined) return whole;
  if (depth > 3) return undefined;
  const ending = /^(.+?)([:…,])$/s.exec(text);
  const start = ending && find(ending[1], depth + 1);
  if (ending && start) return start + (ending[2] === ',' ? comma().trim() : ending[2]);
  for (const { test, order, to } of patterns) {
    const match = test.exec(text);
    if (match) return to.replace(/\{\d\}/g, slot => lookUp(match[order.indexOf(slot) + 1], depth + 1));
  }
  // Labels joined into one line, such as "Lagos Open, Semifinal".
  if (text.length > 120 || /[.!?]$/.test(text)) return undefined;
  for (const joint of [' | ', ' • ', ', ']) {
    if (!text.includes(joint)) continue;
    const parts = text.split(joint);
    const found = parts.map(part => find(part, depth + 1));
    if (found.some(Boolean)) return parts.map((part, i) => found[i] ?? part).join(joint === ', ' ? comma() : joint);
  }
  return undefined;
}

function lookUp(text: string, depth: number) {
  const inner = text.trim();
  if (!inner || !/[a-z]/i.test(inner)) return text;
  const found = find(inner, depth);
  return found === undefined ? text : text.replace(inner, () => found);
}

export function t(text: string): string {
  if (pageLanguage() === 'en') return text;
  let result = cache.get(text);
  if (result === undefined) {
    result = lookUp(text, 0);
    if (cache.size > 5000) cache.clear();
    cache.set(text, result);
  }
  return result;
}

async function load(code: Language) {
  useWords(code, code === 'en' ? {} : (await files[code]()).default);
  applyDirection();
}

let redraw = () => {};

export async function startLanguage(draw: () => void) {
  redraw = draw;
  try { await load(preferredLanguage(localStorage.getItem(STORE), navigator.languages)); } catch { useWords('en', {}); }
  draw();
}

export async function chooseLanguage(code: Language) {
  await load(code);
  localStorage.setItem(STORE, code);
  redraw();
}

export const chosenLanguage = () => language;
