import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Flame,
  Layers,
  LogIn,
  LogOut,
  Shield,
  Trophy,
  User,
} from 'lucide-react';
import {
  AVATAR_PALETTE,
  getDuelDivision,
  loadDuelStats,
  sanitizePlayerName,
  type PlayerProfile,
} from '../game/retention';
import type { ThemeConfig } from '../game/themes';
import { useFirebaseAuth, type AuthErrorCode } from '../hooks/useFirebaseAuth';
import { getSheetPalette, ModalShell } from './GameVisuals';
import hexaFlowIcon from '../assets/images/hexa_flow_icon_1798625901988.jpg';

interface ProfileModalProps {
  open: boolean;
  profile: PlayerProfile;
  level: number;
  highScore: number;
  winStreak: number;
  dailyStreak: number;
  streakFreezes: number;
  themeCfg: ThemeConfig;
  onSaveProfile: (next: PlayerProfile) => void;
  onSyncCloud: () => Promise<'ok' | 'quota' | 'error'>;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  profile,
  level,
  highScore,
  winStreak,
  dailyStreak,
  streakFreezes,
  themeCfg,
  onSaveProfile,
  onSyncCloud,
  onClose,
}) => {
  const { user, authReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError } =
    useFirebaseAuth();
  const [nameInput, setNameInput] = useState(profile.name);
  const [colorChoice, setColorChoice] = useState(profile.avatarColor);
  const [savedPulse, setSavedPulse] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'ok' | 'error'>('idle');

  const getAuthErrorHint = (code: AuthErrorCode): string => {
    switch (code) {
      case 'popup_blocked':
        return 'Popup was blocked by the browser. Allow popups or keep playing as guest.';
      case 'unauthorized_domain':
        return 'This domain needs to be added to Firebase Authorized Domains. Guest play still works.';
      case 'provider_disabled':
        return 'Enable Google Sign-In in Firebase Console to sync. Guest play still works.';
      case 'network':
        return 'You appear offline. Progress stays saved on this device.';
      default:
        return 'Guest play still works! Cloud sign-in was cancelled or unavailable.';
    }
  };

  useEffect(() => {
    if (open) {
      setNameInput(profile.name);
      setColorChoice(profile.avatarColor);
      setAuthMsg(null);
      setSavedPulse(false);
      clearAuthError();
    }
  }, [open, profile.name, profile.avatarColor, clearAuthError]);

  const pal = getSheetPalette(themeCfg);
  const duelStats = loadDuelStats();
  const division = getDuelDivision(duelStats.trophies);
  const initials = sanitizePlayerName(nameInput).slice(0, 2).toUpperCase();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizePlayerName(nameInput);
    onSaveProfile({ name: cleaned, avatarColor: colorChoice });
    setNameInput(cleaned);
    setSavedPulse(true);
    window.setTimeout(() => setSavedPulse(false), 1400);
  };

  const handleGoogleSignIn = async () => {
    setAuthMsg(null);
    const signedUser = await signInWithGoogle();
    if (!signedUser) {
      return;
    }
    setSyncState('syncing');
    const s = await onSyncCloud();
    setSyncState(s === 'ok' ? 'ok' : 'error');
  };

  return (
    <ModalShell
      open={open}
      title="Player Profile"
      subtitle={user ? 'Cloud synced account' : 'Guest profile · Instant play'}
      icon={
        <img
          src={hexaFlowIcon}
          alt=""
          className="w-8 h-8 rounded-lg object-cover border border-white/70"
        />
      }
      headerBg="linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)"
      headerEdge="#0b56ad"
      ariaLabel="Player profile"
      themeCfg={themeCfg}
      onClose={onClose}
    >
      {/* Avatar + Name Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl p-3.5 flex flex-col gap-3 card-gloss"
        style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-extrabold text-xl shrink-0 border-2 border-white shadow-md"
            style={{ background: colorChoice }}
            aria-hidden="true"
          >
            {initials || <User size={24} />}
          </div>
          <div className="flex-1 flex flex-col gap-1 min-w-0">
            <label
              htmlFor="hexa-player-name"
              className="text-[11px] font-extrabold opacity-75"
            >
              Display Name
            </label>
            <input
              id="hexa-player-name"
              type="text"
              maxLength={16}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Enter your name"
              className="h-10 px-3 rounded-xl font-extrabold text-sm outline-none w-full"
              style={{
                background: pal.surface,
                border: `2px solid ${pal.border}`,
                color: themeCfg.hudText,
              }}
            />
          </div>
        </div>

        {/* Avatar Color Swatches */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {AVATAR_PALETTE.map((hex) => {
              const selected = colorChoice === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColorChoice(hex)}
                  aria-label={`Select avatar color ${hex}`}
                  className="w-7 h-7 rounded-full transition-transform active:scale-90 flex items-center justify-center"
                  style={{
                    background: hex,
                    border: selected ? '2.5px solid #ffffff' : '1.5px solid rgba(0,0,0,0.12)',
                    boxShadow: selected ? `0 0 0 2px ${hex}` : undefined,
                  }}
                >
                  {selected && <Check size={13} color="#ffffff" strokeWidth={3} />}
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            className="btn-tactile h-9 px-3.5 rounded-xl font-extrabold text-xs text-white flex items-center gap-1"
            style={
              {
                background: savedPulse ? pal.emeraldBg : 'linear-gradient(180deg, #4ec6ff 0%, #1485ff 100%)',
                '--btn-edge': savedPulse ? pal.emeraldEdge : '#0b56ad',
              } as React.CSSProperties
            }
          >
            {savedPulse ? (
              <>
                <Check size={14} strokeWidth={3} />
                <span>Saved</span>
              </>
            ) : (
              <span>Save</span>
            )}
          </button>
        </div>
      </form>

      {/* Player Stats Grid */}
      <div className="grid grid-cols-2 gap-2">
        <StatChip
          icon={<Layers size={15} style={{ color: '#1485ff' }} />}
          label="Level"
          value={String(level)}
          pal={pal}
        />
        <StatChip
          icon={<Trophy size={15} style={{ color: '#e59a1a' }} />}
          label="Best Score"
          value={highScore.toLocaleString()}
          pal={pal}
        />
        <StatChip
          icon={<Flame size={15} style={{ color: '#f97316' }} />}
          label="Daily / Win Streak"
          value={`${dailyStreak}d · ${winStreak}w`}
          pal={pal}
        />
        <StatChip
          icon={<Shield size={15} style={{ color: '#0ea5e9' }} />}
          label="Duel League"
          value={`${division.name} (${streakFreezes}🛡)`}
          pal={pal}
        />
      </div>

      {/* Optional Non-Blocking Cloud Account / Google Sign-In */}
      <div
        className="rounded-2xl p-3 flex flex-col gap-2 card-gloss"
        style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{
                background: user
                  ? pal.emeraldBg
                  : 'linear-gradient(180deg, #94a3b8 0%, #64748b 100%)',
              }}
            >
              <Cloud size={18} />
            </span>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-extrabold truncate">
                {user ? user.displayName || user.email || 'Signed in' : 'Optional Cloud Sync'}
              </span>
              <span className="text-[10px] font-bold opacity-75">
                {user
                  ? syncState === 'ok'
                    ? 'Progress synced!'
                    : 'Back up across devices'
                  : 'Play freely as guest or sign in anytime'}
              </span>
            </div>
          </div>

          {authReady && (
            user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="btn-tactile h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 shrink-0 disabled:opacity-50"
                style={
                  {
                    background: pal.surface,
                    color: themeCfg.hudText,
                    border: `1.5px solid ${pal.border}`,
                    '--btn-edge': 'rgba(0,0,0,0.14)',
                  } as React.CSSProperties
                }
              >
                <LogOut size={13} />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="btn-tactile h-9 px-3 rounded-xl text-xs font-extrabold text-white flex items-center gap-1 shrink-0 disabled:opacity-50"
                style={
                  {
                    background: 'linear-gradient(180deg, #b073ff 0%, #732ce8 100%)',
                    '--btn-edge': '#4612a3',
                  } as React.CSSProperties
                }
              >
                <LogIn size={13} />
                <span>{authBusy ? 'Opening…' : 'Google Sign in'}</span>
              </button>
            )
          )}
        </div>
        {(authMsg || (authError !== 'none' && authError !== 'popup_closed')) && (
          <p className="text-[10px] font-bold opacity-80 leading-snug">
            {authMsg ?? getAuthErrorHint(authError)}
          </p>
        )}
      </div>
    </ModalShell>
  );
};

const StatChip: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  pal: ReturnType<typeof getSheetPalette>;
}> = ({ icon, label, value, pal }) => (
  <div
    className="rounded-xl px-2.5 py-2 flex items-center gap-2 card-gloss"
    style={{ background: pal.surfaceAlt, border: `1.5px solid ${pal.border}` }}
  >
    <span className="shrink-0">{icon}</span>
    <div className="flex flex-col leading-tight min-w-0">
      <span className="text-[10px] font-bold opacity-65 truncate">{label}</span>
      <span className="text-xs font-extrabold tabular-nums truncate">{value}</span>
    </div>
  </div>
);
