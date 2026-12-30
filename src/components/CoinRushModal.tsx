import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Crown,
  Minus,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildRoomShareUrl,
  CoinRushClient,
  createCoinRushRoom,
} from '../game/coinRushClient';
import {
  ALLOWED_EMOTES,
  COIN_RUSH_MAX_PLAYERS,
  ROOM_CODE_REGEX,
  type CoinRushEmoteId,
  type CoinRushRoomSnapshot,
} from '../game/coinRushTypes';
import type { MultiplayerBoardCell } from '../game/HexaSceneEngine';
import type { ThemeConfig } from '../game/themes';
import { getSheetPalette } from './GameVisuals';
import { GoldCoinIcon, TrophyCupIcon } from './GameIcons';
import {
  friendlyMpError,
  MultiplayerEmoteBar,
  MultiplayerModeTabs,
  MultiplayerPodiumRow,
  MultiplayerRoomCodePill,
  renderMpEmoteIcon,
  RewardCoinPill,
} from './MultiplayerShared';

interface CoinRushModalProps {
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
  onSwitchToDuel?: () => void;
  onClose: () => void;
}

export const CoinRushModal: React.FC<CoinRushModalProps> = ({
  open,
  initialRoomCode = null,
  themeCfg,
  onEnter3DBoard,
  onSync3DBoard,
  onExit3DBoard,
  onOpenSkins,
  onAwardCoins,
  onSwitchToDuel,
  onClose,
}) => {
  const clientRef = useRef<CoinRushClient | null>(null);
  const entered3DRef = useRef(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline'>('idle');
  const [joinInput, setJoinInput] = useState('');
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<CoinRushRoomSnapshot | null>(null);
  const [copiedPulse, setCopiedPulse] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const rewardedMatchRef = useRef<string | null>(null);
  const [lastEmoteToast, setLastEmoteToast] = useState<{
    id: number;
    playerId: string;
    emote: CoinRushEmoteId;
    color: string;
  } | null>(null);
  const [lastCoinToast, setLastCoinToast] = useState<{
    id: number;
    text: string;
    color: string;
    golden: boolean;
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
      clientRef.current = new CoinRushClient({
        onStatus: (st) => setStatus(st),
        onWelcome: (pid, snap) => {
          setMyPlayerId(pid);
          setRoom(snap);
        },
        onState: (snap) => {
          setRoom(snap);
        },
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
    if (initialRoomCode && ROOM_CODE_REGEX.test(initialRoomCode)) {
      setJoinInput(initialRoomCode);
      connectToRoom(initialRoomCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialRoomCode]);

  // Mount / sync live 3D WebGL board with player's equipped skin, belt & theme!
  useEffect(() => {
    if (!open || !room) {
      if (entered3DRef.current) {
        onExitRef.current();
        entered3DRef.current = false;
      }
      return;
    }
    const cells: MultiplayerBoardCell[] = room.cells.map((c) => ({
      key: c.key,
      q: c.q,
      r: c.r,
      stack: c.stack,
      golden: c.golden,
      iceHp: 0,
    }));
    const locked = room.phase !== 'playing';
    if (!entered3DRef.current) {
      entered3DRef.current = true;
      onEnterRef.current(cells, room.bays, (bayIndex, cellKey) => {
        clientRef.current?.placeTile(bayIndex, cellKey);
      });
      if (locked) {
        onSyncRef.current(cells, room.bays, { locked: true });
      }
    } else {
      onSyncRef.current(cells, room.bays, { locked });
    }
  }, [open, room]);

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
      setLastEmoteToast({ id: ev.id, playerId: ev.playerId, emote: ev.emote, color: ev.playerColor });
      const t = window.setTimeout(() => {
        setLastEmoteToast((cur) => (cur?.id === ev.id ? null : cur));
      }, 1600);
      return () => window.clearTimeout(t);
    }
    if ((ev.kind === 'clear' || ev.kind === 'bomb') && ev.amount) {
      const label = ev.golden ? `+${ev.amount} (2× Bonus!)` : `+${ev.amount} coins`;
      setLastCoinToast({ id: ev.id, text: label, color: ev.playerColor, golden: Boolean(ev.golden) });
      const t = window.setTimeout(() => {
        setLastCoinToast((cur) => (cur?.id === ev.id ? null : cur));
      }, 1450);
      return () => window.clearTimeout(t);
    }
  }, [room?.lastEvent?.id]);

  // Pay real Coin Rush reward once per finished match
  useEffect(() => {
    if (!room || room.phase !== 'finished' || !myPlayerId) return;
    const matchKey = `${room.roomCode}-${room.players.map((p) => p.coins).join(',')}-${room.winnerId}`;
    if (rewardedMatchRef.current === matchKey) return;
    rewardedMatchRef.current = matchKey;

    const ranked = [...room.players].sort((a, b) => b.coins - a.coins || b.clears - a.clears);
    const myRank = ranked.findIndex((p) => p.id === myPlayerId);
    const payout = myRank === 0 ? 60 : myRank === 1 ? 35 : 20;
    onAwardCoins(payout);
  }, [room, myPlayerId, onAwardCoins]);

  const sortedPlayers = useMemo(() => {
    if (!room) return [];
    return [...room.players].sort((a, b) => b.coins - a.coins || b.clears - a.clears);
  }, [room]);

  if (!open) return null;

  const pal = getSheetPalette(themeCfg);

  const handleCreateRoom = async () => {
    setErrorCode(null);
    setStatus('connecting');
    const code = await createCoinRushRoom();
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
    if (!ROOM_CODE_REGEX.test(cleaned)) {
      setErrorCode('invalid_room');
      return;
    }
    connectToRoom(cleaned);
  };

  const handleShareRoom = async () => {
    if (!room) return;
    const shareUrl = buildRoomShareUrl(room.roomCode);
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Hexa Flow · Coin Rush',
          text: `Join my Coin Rush room #${room.roomCode}!`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopiedPulse(true);
      window.setTimeout(() => setCopiedPulse(false), 1500);
    } catch {
      // dismissed
    }
  };

  const botCount = room ? room.players.filter((p) => p.isBot).length : 0;
  const myRank = sortedPlayers.findIndex((p) => p.id === myPlayerId);
  const matchPayout = myRank === 0 ? 60 : myRank === 1 ? 35 : 20;
  const timerPct = room ? Math.max(0, Math.min(1, room.timeLeftSec / Math.max(1, room.durationSec))) : 1;

  /* ========================================================================
   * FULL-SCREEN LIVE 3D MATCH HUD (NO POPUP BOX — EXACT SAME FEEL AS SOLO!)
   * ======================================================================== */
  if (room && room.phase === 'playing') {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between">
        {/* Floating Top Arcade Bar */}
        <header className="safe-top px-3 flex flex-col gap-2">
          <div className="max-w-[520px] w-full mx-auto flex items-center justify-between gap-2">
            {/* Exit + Room Code */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Leave Coin Rush match"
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
                onCopy={handleShareRoom}
              />
            </div>

            {/* Center Dark Capsule Countdown Timer */}
            <div className="flex flex-col items-center gap-1 flex-1 min-w-[92px] max-w-[148px]">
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
                    background:
                      room.timeLeftSec <= 15
                        ? 'linear-gradient(90deg, #ff5964, #ff9638)'
                        : 'linear-gradient(90deg, #27d3ff, #ffcf2b)',
                    transform: `scaleX(${Math.max(0.02, timerPct)})`,
                  }}
                />
              </div>
              {room.timeLeftSec > 0 && room.timeLeftSec <= 15 && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide text-white animate-pulse shadow-sm" style={{ background: '#ff3b5c' }}>
                  2× Coins Rush!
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

          {/* Compact Ranked Player Coin Strip */}
          <div className="max-w-[520px] w-full mx-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {sortedPlayers.map((p, idx) => {
              const isMe = p.id === myPlayerId;
              const emoteHere = lastEmoteToast?.playerId === p.id ? lastEmoteToast.emote : null;
              return (
                <div
                  key={p.id}
                  className="relative flex items-center justify-between gap-1 h-9 px-2 rounded-xl tabular-nums card-gloss"
                  style={{
                    background: themeCfg.isDark ? 'rgba(13,32,82,0.92)' : 'rgba(255,255,255,0.95)',
                    border: isMe ? `2.5px solid ${p.color}` : `1.5px solid ${pal.border}`,
                    color: themeCfg.hudText,
                    boxShadow: '0 3px 8px rgba(10,24,62,0.2)',
                  }}
                >
                  <span className="flex items-center gap-1 min-w-0">
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center text-white shrink-0"
                      style={{ background: idx === 0 && p.coins > 0 ? '#f5980a' : p.color }}
                    >
                      {idx === 0 && p.coins > 0 ? (
                        <Crown size={11} strokeWidth={2.6} />
                      ) : p.isBot ? (
                        <Bot size={11} />
                      ) : (
                        <span className="text-[10px] font-extrabold">{idx + 1}</span>
                      )}
                    </span>
                    <span className="text-[11px] font-extrabold truncate">
                      {isMe ? 'You' : p.tag.split(' ')[0]}
                    </span>
                  </span>
                  <span className="font-extrabold text-xs flex items-center gap-0.5 shrink-0">
                    <GoldCoinIcon size={13} />
                    {p.coins}
                  </span>
                  {emoteHere && (
                    <span
                      className="absolute -bottom-3 -right-1 w-7 h-7 rounded-full flex items-center justify-center shadow-md animate-celebrate-pop border-2 border-white z-20"
                      style={{ background: p.color, color: '#ffffff' }}
                      aria-hidden="true"
                    >
                      {renderMpEmoteIcon(emoteHere, 13)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Floating Coin Burst / Event Toast */}
          {lastCoinToast && (
            <div className="flex justify-center">
              <div
                className="px-4 h-8 rounded-full font-extrabold text-xs tabular-nums flex items-center gap-1.5 text-white border-2 border-white shadow-lg animate-celebrate-pop"
                style={{
                  background: lastCoinToast.golden
                    ? 'linear-gradient(180deg, #ffce38 0%, #f5820a 100%)'
                    : lastCoinToast.color,
                }}
              >
                <GoldCoinIcon size={15} />
                <span>{lastCoinToast.text}</span>
              </div>
            </div>
          )}
        </header>

        {/* Bottom Translucent Arcade Reaction Dock (matches normal game dock!) */}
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
              emotes={ALLOWED_EMOTES}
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
            Drag a 3D stack from the belt onto an open hex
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
      aria-label="Multiplayer Coin Rush"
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
            aria-label="Close Coin Rush"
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
          {/* Full-width Crisp Ribbon Header (Zero Truncation!) */}
          <div
            className="relative px-4 py-3.5 flex items-center justify-between gap-2 overflow-hidden text-white"
            style={{
              background: 'linear-gradient(180deg, #ffce38 0%, #f5820a 100%)',
              boxShadow: 'inset 0 3px 0 rgba(255,255,255,0.48), 0 4px 0 #b04900',
            }}
          >
            <div className="pointer-events-none absolute -left-6 -top-12 w-44 h-44 rounded-full sunburst-rays opacity-75" aria-hidden="true" />
            <div className="relative flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white/25 border-2 border-white/65 shrink-0">
                <TrophyCupIcon size={30} />
              </div>
              <div className="flex flex-col">
                <h2 className="font-extrabold text-[1.22rem] leading-tight" style={{ textShadow: '0 2px 0 rgba(0,0,0,0.25)' }}>
                  Coin Rush
                </h2>
                <span className="text-[11px] font-extrabold opacity-95 leading-tight">
                  {room
                    ? room.phase === 'lobby'
                      ? `Lobby · ${room.players.length}/${COIN_RUSH_MAX_PLAYERS} ready`
                      : myRank === 0
                        ? '1st Place Champion!'
                        : `Finished #${myRank + 1}`
                    : '4-player shared 3D board race'}
                </span>
              </div>
            </div>
            {room && (
              <div className="relative">
                <MultiplayerRoomCodePill
                  roomCode={room.roomCode}
                  copied={copiedPulse}
                  onCopy={handleShareRoom}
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
                  active="coin_rush"
                  themeCfg={themeCfg}
                  onSelectDuel={onSwitchToDuel}
                />

                <div
                  className="rounded-[22px] p-3.5 flex items-center justify-between gap-3 card-gloss"
                  style={{ background: pal.surfaceAlt, border: `2px solid ${pal.border}` }}
                >
                  <div className="flex items-center -space-x-2">
                    {['#ff4d5a', '#1696ff', '#ffb314', '#9c36ff'].map((col, i) => (
                      <span
                        key={i}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white border-2 border-white shadow-sm"
                        style={{ background: col }}
                      >
                        {i === 0 ? <Crown size={16} strokeWidth={2.5} /> : <Users size={15} />}
                      </span>
                    ))}
                  </div>
                  <RewardCoinPill amount={60} label="1st" />
                </div>

                <p className="text-xs font-bold opacity-75 text-center leading-snug px-1">
                  Uses your equipped <strong>Tile Skin</strong>, <strong>Conveyor</strong> & <strong>World</strong> in full-screen 3D!
                </p>

                <button
                  type="button"
                  onClick={handleCreateRoom}
                  disabled={status === 'connecting'}
                  className="btn-tactile btn-shine w-full h-14 rounded-2xl font-extrabold text-base text-white flex items-center justify-center gap-2 disabled:opacity-60"
                  style={
                    {
                      background: pal.emeraldBg,
                      '--btn-edge': pal.emeraldEdge,
                      textShadow: '0 2px 0 rgba(0,0,0,0.22)',
                    } as React.CSSProperties
                  }
                >
                  <Plus size={21} strokeWidth={3} />
                  <span>{status === 'connecting' ? 'Creating room...' : 'Create Room'}</span>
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
                    aria-label="5-character room code"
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
                <div className="grid grid-cols-2 gap-2.5">
                  {Array.from({ length: COIN_RUSH_MAX_PLAYERS }).map((_, idx) => {
                    const p = room.players[idx];
                    const isMe = p?.id === myPlayerId;
                    return (
                      <div
                        key={p ? p.id : `empty-${idx}`}
                        className="h-[68px] rounded-2xl px-3 flex items-center gap-2.5 card-gloss"
                        style={{
                          background: p ? (isMe ? pal.surface : pal.surfaceAlt) : pal.surfaceAlt,
                          border: isMe
                            ? `2.5px solid ${themeCfg.hudAccent}`
                            : p
                              ? `2px solid ${p.color}`
                              : `2px dashed ${pal.border}`,
                          opacity: p ? 1 : 0.72,
                        }}
                      >
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ background: p ? p.color : 'rgba(120,140,180,0.35)' }}
                        >
                          {p ? (p.isBot ? <Bot size={19} /> : <Users size={18} />) : <Plus size={18} />}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-extrabold truncate">
                            {p ? (isMe ? 'You' : p.tag) : 'Open slot'}
                          </span>
                          <span className="flex items-center gap-1 text-[10px] font-bold opacity-70">
                            {p?.isHost && <Crown size={11} style={{ color: '#e69b00' }} />}
                            {p ? (p.isBot ? 'Bot Player' : p.isHost ? 'Host' : 'Ready') : 'Invite or bot'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => clientRef.current?.addBot()}
                    disabled={room.players.length >= COIN_RUSH_MAX_PLAYERS}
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
                    <span>Add Bot</span>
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
                    onClick={handleShareRoom}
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
                      background: pal.emeraldBg,
                      '--btn-edge': pal.emeraldEdge,
                      textShadow: '0 2px 0 rgba(0,0,0,0.22)',
                    } as React.CSSProperties
                  }
                >
                  <Play size={20} fill="currentColor" />
                  <span className="tabular-nums">
                    {room.players.length < 2
                      ? 'Add a friend or bot to start'
                      : `Start Match (${room.players.length}/${COIN_RUSH_MAX_PLAYERS})`}
                  </span>
                </button>
              </>
            )}

            {/* FINISHED PODIUM */}
            {room && room.phase === 'finished' && (
              <>
                <div className="flex flex-col items-center gap-2 pb-1">
                  <div className="animate-gentle-bob">
                    <TrophyCupIcon size={58} />
                  </div>
                  <RewardCoinPill amount={matchPayout} label="Bonus" />
                </div>

                <div className="w-full flex flex-col gap-2">
                  {sortedPlayers.map((p, idx) => (
                    <MultiplayerPodiumRow
                      key={p.id}
                      rank={idx}
                      name={p.tag}
                      isMe={p.id === myPlayerId}
                      isBot={p.isBot}
                      color={p.color}
                      value={p.coins}
                      valueIcon={<GoldCoinIcon size={15} />}
                      themeCfg={themeCfg}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2.5 w-full pt-1">
                  <button
                    type="button"
                    onClick={handleShareRoom}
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
                    <span>{copiedPulse ? 'Copied' : 'Share'}</span>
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
                        background: pal.emeraldBg,
                        '--btn-edge': pal.emeraldEdge,
                        textShadow: '0 2px 0 rgba(0,0,0,0.22)',
                      } as React.CSSProperties
                    }
                  >
                    <RotateCcw size={18} strokeWidth={2.8} />
                    <span>Play Again</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom spacer for vertical balance */}
      <div className="h-2" aria-hidden="true" />
    </div>
  );
};
