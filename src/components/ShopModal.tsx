import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Disc3,
  Hammer,
  Layers,
  Lock,
  Palette,
  Shuffle,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { BELT_FINISH_ORDER, BELT_FINISHES } from '../game/beltFinishes';
import { SKIN_ORDER, TILE_SKINS } from '../game/skins';
import { SPIN_SLICES } from '../game/spinWheel';
import { THEME_ORDER, THEMES, type ThemeConfig } from '../game/themes';
import {
  BOOSTER_PACKS,
  type BeltFinishId,
  type BoosterInventory,
  type BoosterKind,
  type SpinReward,
  type ThemeId,
  type TileSkinId,
} from '../game/types';
import {
  BELT_META,
  getSheetPalette,
  HexStackPreview,
  ModalShell,
  SKIN_META,
  THEME_META,
  ThemeDioramaPreview,
} from './GameVisuals';
import {
  GoldCoinIcon,
  MalletHammerIcon,
  ShoppingBagIcon,
  ShuffleArrowsIcon,
  UndoArcIcon,
} from './GameIcons';

export type ShopModalTab = 'themes' | 'skins' | 'belt' | 'boosters' | 'spin';

interface ShopModalProps {
  open: boolean;
  initialTab?: ShopModalTab;
  level: number;
  coins: number;
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
  activeSkin: TileSkinId;
  unlockedSkins: TileSkinId[];
  activeBeltFinish: BeltFinishId;
  unlockedBeltFinishes: BeltFinishId[];
  boosterInventory: BoosterInventory;
  dailySpinAvailable: boolean;
  themeCfg: ThemeConfig;
  onSelectTheme: (id: ThemeId) => boolean;
  onSelectSkin: (id: TileSkinId) => boolean;
  onSelectBeltFinish: (id: BeltFinishId) => boolean;
  onBuyBoosterPack: (kind: BoosterKind) => boolean;
  onSpinWheel: () => SpinReward | null;
  onSpinComplete: () => void;
  onClose: () => void;
}

const BOOSTER_ORDER: readonly BoosterKind[] = ['hammer', 'shuffle', 'undo'] as const;
const BOOSTER_META: Record<BoosterKind, { name: string; desc: string }> = {
  hammer: { name: 'Hammer Pack', desc: 'Break any tile stack' },
  shuffle: { name: 'Shuffle Pack', desc: 'Reroll conveyor trays' },
  undo: { name: 'Undo Pack', desc: 'Rewind your last move' },
};

function renderBoosterIcon(kind: BoosterKind, size = 20, color?: string) {
  switch (kind) {
    case 'hammer':
      return <Hammer size={size} style={color ? { color } : undefined} />;
    case 'shuffle':
      return <Shuffle size={size} style={color ? { color } : undefined} />;
    case 'undo':
      return <Undo2 size={size} style={color ? { color } : undefined} />;
  }
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeSlice(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  open,
  initialTab = 'themes',
  level,
  coins,
  activeTheme,
  unlockedThemes,
  activeSkin,
  unlockedSkins,
  activeBeltFinish,
  unlockedBeltFinishes,
  boosterInventory,
  dailySpinAvailable,
  themeCfg,
  onSelectTheme,
  onSelectSkin,
  onSelectBeltFinish,
  onBuyBoosterPack,
  onSpinWheel,
  onSpinComplete,
  onClose,
}) => {
  const [tab, setTab] = useState<ShopModalTab>(initialTab);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastReward, setLastReward] = useState<SpinReward | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const pal = getSheetPalette(themeCfg);

  const handleSpin = () => {
    if (isSpinning || !dailySpinAvailable) return;
    const reward = onSpinWheel();
    if (!reward) return;

    setLastReward(null);
    setIsSpinning(true);
    const sliceCenterDeg = reward.sliceIndex * 45 + 22.5;
    const targetMod = (360 - sliceCenterDeg) % 360;
    const currentMod = ((wheelDeg % 360) + 360) % 360;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    setWheelDeg(wheelDeg + 360 * 5 + deltaMod);

    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      setLastReward(reward);
      onSpinComplete();
    }, 3600);
  };

  return (
    <ModalShell
      open={open}
      title="Shop"
      subtitle="Worlds, 3D skins & packs"
      icon={<ShoppingBagIcon size={32} />}
      headerBg="linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)"
      headerEdge="#0b56ad"
      headerText="#ffffff"
      headerRight={
        <div
          className="flex items-center gap-1 h-9 pl-1.5 pr-2.5 rounded-full font-extrabold text-xs tabular-nums"
          style={{
            background: 'rgba(0,0,0,0.26)',
            border: '1.5px solid rgba(255,255,255,0.45)',
            color: '#ffffff',
          }}
        >
          <GoldCoinIcon size={20} />
          <span>{coins.toLocaleString()}</span>
        </div>
      }
      maxWidthClass="max-w-[404px]"
      ariaLabel="Shop"
      themeCfg={themeCfg}
      onClose={onClose}
    >
      {/* 5 Labeled Shop Tabs */}
      <div
        className="grid grid-cols-5 gap-1 p-1 rounded-2xl"
        role="tablist"
        aria-label="Shop categories"
        style={{ background: pal.surfaceAlt }}
      >
        <ShopTabBtn active={tab === 'themes'} label="Worlds" icon={<Palette size={16} />} pal={pal} themeCfg={themeCfg} onClick={() => setTab('themes')} />
        <ShopTabBtn active={tab === 'skins'} label="Skins" icon={<Sparkles size={16} />} pal={pal} themeCfg={themeCfg} onClick={() => setTab('skins')} />
        <ShopTabBtn active={tab === 'belt'} label="Belt" icon={<Layers size={16} />} pal={pal} themeCfg={themeCfg} onClick={() => setTab('belt')} />
        <ShopTabBtn active={tab === 'boosters'} label="Packs" icon={<Hammer size={16} />} pal={pal} themeCfg={themeCfg} onClick={() => setTab('boosters')} />
        <ShopTabBtn active={tab === 'spin'} label="Spin" icon={<Disc3 size={16} />} badge={dailySpinAvailable} pal={pal} themeCfg={themeCfg} onClick={() => setTab('spin')} />
      </div>

      {/* TAB 1: 3D DIORAMA WORLDS */}
      {tab === 'themes' && (
        <div className="grid grid-cols-2 gap-3">
          {THEME_ORDER.map((id) => {
            const cfg = THEMES[id];
            const meta = THEME_META[id];
            const unlocked = unlockedThemes.includes(id);
            const selected = activeTheme === id;
            const canUnlock = coins >= cfg.unlockCoins || level >= cfg.unlockLevel;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTheme(id)}
                className="btn-tactile flex flex-col gap-2 p-2.5 rounded-2xl text-left"
                style={
                  {
                    background: selected ? pal.surface : pal.surfaceAlt,
                    border: selected
                      ? `2.5px solid ${themeCfg.hudAccent}`
                      : `1.5px solid ${pal.border}`,
                    '--btn-edge': selected ? pal.accentEdge : themeCfg.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,36,32,0.12)',
                    opacity: unlocked || canUnlock ? 1 : 0.72,
                  } as React.CSSProperties
                }
              >
                <ThemeDioramaPreview themeId={id} className="w-full h-[76px]" />
                <div className="flex items-end justify-between gap-1 px-0.5">
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-extrabold leading-tight truncate">{meta.name}</span>
                    <span className="text-[10px] font-bold opacity-65 truncate">{meta.mood}</span>
                  </div>
                  {selected ? (
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: themeCfg.hudAccent, color: themeCfg.hudAccentText }}
                    >
                      <Check size={13} strokeWidth={3} />
                    </span>
                  ) : unlocked ? (
                    <span className="text-[10px] font-extrabold px-2 h-6 rounded-lg flex items-center shrink-0" style={{ background: pal.surface }}>
                      Use
                    </span>
                  ) : (
                    <span
                      className="flex items-center gap-0.5 px-1.5 h-6 rounded-lg text-[10px] font-extrabold tabular-nums text-white shrink-0"
                      style={{ background: canUnlock ? pal.goldBg : 'rgba(100,110,120,0.55)' }}
                    >
                      {canUnlock ? <Coins size={10} /> : <Lock size={10} />}
                      {cfg.unlockCoins}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 2: 3D HEXAGON TILE SKINS */}
      {tab === 'skins' && (
        <div className="grid grid-cols-2 gap-3">
          {SKIN_ORDER.map((id) => {
            const cfg = TILE_SKINS[id];
            const meta = SKIN_META[id];
            const unlocked = unlockedSkins.includes(id);
            const selected = activeSkin === id;
            const canUnlock = coins >= cfg.unlockCoins || level >= cfg.unlockLevel;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSkin(id)}
                className="btn-tactile flex flex-col items-center gap-1.5 p-3 rounded-2xl"
                style={
                  {
                    background: selected ? pal.surface : pal.surfaceAlt,
                    border: selected
                      ? `2.5px solid ${themeCfg.hudAccent}`
                      : `1.5px solid ${pal.border}`,
                    '--btn-edge': selected ? pal.accentEdge : themeCfg.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,36,32,0.12)',
                    opacity: unlocked || canUnlock ? 1 : 0.72,
                  } as React.CSSProperties
                }
              >
                <HexStackPreview skinId={id} size={74} />
                <span className="text-sm font-extrabold leading-tight">{meta.name}</span>
                <span className="text-[10px] font-bold opacity-65">{meta.finish}</span>
                <div className="pt-1 w-full flex items-center justify-between">
                  <span className="text-[10px] font-bold opacity-60 tabular-nums">Lvl {cfg.unlockLevel}</span>
                  {selected ? (
                    <span className="flex items-center gap-1 px-2 h-6 rounded-lg text-[10px] font-extrabold" style={{ background: themeCfg.hudAccent, color: themeCfg.hudAccentText }}>
                      <Check size={11} strokeWidth={3} />
                      On
                    </span>
                  ) : unlocked ? (
                    <span className="px-2 h-6 rounded-lg flex items-center text-[10px] font-extrabold" style={{ background: pal.surface }}>
                      Equip
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 px-2 h-6 rounded-lg text-[10px] font-extrabold tabular-nums text-white" style={{ background: canUnlock ? pal.goldBg : 'rgba(100,110,120,0.55)' }}>
                      {canUnlock ? <Coins size={10} /> : <Lock size={10} />}
                      {cfg.unlockCoins}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: CONVEYOR FINISHES */}
      {tab === 'belt' && (
        <div className="grid grid-cols-1 gap-2.5">
          {BELT_FINISH_ORDER.map((id) => {
            const cfg = BELT_FINISHES[id];
            const meta = BELT_META[id];
            const unlocked = unlockedBeltFinishes.includes(id);
            const selected = activeBeltFinish === id;
            const canUnlock = coins >= cfg.unlockCoins || level >= cfg.unlockLevel;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectBeltFinish(id)}
                className="btn-tactile flex items-center gap-3 p-3 rounded-2xl text-left"
                style={
                  {
                    background: selected ? pal.surface : pal.surfaceAlt,
                    border: selected
                      ? `2.5px solid ${themeCfg.hudAccent}`
                      : `1.5px solid ${pal.border}`,
                    '--btn-edge': selected ? pal.accentEdge : themeCfg.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,36,32,0.12)',
                    opacity: unlocked || canUnlock ? 1 : 0.7,
                  } as React.CSSProperties
                }
              >
                <div
                  className="w-24 h-12 rounded-xl flex flex-col justify-between py-1.5 px-2.5 shadow-inner shrink-0"
                  style={{ background: cfg.previewBg }}
                  aria-hidden="true"
                >
                  <span className="w-full h-1.5 rounded-full" style={{ background: cfg.previewRail }} />
                  <span className="flex items-center justify-around opacity-55">
                    <span className="w-4 h-1 rounded-full" style={{ background: cfg.previewTrim }} />
                    <span className="w-4 h-1 rounded-full" style={{ background: cfg.previewTrim }} />
                    <span className="w-4 h-1 rounded-full" style={{ background: cfg.previewTrim }} />
                  </span>
                  <span className="w-full h-1.5 rounded-full" style={{ background: cfg.previewRail }} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-sm font-extrabold leading-tight truncate">{meta.name}</div>
                  <div className="text-[11px] font-bold opacity-65 truncate">{meta.finish} · Lvl {cfg.unlockLevel}</div>
                </div>

                {selected ? (
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: themeCfg.hudAccent, color: themeCfg.hudAccentText }}>
                    <Check size={17} strokeWidth={3} />
                  </span>
                ) : unlocked ? (
                  <span className="px-3 h-9 rounded-xl flex items-center text-xs font-extrabold shrink-0" style={{ background: pal.surface }}>
                    Equip
                  </span>
                ) : (
                  <span className="flex items-center gap-1 px-2.5 h-9 rounded-xl text-xs font-extrabold tabular-nums text-white shrink-0" style={{ background: canUnlock ? pal.goldBg : 'rgba(100,110,120,0.55)' }}>
                    {canUnlock ? <Coins size={12} /> : <Lock size={12} />}
                    {cfg.unlockCoins}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 4: DISCOUNTED 3× BOOSTER PACKS */}
      {tab === 'boosters' && (
        <div className="flex flex-col gap-2.5">
          {BOOSTER_ORDER.map((kind) => {
            const pack = BOOSTER_PACKS[kind];
            const meta = BOOSTER_META[kind];
            const owned = boosterInventory[kind];
            const affordable = coins >= pack.cost;
            const savings = pack.fullCost - pack.cost;
            return (
              <div
                key={kind}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl card-gloss"
                style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="relative w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                    style={{ background: pal.surface, color: themeCfg.hudAccent }}
                  >
                    {kind === 'hammer' ? (
                      <MalletHammerIcon size={36} />
                    ) : kind === 'shuffle' ? (
                      <ShuffleArrowsIcon size={36} />
                    ) : (
                      <UndoArcIcon size={36} />
                    )}
                    <span
                      className="absolute -bottom-1 -right-1 min-w-[20px] h-5 px-1 rounded-lg text-[10px] font-extrabold tabular-nums flex items-center justify-center text-white"
                      style={{ background: owned > 0 ? '#249b66' : 'rgba(100,110,120,0.75)' }}
                    >
                      {owned}
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-extrabold leading-tight truncate">
                      {meta.name} <span style={{ color: themeCfg.hudAccent }}>×{pack.count}</span>
                    </span>
                    <span className="text-[11px] font-bold opacity-65 truncate">
                      {meta.desc} · Save {savings}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!affordable}
                  onClick={() => onBuyBoosterPack(kind)}
                  className={`btn-tactile ${affordable ? 'btn-shine' : ''} h-11 min-w-[80px] px-3 rounded-xl font-extrabold text-xs tabular-nums flex items-center justify-center gap-1 shrink-0 disabled:opacity-45`}
                  style={
                    {
                      background: affordable ? pal.goldBg : pal.surface,
                      color: affordable ? '#ffffff' : themeCfg.hudMuted,
                      '--btn-edge': affordable ? pal.goldEdge : 'rgba(0,0,0,0.08)',
                    } as React.CSSProperties
                  }
                >
                  <Coins size={13} />
                  <span>{pack.cost}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 5: FREE DAILY LUCKY SPIN */}
      {tab === 'spin' && (
        <div className="flex flex-col items-center gap-4 py-1">
          <div className="relative w-[232px] h-[232px] flex items-center justify-center">
            <div
              className="pointer-events-none absolute -inset-3 rounded-full sunburst-rays opacity-35"
              aria-hidden="true"
            />
            <div
              className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 w-0 h-0"
              style={{
                borderLeft: '12px solid transparent',
                borderRight: '12px solid transparent',
                borderTop: '20px solid #f5b942',
                filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.3))',
              }}
              aria-hidden="true"
            />
            <svg
              viewBox="0 0 220 220"
              className="relative w-full h-full rounded-full shadow-2xl"
              style={{
                transform: `rotate(${wheelDeg}deg)`,
                transition: isSpinning
                  ? 'transform 3.5s cubic-bezier(0.14, 0.85, 0.22, 1)'
                  : 'none',
                border: '6px solid #f5b942',
              }}
              aria-hidden="true"
            >
              {SPIN_SLICES.map((slice) => {
                const startDeg = slice.index * 45 - 90;
                const endDeg = startDeg + 45;
                const midDeg = startDeg + 22.5;
                const labelPos = polarToCartesian(110, 110, 72, midDeg);
                return (
                  <g key={slice.index}>
                    <path
                      d={describeSlice(110, 110, 108, startDeg, endDeg)}
                      fill={slice.color}
                      stroke="rgba(255,255,255,0.5)"
                      strokeWidth="1.5"
                    />
                    <g
                      transform={`translate(${labelPos.x.toFixed(1)}, ${labelPos.y.toFixed(1)}) rotate(${midDeg + 90})`}
                    >
                      {slice.reward.kind === 'coins' ? (
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#ffffff"
                          fontSize="15"
                          fontWeight="800"
                        >
                          {slice.reward.amount}
                        </text>
                      ) : slice.reward.kind === 'hammer' ? (
                        <g transform="translate(-10, -10) scale(0.84)" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M14 5l5 5-2 2-5-5z" fill="#ffffff" />
                          <path d="M12 9L5 16l3 3 7-7" />
                        </g>
                      ) : slice.reward.kind === 'shuffle' ? (
                        <g transform="translate(-10, -10) scale(0.84)" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 17l5-5 4 4 7-7" />
                          <path d="M16 9h4v4" />
                          <path d="M4 7l5 5" />
                          <path d="M16 17h4v-4" />
                        </g>
                      ) : (
                        <g transform="translate(-10, -10) scale(0.84)" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 14L4 9l5-5" />
                          <path d="M4 9h10.5a4.5 4.5 0 010 9H11" />
                        </g>
                      )}
                    </g>
                  </g>
                );
              })}
              <circle cx="110" cy="110" r="22" fill="#fffbf5" stroke="#d9911a" strokeWidth="4" />
              <circle cx="110" cy="110" r="8" fill="#d9911a" />
            </svg>
          </div>

          {lastReward && (
            <div
              className="flex items-center gap-2 h-11 px-5 rounded-2xl font-extrabold text-sm tabular-nums animate-celebrate-pop"
              style={{
                background: 'rgba(245, 185, 66, 0.2)',
                border: '1.5px solid #e59a1a',
              }}
              role="status"
            >
              {lastReward.kind === 'coins' ? (
                <>
                  <Coins size={18} style={{ color: '#e59a1a' }} />
                  <span>Won +{lastReward.amount} coins!</span>
                </>
              ) : (
                <>
                  {renderBoosterIcon(lastReward.kind, 18, themeCfg.hudAccent)}
                  <span>
                    Won +{lastReward.amount} {lastReward.kind}!
                  </span>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={!dailySpinAvailable || isSpinning}
            onClick={handleSpin}
            className={`btn-tactile ${dailySpinAvailable ? 'btn-shine' : ''} w-full h-13 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-55`}
            style={
              {
                background: dailySpinAvailable ? pal.goldBg : pal.surfaceAlt,
                color: dailySpinAvailable ? '#ffffff' : themeCfg.hudMuted,
                '--btn-edge': dailySpinAvailable ? pal.goldEdge : 'rgba(0,0,0,0.08)',
              } as React.CSSProperties
            }
          >
            {dailySpinAvailable || isSpinning ? (
              <>
                <Disc3 size={20} className={isSpinning ? 'animate-spin' : ''} />
                <span>{isSpinning ? 'Spinning…' : 'Spin Free'}</span>
              </>
            ) : (
              <>
                <Check size={20} strokeWidth={3} style={{ color: '#1f8a59' }} />
                <span>Come back tomorrow</span>
              </>
            )}
          </button>
        </div>
      )}
    </ModalShell>
  );
};

const ShopTabBtn: React.FC<{
  active: boolean;
  label: string;
  icon: React.ReactNode;
  badge?: boolean;
  pal: ReturnType<typeof getSheetPalette>;
  themeCfg: ThemeConfig;
  onClick: () => void;
}> = ({ active, label, icon, badge, pal, themeCfg, onClick }) => (
  <button
    type="button"
    role="tab"
    aria-selected={active}
    onClick={onClick}
    className="relative h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95"
    style={{
      background: active ? pal.surface : 'transparent',
      color: active ? themeCfg.hudAccent : themeCfg.hudMuted,
      boxShadow: active ? '0 2px 6px rgba(0,0,0,0.09)' : 'none',
    }}
  >
    {icon}
    <span className="text-[9px] font-extrabold leading-none">{label}</span>
    {badge && !active && (
      <span
        className="absolute top-0.5 right-0.5 px-1 rounded-full text-[8px] font-extrabold text-white"
        style={{ background: '#e59a1a' }}
        aria-hidden="true"
      >
        !
      </span>
    )}
  </button>
);
