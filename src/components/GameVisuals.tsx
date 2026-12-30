import React from 'react';
import { X } from 'lucide-react';
import { THEMES, type ThemeConfig } from '../game/themes';
import type {
  ActiveEventState,
  BeltFinishId,
  ThemeId,
  TileSkinId,
} from '../game/types';

export const SKIN_META: Record<TileSkinId, { name: string; finish: string }> = {
  classic: { name: 'Candy Gloss', finish: 'Bright toy lacquer' },
  porcelain: { name: 'Royal Porcelain', finish: 'Silk pearl glaze' },
  obsidian: { name: 'Obsidian Gold', finish: 'Onyx & 24K trim' },
  prism: { name: 'Aurora Prism', finish: 'Glowing crystal' },
};

export const THEME_META: Record<ThemeId, { name: string; mood: string }> = {
  nordic: { name: 'Sky Garden', mood: 'Daylight leaves' },
  kyoto: { name: 'Sakura Dream', mood: 'Blossom glow' },
  glasshouse: { name: 'Sun Temple', mood: 'Golden sandstone' },
  cyber: { name: 'Neon Arena', mood: 'Electric cobalt' },
};

export const BELT_META: Record<BeltFinishId, { name: string; finish: string }> = {
  classic: { name: 'Classic', finish: 'Slate rail' },
  brass: { name: 'Brass', finish: 'Warm metal' },
  jade: { name: 'Jade', finish: 'Carved stone' },
  cyber: { name: 'Cyber', finish: 'Pulse rail' },
};

export const EVENT_META: Record<
  ActiveEventState['id'],
  { name: string; subtitle: string }
> = {
  sakura_rush: { name: 'Sakura Rush', subtitle: 'Limited event' },
  golden_cascade: { name: 'Golden Cascade', subtitle: 'Limited event' },
  frost_festival: { name: 'Frost Festival', subtitle: 'Limited event' },
  neon_surge: { name: 'Neon Surge', subtitle: 'Limited event' },
};

/** Helper to compute higher-contrast bright modal surfaces from active theme (avoids muddy grey). */
export function getSheetPalette(themeCfg: ThemeConfig) {
  if (themeCfg.isDark) {
    return {
      surface: '#132a63',
      surfaceAlt: '#1e3e8a',
      border: 'rgba(130, 198, 255, 0.58)',
      shadow: '0 24px 60px rgba(0, 8, 38, 0.68)',
      headerEdge: '#061336',
      accentEdge: '#0c68b8',
      goldBg: 'linear-gradient(180deg, #ffce38 0%, #f57e0a 100%)',
      goldEdge: '#b04900',
      emeraldBg: 'linear-gradient(180deg, #4df070 0%, #15ad38 100%)',
      emeraldEdge: '#0b6b20',
    };
  }
  const surfaceMap: Record<ThemeId, string> = {
    nordic: '#f7fbff',
    kyoto: '#fcf7ff',
    glasshouse: '#fffcf5',
    cyber: '#132a63',
  };
  const altMap: Record<ThemeId, string> = {
    nordic: '#e0efff',
    kyoto: '#ece0ff',
    glasshouse: '#f5ead6',
    cyber: '#1e3e8a',
  };
  const accentEdgeMap: Record<ThemeId, string> = {
    nordic: '#0c5cb8',
    kyoto: '#5c23b5',
    glasshouse: '#0e7352',
    cyber: '#0c68b8',
  };
  return {
    surface: surfaceMap[themeCfg.id],
    surfaceAlt: altMap[themeCfg.id],
    border: 'rgba(255, 255, 255, 0.92)',
    shadow: '0 24px 56px rgba(14, 48, 108, 0.3)',
    headerEdge: accentEdgeMap[themeCfg.id],
    accentEdge: accentEdgeMap[themeCfg.id],
    goldBg: 'linear-gradient(180deg, #ffce38 0%, #f57e0a 100%)',
    goldEdge: '#b04900',
    emeraldBg: 'linear-gradient(180deg, #4df070 0%, #15ad38 100%)',
    emeraldEdge: '#0b6b20',
  };
}

/** Tactile isometric 3D hexagonal tile stack preview for Tile Skins & Event bonus rewards. */
export const HexStackPreview: React.FC<{
  skinId: TileSkinId;
  size?: number;
}> = ({ skinId, size = 76 }) => {
  const palettes: Record<
    TileSkinId,
    {
      top: string;
      topHighlight: string;
      left: string;
      right: string;
      rim: string;
      emblem: string;
      lowerTop: string;
      lowerLeft: string;
      lowerRight: string;
      midTop: string;
      midLeft: string;
      midRight: string;
      sparkle: string | null;
    }
  > = {
    classic: {
      top: '#ff9500',
      topHighlight: '#ffe18c',
      left: '#db6500',
      right: '#b04800',
      rim: '#fff3c4',
      emblem: '#9e4200',
      midTop: '#0099ff',
      midLeft: '#006bc2',
      midRight: '#004e94',
      lowerTop: '#24cf24',
      lowerLeft: '#149614',
      lowerRight: '#0c6b0c',
      sparkle: null,
    },
    porcelain: {
      top: '#fffdf7',
      topHighlight: '#ffffff',
      left: '#b8d7e8',
      right: '#8eb3c9',
      rim: '#ffffff',
      emblem: '#2882b8',
      midTop: '#d4f2e7',
      midLeft: '#7ec4aa',
      midRight: '#54967e',
      lowerTop: '#f5e2fa',
      lowerLeft: '#ba8ed4',
      lowerRight: '#8f63ab',
      sparkle: '#ffffff',
    },
    obsidian: {
      top: '#262d3d',
      topHighlight: '#586580',
      left: '#121620',
      right: '#090b10',
      rim: '#ffd266',
      emblem: '#ffe08a',
      midTop: '#5c2635',
      midLeft: '#381520',
      midRight: '#240b14',
      lowerTop: '#22473a',
      lowerLeft: '#122921',
      lowerRight: '#0a1a14',
      sparkle: '#ffd95e',
    },
    prism: {
      top: '#8f59ff',
      topHighlight: '#ff9ee5',
      left: '#24c4ff',
      right: '#d93dff',
      rim: '#ffffff',
      emblem: '#ffffff',
      midTop: '#2be4ff',
      midLeft: '#0d88f2',
      midRight: '#782bf5',
      lowerTop: '#ff5296',
      lowerLeft: '#c91c6e',
      lowerRight: '#6d24b8',
      sparkle: '#aef5ff',
    },
  };
  const p = palettes[skinId];
  const uid = `hex-${skinId}`;
  const hex = (cx: number, cy: number, rx: number, ry: number) =>
    `${cx},${cy - ry} ${cx + rx},${cy - ry * 0.45} ${cx + rx},${cy + ry * 0.45} ${cx},${cy + ry} ${cx - rx},${cy + ry * 0.45} ${cx - rx},${cy - ry * 0.45}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      className="drop-shadow-[0_10px_12px_rgba(12,32,88,0.24)]"
    >
      <defs>
        <linearGradient id={`${uid}-top`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={p.topHighlight} />
          <stop offset="52%" stopColor={p.top} />
          <stop offset="100%" stopColor={p.left} />
        </linearGradient>
        <linearGradient id={`${uid}-shine`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft cool studio ground shadow */}
      <ellipse cx="48" cy="80" rx="30" ry="9" fill="rgba(12,36,92,0.2)" />

      {/* Bottom Hex Tile */}
      <g transform="translate(0, 14)">
        <polygon points="18,43 18,53 48,66 48,56" fill={p.lowerLeft} />
        <polygon points="78,43 78,53 48,66 48,56" fill={p.lowerRight} />
        <polygon points={hex(48, 48, 30, 17)} fill={p.lowerTop} stroke={p.rim} strokeWidth="1.4" strokeOpacity="0.82" />
      </g>

      {/* Middle Hex Tile */}
      <g transform="translate(0, 0)">
        <polygon points="18,42 18,53 48,66 48,55" fill={p.midLeft} />
        <polygon points="78,42 78,53 48,66 48,55" fill={p.midRight} />
        <polygon points={hex(48, 47, 30, 17)} fill={p.midTop} stroke={p.rim} strokeWidth="1.6" strokeOpacity="0.85" />
      </g>

      {/* Top Hero Hex Tile */}
      <g transform="translate(0, -14)">
        <polygon points="18,40 18,52 48,65 48,53" fill={p.left} />
        <polygon points="78,40 78,52 48,65 48,53" fill={p.right} />
        <polygon
          points={hex(48, 45, 30, 17)}
          fill={`url(#${uid}-top)`}
          stroke={p.rim}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <polygon points={hex(48, 44, 19, 10.5)} fill={`url(#${uid}-shine)`} opacity={skinId === 'obsidian' ? 0.5 : 0.88} />
        <polygon points={hex(48, 45, 9, 5.1)} fill={p.emblem} opacity="0.88" />
      </g>

      {/* Collectible glint star for premium finishes */}
      {p.sparkle && (
        <path
          d="M74 16l2.4 5.6 5.6 2.4-5.6 2.4L74 32l-2.4-5.6-5.6-2.4 5.6-2.4L74 16z"
          fill={p.sparkle}
          stroke={skinId === 'obsidian' ? '#8f5900' : 'rgba(120,60,180,0.4)'}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

/** True isometric 6-sided glossy HEXAGON stack diorama for Theme Selector cards. */
export const ThemeDioramaPreview: React.FC<{
  themeId: ThemeId;
  className?: string;
}> = ({ themeId, className = 'w-full h-20' }) => {
  const t = THEMES[themeId];
  const uid = `dio-${themeId}`;
  // True isometric pointy-top hexagon helper
  const hexPts = (cx: number, cy: number, rx: number, ry: number) =>
    `${cx},${cy - ry} ${cx + rx},${cy - ry * 0.45} ${cx + rx},${cy + ry * 0.45} ${cx},${cy + ry} ${cx - rx},${cy + ry * 0.45} ${cx - rx},${cy - ry * 0.45}`;

  const stacks = [
    { x: 32, y: 40, c: t.tiles[0], layers: 3 },
    { x: 56, y: 31, c: t.tiles[1], layers: 4 },
    { x: 80, y: 40, c: t.tiles[2], layers: 2 },
    { x: 56, y: 49, c: t.tiles[3], layers: 3 },
  ];

  return (
    <div
      className={`${className} rounded-2xl relative overflow-hidden flex items-center justify-center`}
      style={{
        background: `linear-gradient(165deg, ${t.bgTop} 0%, ${t.background} 52%, ${t.bgBottom} 100%)`,
        boxShadow: `inset 0 1.5px 0 rgba(255,255,255,0.6), inset 0 -3px 8px rgba(0,0,0,0.12)`,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 112 72" className="w-full h-full">
        <defs>
          <radialGradient id={`${uid}-glow`} cx="50%" cy="32%" r="62%">
            <stop offset="0%" stopColor={t.isDark ? '#2a8fff' : '#ffffff'} stopOpacity={t.isDark ? 0.38 : 0.55} />
            <stop offset="100%" stopColor={t.background} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="112" height="72" fill={`url(#${uid}-glow)`} />

        {/* Theme-specific miniature diorama scenery hints */}
        {themeId === 'nordic' && (
          <g>
            <ellipse cx="14" cy="58" rx="11" ry="5" transform="rotate(-24 14 58)" fill="#2fd13e" />
            <ellipse cx="98" cy="57" rx="11" ry="5" transform="rotate(24 98 57)" fill="#52e038" />
            <circle cx="18" cy="14" r="6" fill="#a8d8ff" opacity="0.55" />
            <circle cx="96" cy="18" r="5" fill="#ffffff" opacity="0.7" />
          </g>
        )}
        {themeId === 'kyoto' && (
          <g>
            <ellipse cx="56" cy="40" rx="46" ry="25" fill="none" stroke="#ffffff" strokeWidth="2.2" opacity="0.45" />
            <circle cx="16" cy="16" r="3.4" fill="#ff9ec2" />
            <circle cx="96" cy="14" r="3" fill="#ffbdd8" />
            <circle cx="92" cy="58" r="2.6" fill="#f78bc0" />
            <circle cx="18" cy="54" r="2.8" fill="#ffb3d4" />
          </g>
        )}
        {themeId === 'glasshouse' && (
          <g>
            <rect x="4" y="10" width="16" height="22" rx="3" fill="#d9b986" opacity="0.85" />
            <rect x="92" y="12" width="16" height="20" rx="3" fill="#cfa972" opacity="0.85" />
            <rect x="6" y="48" width="14" height="14" rx="2" fill="#e6c899" opacity="0.7" />
          </g>
        )}
        {themeId === 'cyber' && (
          <g>
            <ellipse cx="56" cy="40" rx="48" ry="26" fill="none" stroke="#24d3ff" strokeWidth="2" opacity="0.55" />
            <ellipse cx="56" cy="40" rx="52" ry="29" fill="none" stroke="#6ee7ff" strokeWidth="1" opacity="0.3" />
            <circle cx="14" cy="16" r="3" fill="#2be4ff" opacity="0.8" />
            <circle cx="98" cy="56" r="3" fill="#2be4ff" opacity="0.8" />
          </g>
        )}

        {/* Floating glossy porcelain hex board base */}
        <polygon points={hexPts(56, 42, 42, 23)} fill={t.isDark ? 'rgba(0,10,40,0.48)' : 'rgba(20,58,128,0.18)'} />
        <polygon
          points={hexPts(56, 38, 42, 23)}
          fill={t.cellEmpty}
          stroke={t.boardTrim}
          strokeWidth="1.6"
        />

        {/* Mini Stacked 3D Hexagons */}
        {stacks.map((s, idx) => {
          const rx = 11.5;
          const ry = 7.2;
          const step = 4.2;
          return (
            <g key={idx}>
              <ellipse cx={s.x} cy={s.y + 5.5} rx={rx * 0.95} ry={ry * 0.72} fill="rgba(10,24,62,0.22)" />
              {Array.from({ length: s.layers }).map((_, li) => {
                const cy = s.y - li * step;
                return (
                  <g key={li}>
                    {/* Side extrusion wall */}
                    <polygon
                      points={`${s.x - rx},${cy - ry * 0.45} ${s.x - rx},${cy + 3.2 - ry * 0.45} ${s.x},${cy + 3.2 + ry} ${s.x},${cy + ry}`}
                      fill={s.c.color}
                      style={{ filter: 'brightness(0.76)' }}
                    />
                    <polygon
                      points={`${s.x + rx},${cy - ry * 0.45} ${s.x + rx},${cy + 3.2 - ry * 0.45} ${s.x},${cy + 3.2 + ry} ${s.x},${cy + ry}`}
                      fill={s.c.color}
                      style={{ filter: 'brightness(0.6)' }}
                    />
                    {/* Glossy top face */}
                    <polygon
                      points={hexPts(s.x, cy, rx, ry)}
                      fill={s.c.color}
                      stroke="rgba(255,255,255,0.48)"
                      strokeWidth="0.7"
                    />
                  </g>
                );
              })}
              {/* Subtle contrasting engraved center emblem on top tile */}
              <circle
                cx={s.x}
                cy={s.y - (s.layers - 1) * step}
                r="2.4"
                fill={s.c.emblem}
                opacity="0.65"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/** Unified elevated App Store-style modal sheet with bold colored header ribbon. */
export const ModalShell: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  headerBg: string;
  headerEdge: string;
  headerText?: string;
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  ariaLabel: string;
  themeCfg: ThemeConfig;
  onClose: () => void;
  children: React.ReactNode;
}> = ({
  open,
  title,
  subtitle,
  icon,
  headerBg,
  headerEdge,
  headerText = '#ffffff',
  headerRight,
  maxWidthClass = 'max-w-[388px]',
  ariaLabel,
  themeCfg,
  onClose,
  children,
}) => {
  if (!open) return null;
  const pal = getSheetPalette(themeCfg);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3.5 sm:p-5 animate-scrim-fade"
      style={{ background: 'rgba(12, 16, 22, 0.54)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[88dvh] rounded-[32px] flex flex-col overflow-hidden animate-sheet-up`}
        style={{
          background: pal.surface,
          border: `4px solid ${pal.border}`,
          boxShadow: `${pal.shadow}, 0 8px 0 rgba(12, 36, 92, 0.22)`,
          color: themeCfg.hudText,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bold Glossy 3D Arcade Header Ribbon */}
        <header
          className="relative shrink-0 px-4 py-3.5 flex items-center justify-between gap-3 overflow-hidden"
          style={{
            background: headerBg,
            color: headerText,
            boxShadow: `inset 0 3px 0 rgba(255,255,255,0.48), 0 4px 0 ${headerEdge}`,
          }}
        >
          {/* Rotating starburst rays + diagonal glossy highlight */}
          <div
            className="pointer-events-none absolute -left-6 -top-12 w-44 h-44 rounded-full sunburst-rays opacity-75"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent"
            aria-hidden="true"
          />

          <div className="relative flex items-center gap-2.5 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: 'rgba(255,255,255,0.28)',
                border: '2px solid rgba(255,255,255,0.65)',
                boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.5), 0 3px 6px rgba(0,0,0,0.16)',
              }}
            >
              {icon}
            </div>
            <div className="flex flex-col min-w-0">
              <h2
                className="font-extrabold text-[1.2rem] leading-tight tracking-tight truncate"
                style={{ textShadow: '0 2px 0 rgba(0,0,0,0.28)' }}
              >
                {title}
              </h2>
              {subtitle && (
                <span
                  className="text-[11px] font-extrabold opacity-95 leading-tight truncate tabular-nums"
                  style={{ textShadow: '0 1px 2px rgba(0,0,0,0.2)' }}
                >
                  {subtitle}
                </span>
              )}
            </div>
          </div>

          <div className="relative flex items-center gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-90 focus-visible:outline-2 text-white"
              style={{
                background: 'linear-gradient(180deg, #ff6378 0%, #d91c38 100%)',
                border: '2.5px solid #ffd9df',
                boxShadow: '0 3px 0 #8a0c20, 0 5px 10px rgba(0,0,0,0.24)',
              }}
            >
              <X size={18} strokeWidth={3.2} />
            </button>
          </div>
        </header>

        {/* Scrollable Sheet Body (clean hidden scrollbar!) */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 flex flex-col gap-3.5">
          {children}
        </div>
      </div>
    </div>
  );
};
