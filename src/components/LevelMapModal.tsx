import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Dices,
  Flame,
  Gift,
  Infinity as InfinityIcon,
  Layers,
  LocateFixed,
  Lock,
  Play,
  Plus,
  ShieldCheck,
  Snowflake,
  Star,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { PlayerProfile } from '../game/retention';
import {
  getCheckpointReward,
  getEraInfo,
  getLevelGoalPreview,
  getPageBounds,
  getPageIndexForLevel,
  getWorldInfoForLevel,
  isCheckpointLevel,
  LEVELS_PER_WORLD_PAGE,
  WORLD_ERA_TEMPLATES,
  type CheckpointReward,
  type WorldEraInfo,
} from '../game/worldMap';
import { GoldCoinIcon } from './GameIcons';
import mapHoneycomb from '../assets/images/map_world_honeycomb_1798640287686.jpg';
import mapFrost from '../assets/images/map_world_frost_1798640286942.jpg';
import mapBlitz from '../assets/images/map_world_blitz_1798640288145.jpg';
import mapWild from '../assets/images/map_world_wild_1798640289076.jpg';
import mapObsidian from '../assets/images/map_world_obsidian_1798640289645.jpg';
import mapAurora from '../assets/images/map_world_aurora_1798640288929.jpg';

const BACKDROPS: Record<WorldEraInfo['backdropKey'], string> = {
  honeycomb: mapHoneycomb,
  frost: mapFrost,
  blitz: mapBlitz,
  wild: mapWild,
  obsidian: mapObsidian,
  aurora: mapAurora,
};

const BIOME_PATHS: Record<
  WorldEraInfo['backdropKey'],
  ReadonlyArray<{ x: number; y: number }>
> = {
  honeycomb: [
    { x: 46, y: 92 },
    { x: 30, y: 85 },
    { x: 18, y: 76 },
    { x: 14, y: 66 },
    { x: 24, y: 57 },
    { x: 22, y: 46 },
    { x: 36, y: 44 },
    { x: 48, y: 36 },
    { x: 60, y: 27 },
    { x: 70, y: 18 },
  ],
  frost: [
    { x: 68, y: 91 },
    { x: 49, y: 83 },
    { x: 33, y: 74 },
    { x: 44, y: 65 },
    { x: 56, y: 56 },
    { x: 44, y: 47 },
    { x: 41, y: 38 },
    { x: 53, y: 29 },
    { x: 51, y: 21 },
    { x: 49, y: 13 },
  ],
  blitz: [
    { x: 47, y: 91 },
    { x: 40, y: 82 },
    { x: 49, y: 73 },
    { x: 60, y: 64 },
    { x: 50, y: 55 },
    { x: 39, y: 46 },
    { x: 46, y: 37 },
    { x: 60, y: 29 },
    { x: 55, y: 21 },
    { x: 47, y: 13 },
  ],
  wild: [
    { x: 60, y: 92 },
    { x: 45, y: 83 },
    { x: 56, y: 74 },
    { x: 45, y: 65 },
    { x: 57, y: 56 },
    { x: 49, y: 47 },
    { x: 40, y: 38 },
    { x: 53, y: 29 },
    { x: 47, y: 21 },
    { x: 42, y: 13 },
  ],
  obsidian: [
    { x: 38, y: 91 },
    { x: 52, y: 82 },
    { x: 34, y: 73 },
    { x: 42, y: 64 },
    { x: 57, y: 55 },
    { x: 56, y: 45 },
    { x: 41, y: 37 },
    { x: 43, y: 28 },
    { x: 56, y: 21 },
    { x: 64, y: 14 },
  ],
  aurora: [
    { x: 45, y: 90 },
    { x: 41, y: 81 },
    { x: 54, y: 71 },
    { x: 48, y: 61 },
    { x: 39, y: 51 },
    { x: 51, y: 41 },
    { x: 57, y: 32 },
    { x: 49, y: 24 },
    { x: 51, y: 17 },
    { x: 52, y: 10 },
  ],
};

function buildPercentPathD(pts: ReadonlyArray<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = (prev.x + curr.x) * 0.5;
    const cy = (prev.y + curr.y) * 0.5;
    if (i === 1) {
      d += ` Q ${prev.x} ${prev.y} ${cx} ${cy}`;
    } else {
      d += ` T ${cx} ${cy}`;
    }
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

const PARTICLE_SEEDS = [
  { left: 10, top: 8, delay: 0, dur: 8.2, size: 5 },
  { left: 26, top: 22, delay: 1.8, dur: 9.4, size: 4 },
  { left: 52, top: 14, delay: 0.9, dur: 7.8, size: 5 },
  { left: 74, top: 20, delay: 2.6, dur: 8.6, size: 4 },
  { left: 86, top: 38, delay: 1.2, dur: 9.8, size: 5 },
  { left: 20, top: 52, delay: 3.1, dur: 8.1, size: 4 },
  { left: 66, top: 60, delay: 0.4, dur: 9.0, size: 5 },
];

const PARTICLE_COLORS: Record<WorldEraInfo['particleKind'], string> = {
  pollen: '#ffe57a',
  snow: '#ffffff',
  ember: '#ffb347',
  petal: '#ffb7d5',
  stardust: '#facc15',
  aurora: '#7fffe0',
};

const WorldSwatchRow: React.FC<{ tiles: readonly string[]; size?: number }> = ({
  tiles,
  size = 14,
}) => (
  <div className="flex items-center gap-1" aria-label="World tile palette">
    {tiles.map((hex, i) => (
      <span
        key={`${hex}-${i}`}
        className="rounded-[4px] border border-white/75 shadow-sm shrink-0"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(145deg, ${hex} 0%, ${hex} 72%, rgba(0,0,0,0.22) 100%)`,
        }}
        aria-hidden="true"
      />
    ))}
  </div>
);

interface LevelMapModalProps {
  open: boolean;
  currentLevel: number;
  maxUnlockedLevel: number;
  coins: number;
  levelStars: Record<number, number>;
  claimedCheckpoints: number[];
  profile: PlayerProfile;
  isTester: boolean;
  onPlayLevel: (level: number) => void;
  onClaimCheckpoint: (reward: CheckpointReward) => void;
  onOpenShop: () => void;
  onTesterAddCoins: () => void;
  onTesterAddBoosters: () => void;
  onClose: () => void;
}

export const LevelMapModal: React.FC<LevelMapModalProps> = ({
  open,
  currentLevel,
  maxUnlockedLevel,
  coins,
  levelStars,
  claimedCheckpoints,
  profile,
  isTester,
  onPlayLevel,
  onClaimCheckpoint,
  onOpenShop,
  onTesterAddCoins,
  onTesterAddBoosters,
  onClose,
}) => {
  const effectiveMax = isTester ? Math.max(1200, maxUnlockedLevel) : maxUnlockedLevel;
  const [pageIndex, setPageIndex] = useState<number>(() => getPageIndexForLevel(currentLevel));
  const [selectedLevel, setSelectedLevel] = useState<number>(currentLevel);
  const [atlasOpen, setAtlasOpen] = useState<boolean>(false);
  const [jumpInput, setJumpInput] = useState<string>(String(currentLevel));
  const [rewardToast, setRewardToast] = useState<CheckpointReward | null>(null);
  const [imgError, setImgError] = useState<boolean>(false);
  const [scrollOffset, setScrollOffset] = useState<number>(0);
  const [pulseNode, setPulseNode] = useState<number | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const markerPosRef = useRef<{ x: number; y: number }>({ x: 50, y: 80 });
  const [markerPos, setMarkerPos] = useState<{ x: number; y: number }>({ x: 50, y: 80 });
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      const target = Math.max(1, currentLevel);
      setPageIndex(getPageIndexForLevel(target));
      setSelectedLevel(target);
      setJumpInput(String(target));
      setAtlasOpen(false);
    }
  }, [open, currentLevel]);

  const { start, end } = getPageBounds(pageIndex);
  const worldInfo = useMemo(() => getWorldInfoForLevel(start), [start]);
  const selectedPreview = useMemo(() => getLevelGoalPreview(selectedLevel), [selectedLevel]);
  const selectedStars = levelStars[selectedLevel] ?? 0;
  const pts = BIOME_PATHS[worldInfo.backdropKey];
  const pathD = useMemo(() => buildPercentPathD(pts), [pts]);
  const backdropUrl = BACKDROPS[worldInfo.backdropKey];

  useEffect(() => {
    setImgError(false);
  }, [backdropUrl]);

  // Smooth physical waypoint gliding animation for the player location marker
  useEffect(() => {
    if (!open) return;
    const localIdx = Math.max(0, Math.min(LEVELS_PER_WORLD_PAGE - 1, selectedLevel - start));
    const targetPt = pts[localIdx];
    if (!targetPt) return;

    const fromPt = markerPosRef.current;
    const dist = Math.hypot(targetPt.x - fromPt.x, targetPt.y - fromPt.y);

    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    // Snap immediately when switching pages or very close
    if (dist > 68 || dist < 0.2) {
      markerPosRef.current = targetPt;
      setMarkerPos(targetPt);
      return;
    }

    const durationMs = Math.min(480, Math.max(220, dist * 9));
    const startedAt = performance.now();

    const step = (now: number) => {
      const rawT = Math.min(1, (now - startedAt) / durationMs);
      // Smooth cubic ease-out
      const t = 1 - Math.pow(1 - rawT, 3);
      const nextPos = {
        x: fromPt.x + (targetPt.x - fromPt.x) * t,
        y: fromPt.y + (targetPt.y - fromPt.y) * t,
      };
      markerPosRef.current = nextPos;
      setMarkerPos(nextPos);
      if (rawT < 1) {
        animFrameRef.current = window.requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };

    animFrameRef.current = window.requestAnimationFrame(step);
    return () => {
      if (animFrameRef.current !== null) {
        window.cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [open, pageIndex, selectedLevel, start, pts]);

  // Smooth scroll to selected node
  useEffect(() => {
    if (!open || atlasOpen) return;
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const localIdx = Math.max(0, Math.min(LEVELS_PER_WORLD_PAGE - 1, selectedLevel - start));
    const yPct = pts[localIdx]?.y ?? 60;
    const desiredScroll = (yPct / 100) * scroller.scrollHeight - scroller.clientHeight * 0.48;
    scroller.scrollTo({ top: Math.max(0, desiredScroll), behavior: 'smooth' });
  }, [open, pageIndex, selectedLevel, start, pts, atlasOpen]);

  if (!open) return null;

  const pageLevels = Array.from({ length: LEVELS_PER_WORLD_PAGE }, (_, i) => start + i);
  const maxReachablePage = getPageIndexForLevel(effectiveMax + LEVELS_PER_WORLD_PAGE - 1);
  const initials = profile.name.slice(0, 2).toUpperCase() || 'HF';

  // Build progress line highlighting completed path up to the player's furthest node on this page
  const completedIdx = Math.min(
    pts.length - 1,
    Math.max(0, Math.min(maxUnlockedLevel, end) - start)
  );
  const completedPathD = buildPercentPathD(pts.slice(0, completedIdx + 1));

  const getRealmStarCount = (eraIdx: number): number => {
    const eraStart = eraIdx * 100 + 1;
    const eraEnd = (eraIdx + 1) * 100;
    let total = 0;
    for (let l = eraStart; l <= eraEnd; l++) {
      total += levelStars[l] ?? 0;
    }
    return total;
  };

  const handleSelectNode = (lvl: number, isAlreadySelected: boolean) => {
    setPulseNode(lvl);
    window.setTimeout(() => setPulseNode((prev) => (prev === lvl ? null : prev)), 360);
    if (isAlreadySelected) {
      onPlayLevel(lvl);
    } else {
      setSelectedLevel(lvl);
      setJumpInput(String(lvl));
    }
  };

  const handleOpenCheckpoint = (lvl: number) => {
    const isReached = isTester || maxUnlockedLevel > lvl;
    if (!isReached || claimedCheckpoints.includes(lvl)) return;
    const reward = getCheckpointReward(lvl);
    onClaimCheckpoint(reward);
    setRewardToast(reward);
    window.setTimeout(() => setRewardToast(null), 2600);
  };

  const handleJumpToEra = (eraIdx: number) => {
    const eraStart = eraIdx * 100 + 1;
    if (!isTester && maxUnlockedLevel < eraStart) return;
    setPageIndex(getPageIndexForLevel(eraStart));
    setSelectedLevel(eraStart);
    setJumpInput(String(eraStart));
    setAtlasOpen(false);
  };

  const handleRandomReplay = () => {
    const poolMax = Math.max(1, isTester ? Math.max(currentLevel, 100) : maxUnlockedLevel);
    const pick = Math.floor(Math.random() * poolMax) + 1;
    setPageIndex(getPageIndexForLevel(pick));
    setSelectedLevel(pick);
    onPlayLevel(pick);
  };

  const handleJumpToCurrent = () => {
    const target = Math.max(1, maxUnlockedLevel);
    setPageIndex(getPageIndexForLevel(target));
    setSelectedLevel(target);
    setJumpInput(String(target));
    setAtlasOpen(false);
  };

  const handlePlayerJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.floor(Number(jumpInput));
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const maxAllowed = isTester ? 9999 : Math.max(1, maxUnlockedLevel);
    const clamped = Math.min(maxAllowed, parsed);
    setPageIndex(getPageIndexForLevel(clamped));
    setSelectedLevel(clamped);
    setJumpInput(String(clamped));
    setAtlasOpen(false);
    onPlayLevel(clamped);
  };

  const currentUnlockedPage = getPageIndexForLevel(Math.max(1, maxUnlockedLevel));
  const isAwayFromCurrent = pageIndex !== currentUnlockedPage;

  const parallaxY = Math.round(Math.max(-28, Math.min(28, scrollOffset * 0.14)));

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden animate-scrim-fade"
      style={{
        background: `linear-gradient(180deg, ${worldInfo.bgTop} 0%, ${worldInfo.bgBottom} 100%)`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Hexa Flow world map"
    >
      {/* Full-Viewport Scrollable Parallax Illustrated Terrain */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => setScrollOffset((e.currentTarget as HTMLDivElement).scrollTop)}
        className="absolute inset-0 overflow-y-auto no-scrollbar flex justify-center"
      >
        <div
          className="relative w-full max-w-[490px] shrink-0 overflow-hidden"
          style={{
            minHeight: '100%',
            aspectRatio: '9 / 16',
            background: `linear-gradient(180deg, ${worldInfo.bgTop} 0%, ${worldInfo.bgBottom} 100%)`,
            boxShadow: '0 0 60px rgba(0, 0, 0, 0.35)',
          }}
        >
          {/* Painted 3D Terrain Layer with subtle scroll parallax depth */}
          {!imgError && (
            <img
              src={backdropUrl}
              alt={`${worldInfo.name} 3D world terrain`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-x-0 -top-7 w-full h-[calc(100%+56px)] object-cover select-none pointer-events-none transition-transform duration-150 ease-out"
              style={{ transform: `translate3d(0, ${parallaxY}px, 0)` }}
              draggable={false}
            />
          )}

          {/* Measured top/bottom contrast scrims */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-32 z-10"
            style={{
              background:
                'linear-gradient(180deg, rgba(6,18,46,0.58) 0%, rgba(6,18,46,0) 100%)',
            }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-48 z-10"
            style={{
              background:
                'linear-gradient(0deg, rgba(6,18,46,0.72) 0%, rgba(6,18,46,0) 100%)',
            }}
            aria-hidden="true"
          />

          {/* Subtle ambient biome motes */}
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden opacity-75" aria-hidden="true">
            {PARTICLE_SEEDS.map((p, idx) => (
              <span
                key={idx}
                className="animate-map-particle absolute rounded-full"
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: p.size,
                  height: p.size,
                  background: PARTICLE_COLORS[worldInfo.particleKind],
                  boxShadow: `0 0 8px ${PARTICLE_COLORS[worldInfo.particleKind]}`,
                  animationDelay: `${p.delay}s`,
                  animationDuration: `${p.dur}s`,
                }}
              />
            ))}
          </div>

          {/* Grounded Road Track + Golden Completed Progress Segment */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-10"
            aria-hidden="true"
          >
            <path
              d={pathD}
              fill="none"
              stroke="rgba(8, 16, 36, 0.5)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={pathD}
              fill="none"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="0.95"
              strokeLinecap="round"
              strokeDasharray="1.8 2.4"
            />
            {completedIdx > 0 && (
              <path
                d={completedPathD}
                fill="none"
                stroke="#ffd021"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>

          {/* Interactive 3D Level Nodes + Gliding Location Marker */}
          <div className="absolute inset-0 z-20">
            {/* Sleek Geometric Location Marker that glides along the road (no mascots!) */}
            <div
              className="pointer-events-none absolute z-35 flex flex-col items-center"
              style={{
                left: `${markerPos.x}%`,
                top: `${markerPos.y}%`,
                transform: 'translate(-50%, calc(-100% - 26px))',
              }}
              aria-hidden="true"
            >
              <div
                className="relative w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-extrabold text-white shadow-lg"
                style={{
                  background: profile.avatarColor,
                  border: '2.5px solid #ffffff',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                }}
              >
                {initials}
              </div>
              <span
                className="w-0 h-0 -mt-0.5"
                style={{
                  borderLeft: '5px solid transparent',
                  borderRight: '5px solid transparent',
                  borderTop: '6px solid #ffffff',
                }}
              />
            </div>

            {pageLevels.map((lvl, idx) => {
              const pt = pts[idx];
              if (!pt) return null;
              const unlocked = isTester || lvl <= maxUnlockedLevel;
              const isSelected = lvl === selectedLevel;
              const stars = levelStars[lvl] ?? 0;
              const isCompleted = unlocked && (stars > 0 || lvl < maxUnlockedLevel);
              const isHard = lvl >= 5 && lvl % 5 === 0;
              const isWorldGate = lvl % 100 === 0;
              const hasChest = isCheckpointLevel(lvl);
              const chestReached = isTester || maxUnlockedLevel > lvl;
              const chestClaimed = claimedCheckpoints.includes(lvl);
              const chestReward = hasChest ? getCheckpointReward(lvl) : null;
              const chestSide = pt.x > 54 ? -1 : 1;

              // World-themed node palette for unlocked nodes
              const accent = worldInfo.accent;
              const accentDark = worldInfo.accentDark;

              const topGrad = !unlocked
                ? 'linear-gradient(180deg, #64748b 0%, #334155 100%)'
                : isSelected
                  ? `linear-gradient(180deg, ${accent} 0%, ${accentDark} 100%)`
                  : isHard
                    ? 'linear-gradient(180deg, #f97316 0%, #b91c1c 100%)'
                    : isCompleted
                      ? 'linear-gradient(180deg, #43eb69 0%, #15803d 100%)'
                      : `linear-gradient(180deg, ${accent} 0%, ${accentDark} 100%)`;

              const edgeColor = !unlocked
                ? '#1e293b'
                : isSelected
                  ? '#0f172a'
                  : isHard
                    ? '#7f1d1d'
                    : isCompleted
                      ? '#14532d'
                      : accentDark;

              return (
                <div
                  key={lvl}
                  className="absolute"
                  style={{
                    left: `${pt.x}%`,
                    top: `${pt.y}%`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: isSelected ? 30 : 20,
                  }}
                >
                  {(isSelected || pulseNode === lvl) && (
                    <span
                      className="pointer-events-none animate-map-ring absolute inset-0 -m-2.5 rounded-full"
                      style={{ border: `2.5px solid ${worldInfo.accent}` }}
                      aria-hidden="true"
                    />
                  )}

                  {isWorldGate ? (
                    <div
                      className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-8 whitespace-nowrap px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[9.5px] font-extrabold text-amber-950 shadow-md"
                      style={{
                        background: 'linear-gradient(180deg, #fff099 0%, #ffbe2b 100%)',
                        border: '2px solid #ffffff',
                      }}
                    >
                      <Crown size={10} fill="currentColor" />
                      <span>BOSS · {getEraInfo(Math.floor(lvl / 100)).elementBadge}</span>
                    </div>
                  ) : lvl >= 50 && lvl % 50 === 0 ? (
                    <div
                      className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-7 whitespace-nowrap px-2 py-0.5 rounded-full flex items-center gap-1 text-[9px] font-extrabold text-white shadow-md"
                      style={{
                        background: 'linear-gradient(180deg, #ff7849 0%, #c81e1e 100%)',
                        border: '1.5px solid #fde047',
                      }}
                    >
                      <Flame size={9} fill="currentColor" />
                      <span>MINI BOSS</span>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handleSelectNode(lvl, isSelected)}
                    aria-label={
                      unlocked
                        ? `Level ${lvl}${isHard ? ', hard' : ''}${stars > 0 ? `, ${stars} stars` : ''}`
                        : `Level ${lvl}, locked`
                    }
                    className={`relative flex items-center justify-center rounded-full font-extrabold text-white transition-transform duration-150 focus-visible:outline-2 ${
                      unlocked
                        ? 'hover:scale-108 active:scale-95 active:translate-y-1 cursor-pointer'
                        : 'cursor-not-allowed opacity-90'
                    }`}
                    style={{
                      width: isSelected ? 54 : isHard ? 48 : 44,
                      height: isSelected ? 48 : isHard ? 43 : 40,
                      background: topGrad,
                      border: `2.5px solid ${isSelected ? '#ffd021' : unlocked ? '#ffffff' : '#94a3b8'}`,
                      boxShadow: `0 5px 0 ${edgeColor}, 0 10px 18px rgba(5, 16, 40, 0.48), inset 0 2px 2px rgba(255,255,255,0.55)`,
                    }}
                  >
                    <span
                      className="pointer-events-none absolute top-[3px] left-[18%] right-[18%] h-[30%] rounded-full opacity-55"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0) 100%)',
                      }}
                      aria-hidden="true"
                    />
                    {!unlocked ? (
                      <Lock size={15} strokeWidth={2.5} className="relative text-slate-200" />
                    ) : (
                      <span
                        className="relative tabular-nums leading-none"
                        style={{
                          fontSize: lvl >= 1000 ? 11 : lvl >= 100 ? 13 : 15,
                          textShadow: '0 1.5px 1px rgba(0,0,0,0.4)',
                        }}
                      >
                        {lvl}
                      </span>
                    )}
                    {isHard && unlocked && (
                      <span
                        className="pointer-events-none absolute -top-1.5 -right-1.5 w-4.5 h-4.5 rounded-full flex items-center justify-center text-white"
                        style={{
                          background: 'linear-gradient(180deg, #ffda38 0%, #f55b0a 100%)',
                          border: '1.5px solid #ffffff',
                        }}
                        aria-hidden="true"
                      >
                        <Flame size={9} fill="currentColor" />
                      </span>
                    )}
                  </button>

                  {isCompleted && (
                    <div
                      className="pointer-events-none flex items-center justify-center gap-0.5 mt-1.5"
                      aria-hidden="true"
                    >
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          size={n === 2 ? 13 : 10.5}
                          className={n === 2 ? '-mt-0.5' : ''}
                          fill={n <= (stars || 3) ? '#ffd021' : '#334155'}
                          color={n <= (stars || 3) ? '#a16207' : '#0f172a'}
                          strokeWidth={2}
                        />
                      ))}
                    </div>
                  )}

                  {hasChest && chestReward && (
                    <button
                      type="button"
                      onClick={() => handleOpenCheckpoint(lvl)}
                      disabled={!chestReached || chestClaimed}
                      aria-label={
                        chestClaimed
                          ? `Checkpoint ${lvl} claimed`
                          : chestReached
                            ? `Claim checkpoint ${lvl}: ${chestReward.coins} coins`
                            : `Checkpoint ${lvl} locked`
                      }
                      className={`absolute top-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 transition-transform active:scale-90 ${
                        chestReached && !chestClaimed ? 'animate-map-chest cursor-pointer' : 'cursor-default'
                      }`}
                      style={{
                        [chestSide > 0 ? 'left' : 'right']: 'calc(100% + 8px)',
                      }}
                    >
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg"
                        style={{
                          background: chestClaimed
                            ? 'linear-gradient(180deg, #43eb69 0%, #15803d 100%)'
                            : chestReached
                              ? 'linear-gradient(180deg, #ffe066 0%, #d97706 100%)'
                              : 'linear-gradient(180deg, #7c583c 0%, #4b321e 100%)',
                          border: `2px solid ${chestReached && !chestClaimed ? '#fff7c4' : '#ffffff'}`,
                        }}
                      >
                        {chestClaimed ? (
                          <Check size={18} color="#ffffff" strokeWidth={3.5} />
                        ) : chestReward.isWorldGate ? (
                          <Crown size={18} color="#ffffff" fill="#fff8d6" />
                        ) : (
                          <Gift size={18} color="#ffffff" strokeWidth={2.5} />
                        )}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold text-white tabular-nums"
                        style={{ background: 'rgba(10, 22, 48, 0.85)' }}
                      >
                        {chestClaimed ? 'Done' : `+${chestReward.coins}`}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Claimed Checkpoint Reward Toast */}
      {rewardToast && (
        <div
          className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl flex items-center gap-2 text-amber-950 font-extrabold text-sm animate-celebrate-pop shadow-xl"
          style={{
            background: 'linear-gradient(180deg, #fff199 0%, #ffbe2b 100%)',
            border: '2px solid #ffffff',
          }}
          role="status"
        >
          <span>
            +{rewardToast.coins} Coins · +{rewardToast.boosterCount}{' '}
            {rewardToast.booster[0].toUpperCase() + rewardToast.booster.slice(1)}
          </span>
        </div>
      )}

      {/* Clean Top Bar + Constant-Placement Navigation Controls */}
      <header className="pointer-events-none relative z-30 safe-top px-3 pt-1 max-w-[490px] w-full mx-auto flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to home"
            className="pointer-events-auto arcade-square w-[42px] h-[42px] rounded-[14px] flex items-center justify-center text-white shrink-0"
            style={
              {
                background: 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)',
                border: '2px solid rgba(255,255,255,0.9)',
                '--key-edge': '#0b56ad',
              } as React.CSSProperties
            }
          >
            <ChevronLeft size={24} strokeWidth={3} />
          </button>

          <button
            type="button"
            onClick={() => setAtlasOpen(true)}
            aria-label={`Open world atlas. Current realm ${worldInfo.name}`}
            className="pointer-events-auto flex flex-col items-center justify-center min-w-0 flex-1 h-[46px] px-3 rounded-[16px] text-white transition-transform active:scale-96"
            style={{
              background: 'rgba(10, 24, 54, 0.88)',
              border: `2px solid ${worldInfo.accent}`,
              boxShadow: '0 6px 16px rgba(0, 0, 0, 0.32)',
            }}
          >
            <span className="flex items-center gap-1.5 text-[13.5px] font-extrabold leading-tight truncate max-w-full">
              <Layers size={13} style={{ color: worldInfo.accent }} className="shrink-0" />
              <span className="truncate">{worldInfo.name}</span>
              {isTester && (
                <Crown size={12} className="text-amber-300 shrink-0" fill="currentColor" />
              )}
            </span>
            <span className="text-[10px] font-bold text-sky-100/85 tabular-nums leading-tight truncate max-w-full">
              {worldInfo.difficultyLabel} · {start}–{end}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenShop}
            aria-label={`Coins ${coins}. Open Shop`}
            className="pointer-events-auto arcade-pill flex items-center gap-1 h-[42px] pl-1.5 pr-1.5 rounded-full shrink-0"
            style={{
              background: 'linear-gradient(180deg, #ffffff 0%, #fff7e0 100%)',
              border: '2px solid #ffffff',
              color: '#102454',
            }}
          >
            <GoldCoinIcon size={22} className="shrink-0" />
            <span className="font-extrabold text-[13px] tabular-nums px-0.5">
              {coins.toLocaleString()}
            </span>
            <span
              className="w-5.5 h-5.5 rounded-full flex items-center justify-center text-white shrink-0"
              style={{
                background: 'linear-gradient(180deg, #4df070 0%, #18b83d 100%)',
                border: '1.5px solid #d9ffe0',
              }}
              aria-hidden="true"
            >
              <Plus size={12} strokeWidth={3.5} />
            </span>
          </button>
        </div>

        {/* Constant-Placement Prev / All Realms / Next Bar (fixed columns & height, never shifts) */}
        <div className="grid grid-cols-[80px_1fr_80px] items-center gap-2 h-[34px]">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={() => {
              const prev = Math.max(0, pageIndex - 1);
              setPageIndex(prev);
              setSelectedLevel(getPageBounds(prev).start);
            }}
            className="pointer-events-auto h-[34px] w-full rounded-full font-extrabold text-xs text-white flex items-center justify-center gap-0.5 disabled:opacity-35 transition-transform active:scale-95"
            style={{
              background: 'rgba(10, 24, 54, 0.9)',
              border: '1.5px solid rgba(255,255,255,0.45)',
            }}
            aria-label="Previous 10 levels"
          >
            <ChevronLeft size={15} strokeWidth={3} />
            <span>Prev</span>
          </button>

          <div className="flex items-center justify-center gap-1.5 min-w-0 h-[34px]">
            <button
              type="button"
              onClick={() => setAtlasOpen(true)}
              className="pointer-events-auto h-[34px] px-3 rounded-full font-extrabold text-xs text-white whitespace-nowrap transition-transform active:scale-95"
              style={{
                background: 'rgba(10, 24, 54, 0.9)',
                border: `1.5px solid ${worldInfo.accent}`,
              }}
            >
              All Realms
            </button>

            {isAwayFromCurrent && (
              <button
                type="button"
                onClick={handleJumpToCurrent}
                aria-label={`Jump back to your current level ${maxUnlockedLevel}`}
                className="pointer-events-auto h-[34px] px-2.5 rounded-full font-extrabold text-[11px] text-amber-950 flex items-center gap-1 whitespace-nowrap tabular-nums transition-transform active:scale-95 shadow-md"
                style={{
                  background: 'linear-gradient(180deg, #fff099 0%, #ffbe2b 100%)',
                  border: '1.5px solid #ffffff',
                }}
              >
                <LocateFixed size={13} strokeWidth={2.6} />
                <span>L{maxUnlockedLevel}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!isTester && pageIndex >= maxReachablePage}
            onClick={() => {
              const next = pageIndex + 1;
              setPageIndex(next);
              setSelectedLevel(getPageBounds(next).start);
            }}
            className="pointer-events-auto h-[34px] w-full rounded-full font-extrabold text-xs text-white flex items-center justify-center gap-0.5 disabled:opacity-35 transition-transform active:scale-95"
            style={{
              background: 'rgba(10, 24, 54, 0.9)',
              border: '1.5px solid rgba(255,255,255,0.45)',
            }}
            aria-label="Next 10 levels"
          >
            <span>Next</span>
            <ChevronRight size={15} strokeWidth={3} />
          </button>
        </div>
      </header>

      <div className="flex-1 pointer-events-none" />

      {/* Bottom Selected-Level Card with Constant Height & Real Difficulty Stats */}
      <footer className="pointer-events-none relative z-30 safe-bottom px-3 pb-1.5 max-w-[490px] w-full mx-auto shrink-0 flex flex-col gap-2">

        <div
          className="pointer-events-auto rounded-[22px] p-3 flex flex-col justify-between gap-2.5 min-h-[150px]"
          style={{
            background: 'linear-gradient(180deg, #ffffff 0%, #f1f6ff 100%)',
            border: '2px solid #ffffff',
            boxShadow: '0 12px 30px rgba(4, 16, 46, 0.42)',
            color: '#102454',
          }}
        >
          {/* Top row: Level + Difficulty + Real Tile Palette */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-baseline gap-2 flex-nowrap overflow-hidden">
                <h2 className="text-[19px] font-extrabold leading-none tracking-tight tabular-nums shrink-0">
                  Level {selectedLevel}
                </h2>
                <span className="text-[11px] font-bold text-slate-600 truncate">
                  {selectedPreview.world.difficultyLabel} · {selectedPreview.shapeLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pt-0.5" aria-label={`${selectedStars} of 3 stars`}>
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    size={13.5}
                    fill={n <= selectedStars ? '#ffbe2b' : '#cbd5e1'}
                    color={n <= selectedStars ? '#d97706' : '#94a3b8'}
                    strokeWidth={2}
                  />
                ))}
                <span className="text-[10.5px] font-bold text-slate-500 ml-1 tabular-nums">
                  {selectedPreview.goalText}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0 pt-0.5">
              <WorldSwatchRow tiles={selectedPreview.world.tileTheme.tiles} size={13} />
              <span className="text-[9.5px] font-bold text-slate-500">
                World {selectedPreview.world.worldNumber} tiles
              </span>
            </div>
          </div>

          {/* Transparent Real Mechanics Row (shows exact world obstacles & belt speed) */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-[10.5px] font-bold text-slate-700 tabular-nums overflow-hidden">
            <span className="flex items-center gap-1 shrink-0">
              <Zap size={12} className="text-amber-600 shrink-0" />
              {selectedPreview.beltSpeedSec}s
              {selectedPreview.beltSurge ? ' (1.45×)' : ''}
            </span>
            <span className="flex items-center gap-1 truncate">
              <Lock size={11.5} className="text-sky-600 shrink-0" />
              {selectedPreview.activeObstacles.length > 0
                ? selectedPreview.activeObstacles.slice(0, 2).join(' · ')
                : selectedPreview.iceCount > 0
                  ? `${selectedPreview.iceCount} locks`
                  : 'Clear'}
            </span>
            <span className="flex items-center gap-1 shrink-0">
              <Snowflake size={11.5} className="text-cyan-600 shrink-0" />
              {selectedPreview.frostPulseMoves > 0
                ? `Pulse / ${selectedPreview.frostPulseMoves}m`
                : 'Calm'}
            </span>
          </div>

          {/* Primary Play + Random Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlayLevel(selectedLevel)}
              className="btn-tactile btn-shine flex-1 h-[46px] rounded-[16px] font-extrabold text-[15px] text-white flex items-center justify-center gap-2"
              style={
                {
                  background: 'linear-gradient(180deg, #43eb69 0%, #16ad38 100%)',
                  border: '2px solid #d9ffe0',
                  '--btn-edge': '#0b6b20',
                  textShadow: '0 1.5px 0 rgba(8,86,26,0.4)',
                } as React.CSSProperties
              }
            >
              <Play size={16} fill="currentColor" />
              <span>Play Level {selectedLevel}</span>
            </button>

            <button
              type="button"
              onClick={handleRandomReplay}
              className="btn-tactile h-[46px] px-4 rounded-[16px] font-extrabold text-[13px] text-white flex items-center justify-center gap-1.5 shrink-0"
              style={
                {
                  background: 'linear-gradient(180deg, #2ca6ff 0%, #0d69bd 100%)',
                  border: '2px solid #cde8ff',
                  '--btn-edge': '#07427d',
                } as React.CSSProperties
              }
              aria-label="Play random unlocked level"
            >
              <Dices size={15} />
              <span>Random</span>
            </button>
          </div>
        </div>
      </footer>

      {/* World Atlas Drawer (compare all 10 Realms' tiles, blockers, and Ascension 1001+) */}
      {atlasOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end animate-scrim-fade"
          style={{ background: 'rgba(6, 14, 34, 0.72)' }}
          role="dialog"
          aria-modal="true"
          aria-label="World atlas"
        >
          <div
            className="w-full max-w-[500px] mx-auto max-h-[88vh] rounded-t-[28px] flex flex-col overflow-hidden animate-sheet-up"
            style={{
              background: 'linear-gradient(180deg, #162e63 0%, #0b1838 100%)',
              borderTop: '2.5px solid rgba(255,255,255,0.35)',
              color: '#ffffff',
            }}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/15 shrink-0">
              <div>
                <h3 className="text-lg font-extrabold leading-tight">
                  World Atlas · {Math.min(10, Math.floor(Math.max(0, maxUnlockedLevel - 1) / 100))}/10 Conquered
                </h3>
                <p className="text-xs font-bold text-sky-200/85">
                  Each realm changes tile colors, 3D obstacles & unlocks a Conqueror badge
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAtlasOpen(false)}
                aria-label="Close world atlas"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/25"
              >
                <X size={20} />
              </button>
            </div>

            <div className="overflow-y-auto p-4 flex flex-col gap-3 safe-bottom no-scrollbar">
              {/* Universal Quick Jump Bar (for all players so nobody scrolls forever!) */}
              <div
                className="rounded-2xl p-3 flex flex-col gap-2"
                style={{
                  background: isTester
                    ? 'linear-gradient(180deg, rgba(161,98,7,0.45) 0%, rgba(113,63,18,0.6) 100%)'
                    : 'rgba(255,255,255,0.1)',
                  border: isTester ? '2px solid #ffd021' : '1.5px solid rgba(255,255,255,0.2)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                    {isTester ? (
                      <>
                        <ShieldCheck size={15} className="text-amber-300" />
                        <span>Tester / Admin · All Realms & Skins Unlocked</span>
                      </>
                    ) : (
                      <>
                        <LocateFixed size={14} className="text-sky-300" />
                        <span className="text-white">Quick Level Jump (1–{maxUnlockedLevel})</span>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleJumpToCurrent}
                    className="h-7 px-2.5 rounded-full text-[11px] font-extrabold text-amber-950 flex items-center gap-1 tabular-nums"
                    style={{ background: 'linear-gradient(180deg, #fff099 0%, #ffbe2b 100%)' }}
                  >
                    <LocateFixed size={12} strokeWidth={2.6} />
                    <span>Current: L{maxUnlockedLevel}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <form onSubmit={handlePlayerJump} className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                    <Wrench size={14} className="text-amber-200 shrink-0" />
                    <input
                      type="number"
                      min={1}
                      max={isTester ? 9999 : Math.max(1, maxUnlockedLevel)}
                      value={jumpInput}
                      onChange={(e) => setJumpInput(e.target.value)}
                      aria-label="Jump to level"
                      className="w-24 h-8 px-2.5 rounded-lg text-xs font-extrabold tabular-nums bg-white text-slate-900 outline-none"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-lg text-xs font-extrabold text-white"
                      style={{ background: 'linear-gradient(180deg, #4df070 0%, #16ad38 100%)' }}
                    >
                      Go
                    </button>
                  </form>
                  {isTester && (
                    <>
                      <button
                        type="button"
                        onClick={onTesterAddCoins}
                        className="h-8 px-3 rounded-lg text-xs font-extrabold text-amber-950"
                        style={{ background: 'linear-gradient(180deg, #ffe066 0%, #ffaa00 100%)' }}
                      >
                        +500 Coins
                      </button>
                      <button
                        type="button"
                        onClick={onTesterAddBoosters}
                        className="h-8 px-3 rounded-lg text-xs font-extrabold text-white"
                        style={{ background: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)' }}
                      >
                        +5 Boosters
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {WORLD_ERA_TEMPLATES.map((_, eraIdx) => {
                  const info = getEraInfo(eraIdx);
                  const unlocked = isTester || maxUnlockedLevel >= info.startLevel;
                  const active = worldInfo.eraIndex === eraIdx;
                  const realmStars = getRealmStarCount(eraIdx);
                  return (
                    <button
                      key={info.name}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleJumpToEra(eraIdx)}
                      className="relative rounded-2xl overflow-hidden text-left flex items-center gap-3 p-2.5 transition-transform active:scale-98 disabled:opacity-55"
                      style={{
                        background: active
                          ? 'rgba(255,255,255,0.18)'
                          : 'rgba(255,255,255,0.08)',
                        border: active
                          ? `2px solid ${info.accent}`
                          : '1.5px solid rgba(255,255,255,0.14)',
                      }}
                    >
                      <div className="relative w-16 h-20 rounded-xl overflow-hidden shrink-0 border border-white/25">
                        <img
                          src={BACKDROPS[info.backdropKey]}
                          alt={info.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {!unlocked && (
                          <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                            <Lock size={18} color="#ffffff" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold truncate">
                            W{info.worldNumber} · {info.name}
                          </span>
                          <span className="text-[11px] font-bold text-amber-300 tabular-nums shrink-0">
                            {info.rangeLabel}
                          </span>
                        </div>
                        <span className="text-[11px] font-extrabold" style={{ color: info.accent }}>
                          {info.difficultyLabel} · {info.blockerSummary}
                        </span>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <WorldSwatchRow tiles={info.tileTheme.tiles} size={12} />
                          <span className="text-[10.5px] font-bold text-amber-200 tabular-nums shrink-0 flex items-center gap-1">
                            {maxUnlockedLevel > info.endLevel && (
                              <Crown size={11} className="text-amber-300" fill="currentColor" />
                            )}
                            {maxUnlockedLevel > info.endLevel ? info.conquerorTitle : `${realmStars}/300 stars`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={!isTester && maxUnlockedLevel < 1001}
                  onClick={() => handleJumpToEra(10)}
                  className="rounded-2xl p-3.5 text-left flex items-center gap-3 transition-transform active:scale-98 disabled:opacity-65"
                  style={{
                    background: 'linear-gradient(135deg, rgba(161,98,7,0.45) 0%, rgba(88,28,135,0.55) 100%)',
                    border: '2px solid rgba(250,204,21,0.65)',
                  }}
                >
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ background: 'linear-gradient(180deg, #ffe066 0%, #d97706 100%)' }}
                  >
                    <InfinityIcon size={28} color="#422006" strokeWidth={2.8} />
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <span className="text-sm font-extrabold text-amber-200">
                      Ascension Leagues · 1,001+
                    </span>
                    <span className="text-[11px] text-amber-50/90 leading-snug">
                      Every 100 levels past 1,000 unlocks faster belts, 5-HP locks, Pulse / 7 moves,
                      and +15 bonus coins per win forever.
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
