import React, { useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Coins,
  Crown,
  Flame,
  Gift,
  Layers,
  Play,
  Shield,
  Trophy,
  Zap,
} from 'lucide-react';
import { STREAK_REWARDS } from '../game/daily';
import { MAX_STREAK_FREEZES, STREAK_FREEZE_COST } from '../game/retention';
import type { ThemeConfig } from '../game/themes';
import type { AchievementId, AchievementState, GameMode } from '../game/types';
import { getSheetPalette, ModalShell } from './GameVisuals';
import { CalendarGiftIcon, FlameBurstIcon, GoldCoinIcon } from './GameIcons';

interface DailyModalProps {
  open: boolean;
  mode: GameMode;
  level: number;
  dailyDateKey: string;
  dailyCompletedToday: boolean;
  dailyStreak: number;
  dailyClaimAvailable: boolean;
  coins: number;
  streakFreezes: number;
  achievements: AchievementState[];
  isBusy: boolean;
  themeCfg: ThemeConfig;
  onStartDaily: () => void;
  onReturnClassic: () => void;
  onClaimDailyReward: () => void;
  onBuyStreakFreeze: () => void;
  onClaimAchievement: (id: AchievementId) => void;
  adBonusAvailable?: boolean;
  adBonusBusy?: boolean;
  onClaimAdBonus?: () => void;
  onClose: () => void;
}

const ACHIEVEMENT_LABELS: Record<AchievementId, string> = {
  firstClear: 'First Clear',
  combo3: 'Reach ×3 Combo',
  combo5: 'Reach ×5 Combo',
  level5: 'Reach Level 5',
  level12: 'Reach Level 12',
  daily3: '3 Daily Wins',
};

function renderAchievementIcon(icon: AchievementState['icon'], color: string) {
  switch (icon) {
    case 'layers':
      return <Layers size={18} style={{ color }} />;
    case 'flame':
      return <Flame size={18} style={{ color }} />;
    case 'zap':
      return <Zap size={18} style={{ color }} />;
    case 'trophy':
      return <Trophy size={18} style={{ color }} />;
    case 'crown':
      return <Crown size={18} style={{ color }} />;
    case 'calendar':
      return <Calendar size={18} style={{ color }} />;
  }
}

export const DailyModal: React.FC<DailyModalProps> = ({
  open,
  mode,
  level,
  dailyDateKey,
  dailyCompletedToday,
  dailyStreak,
  dailyClaimAvailable,
  coins,
  streakFreezes,
  achievements,
  isBusy,
  themeCfg,
  onStartDaily,
  onReturnClassic,
  onClaimDailyReward,
  onBuyStreakFreeze,
  onClaimAchievement,
  adBonusAvailable = false,
  adBonusBusy = false,
  onClaimAdBonus,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const pal = getSheetPalette(themeCfg);
  const cycleClaimed = dailyClaimAvailable
    ? dailyStreak % 7
    : dailyStreak === 0
      ? 0
      : ((dailyStreak - 1) % 7) + 1;
  const currentDayIndex = dailyClaimAvailable ? cycleClaimed : -1;
  const nextReward =
    STREAK_REWARDS[Math.min(STREAK_REWARDS.length - 1, dailyStreak % 7)];

  return (
    <ModalShell
      open={open}
      title="Daily Rewards"
      subtitle={`${dailyDateKey} · ${dailyStreak} day streak`}
      icon={<CalendarGiftIcon size={32} />}
      headerBg="linear-gradient(180deg, #ffce38 0%, #f57e0a 100%)"
      headerEdge="#b04900"
      ariaLabel="Daily challenge and rewards"
      themeCfg={themeCfg}
      onClose={onClose}
    >
      {/* Today's Challenge Card */}
      <div
        className="rounded-2xl p-3 flex items-center justify-between gap-3 card-gloss"
        style={{
          background: pal.surfaceAlt,
          border:
            mode === 'daily'
              ? `2px solid ${themeCfg.hudAccent}`
              : `1.5px solid ${pal.border}`,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm"
            style={{
              background: dailyCompletedToday ? pal.emeraldBg : themeCfg.hudAccent,
            }}
          >
            {dailyCompletedToday ? (
              <Check size={24} strokeWidth={3} />
            ) : (
              <Calendar size={22} strokeWidth={2.3} />
            )}
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-extrabold text-sm leading-tight truncate">
              {dailyCompletedToday ? 'Completed Today' : 'Daily Board'}
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {themeCfg.tiles.slice(0, 4).map((sw, i) => (
                <span
                  key={i}
                  className="w-3.5 h-3.5 rounded-[5px] shrink-0"
                  style={{
                    background: sw.color,
                    boxShadow: 'inset 0 -1.5px 0 rgba(0,0,0,0.2)',
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {mode === 'daily' ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              onReturnClassic();
              onClose();
            }}
            className="btn-tactile h-11 px-4 rounded-xl font-extrabold text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-40"
            style={
              {
                background: pal.surface,
                color: themeCfg.hudText,
                '--btn-edge': themeCfg.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,36,32,0.14)',
              } as React.CSSProperties
            }
          >
            <ArrowLeft size={15} strokeWidth={2.8} />
            <span>L{level}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              onStartDaily();
              onClose();
            }}
            className="btn-tactile btn-shine h-11 px-4 rounded-xl font-extrabold text-sm flex items-center gap-1.5 shrink-0 disabled:opacity-40"
            style={
              {
                background: themeCfg.hudAccent,
                color: themeCfg.hudAccentText,
                '--btn-edge': pal.accentEdge,
              } as React.CSSProperties
            }
          >
            <Play size={15} fill="currentColor" />
            <span>Play</span>
          </button>
        )}
      </div>

      {/* 7-Day Streak Track */}
      <section
        aria-label="7-day streak rewards"
        className="rounded-2xl p-3 flex flex-col gap-3 card-gloss"
        style={{
          background: pal.surfaceAlt,
          border: `1.5px solid ${pal.border}`,
        }}
      >
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-extrabold tracking-tight">7-Day Streak</span>
          <span
            className="flex items-center gap-1 text-xs font-extrabold tabular-nums"
            style={{ color: '#d98c0c' }}
          >
            <FlameBurstIcon size={16} />
            {dailyStreak} {dailyStreak === 1 ? 'day' : 'days'}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {STREAK_REWARDS.map((reward, idx) => {
            const claimed = idx < cycleClaimed;
            const active = idx === currentDayIndex;
            return (
              <div
                key={idx}
                aria-label={`Day ${idx + 1}: ${reward} coins${claimed ? ', claimed' : ''}`}
                className="flex flex-col items-center justify-center py-2 rounded-xl gap-1 tabular-nums"
                style={{
                  background: claimed
                    ? 'rgba(46, 158, 107, 0.16)'
                    : active
                      ? pal.goldBg
                      : pal.surface,
                  border: active
                    ? '1.5px solid #a66807'
                    : `1px solid ${claimed ? '#2e9e6b' : pal.border}`,
                  color: claimed ? '#1f8a59' : active ? '#ffffff' : themeCfg.hudText,
                  boxShadow: active ? '0 3px 0 #a66807' : 'none',
                }}
              >
                <span className="text-[10px] font-bold opacity-85 leading-none">
                  D{idx + 1}
                </span>
                {claimed ? (
                  <Check size={14} strokeWidth={3} />
                ) : (
                  <GoldCoinIcon size={16} />
                )}
                <span className="text-[10px] font-extrabold leading-none">
                  {reward}
                </span>
              </div>
            );
          })}
        </div>

        {dailyClaimAvailable && (
          <button
            type="button"
            onClick={onClaimDailyReward}
            aria-label={`Claim daily reward: ${nextReward} coins`}
            className="btn-tactile btn-shine w-full h-12 rounded-2xl font-extrabold text-sm tabular-nums flex items-center justify-center gap-2 text-white"
            style={
              {
                background: pal.goldBg,
                '--btn-edge': pal.goldEdge,
              } as React.CSSProperties
            }
          >
            <Gift size={18} strokeWidth={2.5} />
            <span>Claim +{nextReward}</span>
            <Coins size={15} />
          </button>
        )}

        {adBonusAvailable && onClaimAdBonus && (
          <button
            type="button"
            disabled={adBonusBusy}
            onClick={onClaimAdBonus}
            aria-label="Watch ad for 50 bonus coins"
            className="btn-tactile btn-shine w-full h-11 rounded-2xl font-extrabold text-xs tabular-nums flex items-center justify-center gap-1.5 text-white disabled:opacity-50"
            style={
              {
                background: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)',
                '--btn-edge': '#4612a3',
              } as React.CSSProperties
            }
          >
            <Play size={14} fill="currentColor" />
            <span>{adBonusBusy ? 'Loading ad…' : 'Watch Ad · +50 Bonus Coins'}</span>
          </button>
        )}
      </section>

      {/* Streak Freeze Shield (Duolingo Habit Protection) */}
      <section
        aria-label="Streak freeze shield"
        className="rounded-2xl p-3 flex items-center justify-between gap-2.5 card-gloss"
        style={{
          background:
            streakFreezes > 0
              ? 'linear-gradient(135deg, rgba(66,201,255,0.2) 0%, rgba(13,126,196,0.12) 100%)'
              : pal.surfaceAlt,
          border: `1.5px solid ${streakFreezes > 0 ? '#38bdf8' : pal.border}`,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm"
            style={{
              background:
                streakFreezes > 0
                  ? 'linear-gradient(180deg, #5ad4ff 0%, #0284c7 100%)'
                  : 'linear-gradient(180deg, #94a3b8 0%, #64748b 100%)',
              boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.45)',
            }}
          >
            <Shield size={22} strokeWidth={2.5} />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-extrabold leading-tight flex items-center gap-1.5">
              <span>Streak Freeze</span>
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums"
                style={{
                  background: streakFreezes > 0 ? '#0284c7' : 'rgba(100,116,139,0.2)',
                  color: streakFreezes > 0 ? '#ffffff' : themeCfg.hudText,
                }}
              >
                {streakFreezes}/{MAX_STREAK_FREEZES}
              </span>
            </span>
            <span className="text-[10px] font-bold opacity-75 leading-snug">
              {streakFreezes > 0
                ? 'Your streak flame is protected!'
                : 'Auto-saves your streak if you miss a day'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onBuyStreakFreeze}
          disabled={streakFreezes >= MAX_STREAK_FREEZES || coins < STREAK_FREEZE_COST}
          className="btn-tactile h-10 px-3 rounded-xl font-extrabold text-xs tabular-nums flex items-center gap-1 shrink-0 text-white disabled:opacity-45"
          style={
            {
              background:
                streakFreezes >= MAX_STREAK_FREEZES
                  ? pal.emeraldBg
                  : 'linear-gradient(180deg, #42c9ff 0%, #0284c7 100%)',
              '--btn-edge':
                streakFreezes >= MAX_STREAK_FREEZES ? pal.emeraldEdge : '#075985',
            } as React.CSSProperties
          }
        >
          {streakFreezes >= MAX_STREAK_FREEZES ? (
            <>
              <Check size={14} strokeWidth={3} />
              <span>Full</span>
            </>
          ) : (
            <>
              <Coins size={13} />
              <span>{STREAK_FREEZE_COST}</span>
            </>
          )}
        </button>
      </section>

      {/* Milestones List with Clear Titles */}
      <section aria-label="Milestones" className="flex flex-col gap-2">
        <span className="text-xs font-extrabold px-0.5 opacity-75">Milestones</span>
        {achievements.map((ach) => {
          const pct = Math.min(100, (ach.progress / Math.max(1, ach.target)) * 100);
          const canClaim = ach.unlocked && !ach.claimed;
          return (
            <div
              key={ach.id}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-2xl card-gloss"
              style={{
                background: canClaim
                  ? 'rgba(245, 185, 66, 0.14)'
                  : pal.surfaceAlt,
                border: canClaim
                  ? '1.5px solid #e59a1a'
                  : `1.5px solid ${pal.border}`,
              }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: ach.claimed
                    ? 'rgba(46, 158, 107, 0.18)'
                    : canClaim
                      ? pal.goldBg
                      : pal.surface,
                }}
              >
                {renderAchievementIcon(
                  ach.icon,
                  ach.claimed ? '#1f8a59' : canClaim ? '#ffffff' : themeCfg.hudAccent
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold leading-none">
                  <span className="truncate">{ACHIEVEMENT_LABELS[ach.id]}</span>
                  <span className="tabular-nums opacity-70 shrink-0">
                    {ach.progress}/{ach.target}
                  </span>
                </div>
                <div
                  className="w-full h-2 rounded-full overflow-hidden"
                  style={{ background: pal.surface }}
                >
                  <div
                    className="h-full rounded-full transition-transform duration-300 ease-out origin-left"
                    style={{
                      background: ach.claimed
                        ? pal.emeraldBg
                        : canClaim
                          ? pal.goldBg
                          : themeCfg.hudAccent,
                      transform: `scaleX(${Math.max(0.03, pct / 100)})`,
                    }}
                  />
                </div>
              </div>

              {ach.claimed ? (
                <div
                  className="min-w-[64px] h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'rgba(46, 158, 107, 0.18)',
                    color: '#1f8a59',
                  }}
                  aria-label={`${ACHIEVEMENT_LABELS[ach.id]} claimed`}
                >
                  <Check size={17} strokeWidth={3} />
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!canClaim}
                  onClick={() => onClaimAchievement(ach.id)}
                  className={`btn-tactile ${canClaim ? 'btn-shine' : ''} min-w-[64px] h-10 px-2.5 rounded-xl font-extrabold text-xs tabular-nums flex items-center justify-center gap-1 shrink-0 disabled:opacity-50`}
                  style={
                    {
                      background: canClaim ? pal.goldBg : pal.surface,
                      color: canClaim ? '#ffffff' : themeCfg.hudMuted,
                      '--btn-edge': canClaim ? pal.goldEdge : 'rgba(0,0,0,0.08)',
                    } as React.CSSProperties
                  }
                >
                  <Coins size={12} />
                  <span>{ach.rewardCoins}</span>
                </button>
              )}
            </div>
          );
        })}
      </section>
    </ModalShell>
  );
};
