import React, { useState } from 'react';
import { Crown, Hammer, Shuffle, Sparkles, Undo2, X } from 'lucide-react';
import type { CrownChestReward } from '../game/retention';
import type { ThemeConfig } from '../game/themes';
import { GoldCoinIcon } from './GameIcons';
import { getSheetPalette } from './GameVisuals';

interface CrownChestModalProps {
  open: boolean;
  reward: CrownChestReward | null;
  themeCfg: ThemeConfig;
  onClaim: () => void;
  onClose: () => void;
}

/** Illustrated glossy 3D treasure Crown Chest SVG */
export const CrownChestSvg: React.FC<{ size?: number; opened?: boolean; ready?: boolean }> = ({
  size = 84,
  opened = false,
  ready = false,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={ready && !opened ? 'animate-gentle-bob' : undefined}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cc-wood" x1="48" y1="36" x2="48" y2="82" gradientUnits="userSpaceOnUse">
        <stop stopColor="#c459ff" />
        <stop offset="1" stopColor="#6214bd" />
      </linearGradient>
      <linearGradient id="cc-lid" x1="48" y1="18" x2="48" y2="46" gradientUnits="userSpaceOnUse">
        <stop stopColor="#de8fff" />
        <stop offset="1" stopColor="#7f21e6" />
      </linearGradient>
      <linearGradient id="cc-gold" x1="48" y1="10" x2="48" y2="84" gradientUnits="userSpaceOnUse">
        <stop stopColor="#fff099" />
        <stop offset="0.45" stopColor="#ffc826" />
        <stop offset="1" stopColor="#d97706" />
      </linearGradient>
      <radialGradient id="cc-glow" cx="50%" cy="50%" r="50%">
        <stop stopColor="#fff7a8" stopOpacity="0.95" />
        <stop offset="0.6" stopColor="#ffb703" stopOpacity="0.4" />
        <stop offset="1" stopColor="#ffb703" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Warm aura behind ready/opened chest */}
    {(ready || opened) && <circle cx="48" cy="48" r="44" fill="url(#cc-glow)" />}

    {/* Ground shadow */}
    <ellipse cx="48" cy="83" rx="30" ry="7" fill="rgba(22,12,56,0.32)" />

    {/* Base chest body */}
    <rect x="16" y="42" width="64" height="39" rx="10" fill="url(#cc-wood)" stroke="url(#cc-gold)" strokeWidth="4" />
    {/* Gold corner straps */}
    <rect x="26" y="42" width="7" height="39" fill="url(#cc-gold)" />
    <rect x="63" y="42" width="7" height="39" fill="url(#cc-gold)" />

    {/* Lid (slightly raised & glowing when opened) */}
    <g transform={opened ? 'translate(0,-14) rotate(-8 16 42)' : undefined}>
      <path
        d="M14 42 C14 25 25 18 48 18 C71 18 82 25 82 42 Z"
        fill="url(#cc-lid)"
        stroke="url(#cc-gold)"
        strokeWidth="4"
      />
      <rect x="26" y="21" width="7" height="21" fill="url(#cc-gold)" />
      <rect x="63" y="21" width="7" height="21" fill="url(#cc-gold)" />
      {/* Glossy highlight on lid */}
      <ellipse cx="42" cy="27" rx="12" ry="4" fill="rgba(255,255,255,0.45)" />
      {/* Royal mini crown badge */}
      <path
        d="M39 24 L41 16 L45.5 21 L48 14 L50.5 21 L55 16 L57 24 Z"
        fill="url(#cc-gold)"
        stroke="#92400e"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </g>

    {/* Bursting golden light inside opened chest */}
    {opened && (
      <g>
        <ellipse cx="48" cy="43" rx="26" ry="8" fill="#fff7b8" />
        <circle cx="38" cy="34" r="3" fill="#fff8c4" />
        <circle cx="52" cy="29" r="3.5" fill="#ffd94a" />
        <circle cx="60" cy="35" r="2.5" fill="#ffffff" />
      </g>
    )}

    {/* Center gold clasp lock */}
    <rect x="40" y="38" width="16" height="19" rx="5" fill="url(#cc-gold)" stroke="#92400e" strokeWidth="1.6" />
    <circle cx="48" cy="46" r="3" fill="#78350f" />
    <path d="M46.8 46.5 L46 53 H50 L49.2 46.5 Z" fill="#78350f" />
  </svg>
);

export const CrownChestModal: React.FC<CrownChestModalProps> = ({
  open,
  reward,
  themeCfg,
  onClaim,
  onClose,
}) => {
  const [cracked, setCracked] = useState(false);

  if (!open || !reward) return null;

  const pal = getSheetPalette(themeCfg);
  const boosterLabel =
    reward.booster === 'hammer'
      ? 'Hammer'
      : reward.booster === 'shuffle'
        ? 'Shuffle'
        : 'Undo';

  const handleOpenOrClaim = () => {
    if (!cracked) {
      setCracked(true);
      return;
    }
    setCracked(false);
    onClaim();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-5 animate-scrim-fade"
      style={{ background: 'rgba(14, 10, 32, 0.62)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Crown Chest Reward"
    >
      <div
        className="relative w-full max-w-[320px] rounded-[32px] overflow-hidden flex flex-col animate-celebrate-pop"
        style={{
          background: pal.surface,
          border: `4px solid ${reward.isJackpot ? '#ffd021' : pal.border}`,
          boxShadow: `${pal.shadow}, 0 10px 0 rgba(48, 12, 92, 0.35)`,
          color: themeCfg.hudText,
        }}
      >
        <button
          type="button"
          onClick={() => {
            setCracked(false);
            onClose();
          }}
          aria-label="Close chest"
          className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full flex items-center justify-center text-white/90"
          style={{ background: 'rgba(0,0,0,0.22)' }}
        >
          <X size={16} strokeWidth={2.8} />
        </button>

        {/* Sunburst Header */}
        <div
          className="relative py-6 px-5 flex flex-col items-center gap-2 overflow-hidden text-white"
          style={{
            background: reward.isJackpot
              ? 'linear-gradient(180deg, #ffda38 0%, #f5720a 100%)'
              : 'linear-gradient(180deg, #b866ff 0%, #6d1ee0 100%)',
            boxShadow: 'inset 0 3px 0 rgba(255,255,255,0.45)',
          }}
        >
          <div className="pointer-events-none absolute -inset-12 sunburst-rays opacity-55" aria-hidden="true" />
          <div className="relative">
            <CrownChestSvg size={98} opened={cracked} ready={!cracked} />
          </div>
          <h2
            className="relative text-[1.55rem] font-extrabold tracking-tight leading-none flex items-center gap-1.5"
            style={{ textShadow: '0 2px 0 rgba(0,0,0,0.3)' }}
          >
            <Crown size={20} fill="#ffe169" color="#92400e" />
            {cracked
              ? reward.isJackpot
                ? 'JACKPOT!'
                : 'Chest Opened!'
              : 'Crown Chest Ready!'}
          </h2>
          <span className="relative text-xs font-extrabold opacity-95">
            {cracked ? '5-Win Bonus Loot' : 'Tap to crack open your 5-win reward'}
          </span>
        </div>

        <div className="p-5 flex flex-col items-center gap-4">
          {cracked ? (
            <div className="w-full grid grid-cols-2 gap-2.5">
              <div
                className="rounded-2xl py-3 px-2 flex flex-col items-center gap-1"
                style={{
                  background: pal.surfaceAlt,
                  border: '2px solid #ffc826',
                }}
              >
                <GoldCoinIcon size={34} />
                <span className="text-xl font-extrabold tabular-nums">+{reward.coins}</span>
                <span className="text-[10px] font-bold opacity-70 uppercase tracking-wide">
                  Coins
                </span>
              </div>
              <div
                className="rounded-2xl py-3 px-2 flex flex-col items-center gap-1"
                style={{
                  background: pal.surfaceAlt,
                  border: '2px solid #9f4dff',
                }}
              >
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                  style={{ background: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)' }}
                >
                  {reward.booster === 'hammer' ? (
                    <Hammer size={19} strokeWidth={2.5} />
                  ) : reward.booster === 'shuffle' ? (
                    <Shuffle size={19} strokeWidth={2.5} />
                  ) : (
                    <Undo2 size={19} strokeWidth={2.5} />
                  )}
                </span>
                <span className="text-xl font-extrabold tabular-nums">
                  +{reward.boosterCount}
                </span>
                <span className="text-[10px] font-bold opacity-70 uppercase tracking-wide">
                  {boosterLabel}
                </span>
              </div>
            </div>
          ) : (
            <div
              className="w-full rounded-2xl p-3 flex items-center justify-center gap-2 text-xs font-extrabold"
              style={{
                background: pal.surfaceAlt,
                border: `1.5px solid ${pal.border}`,
              }}
            >
              <Sparkles size={15} style={{ color: '#9f4dff' }} />
              <span>Contains Gold Coins + Free Booster!</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenOrClaim}
            className="btn-tactile btn-shine w-full h-13 rounded-2xl font-extrabold text-base text-white flex items-center justify-center gap-2"
            style={
              {
                background: cracked ? pal.emeraldBg : pal.goldBg,
                border: '2.5px solid rgba(255,255,255,0.85)',
                '--btn-edge': cracked ? pal.emeraldEdge : pal.goldEdge,
                textShadow: '0 1.5px 0 rgba(0,0,0,0.35)',
              } as React.CSSProperties
            }
          >
            {cracked ? 'Claim Loot!' : 'Open Chest!'}
          </button>
        </div>
      </div>
    </div>
  );
};
