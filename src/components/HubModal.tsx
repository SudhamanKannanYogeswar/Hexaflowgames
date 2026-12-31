import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Cloud,
  CloudOff,
  Coins,
  Download,
  FileText,
  Flame,
  Globe,
  Layers,
  Lock,
  LogIn,
  LogOut,
  PlusSquare,
  RefreshCw,
  RotateCcw,
  Share,
  Share2,
  Shapes,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Vibrate,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  buildSafeDisplayTag,
  deleteCloudUserData,
  fetchGlobalLeaderboard,
  type GlobalLeaderboardRow,
} from '../game/cloudSync';
import { getRankedEntries } from '../game/leaderboard';
import { SKIN_ORDER, TILE_SKINS } from '../game/skins';
import { clearAllLocalGameData } from '../game/storage';
import { THEMES, type ThemeConfig } from '../game/themes';
import type {
  GameMode,
  HapticStrength,
  LeaderboardEntry,
  ThemeId,
  TileSkinId,
} from '../game/types';
import { useFirebaseAuth } from '../hooks/useFirebaseAuth';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  getSheetPalette,
  HexStackPreview,
  ModalShell,
  SKIN_META,
} from './GameVisuals';
import {
  GearButtonIcon,
  PaletteSparkIcon,
  TrophyCupIcon,
} from './GameIcons';

type HubTab = 'board' | 'skins' | 'settings';

interface HubModalProps {
  open: boolean;
  initialTab?: HubTab;
  level: number;
  coins: number;
  highScore: number;
  bestCombo: number;
  dailyStreak: number;
  activeSkin: TileSkinId;
  unlockedSkins: TileSkinId[];
  soundEnabled: boolean;
  hapticStrength: HapticStrength;
  emblemsEnabled: boolean;
  reminderEnabled?: boolean;
  leaderboard: LeaderboardEntry[];
  activeTheme: ThemeId;
  dailyDateKey: string;
  themeCfg: ThemeConfig;
  onSelectSkin: (id: TileSkinId) => boolean;
  onToggleSound: () => void;
  onSetHapticStrength: (strength: HapticStrength) => void;
  onToggleEmblems: () => void;
  onToggleReminder?: () => void;
  onResetRotation: () => void;
  onShareBest: () => void;
  onSyncCloud: () => Promise<'ok' | 'quota' | 'error'>;
  onDataDeleted?: () => void;
  onClose: () => void;
}

const RANK_STYLES = [
  { bg: 'linear-gradient(135deg, #ff9914 0%, #e06100 100%)', edge: '#9c3e00', color: '#ffffff' },
  { bg: 'linear-gradient(180deg, #b8c2d1 0%, #8391a6 100%)', edge: '#5c687a', color: '#ffffff' },
  { bg: 'linear-gradient(180deg, #dc9666 0%, #b0683a 100%)', edge: '#7a4523', color: '#ffffff' },
] as const;

export const HubModal: React.FC<HubModalProps> = ({
  open,
  initialTab = 'board',
  level,
  coins,
  highScore,
  bestCombo,
  dailyStreak,
  activeSkin,
  unlockedSkins,
  soundEnabled,
  hapticStrength,
  emblemsEnabled,
  reminderEnabled = false,
  leaderboard,
  activeTheme,
  dailyDateKey,
  themeCfg,
  onSelectSkin,
  onToggleSound,
  onSetHapticStrength,
  onToggleEmblems,
  onToggleReminder,
  onResetRotation,
  onShareBest,
  onSyncCloud,
  onDataDeleted,
  onClose,
}) => {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [boardMode, setBoardMode] = useState<GameMode>('classic');
  const [boardScope, setBoardScope] = useState<'local' | 'global'>('local');
  const [globalRows, setGlobalRows] = useState<GlobalLeaderboardRow[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalError, setGlobalError] = useState<'none' | 'quota' | 'offline'>('none');
  const [syncStatus, setSyncStatus] = useState<'idle' | 'busy' | 'ok' | 'error'>('idle');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteHint, setDeleteHint] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { user, authBusy, authError, signInWithGoogle, signOutUser, deleteAccountUser } =
    useFirebaseAuth();

  const loadGlobal = useCallback(async () => {
    const mode = boardMode === 'daily' ? 'daily' : 'classic';
    setGlobalLoading(true);
    setGlobalError('none');
    const res = await fetchGlobalLeaderboard(mode, mode === 'daily' ? dailyDateKey : undefined);
    setGlobalRows(res.rows);
    setGlobalError(res.error);
    setGlobalLoading(false);
  }, [boardMode, dailyDateKey]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setConfirmDelete(false);
      setDeleteHint(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (open && tab === 'board' && boardScope === 'global') {
      void loadGlobal();
    }
  }, [open, tab, boardScope, loadGlobal]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleManualSync = async () => {
    setSyncStatus('busy');
    const status = await onSyncCloud();
    setSyncStatus(status === 'ok' ? 'ok' : 'error');
    if (status === 'ok') {
      window.setTimeout(() => setSyncStatus('idle'), 2000);
    }
  };

  const handleSignInAndSync = async () => {
    const nextUser = await signInWithGoogle();
    if (nextUser) {
      setSyncStatus('busy');
      const status = await onSyncCloud();
      setSyncStatus(status === 'ok' ? 'ok' : 'idle');
      if (boardScope === 'global') void loadGlobal();
    }
  };

  const handleDeleteCloud = async () => {
    if (!confirmDelete) {
      setDeleteHint(null);
      setConfirmDelete(true);
      window.setTimeout(() => setConfirmDelete(false), 5000);
      return;
    }
    setSyncStatus('busy');
    setDeleteHint(null);
    await deleteCloudUserData(dailyDateKey);
    const res = await deleteAccountUser();
    setConfirmDelete(false);
    if (res === 'requires_recent_login') {
      setSyncStatus('idle');
      setDeleteHint('Cloud save cleared. Sign out & back in once to remove your login.');
      return;
    }
    if (res === 'error') {
      setSyncStatus('error');
      setDeleteHint('Could not finish account deletion. Try again when online.');
      return;
    }
    clearAllLocalGameData();
    setSyncStatus('idle');
    if (onDataDeleted) {
      onDataDeleted();
    } else {
      window.location.reload();
    }
  };

  const pal = getSheetPalette(themeCfg);
  const ranked = getRankedEntries(leaderboard, boardMode);
  const safeUserTag = buildSafeDisplayTag(user?.displayName);
  void activeTheme;

  const headerConfig =
    tab === 'board'
      ? {
          title: 'Hall of Fame',
          subtitle: boardScope === 'global' ? 'Global top 25' : 'Personal bests',
          icon: <TrophyCupIcon size={32} />,
          bg: 'linear-gradient(180deg, #ffce38 0%, #f57e0a 100%)',
          edge: '#b04900',
        }
      : tab === 'skins'
        ? {
            title: 'Tile Skins',
            subtitle: `${unlockedSkins.length}/${SKIN_ORDER.length} unlocked`,
            icon: <PaletteSparkIcon size={32} />,
            bg: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)',
            edge: '#4612a3',
          }
        : {
            title: 'Settings',
            subtitle: 'Audio, feel & cloud save',
            icon: <GearButtonIcon size={30} />,
            bg: 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)',
            edge: '#0b56ad',
          };

  return (
    <ModalShell
      open={open}
      title={headerConfig.title}
      subtitle={headerConfig.subtitle}
      icon={headerConfig.icon}
      headerBg={headerConfig.bg}
      headerEdge={headerConfig.edge}
      headerText={tab === 'settings' ? themeCfg.hudAccentText : '#ffffff'}
      ariaLabel="Hall of fame, skins, and settings"
      themeCfg={themeCfg}
      onClose={onClose}
    >
      {/* Labeled Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Menu sections"
        className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl"
        style={{ background: pal.surfaceAlt }}
      >
        {(
          [
            { id: 'board', icon: Trophy, label: 'Ranks' },
            { id: 'skins', icon: Sparkles, label: 'Skins' },
            { id: 'settings', icon: SlidersHorizontal, label: 'Settings' },
          ] as const
        ).map(({ id, icon: Icon, label }) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(id)}
              className="h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
              style={{
                background: selected ? pal.surface : 'transparent',
                color: selected ? themeCfg.hudAccent : themeCfg.hudMuted,
                boxShadow: selected ? '0 2px 6px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <Icon size={15} strokeWidth={selected ? 2.5 : 2} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HALL OF FAME (LOCAL + GLOBAL) */}
      {tab === 'board' && (
        <div className="flex flex-col gap-3">
          {/* Personal Best Stats Strip */}
          <div
            className="grid grid-cols-4 gap-1.5 p-2.5 rounded-2xl tabular-nums card-gloss"
            style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
          >
            <StatChip icon={<Trophy size={15} color="#e59a1a" />} value={highScore.toLocaleString()} label="Best" />
            <StatChip icon={<Layers size={15} color={themeCfg.hudAccent} />} value={level} label="Level" />
            <StatChip icon={<Zap size={15} color="#7c5ce0" />} value={`×${bestCombo}`} label="Combo" />
            <StatChip icon={<Flame size={15} color="#e59a1a" />} value={dailyStreak} label="Streak" />
          </div>

          {/* Local / Global + Share */}
          <div className="flex items-center gap-2">
            <div
              className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-xl"
              style={{ background: pal.surfaceAlt }}
            >
              <button
                type="button"
                onClick={() => setBoardScope('local')}
                aria-pressed={boardScope === 'local'}
                className="h-9 rounded-lg flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
                style={{
                  background: boardScope === 'local' ? pal.surface : 'transparent',
                  color: boardScope === 'local' ? themeCfg.hudText : themeCfg.hudMuted,
                  boxShadow: boardScope === 'local' ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Smartphone size={14} />
                <span>Local</span>
              </button>
              <button
                type="button"
                onClick={() => setBoardScope('global')}
                aria-pressed={boardScope === 'global'}
                className="h-9 rounded-lg flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
                style={{
                  background: boardScope === 'global' ? pal.surface : 'transparent',
                  color: boardScope === 'global' ? themeCfg.hudText : themeCfg.hudMuted,
                  boxShadow: boardScope === 'global' ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Globe size={14} />
                <span>Global</span>
              </button>
            </div>

            {boardScope === 'global' && (
              <button
                type="button"
                onClick={() => void loadGlobal()}
                disabled={globalLoading}
                aria-label="Refresh global leaderboard"
                className="btn-tactile w-11 h-11 rounded-xl flex items-center justify-center disabled:opacity-45 shrink-0"
                style={
                  {
                    background: pal.surfaceAlt,
                    color: themeCfg.hudText,
                    '--btn-edge': themeCfg.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,36,32,0.12)',
                  } as React.CSSProperties
                }
              >
                <RefreshCw size={15} className={globalLoading ? 'animate-spin' : undefined} />
              </button>
            )}

            <button
              type="button"
              onClick={onShareBest}
              aria-label="Share best score"
              className="btn-tactile h-11 px-3.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-extrabold shrink-0"
              style={
                {
                  background: themeCfg.hudAccent,
                  color: themeCfg.hudAccentText,
                  '--btn-edge': pal.accentEdge,
                } as React.CSSProperties
              }
            >
              <Share2 size={15} />
              <span>Share</span>
            </button>
          </div>

          {/* Classic / Daily Mode Switch */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-xl"
            style={{ background: pal.surfaceAlt }}
          >
            <button
              type="button"
              onClick={() => setBoardMode('classic')}
              aria-pressed={boardMode === 'classic'}
              className="h-9 rounded-lg flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
              style={{
                background: boardMode === 'classic' ? pal.surface : 'transparent',
                color: boardMode === 'classic' ? themeCfg.hudText : themeCfg.hudMuted,
                boxShadow: boardMode === 'classic' ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <Layers size={14} />
              <span>Classic</span>
            </button>
            <button
              type="button"
              onClick={() => setBoardMode('daily')}
              aria-pressed={boardMode === 'daily'}
              className="h-9 rounded-lg flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
              style={{
                background: boardMode === 'daily' ? pal.surface : 'transparent',
                color: boardMode === 'daily' ? themeCfg.hudText : themeCfg.hudMuted,
                boxShadow: boardMode === 'daily' ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <Calendar size={14} />
              <span>Daily</span>
            </button>
          </div>

          {/* Ranked Rows */}
          {boardScope === 'local' ? (
            ranked.length === 0 ? (
              <div
                className="rounded-2xl py-8 flex flex-col items-center justify-center gap-2"
                style={{ background: pal.surfaceAlt, color: themeCfg.hudMuted }}
              >
                <Trophy size={28} strokeWidth={1.6} />
                <span className="text-xs font-extrabold">No runs yet</span>
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[220px] overflow-y-auto no-scrollbar">
                {ranked.map((entry, idx) => (
                  <RankRow
                    key={entry.id}
                    idx={idx}
                    label={
                      entry.mode === 'daily'
                        ? entry.dateKey ?? 'Daily'
                        : `Level ${entry.level}`
                    }
                    combo={entry.bestCombo}
                    score={entry.score}
                    highlight={idx === 0}
                    pal={pal}
                    themeCfg={themeCfg}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="flex flex-col gap-2">
              {!user && (
                <button
                  type="button"
                  onClick={() => void handleSignInAndSync()}
                  disabled={authBusy}
                  className="btn-tactile btn-shine h-11 rounded-xl flex items-center justify-center gap-2 text-xs font-extrabold disabled:opacity-50"
                  style={
                    {
                      background: themeCfg.hudAccent,
                      color: themeCfg.hudAccentText,
                      '--btn-edge': pal.accentEdge,
                    } as React.CSSProperties
                  }
                >
                  <LogIn size={15} />
                  <span>Sign in to post your score</span>
                </button>
              )}

              {globalLoading ? (
                <div
                  className="rounded-2xl py-8 flex items-center justify-center gap-2 text-xs font-bold"
                  style={{ background: pal.surfaceAlt, color: themeCfg.hudMuted }}
                >
                  <RefreshCw size={18} className="animate-spin" />
                  <span>Loading ranks…</span>
                </div>
              ) : globalError !== 'none' ? (
                <div
                  className="rounded-2xl py-7 flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold"
                  style={{ background: pal.surfaceAlt, color: '#d98c0c' }}
                >
                  <CloudOff size={24} />
                  <span>
                    {globalError === 'quota' ? 'Daily sync limit reached' : 'Offline — try again later'}
                  </span>
                </div>
              ) : globalRows.length === 0 ? (
                <div
                  className="rounded-2xl py-8 flex flex-col items-center justify-center gap-2"
                  style={{ background: pal.surfaceAlt, color: themeCfg.hudMuted }}
                >
                  <Globe size={26} strokeWidth={1.6} />
                  <span className="text-xs font-extrabold">Be the first to claim #1</span>
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-[210px] overflow-y-auto no-scrollbar">
                  {globalRows.map((row, idx) => (
                    <RankRow
                      key={row.id}
                      idx={idx}
                      label={row.displayTag}
                      swatch={THEMES[row.themeId]?.hudAccent}
                      combo={row.bestCombo}
                      score={row.score}
                      highlight={user?.uid === row.ownerId}
                      pal={pal}
                      themeCfg={themeCfg}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 3D HEXAGON TILE SKINS */}
      {tab === 'skins' && (
        <div className="grid grid-cols-2 gap-3">
          {SKIN_ORDER.map((id) => {
            const skin = TILE_SKINS[id];
            const meta = SKIN_META[id];
            const unlocked = unlockedSkins.includes(id);
            const active = activeSkin === id;
            const canUnlock = coins >= skin.unlockCoins || level >= skin.unlockLevel;

            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSkin(id)}
                aria-label={`${meta.name} tile skin`}
                aria-pressed={active}
                className="btn-tactile relative flex flex-col items-center gap-1.5 p-3 rounded-2xl focus-visible:outline-2"
                style={
                  {
                    background: active ? pal.surface : pal.surfaceAlt,
                    border: active
                      ? `2.5px solid ${themeCfg.hudAccent}`
                      : `1.5px solid ${pal.border}`,
                    '--btn-edge': active
                      ? pal.accentEdge
                      : themeCfg.isDark
                        ? 'rgba(0,0,0,0.45)'
                        : 'rgba(28,36,32,0.12)',
                    opacity: unlocked || canUnlock ? 1 : 0.72,
                  } as React.CSSProperties
                }
              >
                <div className="flex items-center justify-center h-[78px]">
                  <HexStackPreview skinId={id} size={76} />
                </div>

                <div className="flex flex-col items-center">
                  <span className="text-sm font-extrabold leading-tight">
                    {meta.name}
                  </span>
                  <span
                    className="text-[11px] font-bold leading-tight"
                    style={{ color: themeCfg.hudMuted }}
                  >
                    {meta.finish}
                  </span>
                </div>

                <div className="w-full pt-1 flex items-center justify-between">
                  <span
                    className="text-[10px] font-bold tabular-nums"
                    style={{ color: themeCfg.hudMuted }}
                  >
                    Lvl {skin.unlockLevel}
                  </span>

                  {active ? (
                    <span
                      className="flex items-center gap-1 px-2 h-6 rounded-lg text-[10px] font-extrabold"
                      style={{
                        background: themeCfg.hudAccent,
                        color: themeCfg.hudAccentText,
                      }}
                    >
                      <Check size={11} strokeWidth={3} />
                      On
                    </span>
                  ) : unlocked ? (
                    <span
                      className="px-2 h-6 rounded-lg flex items-center text-[10px] font-extrabold"
                      style={{ background: pal.surface, color: themeCfg.hudText }}
                    >
                      Equip
                    </span>
                  ) : (
                    <span
                      className="flex items-center gap-1 px-2 h-6 rounded-lg text-[10px] font-extrabold tabular-nums text-white"
                      style={{
                        background: canUnlock ? pal.goldBg : 'rgba(100,110,120,0.55)',
                      }}
                    >
                      {canUnlock ? <Coins size={10} /> : <Lock size={10} />}
                      {skin.unlockCoins}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: CLEARLY LABELED SETTINGS & CLOUD SAVE */}
      {tab === 'settings' && (
        <div className="flex flex-col gap-2.5">
          {/* Haptic Intensity */}
          <div
            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl card-gloss"
            style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
          >
            <div className="flex items-center gap-2.5">
              <Vibrate size={18} style={{ color: themeCfg.hudAccent }} />
              <span className="text-xs font-extrabold">Haptics</span>
            </div>
            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-xl"
              style={{ background: pal.surface }}
              role="radiogroup"
              aria-label="Haptic intensity"
            >
              {(['off', 'light', 'strong'] as const).map((levelId) => {
                const selected = hapticStrength === levelId;
                return (
                  <button
                    key={levelId}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onSetHapticStrength(levelId)}
                    className="px-2.5 h-8 rounded-lg flex items-center justify-center text-[11px] font-extrabold capitalize transition-all active:scale-95"
                    style={{
                      background: selected ? themeCfg.hudAccent : 'transparent',
                      color: selected ? themeCfg.hudAccentText : themeCfg.hudMuted,
                    }}
                  >
                    {levelId}
                  </button>
                );
              })}
            </div>
          </div>

          <SettingsRow
            icon={soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            label="Sound effects"
            active={soundEnabled}
            themeCfg={themeCfg}
            onClick={onToggleSound}
          />

          <SettingsRow
            icon={<Shapes size={18} />}
            label="Colorblind emblems"
            active={emblemsEnabled}
            themeCfg={themeCfg}
            onClick={onToggleEmblems}
          />

          {onToggleReminder && (
            <SettingsRow
              icon={<Bell size={18} />}
              label="Daily streak reminder"
              active={reminderEnabled}
              themeCfg={themeCfg}
              onClick={onToggleReminder}
            />
          )}

          <button
            type="button"
            onClick={onResetRotation}
            className="btn-tactile flex items-center justify-between px-3.5 h-12 rounded-2xl"
            style={
              {
                background: pal.surfaceAlt,
                border: `1.5px solid ${pal.border}`,
                color: themeCfg.hudText,
                '--btn-edge': themeCfg.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,36,32,0.1)',
              } as React.CSSProperties
            }
          >
            <span className="flex items-center gap-2.5">
              <RotateCcw size={18} style={{ color: themeCfg.hudAccent }} />
              <span className="text-xs font-extrabold">Reset camera</span>
            </span>
            <span className="text-xs font-extrabold tabular-nums opacity-70">0°</span>
          </button>

          {/* Optional Cloud Save */}
          <div
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl card-gloss"
            style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
          >
            {user ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <Cloud size={18} style={{ color: '#1f8a59' }} />
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-extrabold truncate">{safeUserTag}</span>
                    <span className="text-[10px] font-bold opacity-65">Cloud synced</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleManualSync()}
                    disabled={syncStatus === 'busy'}
                    aria-label="Sync progress to cloud"
                    className="btn-tactile w-9 h-9 rounded-xl flex items-center justify-center text-white disabled:opacity-45"
                    style={
                      {
                        background:
                          syncStatus === 'ok'
                            ? pal.emeraldBg
                            : syncStatus === 'error'
                              ? '#c95c3f'
                              : themeCfg.hudAccent,
                        '--btn-edge': 'rgba(0,0,0,0.24)',
                      } as React.CSSProperties
                    }
                  >
                    {syncStatus === 'ok' ? (
                      <Check size={15} strokeWidth={3} />
                    ) : syncStatus === 'busy' ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Cloud size={15} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCloud()}
                    aria-label={confirmDelete ? 'Confirm delete account and data' : 'Delete account and data'}
                    title={confirmDelete ? 'Tap again to permanently delete account & data' : 'Delete account & data'}
                    className="btn-tactile w-9 h-9 rounded-xl flex items-center justify-center"
                    style={
                      {
                        background: confirmDelete ? '#c95c3f' : pal.surface,
                        color: confirmDelete ? '#ffffff' : themeCfg.hudMuted,
                        '--btn-edge': 'rgba(0,0,0,0.16)',
                      } as React.CSSProperties
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    disabled={authBusy}
                    aria-label="Sign out"
                    className="btn-tactile w-9 h-9 rounded-xl flex items-center justify-center"
                    style={
                      {
                        background: pal.surface,
                        color: themeCfg.hudText,
                        '--btn-edge': 'rgba(0,0,0,0.12)',
                      } as React.CSSProperties
                    }
                  >
                    <LogOut size={14} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  {authError !== 'none' ? (
                    <CloudOff size={18} style={{ color: '#d98c0c' }} />
                  ) : (
                    <Cloud size={18} style={{ color: themeCfg.hudAccent }} />
                  )}
                  <div className="flex flex-col">
                    <span className="text-xs font-extrabold">Cloud Save</span>
                    <span className="text-[10px] font-bold opacity-65">Optional backup</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignInAndSync()}
                  disabled={authBusy}
                  className="btn-tactile h-9 px-3.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-extrabold disabled:opacity-50"
                  style={
                    {
                      background: themeCfg.hudAccent,
                      color: themeCfg.hudAccentText,
                      '--btn-edge': pal.accentEdge,
                    } as React.CSSProperties
                  }
                >
                  <LogIn size={14} />
                  <span>Sign in</span>
                </button>
              </>
            )}
          </div>

          {(confirmDelete || deleteHint) && (
            <p
              className="text-[11px] font-bold px-2 leading-snug"
              style={{ color: '#c95c3f' }}
              role="status"
            >
              {deleteHint ?? 'Tap the trash icon again to permanently delete your account & all data.'}
            </p>
          )}

          {/* PWA / Install App */}
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="btn-tactile btn-shine flex items-center justify-center gap-2 h-12 rounded-2xl font-extrabold text-sm"
              style={
                {
                  background: themeCfg.hudAccent,
                  color: themeCfg.hudAccentText,
                  '--btn-edge': pal.accentEdge,
                } as React.CSSProperties
              }
            >
              <Download size={17} strokeWidth={2.5} />
              <span>Install App</span>
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowIOSGuide((v) => !v)}
                className="btn-tactile flex items-center justify-center gap-2 h-12 rounded-2xl font-extrabold text-sm"
                style={
                  {
                    background: themeCfg.hudAccent,
                    color: themeCfg.hudAccentText,
                    '--btn-edge': pal.accentEdge,
                  } as React.CSSProperties
                }
              >
                <PlusSquare size={17} />
                <span>Add to Home Screen</span>
              </button>
              {showIOSGuide && (
                <div
                  className="flex items-center justify-center gap-2.5 py-2.5 rounded-xl text-xs font-bold"
                  style={{ background: pal.surfaceAlt }}
                >
                  <Share size={16} style={{ color: themeCfg.hudAccent }} />
                  <span>Share → Add to Home Screen</span>
                </div>
              )}
            </div>
          )}

          {isInstalled && (
            <div
              className="flex items-center justify-center gap-2 h-11 rounded-2xl text-xs font-extrabold"
              style={{ background: 'rgba(46, 158, 107, 0.16)', color: '#1f8a59' }}
            >
              <Check size={16} strokeWidth={3} />
              <span>Installed on device</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2" aria-label="Legal and compliance pages">
            {(
              [
                { href: '/privacy.html', label: 'Privacy Policy' },
                { href: '/ads.html', label: 'Ads Disclosure' },
                { href: '/disclaimer.html', label: 'Disclaimer & Terms' },
                { href: '/data-retention.html', label: 'Data Retention' },
              ] as const
            ).map(({ href, label }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 h-10 px-2 rounded-xl text-[11px] font-extrabold transition-opacity hover:opacity-85"
                style={{
                  background: pal.surfaceAlt,
                  border: `1.5px solid ${pal.border}`,
                  color: themeCfg.hudMuted,
                }}
              >
                <FileText size={13} className="shrink-0" />
                <span className="truncate">{label}</span>
              </a>
            ))}
          </div>

          {/* Subtle close escape */}
          <button
            type="button"
            onClick={onClose}
            className="sr-only"
            aria-label="Done"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </ModalShell>
  );
};

const RankRow: React.FC<{
  idx: number;
  label: string;
  swatch?: string;
  combo: number;
  score: number;
  highlight: boolean;
  pal: ReturnType<typeof getSheetPalette>;
  themeCfg: ThemeConfig;
}> = ({ idx, label, swatch, combo, score, highlight, pal, themeCfg }) => {
  const medal = idx < 3 ? RANK_STYLES[idx] : null;
  return (
    <div
      className="flex items-center gap-2.5 px-3 py-2 rounded-2xl tabular-nums card-gloss"
      style={{
        background: highlight ? 'rgba(245, 185, 66, 0.14)' : pal.surfaceAlt,
        border: highlight ? '1.5px solid #e59a1a' : `1.5px solid ${pal.border}`,
      }}
    >
      <span
        className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0"
        style={{
          background: medal ? medal.bg : pal.surface,
          color: medal ? medal.color : themeCfg.hudMuted,
          boxShadow: medal ? `0 2px 0 ${medal.edge}` : 'none',
        }}
      >
        {idx + 1}
      </span>
      {swatch && (
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ background: swatch }}
          aria-hidden="true"
        />
      )}
      <span className="flex-1 min-w-0 truncate text-xs font-extrabold">{label}</span>
      <span
        className="text-xs font-extrabold px-1.5 py-0.5 rounded-lg"
        style={{ background: pal.surface, color: themeCfg.hudAccent }}
      >
        ×{combo}
      </span>
      <span className="min-w-[50px] text-right text-sm font-extrabold">
        {score.toLocaleString()}
      </span>
    </div>
  );
};

const StatChip: React.FC<{
  icon: React.ReactNode;
  value: string | number;
  label: string;
}> = ({ icon, value, label }) => (
  <div className="flex flex-col items-center gap-0.5 py-1">
    {icon}
    <span className="text-sm font-extrabold leading-tight">{value}</span>
    <span className="text-[10px] font-bold opacity-60 leading-none">{label}</span>
  </div>
);

const SettingsRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  active: boolean;
  themeCfg: ThemeConfig;
  onClick: () => void;
}> = ({ icon, label, active, themeCfg, onClick }) => {
  const pal = getSheetPalette(themeCfg);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="flex items-center justify-between px-3.5 h-12 rounded-2xl transition-transform active:scale-[0.98] card-gloss"
      style={{
        background: pal.surfaceAlt,
        border: `1.5px solid ${pal.border}`,
        color: themeCfg.hudText,
      }}
    >
      <span className="flex items-center gap-2.5">
        <span style={{ color: active ? themeCfg.hudAccent : themeCfg.hudMuted }}>
          {icon}
        </span>
        <span className="text-xs font-extrabold">{label}</span>
      </span>
      <span
        className="w-11 h-6 rounded-full flex items-center p-0.5 transition-colors"
        style={{
          background: active ? themeCfg.hudAccent : pal.surface,
          justifyContent: active ? 'flex-end' : 'flex-start',
          boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.16)',
        }}
        aria-hidden="true"
      >
        <span
          className="w-5 h-5 rounded-full shadow-sm"
          style={{ background: active ? '#ffffff' : themeCfg.hudMuted }}
        />
      </span>
    </button>
  );
};
