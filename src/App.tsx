import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Coins,
  Crown,
  Flame,
  Hammer,
  Hash,
  Home,
  Layers,
  Map as MapIcon,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  Share2,
  ShoppingBag,
  Shuffle,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { CoinRushModal } from './components/CoinRushModal';
import { DailyModal } from './components/DailyModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EventsModal } from './components/EventsModal';
import {
  GearButtonIcon,
  GoldCoinIcon,
  HardLevelCrestIcon,
  MalletHammerIcon,
  PauseBarsIcon,
  RainbowHexIcon,
  ShuffleArrowsIcon,
  TrophyCupIcon,
  UndoArcIcon,
} from './components/GameIcons';
import { getSheetPalette } from './components/GameVisuals';
import { HexaDuelModal } from './components/HexaDuelModal';
import { HomeOverlay } from './components/HomeOverlay';
import { HubModal } from './components/HubModal';
import { LevelMapModal } from './components/LevelMapModal';
import { ShopModal, type ShopModalTab } from './components/ShopModal';
import { ThemePicker } from './components/ThemePicker';
import { buildChallengeUrl } from './game/challengeLink';
import { submitGlobalScore, syncCloudSave } from './game/cloudSync';
import { parseRoomCodeFromUrl } from './game/coinRushClient';
import { parseDuelCodeFromUrl } from './game/hexaDuelClient';
import { getTodayKey } from './game/daily';
import {
  initAds,
  isDailyAdBonusClaimedToday,
  isNativeAdAvailable,
  markDailyAdBonusClaimedToday,
  maybeShowInterstitialAfterLevel,
  maybeShowInterstitialAfterMultiplayer,
  showRewardedAd,
  showRewardedInterstitial,
} from './lib/adService';
import { evaluateActiveEvent, sanitizeEventProgress } from './game/events';
import {
  getStoreReviewUrl,
  isReviewPromptEligible,
  loadReminderEnabled,
  markReviewPromptAction,
  recordLevelFunnelEvent,
  saveReminderEnabled,
} from './game/growthHooks';
import { HexaSceneEngine } from './game/HexaSceneEngine';
import { registerPlatformBridge } from './game/platformHooks';
import { evaluateDailyQuests, sanitizeDailyQuests } from './game/quests';
import {
  CROWN_CHEST_TARGET_WINS,
  getStreakTier,
  loadCrownChestState,
  loadPlayerProfile,
  loadStreakFreezeCount,
  MAX_STREAK_FREEZES,
  recordCrownChestWin,
  rollCrownChestReward,
  saveCrownChestState,
  savePlayerProfile,
  saveStreakFreezeCount,
  STREAK_FREEZE_COST,
  type CrownChestReward,
  type PlayerProfile,
} from './game/retention';
import { CrownChestModal, CrownChestSvg } from './components/CrownChestModal';
import { ProfileModal } from './components/ProfileModal';
import { shareScoreCard } from './game/shareCard';
import { THEMES } from './game/themes';
import {
  BOOSTER_COSTS,
  type FloatingPopup,
  type HudSnapshot,
  type ThemeId,
} from './game/types';
import { isTesterAdmin } from './lib/adminAccess';
import {
  computeLevelStars,
  loadClaimedCheckpoints,
  loadLevelStars,
  loadMaxUnlockedLevel,
  markCheckpointClaimed,
  recordLevelStars,
  saveMaxUnlockedLevel,
  type CheckpointReward,
} from './game/worldMap';
import { useFirebaseAuth } from './hooks/useFirebaseAuth';
import { useOnlineStatus } from './hooks/usePWAInstall';

const INITIAL_HUD: HudSnapshot = {
  level: 1,
  screen: 'home',
  mode: 'classic',
  winStreak: 0,
  challengeSeed: null,
  challengeTargetScore: null,
  dailyDateKey: getTodayKey(),
  dailyCompletedToday: false,
  dailyStreak: 0,
  dailyClaimAvailable: false,
  dailyCompletedCount: 0,
  achievements: [],
  hasPendingReward: false,
  activeEvent: evaluateActiveEvent(sanitizeEventProgress(undefined), ['classic']),
  dailyQuests: evaluateDailyQuests(sanitizeDailyQuests(undefined)),
  hasEventPendingReward: false,
  boardShape: 'classic',
  clearedTiles: 0,
  targetQuota: 20,
  colorTargets: [],
  score: 0,
  highScore: 0,
  coins: 80,
  bestCombo: 1,
  levelBestCombo: 1,
  lastRewardCoins: 0,
  lastClearDurationSec: 0,
  lastSpeedBonusCoins: 0,
  lastLuckyBonusCoins: 0,
  phase: 'playing',
  activeTheme: 'nordic',
  unlockedThemes: ['nordic'],
  activeSkin: 'classic',
  unlockedSkins: ['classic'],
  activeBeltFinish: 'classic',
  unlockedBeltFinishes: ['classic'],
  boosterInventory: { hammer: 0, shuffle: 0, undo: 0 },
  dailySpinAvailable: true,
  hasShopBadge: true,
  soundEnabled: true,
  hapticsEnabled: true,
  hapticStrength: 'strong',
  emblemsEnabled: true,
  leaderboard: [],
  hammerMode: false,
  canUndo: false,
  beltPaused: false,
  pauseAvailable: true,
  conveyorProgress: 0,
  isBusy: false,
  activeCombo: 0,
  feverActive: false,
  feverCharge: 0,
  feverTimeLeftSec: 0,
  superHexaActive: false,
  canSecondChance: false,
  onboardingHint: null,
  totalIceLeft: 0,
  webglError: false,
};

function HexaFlowApp() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HexaSceneEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [themesOpen, setThemesOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopModalTab>('themes');
  const [multiOpen, setMultiOpen] = useState(false);
  const [multiMode, setMultiMode] = useState<'rush' | 'duel'>('rush');
  const [initialRoomCode, setInitialRoomCode] = useState<string | null>(null);
  const [initialDuelCode, setInitialDuelCode] = useState<string | null>(null);
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<'board' | 'skins' | 'settings'>('board');
  const [webglError, setWebglError] = useState(false);
  const [sharedPulse, setSharedPulse] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dismissedHardLevel, setDismissedHardLevel] = useState<number>(0);
  const [crownChestWins, setCrownChestWins] = useState<number>(() => loadCrownChestState().wins);
  const [chestOpen, setChestOpen] = useState(false);
  const [chestReward, setChestReward] = useState<CrownChestReward | null>(null);
  const [streakFreezes, setStreakFreezes] = useState<number>(() => loadStreakFreezeCount());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [profileOpen, setProfileOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [maxUnlockedLevel, setMaxUnlockedLevel] = useState<number>(() =>
    loadMaxUnlockedLevel(1)
  );
  const [levelStars, setLevelStars] = useState<Record<number, number>>(() => loadLevelStars());
  const [claimedCheckpoints, setClaimedCheckpoints] = useState<number[]>(() =>
    loadClaimedCheckpoints()
  );
  const [adBusy, setAdBusy] = useState(false);
  const [showBreakReminder, setShowBreakReminder] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(() => loadReminderEnabled());
  const [showReviewCard, setShowReviewCard] = useState(false);
  const [doubledWinKey, setDoubledWinKey] = useState('');
  const [rewardedSaveUsedKey, setRewardedSaveUsedKey] = useState('');
  const [dailyAdBonusDone, setDailyAdBonusDone] = useState<boolean>(() =>
    isDailyAdBonusClaimedToday()
  );
  const nativeAdsAvailable = isNativeAdAvailable();
  const lastWinKeyRef = useRef<string>('');
  const lastFailKeyRef = useRef<string>('');
  const lastStartLevelRef = useRef<number>(0);
  const testerUnlockedRef = useRef<boolean>(false);
  const isOnline = useOnlineStatus();
  const { authReady, user } = useFirebaseAuth();
  const isTester = isTesterAdmin(user);
  const activeThemeRef = useRef<ThemeId>(hud.activeTheme);
  activeThemeRef.current = hud.activeTheme;

  // Initialize native AdMob top adaptive banner & preload interstitial/rewarded units
  useEffect(() => {
    void initAds();
  }, []);

  // Gentle, non-blocking well-being toast after 60 minutes of continuous play
  useEffect(() => {
    const id = window.setInterval(() => {
      setShowBreakReminder(true);
    }, 60 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new HexaSceneEngine(el, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onPopup: (popup) => {
        setPopups((prev) => [...prev.slice(-8), popup]);
        window.setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popup.id));
        }, popup.isComboBanner ? 1150 : 950);
      },
      onContextError: () => {
        setWebglError(true);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const themeCfg = THEMES[hud.activeTheme];
  const colorTargetClearedSum = hud.colorTargets.reduce((acc, ct) => acc + ct.cleared, 0);
  const progressNumerator =
    hud.colorTargets.length > 0 ? colorTargetClearedSum : hud.clearedTiles;
  const progressPct = Math.min(100, (progressNumerator / Math.max(1, hud.targetQuota)) * 100);

  // Sync browser chrome theme-color with active 3D palette
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', themeCfg.background);
  }, [themeCfg.background]);

  // Keep highest reached level unlocked even when replaying earlier levels
  useEffect(() => {
    if (hud.level > maxUnlockedLevel) {
      setMaxUnlockedLevel(saveMaxUnlockedLevel(hud.level));
    }
  }, [hud.level, maxUnlockedLevel]);

  // Verified Tester / Admin super-user auto-unlock (only for verified sudruk02@gmail.com)
  useEffect(() => {
    if (!authReady) return;
    if (isTester && !testerUnlockedRef.current && engineRef.current) {
      testerUnlockedRef.current = true;
      engineRef.current.unlockAllForTester();
    } else if (!isTester) {
      testerUnlockedRef.current = false;
    }
  }, [authReady, isTester]);

  // Increment 5-Win Crown Chest, unlock next level, record stars, local funnel & review prompt
  useEffect(() => {
    if (hud.mode !== 'classic') return;
    if (hud.screen === 'playing' && hud.phase === 'playing' && lastStartLevelRef.current !== hud.level) {
      lastStartLevelRef.current = hud.level;
      setShowReviewCard(false);
      recordLevelFunnelEvent('start', hud.level);
    }
    if (hud.phase === 'won') {
      const winKey = `${hud.level}:${hud.score}`;
      if (lastWinKeyRef.current !== winKey) {
        lastWinKeyRef.current = winKey;
        const next = recordCrownChestWin();
        setCrownChestWins(next.wins);
        const stars = computeLevelStars(hud.levelBestCombo, hud.score, hud.targetQuota);
        setLevelStars(recordLevelStars(hud.level, stars));
        const nextUnlocked = saveMaxUnlockedLevel(hud.level + 1);
        setMaxUnlockedLevel(nextUnlocked);
        recordLevelFunnelEvent('win', hud.level);
        if (isReviewPromptEligible(hud.level, hud.winStreak, hud.level % 50 === 0)) {
          setShowReviewCard(true);
        }
      }
    } else if (hud.phase === 'lost') {
      const failKey = `${hud.level}:${hud.score}`;
      if (lastFailKeyRef.current !== failKey) {
        lastFailKeyRef.current = failKey;
        setShowReviewCard(false);
        recordLevelFunnelEvent('fail', hud.level);
      }
    }
  }, [hud.screen, hud.phase, hud.mode, hud.level, hud.score, hud.levelBestCombo, hud.targetQuota, hud.winStreak]);

  const handleToggleReminder = () => {
    setReminderEnabled((prev) => {
      const next = !prev;
      saveReminderEnabled(next);
      return next;
    });
  };

  const handleDataDeleted = () => {
    window.location.reload();
  };

  const handleOpenChest = () => {
    if (crownChestWins < CROWN_CHEST_TARGET_WINS) return;
    setChestReward(rollCrownChestReward());
    setChestOpen(true);
  };

  const handleClaimChest = () => {
    if (!chestReward) return;
    engineRef.current?.claimCrownChestReward(
      chestReward.coins,
      chestReward.booster,
      chestReward.boosterCount
    );
    const prev = loadCrownChestState();
    saveCrownChestState({ wins: 0, chestsOpened: prev.chestsOpened + 1 });
    setCrownChestWins(0);
    setChestOpen(false);
    setChestReward(null);
  };

  const handleBuyStreakFreeze = () => {
    if (streakFreezes >= MAX_STREAK_FREEZES) return;
    if (engineRef.current?.spendCoins(STREAK_FREEZE_COST)) {
      const next = streakFreezes + 1;
      saveStreakFreezeCount(next);
      setStreakFreezes(next);
    }
  };

  const handleRewardedDoubleCoins = async () => {
    const key = `${hud.mode}:${hud.level}:${hud.score}`;
    if (adBusy || doubledWinKey === key || hud.lastRewardCoins <= 0) return;
    setAdBusy(true);
    const earned = await showRewardedAd();
    setAdBusy(false);
    if (earned) {
      engineRef.current?.awardCoins(hud.lastRewardCoins);
      setDoubledWinKey(key);
    }
  };

  const handleRewardedFreeSave = async () => {
    const key = `${hud.mode}:${hud.level}:${hud.score}`;
    if (adBusy || rewardedSaveUsedKey === key) return;
    setAdBusy(true);
    const earned = await showRewardedAd();
    setAdBusy(false);
    if (earned) {
      setRewardedSaveUsedKey(key);
      engineRef.current?.useSecondChance();
    }
  };

  const handleDailyAdBonus = async () => {
    if (adBusy || dailyAdBonusDone) return;
    setAdBusy(true);
    const earned = await showRewardedInterstitial();
    setAdBusy(false);
    if (earned) {
      engineRef.current?.awardCoins(50);
      markDailyAdBonusClaimedToday();
      setDailyAdBonusDone(true);
    }
  };

  // Open Coin Rush or Hexa Duel lobby directly if user visits a ?room= or ?duel= invite link
  useEffect(() => {
    const roomCode = parseRoomCodeFromUrl();
    if (roomCode) {
      setMultiMode('rush');
      setInitialRoomCode(roomCode);
      setMultiOpen(true);
      return;
    }
    const duelCode = parseDuelCodeFromUrl();
    if (duelCode) {
      setMultiMode('duel');
      setInitialDuelCode(duelCode);
      setMultiOpen(true);
    }
  }, []);

  // Register non-blocking Firebase leaderboard bridge when user chooses to sign in
  useEffect(() => {
    if (!authReady) return;
    registerPlatformBridge({
      submitScore: async (entry) => {
        if (!user || !user.emailVerified || isTesterAdmin(user)) return;
        await submitGlobalScore(entry, activeThemeRef.current);
        const snap = engineRef.current?.getSaveSnapshot();
        if (snap) {
          const res = await syncCloudSave(snap);
          if (res.ok && res.merged) {
            engineRef.current?.applyCloudSaveMerge(res.merged);
          }
        }
      },
    });
  }, [authReady, user]);

  const handleSyncCloud = async (): Promise<'ok' | 'quota' | 'error'> => {
    const snap = engineRef.current?.getSaveSnapshot();
    if (!snap) return 'error';
    const res = await syncCloudSave(snap);
    if (res.quotaExceeded) return 'quota';
    if (!res.ok) return 'error';
    if (res.merged) {
      engineRef.current?.applyCloudSaveMerge(res.merged);
    }
    return 'ok';
  };

  const handleShare = async () => {
    const shareUrl =
      hud.mode === 'daily'
        ? buildChallengeUrl({ dailyDateKey: hud.dailyDateKey, targetScore: hud.score })
        : hud.mode === 'challenge' && hud.challengeSeed !== null
          ? buildChallengeUrl({ seed: hud.challengeSeed, targetScore: hud.score })
          : buildChallengeUrl({
              seed: (hud.level * 2654435761) % 2147483647 || 1,
              targetScore: hud.score,
            });
    const text =
      hud.mode === 'daily'
        ? `Hexa Flow · ${hud.dailyDateKey} · 🔥${hud.dailyStreak} · ${hud.score} · ×${hud.levelBestCombo}`
        : hud.mode === 'challenge' && hud.challengeSeed !== null
          ? `Hexa Flow · #${hud.challengeSeed} · ${hud.score} · ×${hud.levelBestCombo}`
          : `Hexa Flow · L${hud.level} · ${hud.score} · ×${hud.levelBestCombo}`;

    const ok = await shareScoreCard({
      mode: hud.mode,
      level: hud.level,
      score: hud.score,
      bestCombo: hud.levelBestCombo,
      dailyStreak: hud.dailyStreak,
      dailyDateKey: hud.dailyDateKey,
      challengeSeed: hud.challengeSeed ?? undefined,
      themeId: hud.activeTheme,
      boardCoords: engineRef.current?.getBoardCoords() ?? [],
      shareUrl,
      shareText: text,
    });
    if (ok) {
      setSharedPulse(true);
      window.setTimeout(() => setSharedPulse(false), 1200);
    }
  };

  const handleShareBest = async () => {
    const text = `Hexa Flow · 🏆${hud.highScore} · L${hud.level} · ×${hud.bestCombo}`;
    const ok = await shareScoreCard({
      mode: 'classic',
      level: hud.level,
      score: hud.highScore,
      bestCombo: hud.bestCombo,
      dailyStreak: hud.dailyStreak,
      themeId: hud.activeTheme,
      boardCoords: engineRef.current?.getBoardCoords() ?? [],
      shareUrl: buildChallengeUrl({ targetScore: hud.highScore }),
      shareText: text,
    });
    if (ok) {
      setSharedPulse(true);
      window.setTimeout(() => setSharedPulse(false), 1200);
    }
  };

  if (webglError) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-5 p-6"
        style={{ background: themeCfg.background, color: themeCfg.hudText }}
      >
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{ background: themeCfg.hudBg, border: `1px solid ${themeCfg.hudBorder}` }}
        >
          <Layers size={30} style={{ color: themeCfg.hudAccent }} />
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          aria-label="Retry"
          className="min-h-[48px] px-8 rounded-2xl font-bold flex items-center gap-2 transition-transform active:scale-95"
          style={{ background: themeCfg.hudAccent, color: themeCfg.hudAccentText }}
        >
          <RotateCcw size={20} />
        </button>
      </div>
    );
  }

  return (
    <main
      className="relative w-full h-full overflow-hidden"
      style={{ background: themeCfg.background }}
    >
      {/* Dedicated WebGL 3D Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle Combo Fever Rim Glow (3x+ chains, compositor opacity only) */}
      <div
        className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        style={{
          opacity: hud.feverActive ? 1 : 0,
          boxShadow: 'inset 0 0 88px rgba(255, 209, 102, 0.42)',
        }}
        aria-hidden="true"
      />

      {/* Level 1 Move 0 Zero-Text Ghost Drag Hint */}
      {hud.onboardingHint && (
        <svg
          className="pointer-events-none fixed inset-0 z-10 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hintGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={themeCfg.hudAccent} stopOpacity="0.2" />
              <stop offset="100%" stopColor={themeCfg.hudAccent} stopOpacity="0.92" />
            </linearGradient>
          </defs>
          {(() => {
            const { fromX, fromY, toX, toY } = hud.onboardingHint;
            const cx = (fromX + toX) * 0.5 - 38;
            const cy = (fromY + toY) * 0.5 - 24;
            const pathD = `M ${fromX} ${fromY} Q ${cx} ${cy} ${toX} ${toY}`;
            return (
              <g>
                <circle
                  cx={toX}
                  cy={toY}
                  r="22"
                  fill="none"
                  stroke={themeCfg.hudAccent}
                  strokeWidth="3"
                  strokeOpacity="0.65"
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke="url(#hintGrad)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="7 8"
                />
                <circle r="11" fill={themeCfg.hudBg} stroke={themeCfg.hudAccent} strokeWidth="3.5">
                  <animateMotion dur="1.5s" repeatCount="indefinite" path={pathD} />
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.82;1" dur="1.5s" repeatCount="indefinite" />
                </circle>
              </g>
            );
          })()}
        </svg>
      )}

      {/* Live 3D Home Screen Overlay */}
      {hud.screen === 'home' && !multiOpen && (
        <HomeOverlay
          level={hud.level}
          mode={hud.mode}
          coins={hud.coins}
          highScore={hud.highScore}
          winStreak={hud.winStreak}
          dailyStreak={hud.dailyStreak}
          dailyDateKey={hud.dailyDateKey}
          challengeSeed={hud.challengeSeed}
          challengeTargetScore={hud.challengeTargetScore}
          hasPendingReward={hud.hasPendingReward}
          hasShopBadge={hud.hasShopBadge}
          activeEvent={hud.activeEvent}
          hasEventPendingReward={hud.hasEventPendingReward}
          themeCfg={themeCfg}
          onPlay={() => engineRef.current?.enterPlay()}
          onOpenDaily={() => setDailyOpen(true)}
          onOpenEvents={() => setEventsOpen(true)}
          onOpenShop={() => {
            setShopTab(hud.dailySpinAvailable ? 'spin' : 'themes');
            setShopOpen(true);
          }}
          onOpenSkins={() => {
            setShopTab('skins');
            setShopOpen(true);
          }}
          onOpenBoard={() => {
            setHubTab('board');
            setHubOpen(true);
          }}
          onOpenSettings={() => {
            setHubTab('settings');
            setHubOpen(true);
          }}
          onOpenMulti={() => setMultiOpen(true)}
          crownChestWins={crownChestWins}
          onOpenChest={handleOpenChest}
          profile={profile}
          onOpenProfile={() => setProfileOpen(true)}
          onOpenMap={() => setMapOpen(true)}
          isTester={isTester}
        />
      )}

      {/* Clean Single-Row Arcade Gaming Top Bar (maximizes 3D board viewport!) */}
      {hud.screen === 'playing' && !multiOpen && (
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 safe-top px-3 animate-scrim-fade">
        <div className="max-w-[520px] w-full mx-auto flex items-center justify-between gap-2 relative">
          {/* Left: Chunky Glossy Sky-Blue Settings Button (opens compact quick menu) */}
          <div className="relative pointer-events-auto shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Game menu and controls"
              aria-expanded={menuOpen}
              className="arcade-square w-[50px] h-[50px] rounded-[16px] flex items-center justify-center focus-visible:outline-2"
              style={
                {
                  background: 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)',
                  border: '2.5px solid rgba(255, 255, 255, 0.85)',
                  '--key-edge': '#0b56ad',
                } as React.CSSProperties
              }
            >
              <GearButtonIcon size={30} />
              {(hud.hasPendingReward || hud.hasEventPendingReward) && (
                <span
                  className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm"
                  style={{ background: '#ff8a00' }}
                  aria-hidden="true"
                />
              )}
            </button>

            {/* Compact Quick-Actions Popover Menu */}
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className="absolute left-0 top-14 z-30 w-[236px] rounded-[24px] p-2.5 grid grid-cols-3 gap-2 animate-sheet-up"
                  style={{
                    background: themeCfg.isDark ? '#112554' : '#ffffff',
                    border: `2px solid ${themeCfg.hudBorder}`,
                    boxShadow: '0 16px 38px rgba(8, 32, 92, 0.28)',
                    color: themeCfg.hudText,
                  }}
                >
                  <QuickMenuBtn
                    icon={<RotateCcw size={18} />}
                    label="Left"
                    themeCfg={themeCfg}
                    onClick={() => {
                      engineRef.current?.rotateBoard(-Math.PI / 3);
                    }}
                  />
                  <QuickMenuBtn
                    icon={<RotateCw size={18} />}
                    label="Right"
                    themeCfg={themeCfg}
                    onClick={() => {
                      engineRef.current?.rotateBoard(Math.PI / 3);
                    }}
                  />
                  <QuickMenuBtn
                    icon={hud.soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                    label={hud.soundEnabled ? 'Sound' : 'Muted'}
                    themeCfg={themeCfg}
                    active={hud.soundEnabled}
                    onClick={() => engineRef.current?.toggleSound()}
                  />
                  <QuickMenuBtn
                    icon={<Calendar size={18} />}
                    label="Daily"
                    badge={hud.hasPendingReward}
                    themeCfg={themeCfg}
                    onClick={() => {
                      setMenuOpen(false);
                      setDailyOpen(true);
                    }}
                  />
                  <QuickMenuBtn
                    icon={<Sparkles size={18} />}
                    label="Events"
                    badge={hud.hasEventPendingReward}
                    themeCfg={themeCfg}
                    onClick={() => {
                      setMenuOpen(false);
                      setEventsOpen(true);
                    }}
                  />
                  <QuickMenuBtn
                    icon={<Trophy size={18} />}
                    label="Ranks"
                    themeCfg={themeCfg}
                    onClick={() => {
                      setMenuOpen(false);
                      setHubTab('board');
                      setHubOpen(true);
                    }}
                  />
                  <QuickMenuBtn
                    icon={<SlidersHorizontal size={18} />}
                    label="Options"
                    themeCfg={themeCfg}
                    onClick={() => {
                      setMenuOpen(false);
                      setHubTab('settings');
                      setHubOpen(true);
                    }}
                  />
                  <QuickMenuBtn
                    icon={<RefreshCw size={18} />}
                    label="Restart"
                    themeCfg={themeCfg}
                    onClick={() => {
                      setMenuOpen(false);
                      engineRef.current?.restartLevel();
                    }}
                  />
                  <QuickMenuBtn
                    icon={<Home size={18} />}
                    label="Home"
                    themeCfg={themeCfg}
                    onClick={() => {
                      setMenuOpen(false);
                      engineRef.current?.returnToHome();
                    }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Center: Clean Reference-Style Rainbow Hex Progress Bar + Level Label */}
          <div className="pointer-events-auto flex flex-col items-center gap-0.5 flex-1 min-w-[138px] max-w-[186px]">
            <div className="relative flex items-center w-full">
              {hud.mode !== 'classic' ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToClassic()}
                  disabled={hud.isBusy}
                  aria-label={`Return to classic level ${hud.level}`}
                  className="relative z-10 w-10 h-10 -mr-4 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 disabled:opacity-40 focus-visible:outline-2 shadow-md"
                  style={{
                    background: 'linear-gradient(180deg, #4cc3ff 0%, #168aff 100%)',
                    border: '2px solid #ffffff',
                    color: '#ffffff',
                  }}
                >
                  <ArrowLeft size={18} strokeWidth={3} />
                </button>
              ) : (
                <div className="relative z-10 -mr-4 shrink-0 flex items-center justify-center" aria-hidden="true">
                  <RainbowHexIcon size={40} />
                  {hud.winStreak >= 3 && (
                    <Crown
                      size={13}
                      fill="#ffd021"
                      color="#9c5c00"
                      className="absolute -top-2.5 left-1/2 -translate-x-1/2 drop-shadow-sm"
                    />
                  )}
                </div>
              )}

              {/* Dark glossy capsule showing crisp cleared/target count */}
              <div
                className="relative flex-1 h-8 pl-6 pr-3 rounded-full overflow-hidden flex items-center justify-center"
                style={{
                  background: themeCfg.isDark ? '#12224a' : '#263859',
                  border: '2.5px solid #ffffff',
                  boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.38), 0 4px 10px rgba(10,24,62,0.28)',
                }}
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-transform duration-300 ease-out origin-left"
                  style={{
                    width: '100%',
                    background: 'linear-gradient(90deg, #ff9a14 0%, #ff4563 48%, #20b7ff 100%)',
                    transform: `scaleX(${Math.max(0.06, progressPct / 100)})`,
                    opacity: 0.92,
                  }}
                />
                <span
                  className="relative z-10 text-[15px] font-extrabold text-white tabular-nums tracking-tight leading-none"
                  style={{ textShadow: '0 1.5px 3px rgba(0,0,0,0.55)' }}
                >
                  {hud.clearedTiles}/{hud.targetQuota}
                </span>
              </div>
            </div>

            {/* Clean bold Level label (tap to open Candy Crush / Duolingo level map) + compact optional ice count */}
            <div className="flex items-center gap-1.5 leading-none mt-0.5">
              {hud.mode === 'classic' ? (
                <button
                  type="button"
                  onClick={() => setMapOpen(true)}
                  aria-label={`Level ${hud.level}. Tap to open level map`}
                  className="flex items-center gap-1 text-[13px] font-extrabold tracking-tight hover:opacity-85 active:scale-95 transition-transform"
                  style={{
                    color: themeCfg.isDark ? '#f2f7ff' : themeCfg.hudText,
                    textShadow: themeCfg.isDark
                      ? '0 2px 6px rgba(0,0,0,0.75)'
                      : '0 1.5px 0 rgba(255,255,255,0.9)',
                  }}
                >
                  <span>Level {hud.level}</span>
                  <MapIcon size={11} strokeWidth={2.8} />
                </button>
              ) : (
                <span
                  className="text-[13px] font-extrabold tracking-tight"
                  style={{
                    color: themeCfg.isDark ? '#f2f7ff' : themeCfg.hudText,
                    textShadow: themeCfg.isDark
                      ? '0 2px 6px rgba(0,0,0,0.75)'
                      : '0 1.5px 0 rgba(255,255,255,0.9)',
                  }}
                >
                  {hud.mode === 'daily' ? 'Daily' : `#${hud.challengeSeed ?? ''}`}
                </span>
              )}
              {hud.totalIceLeft > 0 && (
                <span
                  className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums text-white"
                  style={{
                    background: 'linear-gradient(180deg, #4cd3ff 0%, #0d92e8 100%)',
                    boxShadow: '0 1.5px 4px rgba(10,80,150,0.35)',
                  }}
                  aria-label={`Ice ${hud.totalIceLeft}`}
                >
                  <Snowflake size={10} />
                  {hud.totalIceLeft}
                </span>
              )}
              {hud.phase === 'playing' &&
                progressPct >= 75 &&
                hud.targetQuota - hud.clearedTiles > 0 && (
                  <span
                    className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums text-white animate-pulse"
                    style={{
                      background: 'linear-gradient(180deg, #ffbe2b 0%, #f56d0a 100%)',
                      boxShadow: '0 1.5px 5px rgba(245,109,10,0.45)',
                    }}
                  >
                    {hud.targetQuota - hud.clearedTiles} left!
                  </span>
                )}
            </div>

            {/* Live Fever Gauge x2 (Charges on clears, ignites 10s golden Fever!) */}
            {hud.phase === 'playing' && (hud.feverTimeLeftSec > 0 || hud.feverCharge > 0.04) && (
              <div
                className={`mt-1 flex items-center gap-1.5 px-2 h-[18px] rounded-full ${hud.feverTimeLeftSec > 0 ? 'animate-pulse' : ''}`}
                style={{
                  background:
                    hud.feverTimeLeftSec > 0
                      ? 'linear-gradient(180deg, #ffda38 0%, #f56d0a 100%)'
                      : 'rgba(13,29,61,0.72)',
                  border:
                    hud.feverTimeLeftSec > 0
                      ? '1.5px solid #fff8cc'
                      : '1px solid rgba(255,255,255,0.45)',
                  minWidth: 112,
                }}
              >
                <Flame
                  size={10}
                  fill={hud.feverTimeLeftSec > 0 ? '#ffffff' : '#ffb800'}
                  color={hud.feverTimeLeftSec > 0 ? '#ffffff' : '#ffb800'}
                />
                {hud.feverTimeLeftSec > 0 ? (
                  <span className="text-[10px] font-extrabold text-white tabular-nums tracking-tight whitespace-nowrap">
                    FEVER ×2! {hud.feverTimeLeftSec}s
                  </span>
                ) : (
                  <span className="flex-1 h-1.5 rounded-full overflow-hidden bg-white/20">
                    <span
                      className="block h-full rounded-full origin-left transition-transform duration-300"
                      style={{
                        background: 'linear-gradient(90deg, #ffbe2b 0%, #ff5a6e 60%, #e02cff 100%)',
                        transform: `scaleX(${Math.max(0.05, hud.feverCharge)})`,
                      }}
                    />
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: Glossy Cream-White Coin Pill with 3D Gold Coin + Emerald "+" */}
          <button
            type="button"
            onClick={() => {
              setShopTab(hud.dailySpinAvailable ? 'spin' : 'themes');
              setShopOpen(true);
            }}
            aria-label={`Coins ${hud.coins}. Open Shop`}
            className="pointer-events-auto arcade-pill flex items-center gap-1.5 h-[46px] pl-1.5 pr-1.5 rounded-full shrink-0 transition-transform active:scale-95 focus-visible:outline-2"
            style={{
              background: themeCfg.isDark
                ? 'linear-gradient(180deg, #1a3778 0%, #102454 100%)'
                : 'linear-gradient(180deg, #ffffff 0%, #fff7e0 100%)',
              border: `2.5px solid ${themeCfg.isDark ? 'rgba(130,192,255,0.68)' : '#ffffff'}`,
              color: themeCfg.hudText,
            }}
          >
            <GoldCoinIcon size={28} className="shrink-0" />
            <span className="font-extrabold text-[15px] tabular-nums min-w-[30px] text-center">
              {hud.coins}
            </span>
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
              style={{
                background: 'linear-gradient(180deg, #4df070 0%, #18b83d 100%)',
                border: '2px solid #d9ffe0',
                boxShadow: '0 3px 0 #0e7a27, 0 4px 8px rgba(14,122,39,0.28)',
              }}
              aria-hidden="true"
            >
              <Plus size={18} strokeWidth={3.5} />
            </span>
          </button>
        </div>
      </header>
      )}

      {/* Subtle Offline Mode Icon Badge (only shown when offline; game plays 100% offline) */}
      {!isOnline && (
        <div
          className="pointer-events-none fixed left-3 bottom-24 z-20 w-9 h-9 rounded-xl flex items-center justify-center"
          style={{
            background: themeCfg.hudBg,
            border: `1px solid ${themeCfg.hudBorder}`,
            color: '#d99a2b',
            boxShadow: themeCfg.hudShadow,
          }}
          role="status"
          aria-label="Offline mode"
        >
          <WifiOff size={16} />
        </div>
      )}

      {/* World-Projected Floating Score & Combo Popups */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
        {popups.map((p) => (
          <div
            key={p.id}
            className={`absolute font-extrabold tabular-nums ${
              p.isComboBanner ? 'text-4xl animate-combo-banner' : 'text-2xl animate-float-pop'
            }`}
            style={{
              left: `${p.x}px`,
              top: `${p.y}px`,
              color: p.accent,
              textShadow: themeCfg.isDark
                ? '0 4px 16px rgba(0,0,0,0.72)'
                : '0 2px 0 rgba(255,255,255,0.92), 0 6px 18px rgba(40,26,14,0.2)',
            }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Soft Translucent Arcade Booster Dock Tray with 3D Glossy Illustrated Symbols */}
      {hud.screen === 'playing' && !multiOpen && (
      <nav
        aria-label="Boosters"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 safe-bottom px-3 flex justify-center animate-sheet-up"
      >
        <div
          className="pointer-events-auto flex items-center gap-3 px-3 pt-2.5 pb-3.5 rounded-[30px]"
          style={{
            background: themeCfg.isDark
              ? 'rgba(14, 34, 84, 0.72)'
              : 'rgba(255, 255, 255, 0.42)',
            border: `2px solid ${themeCfg.isDark ? 'rgba(98, 178, 255, 0.36)' : 'rgba(255, 255, 255, 0.72)'}`,
            boxShadow: '0 10px 26px rgba(12, 32, 86, 0.2)',
          }}
        >
          {/* Conveyor Pause */}
          <button
            type="button"
            onClick={() => engineRef.current?.toggleBeltPause()}
            disabled={!hud.pauseAvailable || hud.isBusy || hud.phase !== 'playing'}
            aria-label={hud.beltPaused ? 'Resume belt' : 'Pause belt'}
            aria-pressed={hud.beltPaused}
            className="arcade-square w-[60px] h-[60px] rounded-[20px] flex items-center justify-center disabled:opacity-65 focus-visible:outline-2"
            style={
              {
                background: hud.beltPaused
                  ? 'linear-gradient(180deg, #ffbf38 0%, #f57e0a 100%)'
                  : 'linear-gradient(180deg, #ffffff 0%, #c9e7ff 100%)',
                border: `3px solid ${hud.beltPaused ? '#fff0bd' : '#7ac6ff'}`,
                '--key-edge': hud.beltPaused ? '#b35500' : '#2a85e0',
              } as React.CSSProperties
            }
          >
            <PauseBarsIcon size={32} paused={hud.beltPaused} />
          </button>

          {/* Hammer Booster */}
          <BoosterButton
            icon={<MalletHammerIcon size={42} />}
            cost={BOOSTER_COSTS.hammer}
            ownedCount={hud.boosterInventory.hammer}
            active={hud.hammerMode}
            disabled={
              hud.isBusy ||
              hud.phase !== 'playing' ||
              (!hud.hammerMode &&
                hud.boosterInventory.hammer <= 0 &&
                hud.coins < BOOSTER_COSTS.hammer)
            }
            themeCfg={themeCfg}
            label="Hammer"
            onClick={() => engineRef.current?.toggleHammerMode()}
          />

          {/* Shuffle Booster */}
          <BoosterButton
            icon={<ShuffleArrowsIcon size={42} />}
            cost={BOOSTER_COSTS.shuffle}
            ownedCount={hud.boosterInventory.shuffle}
            active={false}
            disabled={
              hud.isBusy ||
              hud.phase !== 'playing' ||
              (hud.boosterInventory.shuffle <= 0 && hud.coins < BOOSTER_COSTS.shuffle)
            }
            themeCfg={themeCfg}
            label="Shuffle"
            onClick={() => engineRef.current?.useShuffle()}
          />

          {/* Undo Booster */}
          <BoosterButton
            icon={<UndoArcIcon size={42} />}
            cost={BOOSTER_COSTS.undo}
            ownedCount={hud.boosterInventory.undo}
            active={false}
            disabled={hud.isBusy || hud.phase !== 'playing' || !hud.canUndo}
            themeCfg={themeCfg}
            label="Undo"
            onClick={() => engineRef.current?.useUndo()}
          />
        </div>
      </nav>
      )}

      {/* Dramatic Fiery HARD LEVEL! Splash Banner (matching reference Screen 4!) */}
      {hud.screen === 'playing' &&
        !multiOpen &&
        hud.phase === 'playing' &&
        hud.mode === 'classic' &&
        hud.level >= 5 &&
        hud.level % 5 === 0 &&
        hud.clearedTiles === 0 &&
        dismissedHardLevel !== hud.level && (
          <div
            className="fixed inset-0 z-30 flex items-center justify-center p-6 animate-scrim-fade"
            style={{ background: 'rgba(10, 14, 34, 0.72)' }}
            role="dialog"
            aria-modal="true"
            aria-label={`Hard Level ${hud.level}`}
          >
            <div className="flex flex-col items-center gap-4 animate-celebrate-pop max-w-[300px] w-full text-center">
              <div className="relative flex flex-col items-center">
                <div
                  className="absolute -inset-8 rounded-full opacity-55 pointer-events-none"
                  style={{
                    background: 'radial-gradient(circle, rgba(255,102,0,0.65) 0%, rgba(255,40,90,0) 70%)',
                  }}
                  aria-hidden="true"
                />
                <div
                  className="relative px-4 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider text-white mb-1"
                  style={{
                    background: 'linear-gradient(180deg, #ff3b3b 0%, #b5091d 100%)',
                    border: '2px solid #ffd480',
                    boxShadow: '0 4px 12px rgba(181,9,29,0.5)',
                  }}
                >
                  Level {hud.level}
                </div>
                <HardLevelCrestIcon size={108} className="relative animate-gentle-bob -mb-3" />
                <h2
                  className="relative text-[2.75rem] font-extrabold italic uppercase leading-[0.92] tracking-tight"
                  style={{
                    background: 'linear-gradient(180deg, #fff58c 0%, #ffab00 52%, #ff4e14 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: 'drop-shadow(0 4px 0 #7a1500) drop-shadow(0 10px 20px rgba(0,0,0,0.68))',
                  }}
                >
                  Hard
                  <br />
                  Level!
                </h2>
              </div>

              <div
                className="px-4 py-2 rounded-2xl text-sm font-extrabold text-white flex items-center gap-1.5"
                style={{
                  background: 'linear-gradient(180deg, #d91428 0%, #7d0815 100%)',
                  border: '2.5px solid #ffa85c',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.42)',
                }}
              >
                <Flame size={16} fill="#ffd021" color="#ffea80" />
                <span>Be ready for real challenge!</span>
              </div>

              <button
                type="button"
                onClick={() => setDismissedHardLevel(hud.level)}
                className="btn-tactile btn-shine h-14 px-10 rounded-full font-extrabold text-xl uppercase tracking-wide text-white"
                style={
                  {
                    background: 'linear-gradient(180deg, #52eb6e 0%, #16ad38 100%)',
                    border: '3px solid #e3ffe8',
                    '--btn-edge': '#0c7322',
                    textShadow: '0 2px 0 #0c7322',
                  } as React.CSSProperties
                }
              >
                Let&apos;s Go!
              </button>
            </div>
          </div>
        )}

      {/* Celebratory Level Complete / Fail Overlay */}
      {hud.screen === 'playing' && !multiOpen && hud.phase !== 'playing' && (() => {
        const pal = getSheetPalette(themeCfg);
        const won = hud.phase === 'won';
        return (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-5 animate-scrim-fade"
          style={{ background: 'rgba(12, 16, 22, 0.52)' }}
          role="dialog"
          aria-modal="true"
          aria-label={won ? 'Level complete' : 'Game over'}
        >
          <div
            className="w-full max-w-[324px] rounded-[32px] overflow-hidden flex flex-col animate-celebrate-pop"
            style={{
              background: pal.surface,
              border: `4px solid ${pal.border}`,
              boxShadow: `${pal.shadow}, 0 8px 0 rgba(12,36,92,0.22)`,
              color: themeCfg.hudText,
            }}
          >
            {/* Bold Glossy Ribbon Header with Rotating Sunburst */}
            <div
              className="relative py-6 px-5 flex flex-col items-center gap-2 overflow-hidden text-white"
              style={{
                background: won ? pal.goldBg : 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)',
                boxShadow: `inset 0 3px 0 rgba(255,255,255,0.48), 0 4px 0 ${won ? pal.goldEdge : '#0b56ad'}`,
              }}
            >
              {won && (
                <div
                  className="pointer-events-none absolute -inset-12 sunburst-rays opacity-65"
                  aria-hidden="true"
                />
              )}
              <div
                className="relative w-20 h-20 rounded-3xl flex items-center justify-center shadow-lg"
                style={{
                  background: 'rgba(255,255,255,0.28)',
                  border: '2.5px solid rgba(255,255,255,0.72)',
                  boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.55)',
                }}
              >
                {won ? <TrophyCupIcon size={54} /> : <RotateCcw size={34} strokeWidth={2.8} />}
              </div>
              <h2
                className="relative text-[1.7rem] font-extrabold tracking-tight leading-none"
                style={{ textShadow: '0 2px 0 rgba(0,0,0,0.28)' }}
              >
                {won ? 'Level Clear!' : 'Out of Space'}
              </h2>
              <span className="relative text-xs font-extrabold opacity-95 tabular-nums">
                {won ? `Level ${hud.level} complete` : `Score ${hud.score.toLocaleString()}`}
              </span>
            </div>

            <div className="p-5 flex flex-col items-center gap-4">
              {/* Crisp Metric Chips */}
              <div
                className="w-full grid gap-2 p-3 rounded-2xl tabular-nums"
                style={{
                  gridTemplateColumns:
                    won && hud.mode === 'daily' && hud.dailyStreak > 0
                      ? 'repeat(4, minmax(0, 1fr))'
                      : won
                        ? 'repeat(3, minmax(0, 1fr))'
                        : 'repeat(2, minmax(0, 1fr))',
                  background: pal.surfaceAlt,
                  border: `1.5px solid ${pal.border}`,
                }}
              >
                <div className="flex flex-col items-center gap-0.5">
                  <Trophy size={14} style={{ color: '#e59a1a' }} />
                  <span className="text-lg font-extrabold leading-tight">{hud.score.toLocaleString()}</span>
                  <span className="text-[10px] font-bold opacity-60">Score</span>
                </div>

                {won && (
                  <div className="flex flex-col items-center gap-0.5">
                    <Coins size={14} style={{ color: '#e59a1a' }} />
                    <span className="text-lg font-extrabold leading-tight">
                      +{hud.lastRewardCoins}
                    </span>
                    <span className="text-[10px] font-bold opacity-60">Coins</span>
                  </div>
                )}

                {won && hud.mode === 'daily' && hud.dailyStreak > 0 && (
                  <div className="flex flex-col items-center gap-0.5">
                    <Flame size={14} style={{ color: '#e59a1a' }} />
                    <span className="text-lg font-extrabold leading-tight">
                      {hud.dailyStreak}
                    </span>
                    <span className="text-[10px] font-bold opacity-60">Streak</span>
                  </div>
                )}

                <div className="flex flex-col items-center gap-0.5">
                  <Zap size={14} style={{ color: themeCfg.hudAccent }} />
                  <span className="text-lg font-extrabold leading-tight">
                    ×{hud.levelBestCombo}
                  </span>
                  <span className="text-[10px] font-bold opacity-60">Combo</span>
                </div>
              </div>

              {/* Retention Psychology Hook Strip: Variable Bonuses / Streak / Zeigarnik / Near-Miss */}
              {won ? (() => {
                const nextLevelNum = hud.level + 1;
                const milestones = [
                  { level: 3, label: 'Sakura World' },
                  { level: 4, label: 'Royal Porcelain' },
                  { level: 6, label: 'Sun Temple' },
                  { level: 8, label: 'Obsidian Gold' },
                  { level: 10, label: 'Neon Arena' },
                  { level: 12, label: 'Aurora Prism' },
                ];
                const nextMilestone = milestones.find((m) => m.level > hud.level);
                const goalLevel = nextMilestone
                  ? nextMilestone.level
                  : Math.ceil(nextLevelNum / 5) * 5;
                const goalLabel = nextMilestone
                  ? nextMilestone.label
                  : `Hard Level ${goalLevel}`;
                const levelsLeft = Math.max(0, goalLevel - hud.level);
                const unlockPct = nextMilestone
                  ? Math.min(100, Math.round((hud.level / goalLevel) * 100))
                  : Math.min(100, Math.round(((hud.level % 5 || 5) / 5) * 100));

                return (
                  <div className="w-full flex flex-col gap-2">
                    {/* Speed Bonus + Variable Lucky Bonus + Active Streak Wildcard */}
                    {(hud.lastSpeedBonusCoins > 0 ||
                      hud.lastLuckyBonusCoins > 0 ||
                      (hud.mode === 'classic' && hud.winStreak >= 3)) && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {hud.lastSpeedBonusCoins > 0 && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums text-white"
                            style={{ background: 'linear-gradient(180deg, #42c9ff 0%, #0d7ec4 100%)' }}
                          >
                            ⚡ Fast Clear +{hud.lastSpeedBonusCoins}
                          </span>
                        )}
                        {hud.lastLuckyBonusCoins > 0 && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums text-white"
                            style={{ background: 'linear-gradient(180deg, #ffbe2b 0%, #e87a08 100%)' }}
                          >
                            ✨ Lucky +{hud.lastLuckyBonusCoins}
                          </span>
                        )}
                        {hud.mode === 'classic' && hud.winStreak >= 3 && (() => {
                          const st = getStreakTier(hud.winStreak);
                          return (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white"
                              style={{
                                background: st.isSuperHexa
                                  ? 'linear-gradient(180deg, #ffd021 0%, #f56d0a 100%)'
                                  : 'linear-gradient(180deg, #a855f7 0%, #6d28d9 100%)',
                              }}
                            >
                              {st.isSuperHexa
                                ? `👑 SUPER HEXA (${hud.winStreak}) · Wild+Bomb`
                                : `🔥 Streak ${hud.winStreak} · Free Wild!`}
                            </span>
                          );
                        })()}
                      </div>
                    )}

                    {/* 5-Win Crown Chest Progress / Instant Open Button */}
                    {hud.mode === 'classic' && (() => {
                      const chestReady = crownChestWins >= CROWN_CHEST_TARGET_WINS;
                      const pct = Math.min(100, Math.round((crownChestWins / CROWN_CHEST_TARGET_WINS) * 100));
                      return chestReady ? (
                        <button
                          type="button"
                          onClick={handleOpenChest}
                          className="btn-tactile btn-shine w-full rounded-xl px-3 py-2 flex items-center justify-center gap-2 text-xs font-extrabold text-white"
                          style={
                            {
                              background: 'linear-gradient(180deg, #c459ff 0%, #732ce8 100%)',
                              border: '2px solid #f5e6ff',
                              '--btn-edge': '#4612a3',
                            } as React.CSSProperties
                          }
                        >
                          <CrownChestSvg size={26} ready />
                          <span>Crown Chest Full! Tap to Open!</span>
                        </button>
                      ) : (
                        <div
                          className="w-full rounded-xl px-2.5 py-1.5 flex items-center gap-2"
                          style={{
                            background: pal.surfaceAlt,
                            border: `1.5px solid ${pal.border}`,
                          }}
                        >
                          <CrownChestSvg size={26} />
                          <div className="flex-1 flex flex-col gap-0.5">
                            <div className="flex items-center justify-between text-[10px] font-extrabold">
                              <span>Crown Chest</span>
                              <span className="tabular-nums" style={{ color: '#8342e0' }}>
                                {crownChestWins}/{CROWN_CHEST_TARGET_WINS} wins
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(13,29,61,0.14)' }}>
                              <div
                                className="h-full rounded-full origin-left transition-transform duration-500"
                                style={{
                                  width: '100%',
                                  background: 'linear-gradient(90deg, #c459ff 0%, #ffb800 100%)',
                                  transform: `scaleX(${Math.max(0.08, pct / 100)})`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Zeigarnik Next Unlock Progress Meter */}
                    {hud.mode === 'classic' && (
                      <div
                        className="w-full rounded-xl px-3 py-2 flex flex-col gap-1"
                        style={{
                          background: pal.surfaceAlt,
                          border: `1.5px solid ${pal.border}`,
                        }}
                      >
                        <div className="flex items-center justify-between text-[11px] font-extrabold">
                          <span className="opacity-85">Next: {goalLabel}</span>
                          <span className="tabular-nums" style={{ color: themeCfg.hudAccent }}>
                            {levelsLeft === 0 ? 'Unlocked!' : `${levelsLeft} lvl left`}
                          </span>
                        </div>
                        <div
                          className="w-full h-2 rounded-full overflow-hidden"
                          style={{ background: 'rgba(13,29,61,0.14)' }}
                        >
                          <div
                            className="h-full rounded-full transition-transform duration-500 origin-left"
                            style={{
                              width: '100%',
                              background: 'linear-gradient(90deg, #ffbe2b 0%, #ff5a6e 50%, #7c3aed 100%)',
                              transform: `scaleX(${Math.max(0.08, unlockPct / 100)})`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Win-Only Smart Store Review Prompt (never shown after a loss) */}
                    {showReviewCard && hud.mode === 'classic' && (
                      <div
                        className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                        style={{
                          background: 'linear-gradient(180deg, #fff9e6 0%, #fff0c2 100%)',
                          border: '1.5px solid #f5c14d',
                        }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Star size={16} className="shrink-0 text-amber-500" fill="#f59e0b" />
                          <span className="text-[11px] font-extrabold text-amber-950 truncate">
                            Enjoying Hexa Flow?
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              markReviewPromptAction('later');
                              setShowReviewCard(false);
                            }}
                            className="h-7 px-2 rounded-lg text-[10px] font-extrabold text-amber-900/80"
                          >
                            Later
                          </button>
                          <a
                            href={getStoreReviewUrl()}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              markReviewPromptAction('rated');
                              setShowReviewCard(false);
                            }}
                            className="h-7 px-2.5 rounded-lg flex items-center text-[10px] font-extrabold text-white"
                            style={{ background: 'linear-gradient(180deg, #ffbe2b 0%, #e58308 100%)' }}
                          >
                            Rate ★
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })() : (() => {
                const remain = Math.max(0, hud.targetQuota - hud.clearedTiles);
                const nearPct = Math.min(99, Math.round((hud.clearedTiles / Math.max(1, hud.targetQuota)) * 100));
                return (
                  <div
                    className="w-full rounded-xl px-3 py-2 flex flex-col gap-1"
                    style={{
                      background: pal.surfaceAlt,
                      border: `1.5px solid ${pal.border}`,
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-extrabold">
                      <span style={{ color: '#e05a2b' }}>
                        {remain <= 12 ? `So close! Only ${remain} left` : `${remain} tiles to clear`}
                      </span>
                      <span className="tabular-nums opacity-75">{nearPct}%</span>
                    </div>
                    <div
                      className="w-full h-2 rounded-full overflow-hidden"
                      style={{ background: 'rgba(13,29,61,0.14)' }}
                    >
                      <div
                        className="h-full rounded-full origin-left"
                        style={{
                          width: '100%',
                          background: 'linear-gradient(90deg, #ff9a14 0%, #ff4563 100%)',
                          transform: `scaleX(${Math.max(0.06, nearPct / 100)})`,
                        }}
                      />
                    </div>
                    {hud.mode === 'classic' && hud.winStreak >= 3 && (
                      <span className="text-[10px] font-extrabold text-center pt-0.5" style={{ color: '#c2410c' }}>
                        {hud.winStreak >= 5
                          ? 'Save to protect your SUPER HEXA aura!'
                          : `Save to keep your ${hud.winStreak}-win Free Wildcard!`}
                      </span>
                    )}
                  </div>
                );
              })()}

              {/* Chunky 3D Actions */}
              <div className="flex items-center gap-2.5 w-full">
                {won && (
                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="Share"
                    className="btn-tactile w-13 h-13 shrink-0 rounded-2xl flex items-center justify-center focus-visible:outline-2"
                    style={
                      {
                        background: sharedPulse ? themeCfg.hudAccent : pal.surfaceAlt,
                        color: sharedPulse ? themeCfg.hudAccentText : themeCfg.hudText,
                        '--btn-edge': sharedPulse
                          ? pal.accentEdge
                          : themeCfg.isDark
                            ? 'rgba(0,0,0,0.45)'
                            : 'rgba(28,36,32,0.12)',
                      } as React.CSSProperties
                    }
                  >
                    <Share2 size={20} />
                  </button>
                )}

                {won &&
                  nativeAdsAvailable &&
                  hud.lastRewardCoins > 0 &&
                  doubledWinKey !== `${hud.mode}:${hud.level}:${hud.score}` && (
                    <button
                      type="button"
                      disabled={adBusy}
                      onClick={() => void handleRewardedDoubleCoins()}
                      aria-label="Watch ad to double win coins"
                      className="btn-tactile btn-shine flex-1 h-13 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-1.5 tabular-nums text-white disabled:opacity-50"
                      style={
                        {
                          background: pal.goldBg,
                          border: '2px solid #fff3c4',
                          '--btn-edge': pal.goldEdge,
                        } as React.CSSProperties
                      }
                    >
                      <Play size={16} fill="currentColor" />
                      <span>2× (+{hud.lastRewardCoins})</span>
                    </button>
                  )}

                {!won && hud.canSecondChance && (
                  <>
                    {nativeAdsAvailable &&
                      rewardedSaveUsedKey !== `${hud.mode}:${hud.level}:${hud.score}` && (
                        <button
                          type="button"
                          disabled={adBusy}
                          onClick={() => void handleRewardedFreeSave()}
                          aria-label="Watch ad for free save"
                          className="btn-tactile btn-shine flex-1 h-13 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-1.5 text-white disabled:opacity-50"
                          style={
                            {
                              background: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)',
                              border: '2px solid #f0e6ff',
                              '--btn-edge': '#4612a3',
                            } as React.CSSProperties
                          }
                        >
                          <Play size={15} fill="currentColor" />
                          <span>Free Save</span>
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => engineRef.current?.useSecondChance()}
                      aria-label="Second chance"
                      className="btn-tactile btn-shine flex-1 h-13 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-1.5 tabular-nums text-white"
                      style={
                        {
                          background: pal.goldBg,
                          '--btn-edge': pal.goldEdge,
                        } as React.CSSProperties
                      }
                    >
                      <Hammer size={17} strokeWidth={2.5} />
                      <span>Save ({BOOSTER_COSTS.secondChance})</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (won) {
                      void maybeShowInterstitialAfterLevel(hud.level);
                      if (hud.mode !== 'classic') {
                        engineRef.current?.returnToClassic();
                      } else {
                        engineRef.current?.nextLevel();
                      }
                    } else {
                      engineRef.current?.restartLevel();
                    }
                  }}
                  className="btn-tactile btn-shine flex-1 h-13 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2 text-white"
                  style={
                    {
                      background: pal.emeraldBg,
                      border: '2.5px solid #d9ffe0',
                      '--btn-edge': pal.emeraldEdge,
                      textShadow: '0 1.5px 0 rgba(8,86,26,0.45)',
                    } as React.CSSProperties
                  }
                >
                  {won ? (
                    hud.mode !== 'classic' ? (
                      <>
                        <ArrowLeft size={20} strokeWidth={2.6} />
                        <span>Level {hud.level}</span>
                      </>
                    ) : (
                      <>
                        <span>Level {hud.level + 1}</span>
                        <ArrowRight size={20} strokeWidth={2.6} />
                      </>
                    )
                  ) : (
                    <>
                      <RotateCcw size={20} strokeWidth={2.6} />
                      <span>Retry</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Daily Challenge, Streak & Milestones Modal */}
      <DailyModal
        open={dailyOpen}
        mode={hud.mode}
        level={hud.level}
        dailyDateKey={hud.dailyDateKey}
        dailyCompletedToday={hud.dailyCompletedToday}
        dailyStreak={hud.dailyStreak}
        dailyClaimAvailable={hud.dailyClaimAvailable}
        coins={hud.coins}
        streakFreezes={streakFreezes}
        achievements={hud.achievements}
        isBusy={hud.isBusy}
        themeCfg={themeCfg}
        onStartDaily={() => engineRef.current?.startDailyChallenge()}
        onReturnClassic={() => engineRef.current?.returnToClassic()}
        onClaimDailyReward={() => {
          engineRef.current?.claimDailyReward();
          setStreakFreezes(loadStreakFreezeCount());
        }}
        onBuyStreakFreeze={handleBuyStreakFreeze}
        onClaimAchievement={(id) => engineRef.current?.claimAchievement(id)}
        adBonusAvailable={nativeAdsAvailable && !dailyAdBonusDone && !hud.dailyClaimAvailable}
        adBonusBusy={adBusy}
        onClaimAdBonus={() => void handleDailyAdBonus()}
        onClose={() => setDailyOpen(false)}
      />

      {/* Timed Event & 3 Rotating Daily Quests Modal */}
      <EventsModal
        open={eventsOpen}
        activeEvent={hud.activeEvent}
        dailyQuests={hud.dailyQuests}
        themeCfg={themeCfg}
        onClaimEventTier={(tierIdx) => engineRef.current?.claimEventTier(tierIdx)}
        onClaimQuest={(questId) => engineRef.current?.claimQuest(questId)}
        onClaimQuestBonus={() => engineRef.current?.claimQuestBonus()}
        onClose={() => setEventsOpen(false)}
      />

      {/* Unified Visual Shop Hub (Themes, Skins, Conveyor Finishes, Booster Packs, Daily Spin) */}
      <ShopModal
        open={shopOpen}
        initialTab={shopTab}
        level={hud.level}
        coins={hud.coins}
        activeTheme={hud.activeTheme}
        unlockedThemes={hud.unlockedThemes}
        activeSkin={hud.activeSkin}
        unlockedSkins={hud.unlockedSkins}
        activeBeltFinish={hud.activeBeltFinish}
        unlockedBeltFinishes={hud.unlockedBeltFinishes}
        boosterInventory={hud.boosterInventory}
        dailySpinAvailable={hud.dailySpinAvailable}
        themeCfg={themeCfg}
        onSelectTheme={(id) => engineRef.current?.selectOrUnlockTheme(id) ?? false}
        onSelectSkin={(id) => engineRef.current?.selectOrUnlockSkin(id) ?? false}
        onSelectBeltFinish={(id) =>
          engineRef.current?.selectOrUnlockBeltFinish(id) ?? false
        }
        onBuyBoosterPack={(kind) =>
          engineRef.current?.buyBoosterPack(kind) ?? false
        }
        onSpinWheel={() => engineRef.current?.spinDailyWheel() ?? null}
        onSpinComplete={() => engineRef.current?.playSpinWinChime()}
        onClose={() => setShopOpen(false)}
      />

      {/* Multiplayer Coin Rush Real-Time Full-Screen 3D Shared Board */}
      <CoinRushModal
        open={multiOpen && multiMode === 'rush'}
        initialRoomCode={initialRoomCode}
        themeCfg={themeCfg}
        onEnter3DBoard={(cells, bays, onPlace) =>
          engineRef.current?.enterMultiplayer(cells, bays, onPlace)
        }
        onSync3DBoard={(cells, bays, opts) =>
          engineRef.current?.syncMultiplayerState(cells, bays, opts)
        }
        onExit3DBoard={() => engineRef.current?.exitMultiplayer()}
        onOpenSkins={() => {
          setShopTab('skins');
          setShopOpen(true);
        }}
        onAwardCoins={(amt) => engineRef.current?.awardCoins(amt)}
        onSwitchToDuel={() => {
          setInitialRoomCode(null);
          setMultiMode('duel');
        }}
        onClose={() => {
          setMultiOpen(false);
          setInitialRoomCode(null);
          void maybeShowInterstitialAfterMultiplayer();
        }}
      />

      {/* Multiplayer Hexa Duel Real-Time Full-Screen 3D 1v1 Sabotage */}
      <HexaDuelModal
        open={multiOpen && multiMode === 'duel'}
        initialRoomCode={initialDuelCode}
        themeCfg={themeCfg}
        onEnter3DBoard={(cells, bays, onPlace) =>
          engineRef.current?.enterMultiplayer(cells, bays, onPlace)
        }
        onSync3DBoard={(cells, bays, opts) =>
          engineRef.current?.syncMultiplayerState(cells, bays, opts)
        }
        onExit3DBoard={() => engineRef.current?.exitMultiplayer()}
        onOpenSkins={() => {
          setShopTab('skins');
          setShopOpen(true);
        }}
        onAwardCoins={(amt) => engineRef.current?.awardCoins(amt)}
        onSwitchToCoinRush={() => {
          setInitialDuelCode(null);
          setMultiMode('rush');
        }}
        onClose={() => {
          setMultiOpen(false);
          setInitialDuelCode(null);
          void maybeShowInterstitialAfterMultiplayer();
        }}
      />

      {/* Hall of Fame, Tile Skins, Accessibility Settings & Install Modal */}
      <HubModal
        open={hubOpen}
        initialTab={hubTab}
        level={hud.level}
        coins={hud.coins}
        highScore={hud.highScore}
        bestCombo={hud.bestCombo}
        dailyStreak={hud.dailyStreak}
        activeSkin={hud.activeSkin}
        unlockedSkins={hud.unlockedSkins}
        soundEnabled={hud.soundEnabled}
        hapticStrength={hud.hapticStrength}
        emblemsEnabled={hud.emblemsEnabled}
        reminderEnabled={reminderEnabled}
        leaderboard={hud.leaderboard}
        activeTheme={hud.activeTheme}
        dailyDateKey={hud.dailyDateKey}
        themeCfg={themeCfg}
        onSelectSkin={(id) => engineRef.current?.selectOrUnlockSkin(id) ?? false}
        onToggleSound={() => engineRef.current?.toggleSound()}
        onSetHapticStrength={(s) => engineRef.current?.setHapticStrength(s)}
        onToggleEmblems={() => engineRef.current?.toggleEmblems()}
        onToggleReminder={handleToggleReminder}
        onResetRotation={() => engineRef.current?.resetBoardRotation()}
        onShareBest={handleShareBest}
        onSyncCloud={handleSyncCloud}
        onDataDeleted={handleDataDeleted}
        onClose={() => setHubOpen(false)}
      />

      {/* Theme Picker Modal */}
      <ThemePicker
        open={themesOpen}
        activeTheme={hud.activeTheme}
        unlockedThemes={hud.unlockedThemes}
        level={hud.level}
        coins={hud.coins}
        themeCfg={themeCfg}
        onSelect={(id: ThemeId) => {
          const ok = engineRef.current?.selectOrUnlockTheme(id);
          if (ok) setThemesOpen(false);
        }}
        onClose={() => setThemesOpen(false)}
      />

      {/* 5-Win Crown Chest Reward Modal */}
      <CrownChestModal
        open={chestOpen}
        reward={chestReward}
        themeCfg={themeCfg}
        onClaim={handleClaimChest}
        onClose={() => setChestOpen(false)}
      />

      {/* Optional Guest / Cloud Player Profile Modal */}
      <ProfileModal
        open={profileOpen}
        profile={profile}
        level={hud.level}
        highScore={hud.highScore}
        winStreak={hud.winStreak}
        dailyStreak={hud.dailyStreak}
        streakFreezes={streakFreezes}
        dailyDateKey={hud.dailyDateKey}
        themeCfg={themeCfg}
        isTester={isTester}
        onSaveProfile={(next) => setProfile(savePlayerProfile(next))}
        onSyncCloud={handleSyncCloud}
        onDataDeleted={handleDataDeleted}
        onClose={() => setProfileOpen(false)}
      />

      {/* Candy Crush / Duolingo Winding World Level Map */}
      <LevelMapModal
        open={mapOpen}
        currentLevel={hud.level}
        maxUnlockedLevel={maxUnlockedLevel}
        coins={hud.coins}
        levelStars={levelStars}
        claimedCheckpoints={claimedCheckpoints}
        profile={profile}
        isTester={isTester}
        onPlayLevel={(lvl) => {
          setMapOpen(false);
          engineRef.current?.playSpecificLevel(lvl);
        }}
        onClaimCheckpoint={(reward: CheckpointReward) => {
          engineRef.current?.claimCrownChestReward(
            reward.coins,
            reward.booster,
            reward.boosterCount
          );
          setClaimedCheckpoints(markCheckpointClaimed(reward.level));
        }}
        onOpenShop={() => {
          setMapOpen(false);
          setShopTab(hud.dailySpinAvailable ? 'spin' : 'themes');
          setShopOpen(true);
        }}
        onTesterAddCoins={() => {
          if (isTester) engineRef.current?.awardCoins(500);
        }}
        onTesterAddBoosters={() => {
          if (isTester) engineRef.current?.grantTesterBoosters(5);
        }}
        onClose={() => setMapOpen(false)}
      />

      {showBreakReminder && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[340px] w-[calc(100%-28px)] px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-white shadow-xl"
          style={{
            background: 'rgba(10, 24, 54, 0.94)',
            border: '2px solid #ffd021',
          }}
          role="status"
          aria-live="polite"
        >
          <p className="text-xs font-bold leading-snug">
            Great run! Your progress is auto-saved — stretch & grab water anytime.
          </p>
          <button
            type="button"
            onClick={() => setShowBreakReminder(false)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-amber-950 shrink-0"
            style={{ background: 'linear-gradient(180deg, #fff099 0%, #ffbe2b 100%)' }}
          >
            Got it
          </button>
        </div>
      )}
    </main>
  );
}

const QuickMenuBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  badge?: boolean;
  themeCfg: (typeof THEMES)[ThemeId];
  onClick: () => void;
}> = ({ icon, label, active, badge, themeCfg, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="relative flex flex-col items-center justify-center gap-1 h-14 rounded-2xl transition-transform active:scale-92 focus-visible:outline-2"
    style={{
      background: active
        ? 'linear-gradient(180deg, #4cc3ff 0%, #168aff 100%)'
        : themeCfg.isDark
          ? 'rgba(255,255,255,0.08)'
          : '#eef5ff',
      color: active ? '#ffffff' : themeCfg.hudText,
    }}
  >
    {icon}
    <span className="text-[10px] font-extrabold leading-none">{label}</span>
    {badge && (
      <span
        className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full border-2 border-white"
        style={{ background: '#ff9617' }}
        aria-hidden="true"
      />
    )}
  </button>
);

interface BoosterButtonProps {
  icon: React.ReactNode;
  iconTint?: string;
  cost: number;
  ownedCount?: number;
  active: boolean;
  disabled: boolean;
  themeCfg: (typeof THEMES)[ThemeId];
  label: string;
  onClick: () => void;
}

const BoosterButton: React.FC<BoosterButtonProps> = ({
  icon,
  cost,
  ownedCount = 0,
  active,
  disabled,
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={ownedCount > 0 ? `${label}, ${ownedCount} owned` : `${label}, ${cost} coins`}
    aria-pressed={active}
    className="arcade-square relative w-[64px] h-[64px] rounded-[20px] flex items-center justify-center disabled:opacity-65 disabled:grayscale-[0.35] focus-visible:outline-2"
    style={
      {
        background: active
          ? 'linear-gradient(180deg, #ff6fb2 0%, #e01d75 100%)'
          : 'linear-gradient(180deg, #ffffff 0%, #c4e5ff 100%)',
        border: `3px solid ${active ? '#ffd6e8' : '#73c2ff'}`,
        '--key-edge': active ? '#9c0e4c' : '#2882de',
      } as React.CSSProperties
    }
  >
    <span className="flex items-center justify-center drop-shadow-[0_2px_2px_rgba(12,42,102,0.22)]">
      {icon}
    </span>
    {ownedCount > 0 ? (
      <span
        className="absolute -top-2.5 -right-2 min-w-[26px] h-[26px] px-1.5 rounded-full flex items-center justify-center text-[12px] font-extrabold text-white tabular-nums border-2 border-white shadow-md"
        style={{
          background: 'linear-gradient(180deg, #2ae0ff 0%, #0a9be8 100%)',
        }}
      >
        {ownedCount}
      </span>
    ) : (
      <span
        className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 h-[22px] px-2 rounded-full flex items-center gap-0.5 text-[11px] font-extrabold text-white tabular-nums border-[1.5px] border-white shadow-md whitespace-nowrap"
        style={{
          background: 'linear-gradient(180deg, #ffbe2e 0%, #eb7d00 100%)',
        }}
      >
        <Coins size={10} strokeWidth={2.8} />
        {cost}
      </span>
    )}
  </button>
);

export default function App() {
  return (
    <ErrorBoundary>
      <HexaFlowApp />
    </ErrorBoundary>
  );
}
