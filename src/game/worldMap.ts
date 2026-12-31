import { generateLevelConfig } from './levelGenerator';
import type { BoardShapeId, BoosterKind } from './types';

export const LEVELS_PER_WORLD_PAGE = 10;
export const LEVELS_PER_ERA = 100;
export const CHECKPOINT_INTERVAL = 15;

export type MapParticleKind = 'pollen' | 'snow' | 'ember' | 'petal' | 'stardust' | 'aurora';

export interface WorldTileTheme {
  /** 6 distinct, high-contrast PBR tile colors matching this World's identity */
  tiles: readonly [string, string, string, string, string, string];
  iceColor: string;
  iceEmissive: string;
  rimColor: string;
  boardTrim: string;
  conveyorBelt: string;
  fogTint: string;
}

export interface WorldEraInfo {
  eraIndex: number; // 0 = L1-100, ..., 9 = L901-1000, 10+ = Ascension I+
  worldNumber: number;
  name: string;
  rangeLabel: string;
  startLevel: number;
  endLevel: number;
  isAscension: boolean;
  ascensionTier: number;
  newElement: string;
  elementBadge: string;
  elementDescription: string;
  blockerSummary: string;
  difficultyLabel: string;
  accent: string;
  accentDark: string;
  bgTop: string;
  bgBottom: string;
  particleKind: MapParticleKind;
  backdropKey: 'honeycomb' | 'frost' | 'blitz' | 'wild' | 'obsidian' | 'aurora';
  tileTheme: WorldTileTheme;
  conquerorTitle: string;
}

const CONQUEROR_TITLES: readonly string[] = [
  'Honeycomb Champion',
  'Frost Conqueror',
  'Blitz Sovereign',
  'Wild Warden',
  'Vault Breaker',
  'Prism Master',
  'Eclipse Legend',
  'Chrono Ruler',
  'Crown Emperor',
  'Zenith Mythic',
];

export function getRealmConquerorTitle(eraIndex: number): string {
  const safe = Math.max(0, Math.floor(eraIndex));
  if (safe < CONQUEROR_TITLES.length) return CONQUEROR_TITLES[safe];
  return `Ascension ${toRoman(safe - CONQUEROR_TITLES.length + 1)} Victor`;
}

interface EraTemplate {
  baseName: string;
  newElement: string;
  elementBadge: string;
  elementDescription: string;
  blockerSummary: string;
  difficultyLabel: string;
  accent: string;
  accentDark: string;
  bgTop: string;
  bgBottom: string;
  particleKind: MapParticleKind;
  backdropKey: 'honeycomb' | 'frost' | 'blitz' | 'wild' | 'obsidian' | 'aurora';
  tileTheme: WorldTileTheme;
}

/**
 * 10 handcrafted Realms spanning Levels 1–1,000, each with its own
 * 6-color PBR tile palette, arena tint, real gameplay blocker, and pacing.
 * Beyond Level 1,000, infinite Ascension Leagues escalate difficulty and payouts.
 */
export const WORLD_ERA_TEMPLATES: readonly EraTemplate[] = [
  {
    baseName: 'Honeycomb Bay',
    newElement: 'Candy Jelly Floor',
    elementBadge: 'Jelly Floor',
    elementDescription: 'Wildcards (L2+), Ice Padlocks (L3+), Bombs (L4+), and 3D Jelly Floors (L6+).',
    blockerSummary: 'Jelly Floor · Single Locks',
    difficultyLabel: 'Standard',
    accent: '#28a7ff',
    accentDark: '#0b56ad',
    bgTop: '#249cf2',
    bgBottom: '#0b4b91',
    particleKind: 'pollen',
    backdropKey: 'honeycomb',
    tileTheme: {
      tiles: ['#ff9500', '#0099ff', '#ff334b', '#24cf3b', '#9c36ff', '#ffd000'],
      iceColor: '#66dcff',
      iceEmissive: '#0284c7',
      rimColor: '#75cbff',
      boardTrim: '#ffffff',
      conveyorBelt: '#244173',
      fogTint: '#d6e6ff',
    },
  },
  {
    baseName: 'Frost Citadel',
    newElement: 'Dual Ice & 2-Layer Jelly',
    elementBadge: 'Dual Ice',
    elementDescription: '2–3 HP padlock clusters, 2-layer frosted jelly & Frost Pulse every 14 moves.',
    blockerSummary: '2-Layer Jelly · Pulse / 14m',
    difficultyLabel: 'Challenging',
    accent: '#38d8ff',
    accentDark: '#0a6d9c',
    bgTop: '#279cd9',
    bgBottom: '#0d4a7d',
    particleKind: 'snow',
    backdropKey: 'frost',
    tileTheme: {
      tiles: ['#ff6b35', '#0077e6', '#e63973', '#00c49a', '#6c5ce7', '#f7c948'],
      iceColor: '#8ae8ff',
      iceEmissive: '#0284c7',
      rimColor: '#99f0ff',
      boardTrim: '#e0f7ff',
      conveyorBelt: '#123d66',
      fogTint: '#d4f2ff',
    },
  },
  {
    baseName: 'Blitz Canyon',
    newElement: 'Countdown Bomb & Surge',
    elementBadge: 'Bomb Timer',
    elementDescription: 'Ticking 3D Bomb orbs (clear before 0!) + 1.45× conveyor Belt Surge.',
    blockerSummary: 'Countdown Bomb · Surge 1.45×',
    difficultyLabel: 'Hard',
    accent: '#ff9f1c',
    accentDark: '#b35700',
    bgTop: '#e08b3b',
    bgBottom: '#7a3519',
    particleKind: 'ember',
    backdropKey: 'blitz',
    tileTheme: {
      tiles: ['#e85d04', '#0096c7', '#d0003f', '#52b788', '#6a4c93', '#ffb703'],
      iceColor: '#ffd166',
      iceEmissive: '#b45309',
      rimColor: '#ffc971',
      boardTrim: '#ffedd5',
      conveyorBelt: '#522a16',
      fogTint: '#f5dfc7',
    },
  },
  {
    baseName: 'Wild Sanctuary',
    newElement: 'Spreading Chocolate Tar',
    elementBadge: 'Choco Tar',
    elementDescription: 'Glossy 3D Chocolate Tar oozes onto empty hexes unless trimmed by clears.',
    blockerSummary: 'Chocolate Tar · Tall Stacks',
    difficultyLabel: 'Hard+',
    accent: '#f472b6',
    accentDark: '#9d174d',
    bgTop: '#7cc2e8',
    bgBottom: '#3c7a7c',
    particleKind: 'petal',
    backdropKey: 'wild',
    tileTheme: {
      tiles: ['#ff7b54', '#2ec4b6', '#e6397a', '#2ecc71', '#8b5cf6', '#ffd166'],
      iceColor: '#a5f3fc',
      iceEmissive: '#0891b2',
      rimColor: '#fda4af',
      boardTrim: '#fff1f2',
      conveyorBelt: '#1f4e52',
      fogTint: '#e3f5f0',
    },
  },
  {
    baseName: 'Obsidian Vault',
    newElement: 'Licorice Swirl Crates',
    elementBadge: 'Heavy Crate',
    elementDescription: 'Armored brass-bound Licorice Crates + Ring-1 Core Vault ice locks.',
    blockerSummary: 'Licorice Crates · Vault Core',
    difficultyLabel: 'Expert',
    accent: '#fbbf24',
    accentDark: '#92400e',
    bgTop: '#2a2259',
    bgBottom: '#141736',
    particleKind: 'stardust',
    backdropKey: 'obsidian',
    tileTheme: {
      tiles: ['#f59e0b', '#0ea5e9', '#ef4444', '#10b981', '#a855f7', '#fde047'],
      iceColor: '#fbbf24',
      iceEmissive: '#b45309',
      rimColor: '#facc15',
      boardTrim: '#d9a441',
      conveyorBelt: '#151c33',
      fogTint: '#1b2042',
    },
  },
  {
    baseName: 'Aurora Prism',
    newElement: 'Satin Ribbon Locks',
    elementBadge: 'Ribbon Lock',
    elementDescription: 'Dual 3D satin ribbons strap stacks down; adjacent clears snip them free.',
    blockerSummary: 'Ribbon Locks · Pulse / 10m',
    difficultyLabel: 'Expert+',
    accent: '#34e89e',
    accentDark: '#0c7a52',
    bgTop: '#1d587d',
    bgBottom: '#182452',
    particleKind: 'aurora',
    backdropKey: 'aurora',
    tileTheme: {
      tiles: ['#fb923c', '#06b6d4', '#f43f5e', '#34d399', '#818cf8', '#fde047'],
      iceColor: '#6ee7b7',
      iceEmissive: '#059669',
      rimColor: '#5eead4',
      boardTrim: '#ccf2ff',
      conveyorBelt: '#132c4d',
      fogTint: '#173859',
    },
  },
  {
    baseName: 'Eclipse Foundry',
    newElement: 'Mystery ? Prism Stacks',
    elementBadge: 'Mystery ?',
    elementDescription: 'Spinning 3D violet crystal cubes hide stack colors until revealed nearby.',
    blockerSummary: 'Mystery ? · 4-HP Locks',
    difficultyLabel: 'Master',
    accent: '#f97316',
    accentDark: '#9a3412',
    bgTop: '#2e1d4a',
    bgBottom: '#17112b',
    particleKind: 'ember',
    backdropKey: 'obsidian',
    tileTheme: {
      tiles: ['#ea580c', '#38bdf8', '#dc2626', '#22c55e', '#c084fc', '#facc15'],
      iceColor: '#fb7185',
      iceEmissive: '#9f1239',
      rimColor: '#fdba74',
      boardTrim: '#d97706',
      conveyorBelt: '#241838',
      fogTint: '#25193d',
    },
  },
  {
    baseName: 'Chrono Spire',
    newElement: 'Conveyor Vortex Portals',
    elementBadge: 'Portals',
    elementDescription: 'Dual counter-rotating vortex rings teleport stacks every 4 moves.',
    blockerSummary: 'Portals · 3.55s Overdrive',
    difficultyLabel: 'Master+',
    accent: '#38bdf8',
    accentDark: '#0369a1',
    bgTop: '#1d4f78',
    bgBottom: '#0e2847',
    particleKind: 'snow',
    backdropKey: 'frost',
    tileTheme: {
      tiles: ['#f97316', '#0284c7', '#e11d48', '#14b8a6', '#7c3aed', '#eab308'],
      iceColor: '#93c5fd',
      iceEmissive: '#1d4ed8',
      rimColor: '#7dd3fc',
      boardTrim: '#bae6fd',
      conveyorBelt: '#142a47',
      fogTint: '#163557',
    },
  },
  {
    baseName: 'Sovereign Crown',
    newElement: 'Rising Magma Floor',
    elementBadge: 'Magma Floor',
    elementDescription: 'Bubbling lava crust seals outer hexes every 5 moves + 4-color peaks.',
    blockerSummary: 'Rising Lava · 4-Color Targets',
    difficultyLabel: 'Extreme',
    accent: '#fb7185',
    accentDark: '#9f1239',
    bgTop: '#d46c37',
    bgBottom: '#662426',
    particleKind: 'pollen',
    backdropKey: 'blitz',
    tileTheme: {
      tiles: ['#ff8800', '#0088ff', '#d90429', '#16a34a', '#9333ea', '#facc15'],
      iceColor: '#fca5a5',
      iceEmissive: '#b91c1c',
      rimColor: '#fde047',
      boardTrim: '#fef08a',
      conveyorBelt: '#3f1b1f',
      fogTint: '#4d2224',
    },
  },
  {
    baseName: 'Mythic Zenith',
    newElement: 'All 8 Obstacles Combined',
    elementBadge: 'Gauntlet',
    elementDescription: 'Jelly, Bombs, Tar, Crates, Ribbons, Mystery ?, Portals & Lava combined.',
    blockerSummary: 'All 8 3D Obstacles Active',
    difficultyLabel: 'Grandmaster',
    accent: '#facc15',
    accentDark: '#a16207',
    bgTop: '#312e81',
    bgBottom: '#111827',
    particleKind: 'aurora',
    backdropKey: 'aurora',
    tileTheme: {
      tiles: ['#fb923c', '#38bdf8', '#f43f5e', '#4ade80', '#c084fc', '#fde047'],
      iceColor: '#fde68a',
      iceEmissive: '#d97706',
      rimColor: '#fde047',
      boardTrim: '#fef3c7',
      conveyorBelt: '#1e1b4b',
      fogTint: '#1f2354',
    },
  },
];

function toRoman(num: number): string {
  if (num <= 0) return '';
  const map: Array<[number, string]> = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = num;
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function getEraInfo(eraIndex: number): WorldEraInfo {
  const safeEra = Math.max(0, Math.floor(eraIndex));
  const startLevel = safeEra * LEVELS_PER_ERA + 1;
  const endLevel = (safeEra + 1) * LEVELS_PER_ERA;

  if (safeEra < WORLD_ERA_TEMPLATES.length) {
    const t = WORLD_ERA_TEMPLATES[safeEra];
    return {
      eraIndex: safeEra,
      worldNumber: safeEra + 1,
      name: t.baseName,
      rangeLabel: `${startLevel}–${endLevel}`,
      startLevel,
      endLevel,
      isAscension: false,
      ascensionTier: 0,
      newElement: t.newElement,
      elementBadge: t.elementBadge,
      elementDescription: t.elementDescription,
      blockerSummary: t.blockerSummary,
      difficultyLabel: t.difficultyLabel,
      accent: t.accent,
      accentDark: t.accentDark,
      bgTop: t.bgTop,
      bgBottom: t.bgBottom,
      particleKind: t.particleKind,
      backdropKey: t.backdropKey,
      tileTheme: t.tileTheme,
      conquerorTitle: getRealmConquerorTitle(safeEra),
    };
  }

  const ascensionTier = safeEra - WORLD_ERA_TEMPLATES.length + 1;
  const cycleKeys: EraTemplate['backdropKey'][] = [
    'aurora',
    'obsidian',
    'wild',
    'blitz',
    'frost',
    'honeycomb',
  ];
  const baseIdx = (ascensionTier - 1) % cycleKeys.length;
  const matched =
    WORLD_ERA_TEMPLATES.find((t) => t.backdropKey === cycleKeys[baseIdx]) ??
    WORLD_ERA_TEMPLATES[5];
  const bonusCoins = ascensionTier * 15;

  return {
    eraIndex: safeEra,
    worldNumber: safeEra + 1,
    name: `Ascension ${toRoman(ascensionTier)}`,
    rangeLabel: `${startLevel}–${endLevel}`,
    startLevel,
    endLevel,
    isAscension: true,
    ascensionTier,
    newElement: `Ascension +${bonusCoins} Coins`,
    elementBadge: `Ascend ${toRoman(ascensionTier)}`,
    elementDescription: `All blockers active with faster belts, 5-HP locks & +${bonusCoins} bonus coins.`,
    blockerSummary: `Pulse / 7m · 5 HP · +${bonusCoins}c`,
    difficultyLabel: `Ascension ${toRoman(ascensionTier)}`,
    accent: '#ffd021',
    accentDark: '#9a5800',
    bgTop: matched.bgTop,
    bgBottom: matched.bgBottom,
    particleKind: matched.particleKind,
    backdropKey: matched.backdropKey,
    tileTheme: matched.tileTheme,
    conquerorTitle: getRealmConquerorTitle(safeEra),
  };
}

export function getWorldInfoForLevel(level: number): WorldEraInfo {
  const safeLevel = Math.max(1, Math.floor(level));
  return getEraInfo(Math.floor((safeLevel - 1) / LEVELS_PER_ERA));
}

export function getPageIndexForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.floor((safeLevel - 1) / LEVELS_PER_WORLD_PAGE);
}

export function getPageBounds(pageIndex: number): { start: number; end: number } {
  const safePage = Math.max(0, Math.floor(pageIndex));
  const start = safePage * LEVELS_PER_WORLD_PAGE + 1;
  return { start, end: start + LEVELS_PER_WORLD_PAGE - 1 };
}

export function isCheckpointLevel(level: number): boolean {
  const safe = Math.max(1, Math.floor(level));
  return safe % 100 === 0 || safe % CHECKPOINT_INTERVAL === 0;
}

export interface CheckpointReward {
  level: number;
  coins: number;
  booster: BoosterKind;
  boosterCount: number;
  isWorldGate: boolean;
}

export function getCheckpointReward(level: number): CheckpointReward {
  const safe = Math.max(1, Math.floor(level));
  const era = Math.floor((safe - 1) / LEVELS_PER_ERA);
  const isWorldGate = safe % 100 === 0;
  const boosters: BoosterKind[] = ['hammer', 'shuffle', 'undo'];
  const booster = boosters[(Math.floor(safe / 15) + era) % boosters.length];
  return {
    level: safe,
    coins: isWorldGate ? 350 + era * 60 : 120 + era * 25,
    booster,
    boosterCount: isWorldGate ? 2 : 1,
    isWorldGate,
  };
}

export function getLevelElements(level: number): string[] {
  const safeLevel = Math.max(1, Math.floor(level));
  const tags: string[] = [];
  if (safeLevel >= 5 && safeLevel % 5 === 0) tags.push('Hard');
  if (safeLevel >= 1001) {
    const asc = Math.floor((safeLevel - 1001) / 100) + 1;
    tags.push(`Ascension ${toRoman(asc)}`);
  } else if (safeLevel >= 901) tags.push('Grand Gauntlet');
  else if (safeLevel >= 801) tags.push('Quad Quota');
  else if (safeLevel >= 701) tags.push('Overdrive Belt');
  else if (safeLevel >= 601) tags.push('Heavy Lock');
  else if (safeLevel >= 501) tags.push('Prism Frenzy');
  else if (safeLevel >= 401) tags.push('Vault Core');
  else if (safeLevel >= 301) tags.push('Wild Rush');
  else if (safeLevel >= 201) tags.push('Blitz Surge');
  else if (safeLevel >= 101) tags.push('Dual Ice');

  if (safeLevel >= 3 && safeLevel < 101) tags.push('Padlocks');
  if (safeLevel >= 4 && safeLevel < 301 && safeLevel % 4 === 0) tags.push('Bombs');
  if (safeLevel >= 2 && safeLevel < 101 && tags.length === 0) tags.push('Wildcards');
  if (tags.length === 0) tags.push('Classic');
  return tags;
}

const SHAPE_LABELS: Record<BoardShapeId, string> = {
  classic: 'Royal 19-Hex',
  ring: 'Ring Citadel',
  hourglass: 'Hourglass',
  bridge: 'Sky Bridge',
  twin: 'Twin Peaks',
  star: 'Star Prism',
};

export interface LevelGoalPreview {
  shapeLabel: string;
  goalText: string;
  colorCount: number;
  targetColorCount: number;
  iceCount: number;
  maxIceHp: number;
  beltSpeedSec: string;
  frostPulseMoves: number;
  beltSurge: boolean;
  coreVaultLocks: boolean;
  activeObstacles: string[];
  isHard: boolean;
  isMiniBoss: boolean;
  isWorldBoss: boolean;
  elements: string[];
  world: WorldEraInfo;
}

export function getLevelGoalPreview(level: number): LevelGoalPreview {
  const safeLevel = Math.max(1, Math.floor(level));
  const cfg = generateLevelConfig(safeLevel);
  const world = getWorldInfoForLevel(safeLevel);
  const shapeLabel = SHAPE_LABELS[cfg.shape] ?? 'Royal Hex';
  const maxIceHp = cfg.iceCells.reduce((m, c) => Math.max(m, c.hp), 0);
  const iceText =
    cfg.iceCells.length > 0
      ? ` · ${cfg.iceCells.length} Ice${maxIceHp > 1 ? ` (${maxIceHp}HP)` : ''}`
      : '';
  const activeObstacles: string[] = [];
  if (cfg.frostingCells && cfg.frostingCells.length > 0) activeObstacles.push(`Jelly ×${cfg.frostingCells.length}`);
  if (cfg.countdownCells && cfg.countdownCells.length > 0) activeObstacles.push(`Bomb ${cfg.countdownCells[0].moves}m`);
  if (cfg.tarCells && cfg.tarCells.length > 0) activeObstacles.push(`Tar ×${cfg.tarCells.length}`);
  if (cfg.crateCells && cfg.crateCells.length > 0) activeObstacles.push(`Crate ×${cfg.crateCells.length}`);
  if (cfg.ribbonCells && cfg.ribbonCells.length > 0) activeObstacles.push(`Ribbon ×${cfg.ribbonCells.length}`);
  if (cfg.mysteryCells && cfg.mysteryCells.length > 0) activeObstacles.push(`? ×${cfg.mysteryCells.length}`);
  if (cfg.portalCells && cfg.portalCells.length >= 2) activeObstacles.push('Portals');
  if (cfg.lavaCells && cfg.lavaCells.length > 0) activeObstacles.push(`Lava ×${cfg.lavaCells.length}`);
  const isMiniBoss = safeLevel >= 50 && safeLevel % 50 === 0 && safeLevel % 100 !== 0;
  const isWorldBoss = safeLevel >= 100 && safeLevel % 100 === 0;
  return {
    shapeLabel,
    goalText: `Goal ${cfg.targetQuota}${iceText}`,
    colorCount: cfg.colorCount,
    targetColorCount: cfg.colorTargets.length || 1,
    iceCount: cfg.iceCells.length,
    maxIceHp,
    beltSpeedSec: (cfg.conveyorIntervalMs / 1000).toFixed(1),
    frostPulseMoves: cfg.frostPulseEveryMoves ?? 0,
    beltSurge: Boolean(cfg.beltSurgeAtPct && cfg.beltSurgeAtPct > 0),
    coreVaultLocks: Boolean(cfg.coreVaultLocks),
    activeObstacles,
    isHard: safeLevel >= 5 && safeLevel % 5 === 0,
    isMiniBoss,
    isWorldBoss,
    elements: getLevelElements(safeLevel),
    world,
  };
}

const MAX_LEVEL_KEY = 'hexaflow_max_unlocked_level_v1';
const LEVEL_STARS_KEY = 'hexaflow_level_stars_v1';
const CLAIMED_CHECKPOINTS_KEY = 'hexaflow_claimed_checkpoints_v1';

export function loadMaxUnlockedLevel(fallbackLevel = 1): number {
  const safeFallback = Math.max(1, Math.floor(fallbackLevel));
  try {
    const raw = window.localStorage.getItem(MAX_LEVEL_KEY);
    if (!raw) return safeFallback;
    const parsed = Math.floor(Number(raw));
    if (!Number.isFinite(parsed) || parsed < 1) return safeFallback;
    return Math.max(safeFallback, parsed);
  } catch {
    return safeFallback;
  }
}

export function saveMaxUnlockedLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  const current = loadMaxUnlockedLevel(safe);
  const next = Math.max(current, safe);
  try {
    window.localStorage.setItem(MAX_LEVEL_KEY, String(next));
  } catch {
    // ignore storage quota failures
  }
  return next;
}

export function loadLevelStars(): Record<number, number> {
  try {
    const raw = window.localStorage.getItem(LEVEL_STARS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const lvl = Math.floor(Number(k));
      const stars = Math.floor(Number(v));
      if (Number.isFinite(lvl) && lvl >= 1 && Number.isFinite(stars) && stars >= 1) {
        out[lvl] = Math.min(3, stars);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function computeLevelStars(
  bestCombo: number,
  score: number,
  targetQuota: number
): number {
  if (bestCombo >= 3 || score >= Math.max(450, targetQuota * 22)) return 3;
  if (bestCombo >= 2 || score >= Math.max(220, targetQuota * 12)) return 2;
  return 1;
}

export function recordLevelStars(level: number, stars: number): Record<number, number> {
  const safeLvl = Math.max(1, Math.floor(level));
  const safeStars = Math.max(1, Math.min(3, Math.floor(stars)));
  const current = loadLevelStars();
  if ((current[safeLvl] ?? 0) >= safeStars) return current;
  const next = { ...current, [safeLvl]: safeStars };
  try {
    window.localStorage.setItem(LEVEL_STARS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota failures
  }
  return next;
}

export function loadClaimedCheckpoints(): number[] {
  try {
    const raw = window.localStorage.getItem(CLAIMED_CHECKPOINTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((n) => Math.floor(Number(n)))
      .filter((n) => Number.isFinite(n) && n >= 1);
  } catch {
    return [];
  }
}

export function markCheckpointClaimed(level: number): number[] {
  const safe = Math.max(1, Math.floor(level));
  const current = loadClaimedCheckpoints();
  if (current.includes(safe)) return current;
  const next = [...current, safe];
  try {
    window.localStorage.setItem(CLAIMED_CHECKPOINTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota failures
  }
  return next;
}
