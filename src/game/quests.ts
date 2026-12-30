import { getTodayKey, hashDateKey } from './daily';
import { createRng } from './levelGenerator';
import type { DailyQuestKind, DailyQuestsState, PersistentSave } from './types';

interface QuestTemplate {
  kind: DailyQuestKind;
  icon: 'layers' | 'flame' | 'zap' | 'snowflake' | 'sparkles' | 'bomb';
  target: number;
  rewardCoins: number;
}

const QUEST_POOL: readonly QuestTemplate[] = [
  { kind: 'clearTiles', icon: 'layers', target: 35, rewardCoins: 35 },
  { kind: 'dominoClears', icon: 'zap', target: 3, rewardCoins: 45 },
  { kind: 'comboHits', icon: 'flame', target: 2, rewardCoins: 50 },
  { kind: 'breakIce', icon: 'snowflake', target: 2, rewardCoins: 55 },
  { kind: 'useWildcard', icon: 'sparkles', target: 1, rewardCoins: 50 },
  { kind: 'playBomb', icon: 'bomb', target: 1, rewardCoins: 55 },
] as const;

export const DAILY_QUEST_BONUS_COINS = 80;

export function getTodayQuestTemplates(dateKey = getTodayKey()): QuestTemplate[] {
  const rng = createRng((hashDateKey(dateKey) ^ 0x51a7f3) >>> 0);
  const pool = [...QUEST_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // Always keep clearTiles as slot 0 so every player can make instant progress even on Level 1
  const clearIdx = pool.findIndex((q) => q.kind === 'clearTiles');
  if (clearIdx > 0) {
    [pool[0], pool[clearIdx]] = [pool[clearIdx], pool[0]];
  }
  return pool.slice(0, 3);
}

export function sanitizeDailyQuests(
  raw: unknown,
  dateKey = getTodayKey()
): NonNullable<PersistentSave['dailyQuests']> {
  if (!raw || typeof raw !== 'object') {
    return { dateKey, counts: {}, claimedIds: [], bonusClaimed: false };
  }
  const obj = raw as Partial<NonNullable<PersistentSave['dailyQuests']>>;
  if (obj.dateKey !== dateKey) {
    return { dateKey, counts: {}, claimedIds: [], bonusClaimed: false };
  }
  const counts: Record<string, number> = {};
  if (obj.counts && typeof obj.counts === 'object') {
    Object.entries(obj.counts).forEach(([k, v]) => {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        counts[k] = Math.floor(v);
      }
    });
  }
  const claimedIds = Array.isArray(obj.claimedIds)
    ? Array.from(new Set(obj.claimedIds.filter((id): id is string => typeof id === 'string')))
    : [];
  return {
    dateKey,
    counts,
    claimedIds,
    bonusClaimed: Boolean(obj.bonusClaimed),
  };
}

export function evaluateDailyQuests(
  raw: NonNullable<PersistentSave['dailyQuests']>,
  dateKey = getTodayKey()
): DailyQuestsState {
  const safe =
    raw.dateKey === dateKey
      ? raw
      : { dateKey, counts: {}, claimedIds: [], bonusClaimed: false };
  const templates = getTodayQuestTemplates(dateKey);
  const claimedSet = new Set(safe.claimedIds);

  const items = templates.map((tpl) => {
    const id = `${dateKey}-${tpl.kind}`;
    const rawProgress = safe.counts[tpl.kind] ?? 0;
    const progress = Math.min(tpl.target, rawProgress);
    const unlocked = rawProgress >= tpl.target;
    const claimed = claimedSet.has(id);
    return {
      id,
      kind: tpl.kind,
      icon: tpl.icon,
      progress,
      target: tpl.target,
      rewardCoins: tpl.rewardCoins,
      unlocked,
      claimed,
    };
  });

  const allClaimed = items.every((it) => it.claimed);
  return {
    dateKey,
    items,
    allClaimed,
    bonusReady: allClaimed && !safe.bonusClaimed,
    bonusClaimed: safe.bonusClaimed,
    bonusCoins: DAILY_QUEST_BONUS_COINS,
  };
}
