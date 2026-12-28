import type { CSSProperties } from 'react';

// Bright-to-deep pairs. White initials stay readable on every one.
const pairs: [string, string][] = [
  ['#d92632', '#7d0f3c'], ['#6a3df0', '#3413a6'], ['#d81f77', '#6a0f7d'], ['#1170cc', '#12308f'],
  ['#0a7f65', '#07434f'], ['#0b7d99', '#123a7a'], ['#a02bd6', '#4b1191'], ['#2f5cf0', '#4a16a3'],
];

// The same name always gives the same number.
export function hashName(name: string) {
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return (hash ^ (hash >>> 15)) >>> 0;
}

export function colorPair(name: string): [string, string] {
  return pairs[hashName(name) % pairs.length];
}

// Two flat colours meeting on a hard diagonal, like a split jersey.
export function splitColors(name: string, angle = 115, at = 58) {
  const [from, to] = colorPair(name);
  return `linear-gradient(${angle}deg, ${from} ${at}%, ${to} ${at}%)`;
}

export function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}

// Colours for a card that puts two teams side by side. Teams that are not known yet stay neutral.
export function versusColors(a?: string, b?: string): CSSProperties {
  const known = (name?: string) => Boolean(name && name !== 'TBD');
  const left = known(a) ? colorPair(a!)[0] : 'transparent';
  let right = known(b) ? colorPair(b!)[0] : 'transparent';
  if (right === left && known(b)) right = colorPair(b!)[1];
  return { '--team-a': left, '--team-b': right } as CSSProperties;
}
