import React from 'react';
import {
  Bomb,
  Bot,
  Check,
  Copy,
  Crown,
  Flame,
  Hash,
  Sparkles,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import { axialToWorld } from '../game/hexMath';
import type { ThemeConfig } from '../game/themes';
import { BOMB_COLOR, WILD_COLOR } from '../game/types';
import { getSheetPalette } from './GameVisuals';
import { GoldCoinIcon } from './GameIcons';

export interface MpCellView {
  key: string;
  q: number;
  r: number;
  stack: number[];
  golden?: boolean;
  iceHp?: number;
  ownerColor?: string;
}

export type MpEmoteId = 'clap' | 'fire' | 'crown' | 'bolt';

const EMOTE_META: Record<MpEmoteId, { label: string; bg: string; edge: string }> = {
  clap: { label: 'Nice!', bg: 'linear-gradient(180deg, #ffd94a 0%, #f59500 100%)', edge: '#a65800' },
  fire: { label: 'Fire', bg: 'linear-gradient(180deg, #ff7940 0%, #e62b22 100%)', edge: '#8f120b' },
  crown: { label: 'King', bg: 'linear-gradient(180deg, #b675ff 0%, #732ce8 100%)', edge: '#4612a3' },
  bolt: { label: 'Fast!', bg: 'linear-gradient(180deg, #42d4ff 0%, #0d82f2 100%)', edge: '#074c9c' },
};

export function friendlyMpError(code: string | null): string {
  if (!code) return '';
  switch (code) {
    case 'offline':
      return 'Could not reach the game server. Try again in a moment.';
    case 'invalid_room':
      return 'Enter a valid 5-character room code.';
    case 'room_not_found':
    case 'not_found':
      return 'Room not found. Double-check the code or create a new one.';
    case 'room_full':
      return 'That room is already full.';
    case 'already_started':
    case 'match_started':
      return 'That match has already started.';
    case 'rate_limited':
      return 'Slow down a little and try again.';
    default:
      return code.replace(/_/g, ' ').replace(/^\w/, (ch) => ch.toUpperCase());
  }
}

export function hexPolygonPoints(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const rad = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + rx * Math.cos(rad)).toFixed(1)},${(cy + ry * Math.sin(rad)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export function mpTileColor(colorIdx: number, themeCfg: ThemeConfig): string {
  if (colorIdx === WILD_COLOR) return '#ffc914';
  if (colorIdx === BOMB_COLOR) return '#2c3140';
  return themeCfg.tiles[colorIdx % themeCfg.tiles.length]?.color ?? '#ff6b4a';
}

export function mpTileEmblem(colorIdx: number, themeCfg: ThemeConfig): string {
  if (colorIdx === WILD_COLOR) return '#9c6600';
  if (colorIdx === BOMB_COLOR) return '#ff5c7c';
  return themeCfg.tiles[colorIdx % themeCfg.tiles.length]?.emblem ?? '#7a2518';
}

export function renderMpEmoteIcon(emote: MpEmoteId, size = 16, color?: string) {
  switch (emote) {
    case 'clap':
      return <Sparkles size={size} strokeWidth={2.4} style={color ? { color } : undefined} />;
    case 'fire':
      return <Flame size={size} strokeWidth={2.4} style={color ? { color } : undefined} />;
    case 'crown':
      return <Crown size={size} strokeWidth={2.4} style={color ? { color } : undefined} />;
    case 'bolt':
      return <Zap size={size} strokeWidth={2.4} style={color ? { color } : undefined} />;
  }
}

/** Glossy 3D segmented mode switcher matching the Hub modal tab feel. */
export const MultiplayerModeTabs: React.FC<{
  active: 'coin_rush' | 'hexa_duel';
  themeCfg: ThemeConfig;
  onSelectCoinRush?: () => void;
  onSelectDuel?: () => void;
}> = ({ active, themeCfg, onSelectCoinRush, onSelectDuel }) => {
  const pal = getSheetPalette(themeCfg);
  const canSwitch = active === 'coin_rush' ? Boolean(onSelectDuel) : Boolean(onSelectCoinRush);
  if (!canSwitch) return null;

  return (
    <div
      className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl shrink-0"
      style={{
        background: pal.surfaceAlt,
        border: `1.5px solid ${pal.border}`,
        boxShadow: 'inset 0 2px 4px rgba(12,36,92,0.1)',
      }}
      role="tablist"
      aria-label="Multiplayer modes"
    >
      <button
        type="button"
        role="tab"
        aria-selected={active === 'coin_rush'}
        onClick={onSelectCoinRush}
        className="h-10 px-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
        style={
          active === 'coin_rush'
            ? {
                background: 'linear-gradient(180deg, #ffce38 0%, #f5820a 100%)',
                color: '#ffffff',
                boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.55), 0 3px 0 #b04900',
                textShadow: '0 1px 0 rgba(0,0,0,0.2)',
              }
            : {
                color: themeCfg.hudMuted,
              }
        }
      >
        <Users size={15} strokeWidth={2.5} />
        <span>Coin Rush · 4P</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === 'hexa_duel'}
        onClick={onSelectDuel}
        className="h-10 px-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
        style={
          active === 'hexa_duel'
            ? {
                background: 'linear-gradient(180deg, #ff6d59 0%, #d92638 100%)',
                color: '#ffffff',
                boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.55), 0 3px 0 #8a0f1c',
                textShadow: '0 1px 0 rgba(0,0,0,0.2)',
              }
            : {
                color: themeCfg.hudMuted,
              }
        }
      >
        <Swords size={15} strokeWidth={2.5} />
        <span>Hexa Duel · 1v1</span>
      </button>
    </div>
  );
};

/** Chunky tappable room invite code chip with copy feedback. */
export const MultiplayerRoomCodePill: React.FC<{
  roomCode: string;
  copied: boolean;
  onCopy: () => void;
}> = ({ roomCode, copied, onCopy }) => (
  <button
    type="button"
    onClick={onCopy}
    aria-label={`Copy invite link for room ${roomCode}`}
    className="h-10 px-3 rounded-xl font-extrabold text-xs tabular-nums flex items-center gap-1.5 transition-transform active:scale-95 focus-visible:outline-2 text-white shrink-0"
    style={{
      background: copied
        ? 'linear-gradient(180deg, #4df070 0%, #15ad38 100%)'
        : 'rgba(255,255,255,0.24)',
      border: '2px solid rgba(255,255,255,0.68)',
      boxShadow: copied
        ? '0 3px 0 #0b6b20'
        : 'inset 0 1.5px 0 rgba(255,255,255,0.45), 0 2px 0 rgba(0,0,0,0.16)',
      textShadow: '0 1px 0 rgba(0,0,0,0.2)',
    }}
  >
    <Hash size={13} strokeWidth={2.8} />
    <span className="tracking-wider">{roomCode}</span>
    {copied ? <Check size={13} strokeWidth={3} /> : <Copy size={12} strokeWidth={2.5} />}
  </button>
);

/** Reusable 3D-styled isometric hex board with beveled socket pads, side-extruded candy tiles, and padlock ice overlays. */
export const MultiplayerHexBoard: React.FC<{
  cells: MpCellView[];
  themeCfg: ThemeConfig;
  canPlace: boolean;
  accentBorder?: string;
  ariaLabel: string;
  onPlace: (cellKey: string) => void;
  overlayToast?: React.ReactNode;
}> = ({
  cells,
  themeCfg,
  canPlace,
  accentBorder,
  ariaLabel,
  onPlace,
  overlayToast,
}) => {
  const HEX_PX = 25.5;
  const SVG_W = 336;
  const SVG_H = 270;
  const CX = SVG_W / 2;
  const CY = SVG_H / 2 + 6;
  const rx = HEX_PX * 0.91;
  const ry = HEX_PX * 0.91 * 0.77;

  const sorted = React.useMemo(
    () =>
      cells
        .map((cell) => {
          const w = axialToWorld(cell.q, cell.r, 1);
          return {
            cell,
            sx: CX + w.x * HEX_PX,
            sy: CY + w.z * HEX_PX * 0.77,
          };
        })
        .sort((a, b) => a.sy - b.sy),
    [cells]
  );

  const bgTop = themeCfg.isDark ? '#123d9e' : themeCfg.bgTop;
  const bgBot = themeCfg.isDark ? '#061a52' : themeCfg.tableSecondary;

  return (
    <div
      className="relative rounded-[24px] overflow-hidden flex items-center justify-center transition-colors duration-200"
      style={{
        background: `linear-gradient(175deg, ${bgTop} 0%, ${bgBot} 100%)`,
        border: `3px solid ${accentBorder ?? (themeCfg.isDark ? 'rgba(92,168,255,0.58)' : 'rgba(255,255,255,0.92)')}`,
        boxShadow:
          'inset 0 3px 10px rgba(10,32,88,0.12), inset 0 -4px 10px rgba(10,32,88,0.1), 0 4px 0 rgba(12,36,92,0.14)',
      }}
    >
      {overlayToast}

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-auto max-h-[256px] select-none touch-manipulation"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <radialGradient id="mp-board-glow" cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor={themeCfg.isDark ? '#3a95ff' : '#ffffff'} stopOpacity={themeCfg.isDark ? 0.3 : 0.65} />
            <stop offset="100%" stopColor={themeCfg.background} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#mp-board-glow)" />

        {/* Subtle sculpted board tray shadow beneath the 19-hex cluster */}
        <polygon
          points={hexPolygonPoints(CX, CY + 13, 134, 102)}
          fill={themeCfg.isDark ? 'rgba(0,6,28,0.5)' : 'rgba(18,52,118,0.16)'}
        />
        <polygon
          points={hexPolygonPoints(CX, CY + 7, 133, 100)}
          fill={themeCfg.boardTray}
          stroke={themeCfg.boardTrim}
          strokeWidth="2.5"
        />
        <polygon
          points={hexPolygonPoints(CX, CY + 2, 131, 98)}
          fill={themeCfg.boardBase}
          stroke="rgba(255,255,255,0.68)"
          strokeWidth="1.5"
        />

        {sorted.map(({ cell, sx, sy }) => {
          const iceHp = cell.iceHp ?? 0;
          const isEmpty = cell.stack.length === 0 && iceHp === 0;
          const stackLen = cell.stack.length;
          const visibleCount = Math.min(9, stackLen);
          const socketStroke = cell.golden
            ? '#e69b00'
            : iceHp > 0
              ? '#1e88b8'
              : cell.ownerColor && !isEmpty
                ? cell.ownerColor
                : canPlace && isEmpty
                  ? themeCfg.cellHighlight
                  : themeCfg.cellBorder;

          return (
            <g
              key={cell.key}
              onClick={() => {
                if (isEmpty && canPlace) onPlace(cell.key);
              }}
              style={{ cursor: isEmpty && canPlace ? 'pointer' : 'default' }}
            >
              {/* Recessed socket bevel shadow */}
              <polygon
                points={hexPolygonPoints(sx, sy + 2.8, rx, ry)}
                fill={themeCfg.isDark ? 'rgba(0,10,36,0.45)' : 'rgba(18,52,118,0.16)'}
              />
              {/* Glossy socket pad */}
              <polygon
                points={hexPolygonPoints(sx, sy, rx, ry)}
                fill={
                  cell.golden
                    ? '#ffe48a'
                    : iceHp > 0
                      ? '#9be0f7'
                      : themeCfg.cellEmpty
                }
                stroke={socketStroke}
                strokeWidth={cell.golden || iceHp > 0 ? 2.4 : canPlace && isEmpty ? 1.6 : 1.2}
              />
              {/* Top inner specular rim for empty pads */}
              {isEmpty && !cell.golden && (
                <polygon
                  points={hexPolygonPoints(sx, sy - 0.5, rx * 0.78, ry * 0.76)}
                  fill="none"
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth="1"
                />
              )}

              {/* Golden 2x Bonus Emblem */}
              {cell.golden && isEmpty && (
                <text
                  x={sx}
                  y={sy + 4.5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="900"
                  fill="#9e5900"
                  stroke="#fff5bf"
                  strokeWidth="0.6"
                >
                  2×
                </text>
              )}

              {/* Chunky Gold/Silver Ice Padlock Overlay (matches 3D game!) */}
              {iceHp > 0 && (
                <g transform={`translate(${sx - 8}, ${sy - 9})`}>
                  <path
                    d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2"
                    fill="none"
                    stroke={iceHp >= 2 ? '#e69b00' : '#d8eef8'}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <rect
                    x="2"
                    y="6.8"
                    width="12"
                    height="9.5"
                    rx="2.6"
                    fill={iceHp >= 2 ? '#ffc41f' : '#ffffff'}
                    stroke={iceHp >= 2 ? '#9c5a00' : '#26789c'}
                    strokeWidth="1.4"
                  />
                  <circle cx="8" cy="11.2" r="1.6" fill={iceHp >= 2 ? '#592e00' : '#1b5f80'} />
                </g>
              )}

              {/* Extruded 3D Candy Hex Tile Stack */}
              {stackLen > 0 &&
                Array.from({ length: visibleCount }).map((_, ti) => {
                  const realIdx = stackLen - visibleCount + ti;
                  const colorIdx = cell.stack[realIdx];
                  const fill = mpTileColor(colorIdx, themeCfg);
                  const tx = rx * 0.86;
                  const tyRad = ry * 0.85;
                  const ty = sy - 3 - ti * 4.4;
                  const sideH = 3.8;
                  const isTop = ti === visibleCount - 1;
                  return (
                    <g key={ti}>
                      {/* Left & Right 3D extruded bevel walls */}
                      <polygon
                        points={`${sx - tx},${ty + tyRad * 0.45} ${sx - tx},${ty + tyRad * 0.45 + sideH} ${sx},${ty + tyRad + sideH} ${sx},${ty + tyRad}`}
                        fill={fill}
                        style={{ filter: 'brightness(0.76)' }}
                      />
                      <polygon
                        points={`${sx + tx},${ty + tyRad * 0.45} ${sx + tx},${ty + tyRad * 0.45 + sideH} ${sx},${ty + tyRad + sideH} ${sx},${ty + tyRad}`}
                        fill={fill}
                        style={{ filter: 'brightness(0.58)' }}
                      />
                      {/* Glossy top face */}
                      <polygon
                        points={hexPolygonPoints(sx, ty, tx, tyRad)}
                        fill={fill}
                        stroke={isTop ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.32)'}
                        strokeWidth={isTop ? 1.2 : 0.7}
                        strokeLinejoin="round"
                      />
                      {/* Specular glint on top tile */}
                      {isTop && (
                        <polygon
                          points={hexPolygonPoints(sx, ty - 1.2, tx * 0.62, tyRad * 0.56)}
                          fill="#ffffff"
                          opacity="0.22"
                        />
                      )}
                    </g>
                  );
                })}

              {/* Crisp center count / wild star / bomb badge on top tile */}
              {stackLen > 0 && (() => {
                const topColor = cell.stack[stackLen - 1];
                const topY = sy - 3 - (visibleCount - 1) * 4.4;
                return (
                  <g>
                    <circle
                      cx={sx}
                      cy={topY}
                      r="7.4"
                      fill={mpTileEmblem(topColor, themeCfg)}
                      opacity="0.55"
                    />
                    <text
                      x={sx}
                      y={topY + 3.6}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      {topColor === WILD_COLOR ? '★' : topColor === BOMB_COLOR ? '!' : stackLen}
                    </text>
                  </g>
                );
              })()}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/** Conveyor-belt styled 3-bay pickup tray matching the normal 3D game! */
export const MultiplayerConveyorTray: React.FC<{
  bays: (number[] | null)[];
  selectedBay: number;
  accentColor: string;
  themeCfg: ThemeConfig;
  onSelect: (index: number) => void;
}> = ({ bays, selectedBay, accentColor, themeCfg, onSelect }) => {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="relative rounded-[20px] p-2.5 grid grid-cols-3 gap-2 overflow-hidden"
        style={{
          background: `linear-gradient(180deg, ${themeCfg.conveyorSlat} 0%, ${themeCfg.conveyorBelt} 100%)`,
          border: `3px solid ${themeCfg.conveyorRail}`,
          boxShadow: `inset 0 3px 6px rgba(0,0,0,0.28), 0 4px 0 ${themeCfg.conveyorFrame}`,
        }}
      >
        {/* Subtle conveyor belt groove ticks */}
        <div
          className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 flex justify-between opacity-18"
          aria-hidden="true"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <span key={i} className="w-1 h-10 rounded-full bg-white" />
          ))}
        </div>

        {[0, 1, 2].map((bi) => {
          const stack = bays[bi] ?? null;
          const isSel = selectedBay === bi && Boolean(stack);
          return (
            <button
              key={bi}
              type="button"
              disabled={!stack}
              onClick={() => onSelect(bi)}
              aria-label={`Select stack ${bi + 1}`}
              aria-pressed={isSel}
              className="relative h-[68px] rounded-2xl flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 focus-visible:outline-2"
              style={{
                background: isSel
                  ? 'linear-gradient(180deg, #ffffff 0%, #e6f4ff 100%)'
                  : 'rgba(255,255,255,0.16)',
                border: isSel
                  ? `3px solid ${accentColor}`
                  : '2px solid rgba(255,255,255,0.34)',
                boxShadow: isSel
                  ? `0 0 0 3px rgba(255,255,255,0.35), 0 5px 12px rgba(0,0,0,0.3)`
                  : 'inset 0 2px 4px rgba(0,0,0,0.2)',
                transform: isSel ? 'translateY(-3px)' : 'none',
              }}
            >
              {stack ? (
                <div className="flex flex-col-reverse items-center">
                  {stack.map((col, ti) => {
                    const isTop = ti === stack.length - 1;
                    return (
                      <span
                        key={ti}
                        className="w-11 h-3 rounded-md -mt-1 flex items-center justify-center relative"
                        style={{
                          background: mpTileColor(col, themeCfg),
                          border: isTop
                            ? '1.5px solid rgba(255,255,255,0.78)'
                            : '1px solid rgba(255,255,255,0.32)',
                          boxShadow: '0 2px 0 rgba(0,0,0,0.26)',
                        }}
                      >
                        {isTop && col === WILD_COLOR && <Sparkles size={9} color="#ffffff" />}
                        {isTop && col === BOMB_COLOR && <Bomb size={9} color="#ff5c7c" />}
                      </span>
                    );
                  })}
                  <span
                    className="absolute bottom-1 right-1.5 px-1 rounded text-[9px] font-black tabular-nums leading-tight"
                    style={{
                      background: isSel ? accentColor : 'rgba(0,0,0,0.45)',
                      color: '#ffffff',
                    }}
                  >
                    {stack.length}
                  </span>
                </div>
              ) : (
                <span className="text-[10px] font-extrabold text-white/50">Empty</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] font-bold text-center opacity-70 leading-tight">
        Tap a stack above, then tap an open hex on the board
      </p>
    </div>
  );
};

/** Chunky arcade reaction button strip with readable labels. */
export const MultiplayerEmoteBar: React.FC<{
  emotes: readonly MpEmoteId[];
  onSend: (em: MpEmoteId) => void;
}> = ({ emotes, onSend }) => (
  <div className="grid grid-cols-4 gap-1.5">
    {emotes.map((em) => {
      const meta = EMOTE_META[em];
      return (
        <button
          key={em}
          type="button"
          onClick={() => onSend(em)}
          aria-label={`Send ${meta.label} reaction`}
          className="btn-tactile h-10 rounded-xl flex items-center justify-center gap-1 text-white font-extrabold text-[11px]"
          style={
            {
              background: meta.bg,
              '--btn-edge': meta.edge,
              textShadow: '0 1px 0 rgba(0,0,0,0.22)',
            } as React.CSSProperties
          }
        >
          {renderMpEmoteIcon(em, 14)}
          <span>{meta.label}</span>
        </button>
      );
    })}
  </div>
);

/** Glossy medal-ranked podium row for both Coin Rush and Hexa Duel results. */
export const MultiplayerPodiumRow: React.FC<{
  rank: number;
  name: string;
  isMe: boolean;
  isBot: boolean;
  color: string;
  value: number;
  valueIcon: React.ReactNode;
  extraBadge?: React.ReactNode;
  themeCfg: ThemeConfig;
}> = ({ rank, name, isMe, isBot, color, value, valueIcon, extraBadge, themeCfg }) => {
  const pal = getSheetPalette(themeCfg);
  const medalBg =
    rank === 0
      ? 'linear-gradient(180deg, #ffe35c 0%, #f58c0a 100%)'
      : rank === 1
        ? 'linear-gradient(180deg, #e6edf5 0%, #98a9bf 100%)'
        : rank === 2
          ? 'linear-gradient(180deg, #f2b47c 0%, #b86624 100%)'
          : color;

  return (
    <div
      className="h-13 px-3 rounded-2xl flex items-center justify-between gap-2 tabular-nums card-gloss"
      style={{
        background: isMe ? pal.surface : pal.surfaceAlt,
        border: isMe
          ? `2.5px solid ${themeCfg.hudAccent}`
          : rank === 0
            ? '2px solid #ffb314'
            : `1.5px solid ${pal.border}`,
      }}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span
          className="w-8 h-8 rounded-xl flex items-center justify-center font-extrabold text-xs text-white shrink-0"
          style={{
            background: medalBg,
            boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.5), 0 2px 0 rgba(0,0,0,0.18)',
          }}
        >
          {rank === 0 ? <Crown size={15} strokeWidth={2.6} /> : rank + 1}
        </span>
        <span className="font-extrabold text-sm flex items-center gap-1.5 truncate">
          {isBot && <Bot size={14} className="opacity-70 shrink-0" />}
          <span className="truncate">{isMe ? 'You' : name}</span>
        </span>
      </span>

      <span className="flex items-center gap-2 shrink-0">
        {extraBadge}
        <span className="font-extrabold text-sm flex items-center gap-1">
          {valueIcon}
          {value}
        </span>
      </span>
    </div>
  );
};

/** Hero reward coin badge reused in Create screens & Podiums. */
export const RewardCoinPill: React.FC<{ amount: number; label?: string }> = ({ amount, label }) => (
  <span
    className="inline-flex items-center gap-1 h-8 px-3 rounded-full font-extrabold text-xs tabular-nums text-white shrink-0"
    style={{
      background: 'linear-gradient(180deg, #ffce38 0%, #f57e0a 100%)',
      border: '2px solid #fff0b3',
      boxShadow: '0 2px 0 #b04900',
      textShadow: '0 1px 0 rgba(0,0,0,0.2)',
    }}
  >
    <GoldCoinIcon size={16} />
    {label ? `${label} +${amount}` : `+${amount}`}
  </span>
);
