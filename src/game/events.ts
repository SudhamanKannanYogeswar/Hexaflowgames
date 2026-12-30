import type { ActiveEventState, PersistentSave, TileSkinId } from './types';

export interface EventDef {
  id: 'sakura_rush' | 'golden_cascade' | 'frost_festival' | 'neon_surge';
  icon: 'flower' | 'sparkles' | 'snowflake' | 'zap';
  accent: string;
  accentSoft: string;
  bonusSkin: TileSkinId;
  tiers: ReadonlyArray<{ target: number; coins: number }>;
}

const EVENT_DURATION_MS = 72 * 60 * 60 * 1000; // 72-hour rolling global event window

export const EVENT_DEFS: readonly EventDef[] = [
  {
    id: 'sakura_rush',
    icon: 'flower',
    accent: '#d96b8c',
    accentSoft: 'rgba(217, 107, 140, 0.16)',
    bonusSkin: 'porcelain',
    tiers: [
      { target: 20, coins: 40 },
      { target: 50, coins: 70 },
      { target: 100, coins: 110 },
      { target: 180, coins: 160 },
      { target: 280, coins: 260 },
    ],
  },
  {
    id: 'golden_cascade',
    icon: 'sparkles',
    accent: '#d99a2b',
    accentSoft: 'rgba(217, 154, 43, 0.16)',
    bonusSkin: 'obsidian',
    tiers: [
      { target: 20, coins: 40 },
      { target: 50, coins: 70 },
      { target: 100, coins: 110 },
      { target: 180, coins: 160 },
      { target: 280, coins: 260 },
    ],
  },
  {
    id: 'frost_festival',
    icon: 'snowflake',
    accent: '#3e92b5',
    accentSoft: 'rgba(62, 146, 181, 0.16)',
    bonusSkin: 'porcelain',
    tiers: [
      { target: 20, coins: 40 },
      { target: 50, coins: 70 },
      { target: 100, coins: 110 },
      { target: 180, coins: 160 },
      { target: 280, coins: 260 },
    ],
  },
  {
    id: 'neon_surge',
    icon: 'zap',
    accent: '#8b5cf6',
    accentSoft: 'rgba(139, 92, 246, 0.16)',
    bonusSkin: 'prism',
    tiers: [
      { target: 20, coins: 40 },
      { target: 50, coins: 70 },
      { target: 100, coins: 110 },
      { target: 180, coins: 160 },
      { target: 280, coins: 260 },
    ],
  },
] as const;

export function getActiveEventWindow(nowMs = Date.now()): {
  def: EventDef;
  cycleKey: string;
  endsAtMs: number;
} {
  const cycleIndex = Math.floor(nowMs / EVENT_DURATION_MS);
  const def = EVENT_DEFS[((cycleIndex % EVENT_DEFS.length) + EVENT_DEFS.length) % EVENT_DEFS.length];
  const endsAtMs = (cycleIndex + 1) * EVENT_DURATION_MS;
  return {
    def,
    cycleKey: `${def.id}-${cycleIndex}`,
    endsAtMs,
  };
}

export function formatEventCountdown(endsAtMs: number, nowMs = Date.now()): string {
  const ms = Math.max(0, endsAtMs - nowMs);
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h`;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function sanitizeEventProgress(
  raw: unknown,
  nowMs = Date.now()
): NonNullable<PersistentSave['eventProgress']> {
  const { cycleKey } = getActiveEventWindow(nowMs);
  if (!raw || typeof raw !== 'object') {
    return { cycleKey, tilesCleared: 0, claimedTiers: [] };
  }
  const obj = raw as Partial<NonNullable<PersistentSave['eventProgress']>>;
  if (obj.cycleKey !== cycleKey) {
    return { cycleKey, tilesCleared: 0, claimedTiers: [] };
  }
  const tilesCleared =
    typeof obj.tilesCleared === 'number' && Number.isFinite(obj.tilesCleared) && obj.tilesCleared >= 0
      ? Math.floor(obj.tilesCleared)
      : 0;
  const claimedTiers = Array.isArray(obj.claimedTiers)
    ? Array.from(
        new Set(
          obj.claimedTiers.filter(
            (t): t is number => typeof t === 'number' && Number.isInteger(t) && t >= 0 && t < 5
          )
        )
      )
    : [];
  return { cycleKey, tilesCleared, claimedTiers };
}

export function evaluateActiveEvent(
  progress: NonNullable<PersistentSave['eventProgress']>,
  unlockedSkins: TileSkinId[],
  nowMs = Date.now()
): ActiveEventState {
  const { def, cycleKey, endsAtMs } = getActiveEventWindow(nowMs);
  const safe = progress.cycleKey === cycleKey
    ? progress
    : { cycleKey, tilesCleared: 0, claimedTiers: [] };
  const claimedSet = new Set(safe.claimedTiers);

  const tiers = def.tiers.map((t, idx) => {
    const claimed = claimedSet.has(idx);
    const unlocked = safe.tilesCleared >= t.target;
    const isFinal = idx === def.tiers.length - 1;
    const unlocksSkin = isFinal && !unlockedSkins.includes(def.bonusSkin) ? def.bonusSkin : undefined;
    return {
      tier: idx,
      target: t.target,
      coins: t.coins,
      unlocksSkin,
      claimed,
      claimable: unlocked && !claimed,
    };
  });

  return {
    id: def.id,
    cycleKey,
    icon: def.icon,
    accent: def.accent,
    accentSoft: def.accentSoft,
    endsAtMs,
    tilesCleared: safe.tilesCleared,
    maxTarget: def.tiers[def.tiers.length - 1].target,
    bonusSkin: def.bonusSkin,
    tiers,
  };
}
