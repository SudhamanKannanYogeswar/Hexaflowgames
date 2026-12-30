import React, { useEffect, useState } from 'react';
import {
  Bomb,
  Check,
  Clock,
  Coins,
  Flame,
  Flower2,
  Gift,
  Layers,
  ListChecks,
  Snowflake,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatEventCountdown } from '../game/events';
import type { ThemeConfig } from '../game/themes';
import type {
  ActiveEventState,
  DailyQuestItem,
  DailyQuestKind,
  DailyQuestsState,
} from '../game/types';
import {
  EVENT_META,
  getSheetPalette,
  HexStackPreview,
  ModalShell,
  SKIN_META,
} from './GameVisuals';
import { CalendarGiftIcon, PaletteSparkIcon } from './GameIcons';

export type EventsModalTab = 'event' | 'quests';

interface EventsModalProps {
  open: boolean;
  initialTab?: EventsModalTab;
  activeEvent: ActiveEventState;
  dailyQuests: DailyQuestsState;
  themeCfg: ThemeConfig;
  onClaimEventTier: (tierIndex: number) => void;
  onClaimQuest: (questId: string) => void;
  onClaimQuestBonus: () => void;
  onClose: () => void;
}

const QUEST_LABELS: Record<DailyQuestKind, string> = {
  clearTiles: 'Clear tiles',
  dominoClears: 'Domino clears',
  comboHits: 'Chain combos',
  breakIce: 'Break ice blocks',
  useWildcard: 'Use wildcards',
  playBomb: 'Blast bombs',
};

function renderEventIcon(icon: ActiveEventState['icon'], color: string, size = 20) {
  switch (icon) {
    case 'flower':
      return <Flower2 size={size} style={{ color }} />;
    case 'sparkles':
      return <Sparkles size={size} style={{ color }} />;
    case 'snowflake':
      return <Snowflake size={size} style={{ color }} />;
    case 'zap':
      return <Zap size={size} style={{ color }} />;
  }
}

function renderQuestIcon(icon: DailyQuestItem['icon'], color: string) {
  switch (icon) {
    case 'layers':
      return <Layers size={17} style={{ color }} />;
    case 'flame':
      return <Flame size={17} style={{ color }} />;
    case 'zap':
      return <Zap size={17} style={{ color }} />;
    case 'snowflake':
      return <Snowflake size={17} style={{ color }} />;
    case 'sparkles':
      return <Sparkles size={17} style={{ color }} />;
    case 'bomb':
      return <Bomb size={17} style={{ color }} />;
  }
}

export const EventsModal: React.FC<EventsModalProps> = ({
  open,
  initialTab = 'event',
  activeEvent,
  dailyQuests,
  themeCfg,
  onClaimEventTier,
  onClaimQuest,
  onClaimQuestBonus,
  onClose,
}) => {
  const [tab, setTab] = useState<EventsModalTab>(initialTab);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setNowMs(Date.now());
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const pal = getSheetPalette(themeCfg);
  const evMeta = EVENT_META[activeEvent.id];
  const eventHasClaim = activeEvent.tiers.some((t) => t.claimable);
  const questsHasClaim =
    dailyQuests.items.some((q) => q.unlocked && !q.claimed) || dailyQuests.bonusReady;
  const countdown = formatEventCountdown(activeEvent.endsAtMs, nowMs);
  const eventPct = Math.min(
    100,
    (activeEvent.tilesCleared / Math.max(1, activeEvent.maxTarget)) * 100
  );
  const questsClaimedCount = dailyQuests.items.filter((q) => q.claimed).length;

  return (
    <ModalShell
      open={open}
      title={tab === 'event' ? evMeta.name : 'Daily Quests'}
      subtitle={tab === 'event' ? `${countdown} remaining` : `${questsClaimedCount}/3 completed`}
      icon={
        tab === 'event'
          ? <PaletteSparkIcon size={32} />
          : <CalendarGiftIcon size={32} />
      }
      headerBg={
        tab === 'event'
          ? 'linear-gradient(180deg, #ff7eb3 0%, #c833f5 100%)'
          : 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)'
      }
      headerEdge={tab === 'event' ? '#7a129e' : '#0b56ad'}
      ariaLabel="Timed events and daily quests"
      themeCfg={themeCfg}
      onClose={onClose}
    >
      {/* Labeled Tab Bar */}
      <div
        className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl"
        role="tablist"
        aria-label="Events and quests tabs"
        style={{ background: pal.surfaceAlt }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'event'}
          onClick={() => setTab('event')}
          className="relative h-10 rounded-xl flex items-center justify-center gap-1.5 font-extrabold text-xs transition-all active:scale-95"
          style={{
            background: tab === 'event' ? pal.surface : 'transparent',
            color: tab === 'event' ? activeEvent.accent : themeCfg.hudMuted,
            boxShadow: tab === 'event' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          {renderEventIcon(activeEvent.icon, tab === 'event' ? activeEvent.accent : themeCfg.hudMuted, 15)}
          <span>Event</span>
          {eventHasClaim && tab !== 'event' && (
            <span className="px-1.5 py-0.5 rounded-md text-[9px] bg-[#e59a1a] text-white">!</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'quests'}
          onClick={() => setTab('quests')}
          className="relative h-10 rounded-xl flex items-center justify-center gap-1.5 font-extrabold text-xs transition-all active:scale-95"
          style={{
            background: tab === 'quests' ? pal.surface : 'transparent',
            color: tab === 'quests' ? themeCfg.hudAccent : themeCfg.hudMuted,
            boxShadow: tab === 'quests' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          <ListChecks size={15} />
          <span>Quests ({questsClaimedCount}/3)</span>
          {questsHasClaim && tab !== 'quests' && (
            <span className="px-1.5 py-0.5 rounded-md text-[9px] bg-[#e59a1a] text-white">!</span>
          )}
        </button>
      </div>

      {tab === 'event' ? (
        <div className="flex flex-col gap-3">
          {/* Hero Bonus Reward Banner */}
          <div
            className="rounded-2xl p-3.5 flex items-center justify-between gap-3 card-gloss"
            style={{
              background: activeEvent.accentSoft,
              border: `1.5px solid ${activeEvent.accent}55`,
            }}
          >
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-extrabold tabular-nums" style={{ color: activeEvent.accent }}>
                <Clock size={13} />
                <span>{countdown} left</span>
              </div>
              <span className="text-xl font-extrabold tabular-nums leading-none">
                {Math.min(activeEvent.tilesCleared, activeEvent.maxTarget)} / {activeEvent.maxTarget}
              </span>
              <span className="text-[11px] font-bold opacity-75">
                Clear tiles to unlock {SKIN_META[activeEvent.bonusSkin].name}
              </span>
              <div
                className="w-full h-2.5 rounded-full overflow-hidden"
                style={{ background: pal.surface }}
              >
                <div
                  className="h-full rounded-full transition-transform duration-300 ease-out origin-left"
                  style={{
                    background: activeEvent.accent,
                    transform: `scaleX(${Math.max(0.03, eventPct / 100)})`,
                  }}
                />
              </div>
            </div>

            <div className="shrink-0 animate-gentle-bob">
              <HexStackPreview skinId={activeEvent.bonusSkin} size={68} />
            </div>
          </div>

          {/* 5-Tier Reward Track */}
          <section aria-label="Event reward tiers" className="flex flex-col gap-2">
            {activeEvent.tiers.map((tier) => {
              const progressRatio = Math.min(
                1,
                activeEvent.tilesCleared / Math.max(1, tier.target)
              );
              const skinMeta = tier.unlocksSkin ? SKIN_META[tier.unlocksSkin] : null;
              return (
                <div
                  key={tier.tier}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-2xl card-gloss"
                  style={{
                    background: tier.claimable ? 'rgba(245, 185, 66, 0.14)' : pal.surfaceAlt,
                    border: tier.claimable
                      ? '1.5px solid #e59a1a'
                      : `1.5px solid ${pal.border}`,
                  }}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm tabular-nums shrink-0"
                    style={{
                      background: tier.claimed
                        ? pal.emeraldBg
                        : tier.claimable
                          ? pal.goldBg
                          : pal.surface,
                      color: tier.claimed || tier.claimable ? '#ffffff' : themeCfg.hudText,
                    }}
                  >
                    {tier.claimed ? <Check size={16} strokeWidth={3} /> : tier.tier + 1}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold leading-none">
                      <span className="truncate">
                        {skinMeta ? `${skinMeta.name} Skin` : `Tier ${tier.tier + 1} Reward`}
                      </span>
                      <span className="tabular-nums opacity-70 shrink-0">
                        {Math.min(activeEvent.tilesCleared, tier.target)}/{tier.target}
                      </span>
                    </div>
                    <div
                      className="w-full h-2 rounded-full overflow-hidden"
                      style={{ background: pal.surface }}
                    >
                      <div
                        className="h-full rounded-full transition-transform duration-300 ease-out origin-left"
                        style={{
                          background: tier.claimed
                            ? pal.emeraldBg
                            : tier.claimable
                              ? pal.goldBg
                              : activeEvent.accent,
                          transform: `scaleX(${Math.max(0.03, progressRatio)})`,
                        }}
                      />
                    </div>
                  </div>

                  {tier.claimed ? (
                    <div
                      className="min-w-[66px] h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'rgba(46, 158, 107, 0.16)', color: '#1f8a59' }}
                    >
                      <Check size={16} strokeWidth={3} />
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!tier.claimable}
                      onClick={() => onClaimEventTier(tier.tier)}
                      className={`btn-tactile ${tier.claimable ? 'btn-shine' : ''} min-w-[66px] h-10 px-2.5 rounded-xl font-extrabold text-xs tabular-nums flex items-center justify-center gap-1 shrink-0 disabled:opacity-50`}
                      style={
                        {
                          background: tier.claimable ? pal.goldBg : pal.surface,
                          color: tier.claimable ? '#ffffff' : themeCfg.hudMuted,
                          '--btn-edge': tier.claimable ? pal.goldEdge : 'rgba(0,0,0,0.08)',
                        } as React.CSSProperties
                      }
                    >
                      <Coins size={12} />
                      <span>{tier.coins}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {dailyQuests.items.map((q) => {
            const pct = Math.min(1, q.progress / Math.max(1, q.target));
            const canClaim = q.unlocked && !q.claimed;
            return (
              <div
                key={q.id}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-2xl card-gloss"
                style={{
                  background: canClaim ? 'rgba(245, 185, 66, 0.14)' : pal.surfaceAlt,
                  border: canClaim
                    ? '1.5px solid #e59a1a'
                    : `1.5px solid ${pal.border}`,
                }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: q.claimed
                      ? 'rgba(46, 158, 107, 0.18)'
                      : canClaim
                        ? pal.goldBg
                        : pal.surface,
                  }}
                >
                  {renderQuestIcon(
                    q.icon,
                    q.claimed ? '#1f8a59' : canClaim ? '#ffffff' : themeCfg.hudAccent
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold leading-none">
                    <span className="truncate">{QUEST_LABELS[q.kind]}</span>
                    <span className="tabular-nums opacity-70 shrink-0">
                      {q.progress}/{q.target}
                    </span>
                  </div>
                  <div
                    className="w-full h-2 rounded-full overflow-hidden"
                    style={{ background: pal.surface }}
                  >
                    <div
                      className="h-full rounded-full transition-transform duration-300 ease-out origin-left"
                      style={{
                        background: q.claimed
                          ? pal.emeraldBg
                          : canClaim
                            ? pal.goldBg
                            : themeCfg.hudAccent,
                        transform: `scaleX(${Math.max(0.03, pct)})`,
                      }}
                    />
                  </div>
                </div>

                {q.claimed ? (
                  <div
                    className="min-w-[66px] h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(46, 158, 107, 0.16)', color: '#1f8a59' }}
                  >
                    <Check size={16} strokeWidth={3} />
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canClaim}
                    onClick={() => onClaimQuest(q.id)}
                    className={`btn-tactile ${canClaim ? 'btn-shine' : ''} min-w-[66px] h-10 px-2.5 rounded-xl font-extrabold text-xs tabular-nums flex items-center justify-center gap-1 shrink-0 disabled:opacity-50`}
                    style={
                      {
                        background: canClaim ? pal.goldBg : pal.surface,
                        color: canClaim ? '#ffffff' : themeCfg.hudMuted,
                        '--btn-edge': canClaim ? pal.goldEdge : 'rgba(0,0,0,0.08)',
                      } as React.CSSProperties
                    }
                  >
                    <Coins size={12} />
                    <span>{q.rewardCoins}</span>
                  </button>
                )}
              </div>
            );
          })}

          {/* Bonus Chest Card */}
          <div
            className="rounded-2xl p-3.5 flex items-center justify-between gap-3 mt-1 card-gloss"
            style={{
              background: dailyQuests.bonusClaimed
                ? 'rgba(46, 158, 107, 0.14)'
                : dailyQuests.bonusReady
                  ? 'rgba(245, 185, 66, 0.18)'
                  : pal.surfaceAlt,
              border: dailyQuests.bonusClaimed
                ? '1.5px solid #2e9e6b'
                : dailyQuests.bonusReady
                  ? '2px solid #e59a1a'
                  : `1.5px solid ${pal.border}`,
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                style={{
                  background: dailyQuests.bonusClaimed
                    ? pal.emeraldBg
                    : dailyQuests.bonusReady
                      ? pal.goldBg
                      : pal.surface,
                  color:
                    dailyQuests.bonusClaimed || dailyQuests.bonusReady
                      ? '#ffffff'
                      : themeCfg.hudAccent,
                }}
              >
                <Gift size={22} strokeWidth={2.4} />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-extrabold leading-tight">Bonus Chest</span>
                <span className="text-xs font-bold tabular-nums opacity-75">
                  {questsClaimedCount}/3 quests · +{dailyQuests.bonusCoins} coins
                </span>
              </div>
            </div>

            {dailyQuests.bonusClaimed ? (
              <div
                className="min-w-[68px] h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'rgba(46, 158, 107, 0.18)', color: '#1f8a59' }}
              >
                <Check size={18} strokeWidth={3} />
              </div>
            ) : (
              <button
                type="button"
                disabled={!dailyQuests.bonusReady}
                onClick={onClaimQuestBonus}
                className={`btn-tactile ${dailyQuests.bonusReady ? 'btn-shine' : ''} min-w-[78px] h-10 px-3 rounded-xl font-extrabold text-xs tabular-nums flex items-center justify-center gap-1 shrink-0 disabled:opacity-45`}
                style={
                  {
                    background: dailyQuests.bonusReady ? pal.goldBg : pal.surface,
                    color: dailyQuests.bonusReady ? '#ffffff' : themeCfg.hudMuted,
                    '--btn-edge': dailyQuests.bonusReady ? pal.goldEdge : 'rgba(0,0,0,0.08)',
                  } as React.CSSProperties
                }
              >
                <Gift size={14} />
                <span>Claim</span>
              </button>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
};
