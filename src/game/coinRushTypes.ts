export type CoinRushPhase = 'lobby' | 'playing' | 'finished';
export type CoinRushEmoteId = 'clap' | 'fire' | 'crown' | 'bolt';

export const COIN_RUSH_DURATION_SEC = 60;
export const COIN_RUSH_FINAL_RUSH_SEC = 15;
export const COIN_RUSH_MAX_PLAYERS = 4;
export const COIN_RUSH_COLOR_COUNT = 4;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{5}$/;

export const PLAYER_AVATAR_COLORS = [
  '#d95f4a', // Coral
  '#3b828e', // Teal
  '#d99a2b', // Amber
  '#7a5c88', // Plum
] as const;

export const ALLOWED_EMOTES: readonly CoinRushEmoteId[] = [
  'clap',
  'fire',
  'crown',
  'bolt',
] as const;

export interface CoinRushPlayer {
  id: string;
  tag: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  coins: number;
  clears: number;
  bestCombo: number;
  isHost: boolean;
}

export interface CoinRushCell {
  key: string;
  q: number;
  r: number;
  stack: number[];
  golden: boolean;
  lastBy?: string;
}

export interface CoinRushEventBanner {
  id: number;
  kind: 'place' | 'clear' | 'bomb' | 'emote' | 'join' | 'timeout';
  playerId: string;
  playerColor: string;
  amount?: number;
  combo?: number;
  golden?: boolean;
  cellKey?: string;
  emote?: CoinRushEmoteId;
}

export interface CoinRushRoomSnapshot {
  roomCode: string;
  phase: CoinRushPhase;
  players: CoinRushPlayer[];
  cells: CoinRushCell[];
  bays: Array<number[] | null>;
  timeLeftSec: number;
  durationSec: number;
  goldenKeys: string[];
  lastEvent: CoinRushEventBanner | null;
  winnerId: string | null;
}

export type CoinRushClientMsg =
  | { type: 'join'; roomCode: string; playerId?: string }
  | { type: 'addBot' }
  | { type: 'removeBot' }
  | { type: 'start' }
  | { type: 'rematch' }
  | { type: 'place'; bayIndex: number; cellKey: string }
  | { type: 'emote'; emote: CoinRushEmoteId }
  | { type: 'ping' };

export type CoinRushServerMsg =
  | { type: 'welcome'; playerId: string; room: CoinRushRoomSnapshot }
  | { type: 'state'; room: CoinRushRoomSnapshot }
  | { type: 'error'; code: string }
  | { type: 'pong' };
