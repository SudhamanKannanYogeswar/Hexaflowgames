/**
 * Lightweight, privacy-friendly retention & growth helpers (localStorage-only).
 * Zero network spam, zero telemetry UI clutter — ready to bridge to native
 * Play Store In-App Review, LocalNotifications, and Firebase Analytics plugins.
 */

const REVIEW_STATE_KEY = 'hexaflow_review_state_v1';
const LEVEL_FUNNEL_KEY = 'hexaflow_level_funnel_v1';
const REMINDER_PREF_KEY = 'hexaflow_daily_reminder_v1';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.hexaflow.game';
const REVIEW_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_TRACKED_LEVELS = 120;

interface ReviewState {
  rated: boolean;
  lastPromptAt: number;
  dismissCount: number;
}

export interface LevelFunnelEntry {
  starts: number;
  wins: number;
  fails: number;
  lastAt: number;
}

export type LevelFunnelMap = Record<string, LevelFunnelEntry>;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Gracefully ignore storage quota or private-mode restrictions
  }
}

export function getStoreReviewUrl(): string {
  return PLAY_STORE_URL;
}

export function loadReviewState(): ReviewState {
  const parsed = safeReadJson<Partial<ReviewState>>(REVIEW_STATE_KEY, {});
  return {
    rated: Boolean(parsed.rated),
    lastPromptAt:
      typeof parsed.lastPromptAt === 'number' && Number.isFinite(parsed.lastPromptAt)
        ? parsed.lastPromptAt
        : 0,
    dismissCount:
      typeof parsed.dismissCount === 'number' && Number.isFinite(parsed.dismissCount)
        ? Math.max(0, Math.floor(parsed.dismissCount))
        : 0,
  };
}

/**
 * Only ask players to rate after a positive moment (3-win streak, boss clear,
 * or key milestone) and never after a loss. Caps prompts with a 14-day cooldown.
 */
export function isReviewPromptEligible(
  level: number,
  winStreak: number,
  isBossLevel: boolean
): boolean {
  if (level < 3) return false;
  const state = loadReviewState();
  if (state.rated || state.dismissCount >= 3) return false;
  const now = Date.now();
  if (state.lastPromptAt > 0 && now - state.lastPromptAt < REVIEW_COOLDOWN_MS) {
    return false;
  }
  return winStreak >= 3 || isBossLevel || level === 10 || level === 25;
}

export function markReviewPromptAction(action: 'rated' | 'later'): void {
  const prev = loadReviewState();
  safeWriteJson(REVIEW_STATE_KEY, {
    rated: action === 'rated' ? true : prev.rated,
    lastPromptAt: Date.now(),
    dismissCount: action === 'later' ? prev.dismissCount + 1 : prev.dismissCount,
  });
}

export function recordLevelFunnelEvent(
  event: 'start' | 'win' | 'fail',
  level: number
): void {
  if (!Number.isFinite(level) || level < 1) return;
  const key = String(Math.floor(level));
  const map = safeReadJson<LevelFunnelMap>(LEVEL_FUNNEL_KEY, {});
  const cur: LevelFunnelEntry = map[key] ?? { starts: 0, wins: 0, fails: 0, lastAt: 0 };
  if (event === 'start') cur.starts += 1;
  else if (event === 'win') cur.wins += 1;
  else cur.fails += 1;
  cur.lastAt = Date.now();
  map[key] = cur;

  const keys = Object.keys(map);
  if (keys.length > MAX_TRACKED_LEVELS) {
    keys.sort((a, b) => (map[a]?.lastAt ?? 0) - (map[b]?.lastAt ?? 0));
    const dropCount = keys.length - MAX_TRACKED_LEVELS;
    for (let i = 0; i < dropCount; i += 1) {
      delete map[keys[i]];
    }
  }
  safeWriteJson(LEVEL_FUNNEL_KEY, map);
}

export function getLevelFunnelSnapshot(): LevelFunnelMap {
  return safeReadJson<LevelFunnelMap>(LEVEL_FUNNEL_KEY, {});
}

export function loadReminderEnabled(): boolean {
  try {
    return window.localStorage.getItem(REMINDER_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveReminderEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(REMINDER_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Gracefully ignore storage quota or private-mode restrictions
  }
}
