export type HexaDuelPhase = 'lobby' | 'playing' | 'finished';
export type HexaDuelEmoteId = 'clap' | 'fire' | 'crown' | 'bolt';

export const HEXA_DUEL_DURATION_SEC = 60;
export const HEXA_DUEL_FINAL_RUSH_SEC = 15;
export const HEXA_DUEL_COLOR_COUNT = 4;
export const HEXA_DUEL_MAX_PLAYERS = 2;
export const HEXA_DUEL_SHIELD_COST = 15;
export const HEXA_DUEL_MAX_SHIELDS = 3;
export const DUEL_CODE_REGEX = /^[A-Z0-9]{5}$/;

export const DUEL_AVATAR_COLORS = ['#d95f4a', '#3b828e'] as const;

export const DUEL_ALLOWED_EMOTES: readonly HexaDuelEmoteId[] = [
  'clap',
  'fire',
  'crown',
  'bolt',
] as const;

export interface DuelCell {
  key: string;
  q: number;
  r: number;
  stack: number[];
  iceHp: number;
}

export interface DuelPlayerSnapshot {
  id: string;
  tag: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  coins: number;
  score: number;
  clears: number;
  bestCombo: number;
  winStreak: number;
  shields: number;
  attacksSent: number;
  rushActive: boolean;
  isHost: boolean;
  cells: DuelCell[];
  bays: Array<number[] | null>;
}

export interface DuelEventBanner {
  id: number;
  kind: 'attack' | 'blocked' | 'shield' | 'clear' | 'bomb' | 'emote' | 'join' | 'timeout';
  playerId: string;
  targetId?: string;
  playerColor: string;
  amount?: number;
  combo?: number;
  emote?: HexaDuelEmoteId;
}

export interface HexaDuelRoomSnapshot {
  roomCode: string;
  phase: HexaDuelPhase;
  players: DuelPlayerSnapshot[];
  timeLeftSec: number;
  durationSec: number;
  lastEvent: DuelEventBanner | null;
  winnerId: string | null;
}

export type HexaDuelClientMsg =
  | { type: 'join'; roomCode: string; playerId?: string }
  | { type: 'addBot' }
  | { type: 'removeBot' }
  | { type: 'start' }
  | { type: 'rematch' }
  | { type: 'place'; bayIndex: number; cellKey: string }
  | { type: 'buyShield' }
  | { type: 'emote'; emote: HexaDuelEmoteId }
  | { type: 'ping' };

export type HexaDuelServerMsg =
  | { type: 'welcome'; playerId: string; room: HexaDuelRoomSnapshot }
  | { type: 'state'; room: HexaDuelRoomSnapshot }
  | { type: 'error'; code: string }
  | { type: 'pong' };
