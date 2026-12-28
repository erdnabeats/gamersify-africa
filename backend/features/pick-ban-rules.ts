// Rules for picking and banning maps, shared by the server and the pages.

export type Mode = 'Hardpoint' | 'Search and Destroy' | 'Control';
export type Pools = Record<Mode, string[]>;
export type Step = { action: 'ban' | 'pick' | 'side'; team: 0 | 1; mode: Mode; game: number };
export type Game = { game: number; mode: Mode; map: string; pickedBy: 0 | 1 | null; side: string; sideBy: 0 | 1 | null };

export const DEFAULT_POOLS: Pools = {
  Hardpoint: ['Hacienda', 'Takeoff', 'Combine', 'Summit', 'Arsenal'],
  'Search and Destroy': ['Coastal', 'Tunisia', 'Slums', 'Firing Range', 'Meltdown'],
  Control: ['Raid', 'Crossroads Strike', 'Standoff'],
};

export const MODES = Object.keys(DEFAULT_POOLS) as Mode[];

export const MODE_ORDER: Record<number, Mode[]> = {
  1: ['Search and Destroy'],
  3: ['Hardpoint', 'Search and Destroy', 'Control'],
  5: ['Hardpoint', 'Search and Destroy', 'Control', 'Hardpoint', 'Search and Destroy'],
};

// Hardpoint has no attackers, so its two starting spawns are just numbered.
export const sidesFor = (mode: Mode) => (mode === 'Hardpoint' ? ['Side 1', 'Side 2'] : ['Attack', 'Defend']);

const other = (team: 0 | 1) => (team ? 0 : 1);

export function gamesPerMode(bestOf: number, mode: Mode) {
  return MODE_ORDER[bestOf].filter(m => m === mode).length;
}

// Each mode in turn: equal bans, then picks. The team that did not pick a map chooses its side.
export function buildVeto(bestOf: number, pools: Pools): Step[] {
  const steps: Step[] = [];
  let first: 0 | 1 = 0;
  for (const mode of new Set(MODE_ORDER[bestOf])) {
    const games = MODE_ORDER[bestOf].flatMap((m, i) => (m === mode ? [i + 1] : []));
    const spare = pools[mode].length - games.length;
    const bans = spare - (spare % 2);
    let team = first;
    for (let i = 0; i < bans; i++) {
      steps.push({ action: 'ban', team, mode, game: games[0] });
      team = other(team);
    }
    for (const game of games) {
      steps.push({ action: 'pick', team, mode, game }, { action: 'side', team: other(team), mode, game });
      team = other(team);
    }
    first = other(first);
  }
  return steps;
}

// Reads the maps an admin typed. Gives back a sentence when they cannot be used.
export function readPools(value: any): Pools | string {
  const pools = {} as Pools;
  for (const mode of MODES) {
    const maps = Array.isArray(value?.[mode]) ? value[mode].map((map: unknown) => String(map).trim()).filter(Boolean) : [];
    pools[mode] = maps.filter((map: string, i: number) => maps.findIndex((other: string) => other.toLowerCase() === map.toLowerCase()) === i);
    const needed = Math.max(...Object.keys(MODE_ORDER).map(bestOf => gamesPerMode(Number(bestOf), mode)));
    if (pools[mode].length < needed) return `${mode} needs at least ${needed} ${needed === 1 ? 'map' : 'different maps'}.`;
    if (pools[mode].length > 12 || pools[mode].some(map => map.length > 40)) return `${mode} can have up to 12 maps, with names of up to 40 letters.`;
  }
  return pools;
}

// What the pages get. `teams` is in the order they take turns.
export type PickBan = {
  id: string;
  matchId: string;
  teams: { id: string; name: string }[];
  bestOf: number;
  pools: Pools;
  choices: string[];
  done: boolean;
};

export const stateOf = ({ bestOf, pools, choices }: Pick<PickBan, 'bestOf' | 'pools' | 'choices'>) => playVeto(buildVeto(bestOf, pools), pools, choices);

// Replays the choices made so far. When one map is left, it is played without anyone picking it.
export function playVeto(steps: Step[], pools: Pools, choices: string[]) {
  const left: Pools = { ...pools };
  const games: Game[] = [];
  const log: { step: Step; choice: string; automatic: boolean }[] = [];
  let used = 0;
  for (const step of steps) {
    const automatic = step.action === 'pick' && left[step.mode].length === 1;
    if (!automatic && used >= choices.length) {
      return { next: step, available: step.action === 'side' ? sidesFor(step.mode) : left[step.mode], games, log };
    }
    const choice = automatic ? left[step.mode][0] : choices[used++];
    log.push({ step, choice, automatic });
    if (step.action === 'side') {
      const game = games.find(g => g.game === step.game)!;
      game.side = choice;
      game.sideBy = step.team;
      continue;
    }
    left[step.mode] = left[step.mode].filter(map => map !== choice);
    if (step.action === 'pick') games.push({ game: step.game, mode: step.mode, map: choice, pickedBy: automatic ? null : step.team, side: '', sideBy: null });
  }
  return { next: null, available: [], games: games.sort((a, b) => a.game - b.game), log };
}
