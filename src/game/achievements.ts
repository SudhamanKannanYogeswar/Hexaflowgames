import type { AchievementId, AchievementState } from './types';

export interface AchievementDef {
  id: AchievementId;
  target: number;
  rewardCoins: number;
  icon: 'layers' | 'flame' | 'zap' | 'trophy' | 'crown' | 'calendar';
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'firstClear', target: 1, rewardCoins: 40, icon: 'layers' },
  { id: 'combo3', target: 3, rewardCoins: 60, icon: 'flame' },
  { id: 'combo5', target: 5, rewardCoins: 120, icon: 'zap' },
  { id: 'level5', target: 5, rewardCoins: 75, icon: 'trophy' },
  { id: 'level12', target: 12, rewardCoins: 150, icon: 'crown' },
  { id: 'daily3', target: 3, rewardCoins: 120, icon: 'calendar' },
];

export function evaluateAchievements(params: {
  totalClears: number;
  bestCombo: number;
  maxLevelReached: number;
  dailyCompletedCount: number;
  claimedIds: AchievementId[];
}): AchievementState[] {
  const claimedSet = new Set(params.claimedIds);
  return ACHIEVEMENTS.map((def) => {
    let progress = 0;
    switch (def.id) {
      case 'firstClear':
        progress = params.totalClears;
        break;
      case 'combo3':
      case 'combo5':
        progress = params.bestCombo;
        break;
      case 'level5':
      case 'level12':
        progress = params.maxLevelReached;
        break;
      case 'daily3':
        progress = params.dailyCompletedCount;
        break;
    }
    const clamped = Math.min(def.target, progress);
    const unlocked = progress >= def.target;
    const claimed = claimedSet.has(def.id);
    return {
      id: def.id,
      icon: def.icon,
      progress: clamped,
      target: def.target,
      rewardCoins: def.rewardCoins,
      unlocked,
      claimed,
    };
  });
}
