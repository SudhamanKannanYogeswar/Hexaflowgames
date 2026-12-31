import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Crown,
  Flower2,
  Hash,
  Map as MapIcon,
  Play,
  Plus,
  Snowflake,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { formatEventCountdown } from '../game/events';
import type { ThemeConfig } from '../game/themes';
import type { ActiveEventState, GameMode } from '../game/types';
import { EVENT_META, getSheetPalette } from './GameVisuals';
import {
  CalendarGiftIcon,
  FlameBurstIcon,
  GearButtonIcon,
  GoldCoinIcon,
  PaletteSparkIcon,
  PvpSwordsIcon,
  RainbowHexIcon,
  ShoppingBagIcon,
  TrophyCupIcon,
} from './GameIcons';
import { CROWN_CHEST_TARGET_WINS, getStreakTier, type PlayerProfile } from '../game/retention';
import { CrownChestSvg } from './CrownChestModal';
import hexaFlowIcon from '../assets/images/hexa_flow_icon_1798625901988.jpg';

interface HomeOverlayProps {
  level: number;
  mode: GameMode;
  coins: number;
  highScore: number;
  winStreak: number;
  dailyStreak: number;
  dailyDateKey: string;
  challengeSeed: number | null;
  challengeTargetScore: number | null;
  hasPendingReward: boolean;
  hasShopBadge: boolean;
  activeEvent: ActiveEventState;
  hasEventPendingReward: boolean;
  themeCfg: ThemeConfig;
  onPlay: () => void;
  onOpenDaily: () => void;
  onOpenEvents: () => void;
  onOpenShop: () => void;
  onOpenSkins: () => void;
  onOpenBoard: () => void;
  onOpenSettings: () => void;
  onOpenMulti: () => void;
  crownChestWins: number;
  onOpenChest: () => void;
  profile: PlayerProfile;
  onOpenProfile: () => void;
  onOpenMap: () => void;
  isTester?: boolean;
}

function renderMiniEventIcon(icon: ActiveEventState['icon'], color: string) {
  switch (icon) {
    case 'flower':
      return <Flower2 size={16} style={{ color }} />;
    case 'sparkles':
      return <Sparkles size={16} style={{ color }} />;
    case 'snowflake':
      return <Snowflake size={16} style={{ color }} />;
    case 'zap':
      return <Zap size={16} style={{ color }} />;
  }
}

export const HomeOverlay: React.FC<HomeOverlayProps> = ({
  level,
  mode,
  coins,
  highScore,
  winStreak,
  dailyStreak,
  dailyDateKey,
  challengeSeed,
  challengeTargetScore,
  hasPendingReward,
  hasShopBadge,
  activeEvent,
  hasEventPendingReward,
  themeCfg,
  onPlay,
  onOpenDaily,
  onOpenEvents,
  onOpenShop,
  onOpenSkins,
  onOpenBoard,
  onOpenSettings,
  onOpenMulti,
  crownChestWins,
  onOpenChest,
  profile,
  onOpenProfile,
  onOpenMap,
  isTester = false,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const eventCountdown = formatEventCountdown(activeEvent.endsAtMs, nowMs);
  const eventPct = Math.min(
    1,
    activeEvent.tilesCleared / Math.max(1, activeEvent.maxTarget)
  );
  const pal = getSheetPalette(themeCfg);
  const evMeta = EVENT_META[activeEvent.id];

  const playLabel =
    mode === 'daily'
      ? 'Play Daily'
      : mode === 'challenge'
        ? 'Play Challenge'
        : `Play · Level ${level}`;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-25 flex flex-col justify-between safe-top safe-bottom px-3"
      aria-label="Hexa Flow home screen"
    >
      {/* Top Bar + Floating Wordmark + Live Event Strip */}
      <div className="max-w-[520px] w-full mx-auto flex flex-col items-center gap-2 pt-0.5">
        <div className="w-full flex items-center justify-between gap-2">
          {/* Left: Compact Player Profile Avatar + Coin Pill */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label={`Player profile: ${profile.name}${isTester ? ' (Tester/Admin)' : ''}`}
              className="pointer-events-auto relative arcade-square w-[44px] h-[44px] rounded-[15px] flex items-center justify-center text-white font-extrabold text-sm shrink-0 focus-visible:outline-2"
              style={
                {
                  background: profile.avatarColor,
                  border: `2.5px solid ${isTester ? '#ffd021' : 'rgba(255,255,255,0.9)'}`,
                  '--key-edge': 'rgba(10,24,62,0.35)',
                } as React.CSSProperties
              }
            >
              {profile.name.slice(0, 2).toUpperCase()}
              {isTester && (
                <span
                  className="pointer-events-none absolute -top-2 -right-2 w-5 h-5 rounded-full flex items-center justify-center text-white shadow-sm"
                  style={{
                    background: 'linear-gradient(180deg, #ffbe2b 0%, #e06100 100%)',
                    border: '1.5px solid #fff8cc',
                  }}
                  aria-hidden="true"
                >
                  <Crown size={10} fill="currentColor" />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenShop}
              aria-label={`Coins ${coins}. Open Shop`}
              className="pointer-events-auto arcade-pill flex items-center gap-1 h-[44px] pl-1.5 pr-1.5 rounded-full shrink-0 transition-transform active:scale-95 focus-visible:outline-2"
              style={{
                background: themeCfg.isDark
                  ? 'linear-gradient(180deg, #1a3778 0%, #102454 100%)'
                  : 'linear-gradient(180deg, #ffffff 0%, #fff7e0 100%)',
                border: `2.5px solid ${themeCfg.isDark ? 'rgba(130,192,255,0.68)' : '#ffffff'}`,
                color: themeCfg.hudText,
              }}
            >
              <GoldCoinIcon size={25} className="shrink-0" />
              <span className="font-extrabold text-[14px] tabular-nums px-0.5">
                {coins.toLocaleString()}
              </span>
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0"
                style={{
                  background: 'linear-gradient(180deg, #4df070 0%, #18b83d 100%)',
                  border: '1.5px solid #d9ffe0',
                  boxShadow: '0 2px 0 #0e7a27',
                }}
                aria-hidden="true"
              >
                <Plus size={14} strokeWidth={3.5} />
              </span>
            </button>
          </div>

          {/* Right: Glossy Violet PvP + Glossy Sky-Blue Settings Gear */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenMulti}
              aria-label="Play Multiplayer"
              className="pointer-events-auto arcade-square h-[46px] px-3 rounded-[16px] flex items-center gap-1 font-extrabold text-xs text-white whitespace-nowrap focus-visible:outline-2"
              style={
                {
                  background: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)',
                  border: '2.5px solid rgba(255,255,255,0.85)',
                  '--key-edge': '#4612a3',
                } as React.CSSProperties
              }
            >
              <PvpSwordsIcon size={18} />
              <span>PvP</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              className="pointer-events-auto arcade-square w-[46px] h-[46px] rounded-[16px] flex items-center justify-center focus-visible:outline-2"
              style={
                {
                  background: 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)',
                  border: '2.5px solid rgba(255,255,255,0.85)',
                  '--key-edge': '#0b56ad',
                } as React.CSSProperties
              }
            >
              <GearButtonIcon size={28} />
            </button>
          </div>
        </div>

        {/* Hero Title Wordmark with Realistic 3D Isometric Game Icon */}
        <div className="flex flex-col items-center gap-2 select-none mt-0.5">
          <div className="flex items-center gap-2.5">
            <img
              src={hexaFlowIcon}
              alt="Hexa Flow 3D icon"
              className="w-13 h-13 rounded-[16px] object-cover shrink-0 animate-gentle-bob shadow-lg"
              style={{
                border: '2.5px solid rgba(255,255,255,0.92)',
                boxShadow: '0 6px 18px rgba(10,24,62,0.28)',
              }}
            />
            <h1
              className="text-[2.15rem] font-extrabold tracking-tight leading-none"
              style={{
                color: themeCfg.hudText,
                textShadow: themeCfg.isDark
                  ? '0 4px 20px rgba(0,0,0,0.65)'
                  : '0 2px 0 rgba(255,255,255,0.92), 0 8px 20px rgba(24,38,96,0.16)',
              }}
            >
              Hexa Flow
            </h1>
          </div>

          {/* Single Airy Row: Live Event Pill + Compact 5-Win Crown Chest Pill */}
          <div className="flex items-center justify-center gap-2 max-w-full flex-wrap">
            <button
              type="button"
              onClick={onOpenEvents}
              aria-label={`${evMeta.name}, ${eventCountdown} remaining`}
              className="pointer-events-auto arcade-pill flex items-center gap-1.5 h-10 pl-1.5 pr-2.5 rounded-full transition-transform active:scale-95 focus-visible:outline-2"
              style={{
                background: pal.surface,
                border: hasEventPendingReward
                  ? '2px solid #f5940c'
                  : `2px solid ${pal.border}`,
                color: themeCfg.hudText,
              }}
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                style={{ background: activeEvent.accentSoft }}
                aria-hidden="true"
              >
                {renderMiniEventIcon(activeEvent.icon, activeEvent.accent)}
              </span>
              <span className="flex flex-col gap-0.5 text-left min-w-[78px]">
                <span className="flex items-center justify-between gap-1.5 text-[10px] font-extrabold leading-none">
                  <span className="truncate max-w-[78px]">{evMeta.name.split(' ')[0]}</span>
                  <span className="tabular-nums shrink-0" style={{ color: activeEvent.accent }}>
                    {eventCountdown}
                  </span>
                </span>
                <span
                  className="w-full h-1.5 rounded-full overflow-hidden block"
                  style={{ background: pal.surfaceAlt }}
                >
                  <span
                    className="block h-full rounded-full transition-transform duration-300 ease-out origin-left"
                    style={{
                      background: activeEvent.accent,
                      transform: `scaleX(${Math.max(0.06, eventPct)})`,
                    }}
                  />
                </span>
              </span>
              {hasEventPendingReward && (
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold text-white shrink-0"
                  style={{ background: 'linear-gradient(135deg, #ff9914 0%, #e06100 100%)' }}
                >
                  !
                </span>
              )}
            </button>

            {mode === 'classic' ? (() => {
              const chestReady = crownChestWins >= CROWN_CHEST_TARGET_WINS;
              const pct = Math.min(1, crownChestWins / CROWN_CHEST_TARGET_WINS);
              return (
                <button
                  type="button"
                  onClick={onOpenChest}
                  disabled={!chestReady}
                  aria-label={
                    chestReady
                      ? 'Open your 5-win Crown Chest reward!'
                      : `Crown Chest: ${crownChestWins} of ${CROWN_CHEST_TARGET_WINS} wins`
                  }
                  className="pointer-events-auto arcade-pill flex items-center gap-1.5 h-10 pl-1 pr-2.5 rounded-full transition-transform active:scale-95 disabled:opacity-95 focus-visible:outline-2"
                  style={{
                    background: chestReady
                      ? 'linear-gradient(180deg, #ffda38 0%, #f5820a 100%)'
                      : pal.surface,
                    border: chestReady ? '2px solid #fff6bf' : `2px solid ${pal.border}`,
                    color: chestReady ? '#ffffff' : themeCfg.hudText,
                    boxShadow: chestReady ? '0 4px 16px rgba(245,130,10,0.45)' : undefined,
                  }}
                >
                  <CrownChestSvg size={26} ready={chestReady} />
                  <span className="flex flex-col gap-0.5 text-left min-w-[48px]">
                    <span className="text-[10px] font-extrabold leading-none whitespace-nowrap">
                      {chestReady ? 'Open!' : `Chest ${crownChestWins}/${CROWN_CHEST_TARGET_WINS}`}
                    </span>
                    {!chestReady && (
                      <span
                        className="w-full h-1.5 rounded-full overflow-hidden block"
                        style={{ background: pal.surfaceAlt }}
                      >
                        <span
                          className="block h-full rounded-full transition-transform duration-500 origin-left"
                          style={{
                            background: 'linear-gradient(90deg, #c459ff 0%, #ffb800 100%)',
                            transform: `scaleX(${Math.max(0.08, pct)})`,
                          }}
                        />
                      </span>
                    )}
                  </span>
                </button>
              );
            })() : (
              <button
                type="button"
                onClick={onOpenBoard}
                aria-label={`Best score ${highScore}. Open Hall of Fame`}
                className="pointer-events-auto arcade-pill flex items-center gap-1 h-10 px-3 rounded-full font-extrabold text-xs tabular-nums shrink-0"
                style={{
                  background: pal.surface,
                  border: `2px solid ${pal.border}`,
                  color: themeCfg.hudText,
                }}
              >
                <Trophy size={13} style={{ color: '#e68a00' }} />
                {highScore.toLocaleString()}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Primary Glossy Play CTA + Unclipped 4-Shortcut Arcade Dock */}
      <div className="max-w-[364px] w-full mx-auto flex flex-col items-center gap-3 pb-1.5">
        {(challengeTargetScore !== null || mode !== 'classic') && (
          <div className="flex items-center gap-2">
            {mode === 'challenge' && challengeSeed !== null && (
              <span
                className="flex items-center gap-1 h-7 px-3 rounded-full font-extrabold text-xs tabular-nums arcade-pill"
                style={{ background: pal.surface, color: themeCfg.hudAccent }}
              >
                <Hash size={12} />
                {challengeSeed}
              </span>
            )}
            {mode === 'daily' && (
              <span
                className="flex items-center gap-1 h-7 px-3 rounded-full font-extrabold text-xs tabular-nums arcade-pill"
                style={{ background: pal.surface, color: themeCfg.hudAccent }}
              >
                <Calendar size={12} />
                {dailyDateKey}
              </span>
            )}
            {challengeTargetScore !== null && (
              <span
                className="flex items-center gap-1 h-7 px-3 rounded-full font-extrabold text-xs tabular-nums text-white"
                style={{ background: pal.goldBg }}
              >
                <Trophy size={12} />
                Target {challengeTargetScore}
              </span>
            )}
          </div>
        )}

        {/* Juicy Glossy Emerald 3D Play Button (with perched Streak / SUPER HEXA Crown Tag!) */}
        <div className="relative w-full">
          {mode === 'classic' && winStreak >= 1 && (() => {
            const st = getStreakTier(winStreak);
            return (
              <span
                className={`pointer-events-none absolute -top-3.5 right-3 z-10 flex items-center gap-1 h-7 px-2.5 rounded-full font-extrabold text-[11px] tabular-nums shadow-md ${st.isSuperHexa ? 'animate-pulse text-white' : ''}`}
                style={{
                  background: st.isSuperHexa
                    ? 'linear-gradient(180deg, #ffd021 0%, #f56d0a 100%)'
                    : 'linear-gradient(180deg, #a855f7 0%, #732ce8 100%)',
                  border: `2px solid ${st.isSuperHexa ? '#fff4bd' : '#f3e8ff'}`,
                  color: '#ffffff',
                  boxShadow: '0 3px 0 rgba(56,14,122,0.38)',
                }}
              >
                <Crown size={12} fill="currentColor" />
                <span>
                  {st.isSuperHexa
                    ? `SUPER HEXA (${winStreak})`
                    : st.tier === 2
                      ? `${winStreak} Streak · Wild!`
                      : `${winStreak}/3 Wild`}
                </span>
              </span>
            );
          })()}

          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={onPlay}
              aria-label={playLabel}
              className="pointer-events-auto btn-tactile btn-shine flex-1 h-[58px] rounded-[24px] font-extrabold text-[1.22rem] tabular-nums flex items-center justify-center gap-2 text-white focus-visible:outline-2"
              style={
                {
                  background: 'linear-gradient(180deg, #43eb69 0%, #16ad38 100%)',
                  border: '2.5px solid rgba(255,255,255,0.68)',
                  textShadow: '0 2px 0 rgba(8, 86, 26, 0.45)',
                  '--btn-edge': '#0b6b20',
                } as React.CSSProperties
              }
            >
              <Play size={22} fill="currentColor" />
              <span>{playLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenMap}
              aria-label="Open level map"
              className="pointer-events-auto btn-tactile shrink-0 w-[68px] h-[58px] rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-white focus-visible:outline-2"
              style={
                {
                  background: 'linear-gradient(180deg, #3fb4ff 0%, #126be0 100%)',
                  border: '2.5px solid rgba(255,255,255,0.78)',
                  textShadow: '0 1.5px 0 rgba(7, 46, 108, 0.45)',
                  '--btn-edge': '#0a4399',
                } as React.CSSProperties
              }
            >
              <MapIcon size={20} strokeWidth={2.5} />
              <span className="text-[10.5px] font-extrabold leading-none">Map</span>
            </button>
          </div>
        </div>

        {/* Bottom 4-Button Arcade Dock with Chunky 3D Glossy Illustrated Icons */}
        <div
          className="pointer-events-auto grid grid-cols-4 gap-2.5 w-full p-2.5 rounded-[30px]"
          style={{
            background: themeCfg.isDark ? 'rgba(14,34,84,0.78)' : 'rgba(255,255,255,0.52)',
            border: `2.5px solid ${themeCfg.isDark ? 'rgba(98,178,255,0.42)' : 'rgba(255,255,255,0.85)'}`,
            boxShadow: '0 10px 26px rgba(12,32,86,0.22)',
          }}
        >
          <ShortcutBtn
            icon={<CalendarGiftIcon size={32} />}
            label="Daily"
            wellBg="linear-gradient(180deg, #fff9eb 0%, #ffe3a8 100%)"
            edgeColor="#d98926"
            badge={hasPendingReward ? '!' : undefined}
            themeCfg={themeCfg}
            onClick={onOpenDaily}
          />
          <ShortcutBtn
            icon={<ShoppingBagIcon size={32} />}
            label="Shop"
            wellBg="linear-gradient(180deg, #ffffff 0%, #c9e7ff 100%)"
            edgeColor="#2a85e0"
            badge={hasShopBadge ? 'Free' : undefined}
            themeCfg={themeCfg}
            onClick={onOpenShop}
          />
          <ShortcutBtn
            icon={<PaletteSparkIcon size={32} />}
            label="Skins"
            wellBg="linear-gradient(180deg, #faf2ff 0%, #dec4ff 100%)"
            edgeColor="#8342e0"
            themeCfg={themeCfg}
            onClick={onOpenSkins}
          />
          <ShortcutBtn
            icon={<TrophyCupIcon size={32} />}
            label="Ranks"
            wellBg="linear-gradient(180deg, #fff9df 0%, #ffdf7d 100%)"
            edgeColor="#cc8800"
            themeCfg={themeCfg}
            onClick={onOpenBoard}
          />
        </div>
      </div>
    </div>
  );
};

const ShortcutBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  wellBg: string;
  edgeColor: string;
  badge?: string;
  themeCfg: ThemeConfig;
  onClick: () => void;
}> = ({ icon, label, wellBg, edgeColor, badge, themeCfg, onClick }) => (
  <div className="relative">
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="arcade-square w-full h-[64px] rounded-[20px] flex flex-col items-center justify-center gap-0.5 focus-visible:outline-2"
      style={
        {
          background: themeCfg.isDark ? 'rgba(255,255,255,0.14)' : wellBg,
          color: themeCfg.isDark ? '#f2f7ff' : themeCfg.hudText,
          border: themeCfg.isDark
            ? '2.5px solid rgba(130,198,255,0.55)'
            : '2.5px solid rgba(255,255,255,0.92)',
          '--key-edge': themeCfg.isDark ? 'rgba(0,0,0,0.45)' : edgeColor,
        } as React.CSSProperties
      }
    >
      <span className="drop-shadow-[0_2px_2px_rgba(12,32,88,0.2)]">{icon}</span>
      <span className="text-[11px] font-extrabold leading-none tracking-tight">
        {label}
      </span>
    </button>
    {badge && (
      <span
        className="pointer-events-none absolute -top-2.5 -right-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full text-[10px] font-extrabold text-white flex items-center justify-center border-2 border-white shadow-md z-10"
        style={{ background: 'linear-gradient(180deg, #ffab14 0%, #e04d00 100%)' }}
        aria-hidden="true"
      >
        {badge}
      </span>
    )}
  </div>
);
