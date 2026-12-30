import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Flame,
  Minus,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Shield,
  Snowflake,
  Swords,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildDuelShareUrl,
  createHexaDuelRoom,
  HexaDuelClient,
} from '../game/hexaDuelClient';
import {
  DUEL_ALLOWED_EMOTES,
  DUEL_CODE_REGEX,
  HEXA_DUEL_MAX_SHIELDS,
  HEXA_DUEL_SHIELD_COST,
  type DuelCell,
  type HexaDuelEmoteId,
  type HexaDuelRoomSnapshot,
} from '../game/hexaDuelTypes';
import type { MultiplayerBoardCell } from '../game/HexaSceneEngine';
import { axialToWorld } from '../game/hexMath';
import {
  canClaimDailyInviteBonus,
  DAILY_INVITE_BONUS_COINS,
  getDuelDivision,
  loadDuelStats,
  markDailyInviteBonusClaimed,
  recordDuelResult,
  type DuelStats,
} from '../game/retention';
import type { ThemeConfig } from '../game/themes';
import { getSheetPalette } from './GameVisuals';
import { GoldCoinIcon, PvpSwordsIcon, TrophyCupIcon } from './GameIcons';
import {
  friendlyMpError,
  mpTileColor,
  MultiplayerEmoteBar,
  MultiplayerModeTabs,
  MultiplayerPodiumRow,
  MultiplayerRoomCodePill,
  renderMpEmoteIcon,
  RewardCoinPill,
} from './MultiplayerShared';

interface HexaDuelModalProps {
  open: boolean;
  initialRoomCode?: string | null;
  themeCfg: ThemeConfig;
  onEnter3DBoard: (
    cells: MultiplayerBoardCell[],
    bays: Array<number[] | null>,
    onPlace: (bayIndex: number, cellKey: string) => void
  ) => void;
  onSync3DBoard: (
    cells: MultiplayerBoardCell[],
    bays: Array<number[] | null>,
    opts?: { locked?: boolean }
  ) => void;
  onExit3DBoard: () => void;
  onOpenSkins: () => void;
  onAwardCoins: (amount: number) => void;
  onSwitchToCoinRush?: () => void;
  onClose: () => void;
}

export const HexaDuelModal: React.FC<HexaDuelModalProps> = ({
  open,
  initialRoomCode = null,
  themeCfg,
  onEnter3DBoard,
  onSync3DBoard,
  onExit3DBoard,
  onOpenSkins,
  onAwardCoins,
  onSwitchToCoinRush,
  onClose,
}) => {
  const clientRef = useRef<HexaDuelClient | null>(null);
  const entered3DRef = useRef(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline'>('idle');
  const [joinInput, setJoinInput] = useState('');
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<HexaDuelRoomSnapshot | null>(null);
  const [copiedPulse, setCopiedPulse] = useState(false);
  const [inviteBonusClaimed, setInviteBonusClaimed] = useState(() => !canClaimDailyInviteBonus());
  const [duelStats, setDuelStats] = useState<DuelStats>(() => loadDuelStats());
  const [lastTrophyDelta, setLastTrophyDelta] = useState<number>(0);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const rewardedMatchRef = useRef<string | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    kind: 'attack' | 'blocked' | 'shield' | 'clear';
    text: string;
    color: string;
  } | null>(null);
  const [emoteToast, setEmoteToast] = useState<{
    id: number;
    playerId: string;
    emote: HexaDuelEmoteId;
  } | null>(null);

  const onEnterRef = useRef(onEnter3DBoard);
  onEnterRef.current = onEnter3DBoard;
  const onSyncRef = useRef(onSync3DBoard);
  onSyncRef.current = onSync3DBoard;
  const onExitRef = useRef(onExit3DBoard);
  onExitRef.current = onExit3DBoard;

  const connectToRoom = (code: string) => {
    setErrorCode(null);
    rewardedMatchRef.current = null;
    if (!clientRef.current) {
      clientRef.current = new HexaDuelClient({
        onStatus: (st) => setStatus(st),
        onWelcome: (pid, snap) => {
          setMyPlayerId(pid);
          setRoom(snap);
        },
        onState: (snap) => setRoom(snap),
        onError: (c) => {
          setErrorCode(c);
          window.setTimeout(() => setErrorCode(null), 2800);
        },
      });
    }
    clientRef.current.connect(code);
  };

  useEffect(() => {
    if (!open) {
      clientRef.current?.disconnect();
      if (entered3DRef.current) {
        onExitRef.current();
        entered3DRef.current = false;
      }
      setStatus('idle');
      setRoom(null);
      setMyPlayerId(null);
      setErrorCode(null);
      rewardedMatchRef.current = null;
      return;
    }
    if (initialRoomCode && DUEL_CODE_REGEX.test(initialRoomCode)) {
      setJoinInput(initialRoomCode);
      connectToRoom(initialRoomCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialRoomCode]);

  const me = useMemo(
    () => room?.players.find((p) => p.id === myPlayerId) ?? null,
    [room, myPlayerId]
  );
  const opponent = useMemo(
    () => room?.players.find((p) => p.id !== myPlayerId) ?? null,
    [room, myPlayerId]
  );

  // Mount / sync live 3D WebGL board with player's equipped skin, belt & theme!
  useEffect(() => {
    if (!open || !room || !me) {
      if (entered3DRef.current) {
        onExitRef.current();
        entered3DRef.current = false;
      }
      return;
    }
    const cells: MultiplayerBoardCell[] = me.cells.map((c) => ({
      key: c.key,
      q: c.q,
      r: c.r,
      stack: c.stack,
      iceHp: c.iceHp,
    }));
    const locked = room.phase !== 'playing';
    if (!entered3DRef.current) {
      entered3DRef.current = true;
      onEnterRef.current(cells, me.bays, (bayIndex, cellKey) => {
        clientRef.current?.placeTile(bayIndex, cellKey);
      });
      if (locked) {
        onSyncRef.current(cells, me.bays, { locked: true });
      }
    } else {
      onSyncRef.current(cells, me.bays, { locked });
    }
  }, [open, room, me]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-label="Shop"]')) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(
    () => () => {
      clientRef.current?.disconnect();
      if (entered3DRef.current) {
        onExitRef.current();
        entered3DRef.current = false;
      }
    },
    []
  );

  useEffect(() => {
    const ev = room?.lastEvent;
    if (!ev) return;
    if (ev.kind === 'emote' && ev.emote) {
      setEmoteToast({ id: ev.id, playerId: ev.playerId, emote: ev.emote });
      const t = window.setTimeout(
        () => setEmoteToast((cur) => (cur?.id === ev.id ? null : cur)),
        1500
      );
      return () => window.clearTimeout(t);
    }
    if (ev.kind === 'attack' || ev.kind === 'blocked' || ev.kind === 'shield') {
      const label =
        ev.kind === 'attack'
          ? `Ice Attack +${ev.amount ?? 1}!`
          : ev.kind === 'blocked'
            ? 'Blocked with Shield!'
            : `Shield Ready (${ev.amount ?? 1})`;
      setToast({
        id: ev.id,
        kind: ev.kind,
        text: label,
        color:
          ev.kind === 'attack'
            ? 'linear-gradient(180deg, #42c9ff 0%, #0d7ec4 100%)'
            : ev.kind === 'blocked'
              ? 'linear-gradient(180deg, #4df070 0%, #15ad38 100%)'
              : 'linear-gradient(180deg, #ffce38 0%, #f5820a 100%)',
      });
      const t = window.setTimeout(
        () => setToast((cur) => (cur?.id === ev.id ? null : cur)),
        1500
      );
      return () => window.clearTimeout(t);
    }
  }, [room?.lastEvent?.id]);

  // Credit real Hexa Flow wallet payout on finished Duel
  useEffect(() => {
    if (!room || room.phase !== 'finished' || !myPlayerId) return;
    const matchKey = `${room.roomCode}-${room.players.map((p) => `${p.score}:${p.winStreak}`).join(',')}`;
    if (rewardedMatchRef.current === matchKey) return;
    rewardedMatchRef.current = matchKey;
    const wonMatch = room.winnerId === myPlayerId;
    const payout = wonMatch ? 80 : 25;
    const result = recordDuelResult(wonMatch);
    setDuelStats(result.stats);
    setLastTrophyDelta(result.delta);
    onAwardCoins(payout);
  }, [room, myPlayerId, onAwardCoins]);

  if (!open) return null;

  const pal = getSheetPalette(themeCfg);

  const handleCreateDuel = async () => {
    setErrorCode(null);
    setStatus('connecting');
    const code = await createHexaDuelRoom();
    if (!code) {
      setStatus('offline');
      setErrorCode('offline');
      return;
    }
    setJoinInput(code);
    connectToRoom(code);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinInput.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(cleaned)) {
      setErrorCode('invalid_room');
      return;
    }
    connectToRoom(cleaned);
  };

  const handleShareDuel = async () => {
    if (!room) return;
    const shareUrl = buildDuelShareUrl(room.roomCode);
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Hexa Flow · Hexa Duel',
          text: `Challenge me in Hexa Duel #${room.roomCode}!`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopiedPulse(true);
      if (canClaimDailyInviteBonus()) {
        markDailyInviteBonusClaimed();
        setInviteBonusClaimed(true);
        onAwardCoins(DAILY_INVITE_BONUS_COINS);
      }
      window.setTimeout(() => setCopiedPulse(false), 1500);
    } catch {
      // dismissed
    }
  };

  const timerPct = room ? Math.max(0, Math.min(1, room.timeLeftSec / Math.max(1, room.durationSec))) : 1;
  const botCount = room ? room.players.filter((p) => p.isBot).length : 0;
  const canBuyShield = Boolean(
    me &&
      me.coins >= HEXA_DUEL_SHIELD_COST &&
      me.shields < HEXA_DUEL_MAX_SHIELDS &&
      room?.phase === 'playing'
  );
  const won = Boolean(room && room.phase === 'finished' && room.winnerId === myPlayerId);
  const payout = won ? 80 : 25;

  /* ========================================================================
   * FULL-SCREEN LIVE 3D 1v1 DUEL HUD (NO POPUP BOX — EXACT SAME FEEL AS SOLO!)
   * ======================================================================== */
  if (room && room.phase === 'playing' && me) {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between">
        {/* Top Floating Arcade Duel Bar */}
        <header className="safe-top px-3 flex flex-col gap-2">
          <div className="max-w-[520px] w-full mx-auto flex items-center justify-between gap-2">
            {/* Exit + Room Code */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Leave Hexa Duel"
                className="arcade-square w-11 h-11 rounded-[14px] flex items-center justify-center text-white"
                style={
                  {
                    background: 'linear-gradient(180deg, #ff6378 0%, #d91c38 100%)',
                    border: '2.5px solid #ffd9df',
                    '--key-edge': '#8a0c20',
                  } as React.CSSProperties
                }
              >
                <ArrowLeft size={20} strokeWidth={3} />
              </button>
              <MultiplayerRoomCodePill
                roomCode={room.roomCode}
                copied={copiedPulse}
                onCopy={handleShareDuel}
              />
            </div>

            {/* Center Countdown Capsule */}
            <div className="flex flex-col items-center gap-1 flex-1 min-w-[84px] max-w-[132px]">
              <div
                className="h-9 w-full px-3 rounded-full flex items-center justify-center gap-1.5 font-extrabold text-sm tabular-nums text-white"
                style={{
                  background:
                    room.timeLeftSec <= 15
                      ? 'linear-gradient(180deg, #ff5964 0%, #c91c2b 100%)'
                      : 'linear-gradient(180deg, #1b3668 0%, #0d1d3d 100%)',
                  border: '2.5px solid #ffffff',
                  boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.35), 0 4px 10px rgba(10,24,62,0.28)',
                }}
              >
                <Clock size={14} strokeWidth={2.6} />
                <span>{room.timeLeftSec <= 15 ? `2× ${room.timeLeftSec}s` : `${room.timeLeftSec}s`}</span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden p-0.5" style={{ background: 'rgba(13,29,61,0.75)' }}>
                <div
                  className="h-full rounded-full origin-left transition-transform duration-500 ease-linear"
                  style={{
                    background: room.timeLeftSec <= 15 ? '#ff5964' : '#ffcf2b',
                    transform: `scaleX(${Math.max(0.03, timerPct)})`,
                  }}
                />
              </div>
              {room.timeLeftSec > 0 && room.timeLeftSec <= 15 && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide text-white animate-pulse shadow-sm" style={{ background: '#ff3b5c' }}>
                  2× Score Rush!
                </span>
              )}
            </div>

            {/* Live Skins / Worlds Button */}
            <button
              type="button"
              onClick={onOpenSkins}
              aria-label="Change tile skin, belt, or world theme"
              className="pointer-events-auto arcade-square w-11 h-11 rounded-[14px] flex items-center justify-center text-white shrink-0"
              style={
                {
                  background: 'linear-gradient(180deg, #b87aff 0%, #732ce8 100%)',
                  border: '2.5px solid #f0e0ff',
                  '--key-edge': '#4612a3',
                } as React.CSSProperties
              }
            >
              <Palette size={19} strokeWidth={2.5} />
            </button>
          </div>

          {/* Floating VS Scoreboard Row */}
          <div className="max-w-[520px] w-full mx-auto flex items-stretch gap-2">
            {/* My Score / Coins / Shield Button */}
            <div
              className="pointer-events-auto flex-1 rounded-2xl px-2.5 py-1.5 flex items-center justify-between gap-2 tabular-nums card-gloss"
              style={{
                background: themeCfg.isDark ? 'rgba(13,32,82,0.92)' : 'rgba(255,255,255,0.95)',
                border: `2.5px solid ${me.color}`,
                color: themeCfg.hudText,
                boxShadow: '0 4px 12px rgba(10,24,62,0.2)',
              }}
            >
              <div className="flex flex-col leading-tight">
                <span className="text-[11px] font-extrabold flex items-center gap-1">
                  <Trophy size={12} style={{ color: me.color }} />
                  {me.score}
                </span>
                <span className="text-[11px] font-bold flex items-center gap-0.5">
                  <GoldCoinIcon size={12} />
                  {me.coins}
                </span>
              </div>
              <button
                type="button"
                disabled={!canBuyShield}
                onClick={() => clientRef.current?.buyShield()}
                aria-label={`Buy shield for ${HEXA_DUEL_SHIELD_COST} match coins`}
                className="btn-tactile h-8 px-2.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 disabled:opacity-45 shrink-0"
                style={
                  {
                    background: canBuyShield
                      ? pal.emeraldBg
                      : me.shields > 0
                        ? 'linear-gradient(180deg, #42c9ff 0%, #0d7ec4 100%)'
                        : pal.surfaceAlt,
                    color: canBuyShield || me.shields > 0 ? '#ffffff' : themeCfg.hudMuted,
                    '--btn-edge': canBuyShield ? pal.emeraldEdge : 'rgba(0,0,0,0.18)',
                  } as React.CSSProperties
                }
              >
                <Shield size={12} strokeWidth={2.6} />
                <span>{me.shields > 0 ? `×${me.shields}` : HEXA_DUEL_SHIELD_COST}</span>
              </button>
            </div>

            {/* Opponent Score + Live Mini-Radar */}
            {opponent && (
              <div
                className="relative flex-1 rounded-2xl px-2.5 py-1.5 flex items-center justify-between gap-2 tabular-nums card-gloss"
                style={{
                  background: themeCfg.isDark ? 'rgba(13,32,82,0.92)' : 'rgba(255,255,255,0.95)',
                  border: `2.5px solid ${opponent.color}`,
                  color: themeCfg.hudText,
                  boxShadow: '0 4px 12px rgba(10,24,62,0.2)',
                }}
                aria-label={`Opponent score ${opponent.score}`}
              >
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="text-[10px] font-extrabold opacity-75 truncate flex items-center gap-1">
                    {opponent.isBot && <Bot size={10} />}
                    Rival
                  </span>
                  <span className="text-xs font-extrabold flex items-center gap-1">
                    <Trophy size={12} style={{ color: opponent.color }} />
                    {opponent.score}
                  </span>
                </div>
                <MiniRadarSvg cells={opponent.cells} themeCfg={themeCfg} />
                {emoteToast?.playerId === opponent.id && (
                  <span
                    className="absolute -bottom-3 right-1 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-md animate-celebrate-pop border-2 border-white z-20"
                    style={{ background: opponent.color }}
                  >
                    {renderMpEmoteIcon(emoteToast.emote, 13)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Floating Ice Attack / Shield Toast */}
          {toast && (
            <div className="flex justify-center">
              <div
                className="px-4 h-8 rounded-full font-extrabold text-xs flex items-center gap-1.5 text-white border-2 border-white shadow-lg animate-celebrate-pop"
                style={{ background: toast.color }}
              >
                {toast.kind === 'attack' ? <Snowflake size={13} /> : <Shield size={13} />}
                <span>{toast.text}</span>
              </div>
            </div>
          )}
        </header>

        {/* Bottom Translucent Arcade Reaction Dock */}
        <footer className="safe-bottom px-3 flex flex-col items-center gap-1.5">
          <div
            className="pointer-events-auto max-w-[392px] w-full rounded-[26px] p-2"
            style={{
              background: themeCfg.isDark ? 'rgba(14, 34, 84, 0.78)' : 'rgba(255, 255, 255, 0.56)',
              border: `2px solid ${themeCfg.isDark ? 'rgba(98, 178, 255, 0.42)' : 'rgba(255, 255, 255, 0.85)'}`,
              boxShadow: '0 10px 24px rgba(12, 32, 86, 0.22)',
            }}
          >
            <MultiplayerEmoteBar
              emotes={DUEL_ALLOWED_EMOTES}
              onSend={(em) => clientRef.current?.sendEmote(em)}
            />
          </div>
          <span
            className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full"
            style={{
              color: themeCfg.isDark ? '#e6f0ff' : themeCfg.hudText,
              textShadow: themeCfg.isDark
                ? '0 1px 4px rgba(0,0,0,0.7)'
                : '0 1px 0 rgba(255,255,255,0.9)',
            }}
          >
            Clear stacks to freeze your rival&apos;s hexes!
          </span>
        </footer>
      </div>
    );
  }

  /* ========================================================================
   * FULL-SCREEN CREATE / JOIN / LOBBY / PODIUM OVER LIVE 3D WORLD
   * ======================================================================== */
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between p-3 safe-top safe-bottom animate-scrim-fade"
      style={{ background: room ? 'rgba(10, 16, 36, 0.28)' : 'rgba(10, 16, 36, 0.36)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Multiplayer Hexa Duel"
    >
      {/* Top Action Strip */}
      <div className="max-w-[440px] w-full mx-auto flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenSkins}
          className="btn-tactile h-10 px-3.5 rounded-full font-extrabold text-xs text-white flex items-center gap-1.5"
          style={
            {
              background: 'linear-gradient(180deg, #b87aff 0%, #732ce8 100%)',
              border: '2px solid #f2e5ff',
              '--btn-edge': '#4612a3',
            } as React.CSSProperties
          }
        >
          <Palette size={15} strokeWidth={2.5} />
          <span>Skins & Worlds</span>
        </button>

        <div className="flex items-center gap-1.5">
          {(status === 'offline' || status === 'reconnecting') && (
            <span
              className="w-10 h-10 rounded-full flex items-center justify-center bg-amber-500/90 border-2 border-white text-white"
              aria-label={status}
            >
              <WifiOff size={16} strokeWidth={2.5} />
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Hexa Duel"
            className="w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-90 text-white"
            style={{
              background: 'linear-gradient(180deg, #ff6378 0%, #d91c38 100%)',
              border: '2.5px solid #ffd9df',
              boxShadow: '0 3px 0 #8a0c20, 0 5px 10px rgba(0,0,0,0.24)',
            }}
          >
            <X size={18} strokeWidth={3.2} />
          </button>
        </div>
      </div>

      {/* Main Glossy Panel */}
      <div className="flex-1 flex items-center justify-center py-2 overflow-y-auto no-scrollbar">
        <div
          className="w-full max-w-[412px] rounded-[32px] overflow-hidden flex flex-col animate-sheet-up"
          style={{
            background: pal.surface,
            border: `4px solid ${pal.border}`,
            boxShadow: `${pal.shadow}, 0 8px 0 rgba(12, 36, 92, 0.24)`,
            color: themeCfg.hudText,
          }}
        >
          {/* Full-width Crisp Ribbon Header */}
          <div
            className="relative px-4 py-3.5 flex items-center justify-between gap-2 overflow-hidden text-white"
            style={{
              background: 'linear-gradient(180deg, #ff6d59 0%, #d92638 100%)',
              boxShadow: 'inset 0 3px 0 rgba(255,255,255,0.48), 0 4px 0 #8a0f1c',
            }}
          >
            <div className="pointer-events-none absolute -left-6 -top-12 w-44 h-44 rounded-full sunburst-rays opacity-75" aria-hidden="true" />
            <div className="relative flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white/25 border-2 border-white/65 shrink-0">
                <PvpSwordsIcon size={30} />
              </div>
              <div className="flex flex-col">
                <h2 className="font-extrabold text-[1.22rem] leading-tight" style={{ textShadow: '0 2px 0 rgba(0,0,0,0.25)' }}>
                  Hexa Duel
                </h2>
                <span className="text-[11px] font-extrabold opacity-95 leading-tight">
                  {room
                    ? room.phase === 'lobby'
                      ? `Lobby · ${room.players.length}/2 players`
                      : won
                        ? 'Duel Victory!'
                        : 'Great duel — rematch?'
                    : '1v1 live ice-attack showdown'}
                </span>
              </div>
            </div>
            {room && (
              <div className="relative">
                <MultiplayerRoomCodePill
                  roomCode={room.roomCode}
                  copied={copiedPulse}
                  onCopy={handleShareDuel}
                />
              </div>
            )}
          </div>

          <div className="p-4 flex flex-col gap-3">
            {errorCode && (
              <div
                className="rounded-2xl px-3 py-2 flex items-center gap-2 text-xs font-extrabold"
                style={{
                  background: 'rgba(229, 57, 53, 0.14)',
                  border: '1.5px solid rgba(229, 57, 53, 0.42)',
                  color: '#c62828',
                }}
                role="alert"
              >
                <AlertCircle size={15} className="shrink-0" />
                <span>{friendlyMpError(errorCode)}</span>
              </div>
            )}

            {/* CREATE / JOIN */}
            {!room && (
              <>
                <MultiplayerModeTabs
                  active="hexa_duel"
                  themeCfg={themeCfg}
                  onSelectCoinRush={onSwitchToCoinRush}
                />

                {/* Glossy Division League Crest & W-L Record */}
                {(() => {
                  const div = getDuelDivision(duelStats.trophies);
                  const prevMin = div.minTrophies;
                  const nextCap = div.nextAt ?? Math.max(500, duelStats.trophies);
                  const pct = div.nextAt
                    ? Math.min(100, Math.round(((duelStats.trophies - prevMin) / Math.max(1, nextCap - prevMin)) * 100))
                    : 100;
                  return (
                    <div
                      className="rounded-2xl px-3 py-2 flex items-center gap-2.5 card-gloss"
                      style={{
                        background: pal.surfaceAlt,
                        border: `2px solid ${div.color}`,
                      }}
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 border-2 border-white/75"
                        style={{ background: div.gradient, boxShadow: `0 2px 0 ${div.edge}` }}
                      >
                        <Trophy size={17} fill="currentColor" />
                      </span>
                      <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center justify-between text-[11px] font-extrabold">
                          <span>{div.name} League</span>
                          <span className="tabular-nums opacity-80">
                            {duelStats.trophies} 🏆 · {duelStats.wins}W-{duelStats.losses}L
                          </span>
                        </div>
                        <div
                          className="w-full h-1.5 rounded-full overflow-hidden"
                          style={{ background: 'rgba(13,29,61,0.14)' }}
                        >
                          <div
                            className="h-full rounded-full origin-left transition-transform duration-500"
                            style={{
                              width: '100%',
                              background: div.gradient,
                              transform: `scaleX(${Math.max(0.08, pct / 100)})`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div
                  className="rounded-[22px] p-3.5 flex items-center justify-between gap-2 card-gloss"
                  style={{ background: pal.surfaceAlt, border: `2px solid ${pal.border}` }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-10 h-10 rounded-xl text-white flex items-center justify-center border-2 border-white shadow-sm"
                      style={{ background: 'linear-gradient(180deg, #42c9ff 0%, #0d7ec4 100%)' }}
                    >
                      <Snowflake size={19} strokeWidth={2.5} />
                    </span>
                    <span className="text-xs font-black opacity-55">VS</span>
                    <span
                      className="w-10 h-10 rounded-xl text-white flex items-center justify-center border-2 border-white shadow-sm"
                      style={{ background: 'linear-gradient(180deg, #4df070 0%, #15ad38 100%)' }}
                    >
                      <Shield size={19} strokeWidth={2.5} />
                    </span>
                  </div>
                  <RewardCoinPill amount={80} label="Win" />
                </div>

                <p className="text-xs font-bold opacity-75 text-center leading-snug px-1">
                  Play full-screen 3D with your equipped <strong>Tile Skin</strong>, <strong>Conveyor</strong> & <strong>World</strong>!
                </p>

                <button
                  type="button"
                  onClick={handleCreateDuel}
                  disabled={status === 'connecting'}
                  className="btn-tactile btn-shine w-full h-14 rounded-2xl font-extrabold text-base text-white flex items-center justify-center gap-2 disabled:opacity-60"
                  style={
                    {
                      background: 'linear-gradient(180deg, #ff6d59 0%, #d92638 100%)',
                      '--btn-edge': '#8a0f1c',
                      textShadow: '0 2px 0 rgba(0,0,0,0.22)',
                    } as React.CSSProperties
                  }
                >
                  <Swords size={19} strokeWidth={2.6} />
                  <span>{status === 'connecting' ? 'Creating duel...' : 'Create Duel'}</span>
                </button>

                <div className="flex items-center gap-2 px-2">
                  <span className="flex-1 h-px opacity-15" style={{ background: themeCfg.hudText }} />
                  <span className="text-[11px] font-extrabold opacity-55 uppercase tracking-wider">
                    or join with code
                  </span>
                  <span className="flex-1 h-px opacity-15" style={{ background: themeCfg.hudText }} />
                </div>

                <form onSubmit={handleJoinSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    maxLength={5}
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="CODE"
                    aria-label="5-character duel code"
                    className="flex-1 h-12 px-4 rounded-2xl font-extrabold text-base tracking-[0.22em] text-center uppercase focus-visible:outline-2"
                    style={{
                      background: pal.surfaceAlt,
                      border: `2px solid ${pal.border}`,
                      color: themeCfg.hudText,
                    }}
                  />
                  <button
                    type="submit"
                    disabled={joinInput.length !== 5 || status === 'connecting'}
                    className="btn-tactile h-12 px-5 rounded-2xl font-extrabold text-sm text-white flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
                    style={
                      {
                        background: pal.goldBg,
                        '--btn-edge': pal.goldEdge,
                      } as React.CSSProperties
                    }
                  >
                    <Play size={16} fill="currentColor" />
                    <span>Join</span>
                  </button>
                </form>
              </>
            )}

            {/* LOBBY */}
            {room && room.phase === 'lobby' && (
              <>
                <div className="relative grid grid-cols-2 gap-3 items-center">
                  {[0, 1].map((idx) => {
                    const p = room.players[idx];
                    const isMe = p?.id === myPlayerId;
                    return (
                      <div
                        key={p ? p.id : `slot-${idx}`}
                        className="h-26 rounded-[22px] px-3 flex flex-col items-center justify-center gap-1.5 card-gloss"
                        style={{
                          background: p ? (isMe ? pal.surface : pal.surfaceAlt) : pal.surfaceAlt,
                          border: isMe
                            ? `2.5px solid ${themeCfg.hudAccent}`
                            : p
                              ? `2.5px solid ${p.color}`
                              : `2px dashed ${pal.border}`,
                          opacity: p ? 1 : 0.72,
                        }}
                      >
                        <div
                          className="w-11 h-11 rounded-2xl flex items-center justify-center text-white"
                          style={{ background: p ? p.color : 'rgba(120,140,180,0.35)' }}
                        >
                          {p ? (p.isBot ? <Bot size={21} /> : <Swords size={20} />) : <Plus size={20} />}
                        </div>
                        <span className="text-xs font-extrabold truncate max-w-full">
                          {p ? (isMe ? 'You' : p.tag) : 'Waiting...'}
                        </span>
                      </div>
                    );
                  })}
                  <span
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-black text-white border-2 border-white shadow-md pointer-events-none"
                    style={{ background: 'linear-gradient(180deg, #ffce38 0%, #f57e0a 100%)' }}
                  >
                    VS
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => clientRef.current?.addBot()}
                    disabled={room.players.length >= 2}
                    className="btn-tactile flex-1 h-11 rounded-2xl font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45"
                    style={
                      {
                        background: pal.surfaceAlt,
                        border: `2px solid ${pal.border}`,
                        color: themeCfg.hudText,
                        '--btn-edge': 'rgba(18,52,118,0.16)',
                      } as React.CSSProperties
                    }
                  >
                    <Plus size={15} strokeWidth={2.8} />
                    <Bot size={16} />
                    <span>Play vs Bot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => clientRef.current?.removeBot()}
                    disabled={botCount === 0}
                    className="btn-tactile h-11 px-3.5 rounded-2xl font-extrabold text-xs flex items-center justify-center gap-1 disabled:opacity-40"
                    style={
                      {
                        background: pal.surfaceAlt,
                        border: `2px solid ${pal.border}`,
                        color: themeCfg.hudText,
                        '--btn-edge': 'rgba(18,52,118,0.16)',
                      } as React.CSSProperties
                    }
                  >
                    <Minus size={15} strokeWidth={2.8} />
                    <span>Remove</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareDuel}
                    className="btn-tactile h-11 px-3.5 rounded-2xl font-extrabold text-xs text-white flex items-center justify-center gap-1.5 shrink-0"
                    style={
                      {
                        background: copiedPulse
                          ? pal.emeraldBg
                          : 'linear-gradient(180deg, #42b8ff 0%, #1076f5 100%)',
                        '--btn-edge': copiedPulse ? pal.emeraldEdge : '#094ea8',
                      } as React.CSSProperties
                    }
                  >
                    {copiedPulse ? <Check size={14} strokeWidth={3} /> : <Share2 size={14} />}
                    <span>{copiedPulse ? 'Copied' : 'Invite'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => clientRef.current?.startMatch()}
                  disabled={room.players.length < 2}
                  className="btn-tactile btn-shine w-full h-14 rounded-2xl font-extrabold text-base text-white flex items-center justify-center gap-2 disabled:opacity-45"
                  style={
                    {
                      background: 'linear-gradient(180deg, #ff6d59 0%, #d92638 100%)',
                      '--btn-edge': '#8a0f1c',
                      textShadow: '0 2px 0 rgba(0,0,0,0.22)',
                    } as React.CSSProperties
                  }
                >
                  <Play size={20} fill="currentColor" />
                  <span>{room.players.length < 2 ? 'Add a rival to start' : 'Start Duel!'}</span>
                </button>
              </>
            )}

            {/* FINISHED PODIUM */}
            {room && room.phase === 'finished' && (
              <>
                <div className="flex flex-col items-center gap-2 pb-1">
                  <div className="animate-gentle-bob">
                    {won ? <TrophyCupIcon size={58} /> : <PvpSwordsIcon size={52} />}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <RewardCoinPill amount={payout} label="Reward" />
                    {(() => {
                      const div = getDuelDivision(duelStats.trophies);
                      return (
                        <span
                          className="inline-flex items-center gap-1 h-8 px-3 rounded-full font-extrabold text-xs tabular-nums text-white"
                          style={{
                            background: div.gradient,
                            border: '2px solid rgba(255,255,255,0.75)',
                            boxShadow: `0 2px 0 ${div.edge}`,
                          }}
                        >
                          <Trophy size={12} fill="currentColor" />
                          <span>
                            {div.name} ({lastTrophyDelta >= 0 ? `+${lastTrophyDelta}` : lastTrophyDelta})
                          </span>
                        </span>
                      );
                    })()}
                    {me && me.winStreak > 0 && (
                      <span
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-full font-extrabold text-xs tabular-nums text-white"
                        style={{
                          background: 'linear-gradient(180deg, #ff7940 0%, #d92b22 100%)',
                          border: '2px solid #ffd6c2',
                          boxShadow: '0 2px 0 #8a140e',
                        }}
                      >
                        <Flame size={13} fill="currentColor" />
                        <span>{me.winStreak} streak</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="w-full flex flex-col gap-2">
                  {[...room.players]
                    .sort((a, b) => b.score - a.score || b.clears - a.clears)
                    .map((p, idx) => (
                      <MultiplayerPodiumRow
                        key={p.id}
                        rank={idx}
                        name={p.tag}
                        isMe={p.id === myPlayerId}
                        isBot={p.isBot}
                        color={p.color}
                        value={p.score}
                        valueIcon={<Trophy size={14} style={{ color: p.color }} />}
                        extraBadge={
                          <span
                            className="flex items-center gap-0.5 px-2 h-6 rounded-lg text-[11px] font-extrabold"
                            style={{ background: 'rgba(13,126,196,0.14)', color: '#0d7ec4' }}
                          >
                            <Snowflake size={11} />
                            {p.attacksSent}
                          </span>
                        }
                        themeCfg={themeCfg}
                      />
                    ))}
                </div>

                <div className="flex items-center gap-2.5 w-full pt-1">
                  <button
                    type="button"
                    onClick={handleShareDuel}
                    className="btn-tactile h-12 px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-1.5 shrink-0"
                    style={
                      {
                        background: copiedPulse ? pal.emeraldBg : pal.surfaceAlt,
                        color: copiedPulse ? '#ffffff' : themeCfg.hudText,
                        border: `2px solid ${copiedPulse ? '#8affab' : pal.border}`,
                        '--btn-edge': copiedPulse ? pal.emeraldEdge : 'rgba(18,52,118,0.16)',
                      } as React.CSSProperties
                    }
                  >
                    {copiedPulse ? <Check size={17} strokeWidth={3} /> : <Share2 size={17} />}
                    <span>
                      {copiedPulse
                        ? 'Copied'
                        : inviteBonusClaimed
                          ? 'Share'
                          : `Invite +${DAILY_INVITE_BONUS_COINS}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      rewardedMatchRef.current = null;
                      clientRef.current?.rematch();
                    }}
                    className="btn-tactile btn-shine flex-1 h-12 rounded-2xl font-extrabold text-base text-white flex items-center justify-center gap-2"
                    style={
                      {
                        background: won
                          ? pal.emeraldBg
                          : 'linear-gradient(180deg, #ff6d59 0%, #d92638 100%)',
                        '--btn-edge': won ? pal.emeraldEdge : '#8a0f1c',
                        textShadow: '0 2px 0 rgba(0,0,0,0.22)',
                      } as React.CSSProperties
                    }
                  >
                    <RotateCcw size={18} strokeWidth={2.8} />
                    <span>{won ? 'Defend Streak!' : 'Revenge!'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom spacer */}
      <div className="h-2" aria-hidden="true" />
    </div>
  );
};

const MiniRadarSvg: React.FC<{ cells: DuelCell[]; themeCfg: ThemeConfig }> = ({
  cells,
  themeCfg,
}) => (
  <svg
    viewBox="0 0 64 56"
    className="w-12 h-10 shrink-0 rounded-lg p-0.5"
    style={{
      background: themeCfg.isDark ? 'rgba(0,12,42,0.55)' : 'rgba(17,42,82,0.08)',
    }}
    aria-hidden="true"
  >
    {cells.map((c) => {
      const w = axialToWorld(c.q, c.r, 1);
      const x = 32 + w.x * 5.2;
      const y = 28 + w.z * 4.4;
      const top = c.stack[c.stack.length - 1];
      const fill =
        c.iceHp > 0
          ? '#42c9ff'
          : c.stack.length > 0
            ? mpTileColor(top, themeCfg)
            : themeCfg.hudBg;
      return (
        <circle
          key={c.key}
          cx={x}
          cy={y}
          r={c.stack.length > 0 || c.iceHp > 0 ? 3.2 : 2.3}
          fill={fill}
          opacity={c.stack.length > 0 || c.iceHp > 0 ? 1 : 0.48}
        />
      );
    })}
  </svg>
);
