import { isValidBeltFinishId } from './beltFinishes';
import { sanitizeEventProgress } from './events';
import { sanitizeLeaderboard } from './leaderboard';
import { sanitizeDailyQuests } from './quests';
import { isValidTileSkinId } from './skins';
import { THEME_ORDER, THEMES } from './themes';
import type {
  BeltFinishId,
  BoosterInventory,
  HapticStrength,
  PersistentSave,
  ThemeId,
  TileSkinId,
} from './types';

const STORAGE_KEY = 'hexa_flow_save_v1';

const DEFAULT_SAVE: PersistentSave = {
  version: 1,
  level: 1,
  coins: 80,
  highScore: 0,
  bestCombo: 1,
  activeTheme: 'nordic',
  unlockedThemes: ['nordic'],
  soundEnabled: true,
  hapticsEnabled: true,
};

function isValidThemeId(id: unknown): id is ThemeId {
  return typeof id === 'string' && (THEME_ORDER as readonly string[]).includes(id);
}

function isValidHapticStrength(val: unknown): val is HapticStrength {
  return val === 'off' || val === 'light' || val === 'strong';
}

export function loadSave(): PersistentSave {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, unlockedThemes: ['nordic'] };
    const parsed = JSON.parse(raw) as Partial<PersistentSave>;
    const unlocked = Array.isArray(parsed.unlockedThemes)
      ? Array.from(new Set(parsed.unlockedThemes.filter(isValidThemeId)))
      : (['nordic'] as ThemeId[]);
    if (!unlocked.includes('nordic')) unlocked.unshift('nordic');

    const activeTheme =
      isValidThemeId(parsed.activeTheme) && unlocked.includes(parsed.activeTheme)
        ? parsed.activeTheme
        : 'nordic';

    const level =
      typeof parsed.level === 'number' && Number.isFinite(parsed.level) && parsed.level >= 1
        ? Math.floor(parsed.level)
        : 1;
    const coins =
      typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
        ? Math.floor(parsed.coins)
        : DEFAULT_SAVE.coins;
    const highScore =
      typeof parsed.highScore === 'number' && Number.isFinite(parsed.highScore) && parsed.highScore >= 0
        ? Math.floor(parsed.highScore)
        : 0;
    const bestCombo =
      typeof parsed.bestCombo === 'number' && Number.isFinite(parsed.bestCombo) && parsed.bestCombo >= 1
        ? Math.floor(parsed.bestCombo)
        : 1;

    let activeBoard: PersistentSave['activeBoard'] | undefined;
    if (
      parsed.activeBoard &&
      typeof parsed.activeBoard.level === 'number' &&
      parsed.activeBoard.level === level &&
      Array.isArray(parsed.activeBoard.cells) &&
      Array.isArray(parsed.activeBoard.bays)
    ) {
      activeBoard = parsed.activeBoard;
    }

    const totalClears =
      typeof parsed.totalClears === 'number' && Number.isFinite(parsed.totalClears) && parsed.totalClears >= 0
        ? Math.floor(parsed.totalClears)
        : 0;
    const dailyStreak =
      typeof parsed.dailyStreak === 'number' && Number.isFinite(parsed.dailyStreak) && parsed.dailyStreak >= 0
        ? Math.floor(parsed.dailyStreak)
        : 0;
    const winStreak =
      typeof parsed.winStreak === 'number' && Number.isFinite(parsed.winStreak) && parsed.winStreak >= 0
        ? Math.floor(parsed.winStreak)
        : 0;
    const lastClaimDate =
      typeof parsed.lastClaimDate === 'string' ? parsed.lastClaimDate : undefined;
    const dailyCompletedDates = Array.isArray(parsed.dailyCompletedDates)
      ? parsed.dailyCompletedDates.filter((d): d is string => typeof d === 'string').slice(-60)
      : [];
    const claimedAchievements = Array.isArray(parsed.claimedAchievements)
      ? parsed.claimedAchievements.filter((id): id is import('./types').AchievementId => typeof id === 'string')
      : [];

    const unlockedSkins: TileSkinId[] = Array.isArray(parsed.unlockedSkins)
      ? Array.from(new Set(parsed.unlockedSkins.filter(isValidTileSkinId)))
      : ['classic'];
    if (!unlockedSkins.includes('classic')) unlockedSkins.unshift('classic');
    const activeSkin: TileSkinId =
      isValidTileSkinId(parsed.activeSkin) && unlockedSkins.includes(parsed.activeSkin)
        ? parsed.activeSkin
        : 'classic';

    const unlockedBeltFinishes: BeltFinishId[] = Array.isArray(parsed.unlockedBeltFinishes)
      ? Array.from(new Set(parsed.unlockedBeltFinishes.filter(isValidBeltFinishId)))
      : ['classic'];
    if (!unlockedBeltFinishes.includes('classic')) unlockedBeltFinishes.unshift('classic');
    const activeBeltFinish: BeltFinishId =
      isValidBeltFinishId(parsed.activeBeltFinish) &&
      unlockedBeltFinishes.includes(parsed.activeBeltFinish)
        ? parsed.activeBeltFinish
        : 'classic';

    const rawInv = parsed.boosterInventory;
    const clampInt = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(99, Math.floor(v)) : 0;
    const boosterInventory: BoosterInventory = {
      hammer: clampInt(rawInv?.hammer),
      shuffle: clampInt(rawInv?.shuffle),
      undo: clampInt(rawInv?.undo),
    };
    const lastSpinDate =
      typeof parsed.lastSpinDate === 'string' ? parsed.lastSpinDate : undefined;

    const hapticsEnabled = typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true;
    const hapticStrength: HapticStrength = isValidHapticStrength(parsed.hapticStrength)
      ? parsed.hapticStrength
      : hapticsEnabled
        ? 'strong'
        : 'off';
    const emblemsEnabled = typeof parsed.emblemsEnabled === 'boolean' ? parsed.emblemsEnabled : true;
    const leaderboard = sanitizeLeaderboard(parsed.leaderboard);

    const eventProgress = sanitizeEventProgress(parsed.eventProgress);
    const dailyQuests = sanitizeDailyQuests(parsed.dailyQuests);

    return {
      version: 1,
      level,
      coins,
      highScore,
      bestCombo,
      activeTheme,
      unlockedThemes: unlocked,
      activeSkin,
      unlockedSkins,
      activeBeltFinish,
      unlockedBeltFinishes,
      boosterInventory,
      lastSpinDate,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      hapticsEnabled: hapticStrength !== 'off',
      hapticStrength,
      emblemsEnabled,
      leaderboard,
      totalClears,
      dailyStreak,
      winStreak,
      lastClaimDate,
      dailyCompletedDates,
      claimedAchievements,
      eventProgress,
      dailyQuests,
      activeBoard,
    };
  } catch {
    return {
      ...DEFAULT_SAVE,
      unlockedThemes: ['nordic'],
      activeSkin: 'classic',
      unlockedSkins: ['classic'],
      activeBeltFinish: 'classic',
      unlockedBeltFinishes: ['classic'],
      boosterInventory: { hammer: 0, shuffle: 0, undo: 0 },
      lastSpinDate: undefined,
      hapticStrength: 'strong',
      emblemsEnabled: true,
      leaderboard: [],
      winStreak: 0,
      eventProgress: sanitizeEventProgress(undefined),
      dailyQuests: sanitizeDailyQuests(undefined),
    };
  }
}

export function persistSave(save: PersistentSave): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Gracefully ignore storage quota or private-mode restrictions
  }
}

export function computeMilestoneUnlocks(level: number, current: ThemeId[]): ThemeId[] {
  const next = new Set<ThemeId>(current);
  for (const id of THEME_ORDER) {
    if (level >= THEMES[id].unlockLevel) {
      next.add(id);
    }
  }
  return Array.from(next);
}

/**
 * Erases all Hexa Flow local progress, preferences, stars, profile, and growth keys.
 * Used by the Play Store & App Store mandatory in-app Delete Account & Data flow.
 */
export function clearAllLocalGameData(): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && (key.startsWith('hexa_flow_') || key.startsWith('hexaflow_'))) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Gracefully ignore private-mode or storage restrictions
  }
}

