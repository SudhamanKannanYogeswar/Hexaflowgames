import type { BoosterKind } from './types';

export const CROWN_CHEST_TARGET_WINS = 5;
const CROWN_CHEST_STORAGE_KEY = 'hexa_flow_crown_chest_v1';

export interface StreakTierInfo {
  tier: 0 | 1 | 2 | 3;
  name: string;
  perkLabel: string;
  accent: string;
  accentDark: string;
  isSuperHexa: boolean;
  nextAt: number | null;
}

/**
 * Royal Match-inspired tiered Win-Streak ladder.
 * - Tier 1 (1-2 wins): Warmup flame (+10% streak coins)
 * - Tier 2 (3-4 wins): Free Rainbow Wildcard pre-loaded on next board
 * - Tier 3 (5+ wins): SUPER HEXA (Free Wildcard + Bomb + golden aura + faster Fever!)
 */
export function getStreakTier(winStreak: number): StreakTierInfo {
  const s = Math.max(0, Math.floor(winStreak));
  if (s >= 5) {
    return {
      tier: 3,
      name: 'SUPER HEXA',
      perkLabel: 'Wild + Bomb · Golden Aura',
      accent: '#ffb800',
      accentDark: '#c95c00',
      isSuperHexa: true,
      nextAt: null,
    };
  }
  if (s >= 3) {
    return {
      tier: 2,
      name: 'Crown Streak',
      perkLabel: 'Free Wildcard on board',
      accent: '#9f4dff',
      accentDark: '#5b1cc4',
      isSuperHexa: false,
      nextAt: 5,
    };
  }
  if (s >= 1) {
    return {
      tier: 1,
      name: 'Warming Up',
      perkLabel: 'Keep going for Free Wildcard!',
      accent: '#ff7a1a',
      accentDark: '#c2410c',
      isSuperHexa: false,
      nextAt: 3,
    };
  }
  return {
    tier: 0,
    name: 'Fresh Start',
    perkLabel: 'Win 3 in a row for a Free Wildcard',
    accent: '#64748b',
    accentDark: '#334155',
    isSuperHexa: false,
    nextAt: 3,
  };
}

export interface CrownChestReward {
  coins: number;
  booster: BoosterKind;
  boosterCount: number;
  isJackpot: boolean;
}

interface StoredChestState {
  wins: number;
  chestsOpened: number;
}

export function loadCrownChestState(): StoredChestState {
  try {
    const raw = window.localStorage.getItem(CROWN_CHEST_STORAGE_KEY);
    if (!raw) return { wins: 0, chestsOpened: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredChestState>;
    const wins =
      typeof parsed.wins === 'number' && Number.isFinite(parsed.wins) && parsed.wins >= 0
        ? Math.min(CROWN_CHEST_TARGET_WINS, Math.floor(parsed.wins))
        : 0;
    const chestsOpened =
      typeof parsed.chestsOpened === 'number' &&
      Number.isFinite(parsed.chestsOpened) &&
      parsed.chestsOpened >= 0
        ? Math.floor(parsed.chestsOpened)
        : 0;
    return { wins, chestsOpened };
  } catch {
    return { wins: 0, chestsOpened: 0 };
  }
}

export function saveCrownChestState(state: StoredChestState): void {
  try {
    window.localStorage.setItem(CROWN_CHEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota/privacy failures gracefully
  }
}

export function recordCrownChestWin(): StoredChestState {
  const prev = loadCrownChestState();
  const next: StoredChestState = {
    wins: Math.min(CROWN_CHEST_TARGET_WINS, prev.wins + 1),
    chestsOpened: prev.chestsOpened,
  };
  saveCrownChestState(next);
  return next;
}

/** Variable-ratio juicy reward when cracking open the 5-Win Crown Chest */
export function rollCrownChestReward(): CrownChestReward {
  const roll = Math.random();
  const isJackpot = roll > 0.85;
  const coins = isJackpot
    ? 180
    : roll > 0.55
      ? 125
      : roll > 0.25
        ? 95
        : 75;
  const boosters: BoosterKind[] = ['hammer', 'shuffle', 'undo'];
  const booster = boosters[Math.floor(Math.random() * boosters.length)];
  const boosterCount = isJackpot ? 2 : 1;
  return { coins, booster, boosterCount, isJackpot };
}

/* ============================================================================
 * PHASE 2: Daily Streak Freeze Shield (Duolingo habit protection)
 * ============================================================================ */
export const STREAK_FREEZE_COST = 120;
export const MAX_STREAK_FREEZES = 2;
const STREAK_FREEZE_KEY = 'hexa_flow_streak_freeze_v1';

export function loadStreakFreezeCount(): number {
  try {
    const raw = window.localStorage.getItem(STREAK_FREEZE_KEY);
    if (!raw) return 0;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? Math.max(0, Math.min(MAX_STREAK_FREEZES, n)) : 0;
  } catch {
    return 0;
  }
}

export function saveStreakFreezeCount(count: number): void {
  try {
    const safe = Math.max(0, Math.min(MAX_STREAK_FREEZES, Math.floor(count)));
    window.localStorage.setItem(STREAK_FREEZE_KEY, String(safe));
  } catch {
    // Ignore storage errors gracefully
  }
}

/* ============================================================================
 * PHASE 2: Hexa Duel Division Leagues & Head-to-Head Record
 * ============================================================================ */
const DUEL_LEAGUE_KEY = 'hexa_flow_duel_league_v1';

export interface DuelStats {
  trophies: number;
  wins: number;
  losses: number;
  currentStreak: number;
  bestStreak: number;
}

export interface DuelDivisionInfo {
  name: 'Bronze' | 'Silver' | 'Gold' | 'Diamond' | 'Legend';
  minTrophies: number;
  nextAt: number | null;
  color: string;
  gradient: string;
  edge: string;
}

const DUEL_DIVISIONS: DuelDivisionInfo[] = [
  {
    name: 'Bronze',
    minTrophies: 0,
    nextAt: 60,
    color: '#c97a36',
    gradient: 'linear-gradient(180deg, #e59b5c 0%, #9e561c 100%)',
    edge: '#6b360d',
  },
  {
    name: 'Silver',
    minTrophies: 60,
    nextAt: 160,
    color: '#6e83a1',
    gradient: 'linear-gradient(180deg, #cbd5e1 0%, #64748b 100%)',
    edge: '#334155',
  },
  {
    name: 'Gold',
    minTrophies: 160,
    nextAt: 300,
    color: '#e59a1a',
    gradient: 'linear-gradient(180deg, #ffda38 0%, #e5830a 100%)',
    edge: '#9c4a00',
  },
  {
    name: 'Diamond',
    minTrophies: 300,
    nextAt: 500,
    color: '#0ea5e9',
    gradient: 'linear-gradient(180deg, #67e8f9 0%, #0284c7 100%)',
    edge: '#075985',
  },
  {
    name: 'Legend',
    minTrophies: 500,
    nextAt: null,
    color: '#9333ea',
    gradient: 'linear-gradient(180deg, #e879f9 0%, #7e22ce 100%)',
    edge: '#4c1d95',
  },
];

export function getDuelDivision(trophies: number): DuelDivisionInfo {
  let chosen = DUEL_DIVISIONS[0];
  for (const div of DUEL_DIVISIONS) {
    if (trophies >= div.minTrophies) chosen = div;
  }
  return chosen;
}

export function loadDuelStats(): DuelStats {
  try {
    const raw = window.localStorage.getItem(DUEL_LEAGUE_KEY);
    if (!raw) return { trophies: 0, wins: 0, losses: 0, currentStreak: 0, bestStreak: 0 };
    const p = JSON.parse(raw) as Partial<DuelStats>;
    return {
      trophies: typeof p.trophies === 'number' && Number.isFinite(p.trophies) ? Math.max(0, Math.floor(p.trophies)) : 0,
      wins: typeof p.wins === 'number' && Number.isFinite(p.wins) ? Math.max(0, Math.floor(p.wins)) : 0,
      losses: typeof p.losses === 'number' && Number.isFinite(p.losses) ? Math.max(0, Math.floor(p.losses)) : 0,
      currentStreak: typeof p.currentStreak === 'number' && Number.isFinite(p.currentStreak) ? Math.max(0, Math.floor(p.currentStreak)) : 0,
      bestStreak: typeof p.bestStreak === 'number' && Number.isFinite(p.bestStreak) ? Math.max(0, Math.floor(p.bestStreak)) : 0,
    };
  } catch {
    return { trophies: 0, wins: 0, losses: 0, currentStreak: 0, bestStreak: 0 };
  }
}

export function recordDuelResult(won: boolean): { stats: DuelStats; delta: number } {
  const prev = loadDuelStats();
  if (won) {
    const nextStreak = prev.currentStreak + 1;
    const delta = 30 + (nextStreak >= 2 ? 10 : 0);
    const stats: DuelStats = {
      trophies: prev.trophies + delta,
      wins: prev.wins + 1,
      losses: prev.losses,
      currentStreak: nextStreak,
      bestStreak: Math.max(prev.bestStreak, nextStreak),
    };
    try {
      window.localStorage.setItem(DUEL_LEAGUE_KEY, JSON.stringify(stats));
    } catch {
      // Ignore storage error
    }
    return { stats, delta };
  }
  const delta = prev.trophies >= 8 ? -8 : -prev.trophies;
  const stats: DuelStats = {
    trophies: Math.max(0, prev.trophies + delta),
    wins: prev.wins,
    losses: prev.losses + 1,
    currentStreak: 0,
    bestStreak: prev.bestStreak,
  };
  try {
    window.localStorage.setItem(DUEL_LEAGUE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage error
  }
  return { stats, delta };
}

/* ============================================================================
 * PHASE 2: Daily Friend-Invite Organic Growth Reward (+25 Coins once/day)
 * ============================================================================ */
export const DAILY_INVITE_BONUS_COINS = 25;
const DAILY_INVITE_KEY = 'hexa_flow_daily_invite_date_v1';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function canClaimDailyInviteBonus(): boolean {
  try {
    return window.localStorage.getItem(DAILY_INVITE_KEY) !== todayIso();
  } catch {
    return false;
  }
}

export function markDailyInviteBonusClaimed(): void {
  try {
    window.localStorage.setItem(DAILY_INVITE_KEY, todayIso());
  } catch {
    // Ignore storage error
  }
}

/* ============================================================================
 * Player Profile (Instant Guest Name + Avatar Color — Zero Login Friction)
 * ============================================================================ */
const PROFILE_KEY = 'hexa_flow_profile_v1';

export const AVATAR_PALETTE = [
  '#ff5a6e', // Coral
  '#14b8a6', // Teal
  '#f59e0b', // Amber
  '#8b5cf6', // Plum
  '#2563eb', // Sapphire
  '#16a34a', // Emerald
] as const;

export interface PlayerProfile {
  name: string;
  avatarColor: string;
}

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return cleaned || 'Player';
}

export function loadPlayerProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: 'Player', avatarColor: AVATAR_PALETTE[4] };
    const p = JSON.parse(raw) as Partial<PlayerProfile>;
    const name = typeof p.name === 'string' ? sanitizePlayerName(p.name) : 'Player';
    const avatarColor =
      typeof p.avatarColor === 'string' &&
      (AVATAR_PALETTE as readonly string[]).includes(p.avatarColor)
        ? p.avatarColor
        : AVATAR_PALETTE[4];
    return { name, avatarColor };
  } catch {
    return { name: 'Player', avatarColor: AVATAR_PALETTE[4] };
  }
}

export function savePlayerProfile(profile: PlayerProfile): PlayerProfile {
  const clean: PlayerProfile = {
    name: sanitizePlayerName(profile.name),
    avatarColor: (AVATAR_PALETTE as readonly string[]).includes(profile.avatarColor)
      ? profile.avatarColor
      : AVATAR_PALETTE[4],
  };
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage error
  }
  return clean;
}
