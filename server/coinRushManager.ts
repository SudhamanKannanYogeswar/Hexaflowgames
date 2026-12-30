import crypto from 'crypto';
import type { WebSocket } from 'ws';
import { planCascade } from '../src/game/gameLogic.ts';
import { hexKey } from '../src/game/hexMath.ts';
import {
  ALLOWED_EMOTES,
  COIN_RUSH_COLOR_COUNT,
  COIN_RUSH_DURATION_SEC,
  COIN_RUSH_MAX_PLAYERS,
  PLAYER_AVATAR_COLORS,
  ROOM_CODE_REGEX,
  type CoinRushCell,
  type CoinRushEmoteId,
  type CoinRushEventBanner,
  type CoinRushPhase,
  type CoinRushPlayer,
  type CoinRushRoomSnapshot,
  type CoinRushServerMsg,
} from '../src/game/coinRushTypes.ts';
import { BOMB_COLOR, WILD_COLOR, type HexCellData } from '../src/game/types.ts';

interface InternalPlayer extends CoinRushPlayer {
  ws: WebSocket | null;
  lastActionMs: number;
  actionCountInWindow: number;
  botCooldownMs?: number;
}

interface InternalRoom {
  code: string;
  phase: CoinRushPhase;
  players: InternalPlayer[];
  cells: Map<string, CoinRushCell>;
  bays: Array<number[] | null>;
  goldenKeys: string[];
  timeLeftSec: number;
  endsAtMs: number;
  lastEvent: CoinRushEventBanner | null;
  eventCounter: number;
  winnerId: string | null;
  lastActivityMs: number;
  spawnCounter: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const BOT_TAGS = ['BOT 01', 'BOT 02', 'BOT 03'] as const;

function randomInt(max: number): number {
  return crypto.randomInt(0, max);
}

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    }
    if (!existing.has(code) && ROOM_CODE_REGEX.test(code)) {
      return code;
    }
  }
  return crypto.randomBytes(3).toString('hex').slice(0, 5).toUpperCase();
}

function create19HexCoords(): Array<{ q: number; r: number }> {
  const coords: Array<{ q: number; r: number }> = [];
  const radius = 2;
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= radius) {
        coords.push({ q, r });
      }
    }
  }
  return coords;
}

const SHARED_BOARD_COORDS = create19HexCoords();

export class CoinRushManager {
  private rooms = new Map<string, InternalRoom>();
  private socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();
  private tickHandle: NodeJS.Timeout;

  constructor() {
    this.tickHandle = setInterval(() => this.onTick(), 1000);
  }

  public dispose(): void {
    clearInterval(this.tickHandle);
    this.rooms.clear();
    this.socketMeta.clear();
  }

  public createRoom(): string {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const room: InternalRoom = {
      code,
      phase: 'lobby',
      players: [],
      cells: new Map(),
      bays: [null, null, null],
      goldenKeys: [],
      timeLeftSec: COIN_RUSH_DURATION_SEC,
      endsAtMs: 0,
      lastEvent: null,
      eventCounter: 1,
      winnerId: null,
      lastActivityMs: Date.now(),
      spawnCounter: 0,
    };
    this.seedBoard(room);
    this.rooms.set(code, room);
    return code;
  }

  public getRoomSummary(code: string): { exists: boolean; playerCount: number; phase: CoinRushPhase } | null {
    const normalized = code.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(normalized)) return null;
    const room = this.rooms.get(normalized);
    if (!room) return { exists: false, playerCount: 0, phase: 'lobby' };
    return {
      exists: true,
      playerCount: room.players.length,
      phase: room.phase,
    };
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  private seedBoard(room: InternalRoom): void {
    room.cells.clear();
    for (const c of SHARED_BOARD_COORDS) {
      const key = hexKey(c.q, c.r);
      room.cells.set(key, { key, q: c.q, r: c.r, stack: [], golden: false });
    }

    // Pick 2 non-center Golden Hexes that award 2x coins on clear
    const nonCenter = SHARED_BOARD_COORDS.filter((c) => !(c.q === 0 && c.r === 0));
    const goldenSet = new Set<string>();
    while (goldenSet.size < 2 && goldenSet.size < nonCenter.length) {
      const pick = nonCenter[randomInt(nonCenter.length)];
      goldenSet.add(hexKey(pick.q, pick.r));
    }
    room.goldenKeys = Array.from(goldenSet);
    for (const gk of room.goldenKeys) {
      const cell = room.cells.get(gk);
      if (cell) cell.golden = true;
    }

    // Seed 6 enticing starter stacks so action starts within 2 seconds!
    const starters = SHARED_BOARD_COORDS.filter((c) => !(c.q === 0 && c.r === 0));
    const shuffled = [...starters].sort(() => randomInt(3) - 1);
    for (let i = 0; i < 6; i++) {
      const c = shuffled[i];
      const cell = room.cells.get(hexKey(c.q, c.r));
      if (!cell) continue;
      const color = i % COIN_RUSH_COLOR_COUNT;
      const count = 2 + randomInt(4); // 2..5 tiles
      cell.stack = Array.from({ length: count }, () => color);
    }

    room.bays = [
      this.spawnStack(room),
      this.spawnStack(room),
      this.spawnStack(room),
    ];
  }

  private spawnStack(room: InternalRoom): number[] {
    room.spawnCounter += 1;
    // Occasional exciting Bomb or Wildcard every ~9 spawns
    if (room.spawnCounter % 11 === 0) {
      return [WILD_COLOR, WILD_COLOR];
    }
    if (room.spawnCounter % 15 === 0) {
      return [BOMB_COLOR];
    }

    // Smart anti-frustration weighting: 65% favor exposed board colors
    const exposed = new Set<number>();
    room.cells.forEach((cell) => {
      if (cell.stack.length > 0) {
        const top = cell.stack[cell.stack.length - 1];
        if (top >= 0) exposed.add(top);
      }
    });
    const exposedArr = Array.from(exposed);
    const pickColor = () => {
      if (exposedArr.length > 0 && randomInt(100) < 65) {
        return exposedArr[randomInt(exposedArr.length)];
      }
      return randomInt(COIN_RUSH_COLOR_COUNT);
    };

    const len = 3 + randomInt(3); // 3..5 tiles for fast 10-clear action!
    const primary = pickColor();
    if (randomInt(100) < 55) {
      return Array.from({ length: len }, () => primary);
    }
    const secondary = pickColor();
    const split = Math.max(1, Math.floor(len / 2));
    return Array.from({ length: len }, (_, idx) => (idx < split ? secondary : primary));
  }

  private checkRateLimit(player: InternalPlayer): boolean {
    const now = Date.now();
    if (now - player.lastActionMs > 1000) {
      player.lastActionMs = now;
      player.actionCountInWindow = 1;
      return true;
    }
    player.actionCountInWindow += 1;
    return player.actionCountInWindow <= 15;
  }

  public joinRoom(
    ws: WebSocket,
    rawCode: string,
    requestedPlayerId?: string
  ): void {
    const code = rawCode.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(code)) {
      this.send(ws, { type: 'error', code: 'invalid_room' });
      return;
    }
    let room = this.rooms.get(code);
    if (!room) {
      // Allow seamless instant-join creation if someone visits a shared link after idle expiry
      room = {
        code,
        phase: 'lobby',
        players: [],
        cells: new Map(),
        bays: [null, null, null],
        goldenKeys: [],
        timeLeftSec: COIN_RUSH_DURATION_SEC,
        endsAtMs: 0,
        lastEvent: null,
        eventCounter: 1,
        winnerId: null,
        lastActivityMs: Date.now(),
        spawnCounter: 0,
      };
      this.seedBoard(room);
      this.rooms.set(code, room);
    }

    room.lastActivityMs = Date.now();

    // Check reconnect of existing player ID
    if (requestedPlayerId && typeof requestedPlayerId === 'string') {
      const existing = room.players.find((p) => !p.isBot && p.id === requestedPlayerId);
      if (existing) {
        existing.ws = ws;
        existing.connected = true;
        this.socketMeta.set(ws, { roomCode: code, playerId: existing.id });
        this.send(ws, { type: 'welcome', playerId: existing.id, room: this.snapshot(room) });
        this.broadcastState(room);
        return;
      }
    }

    // Detach previous socket if already mapped
    this.handleDisconnect(ws);

    if (room.players.length >= COIN_RUSH_MAX_PLAYERS) {
      // Evict a bot if a real human wants to join!
      const botIdx = room.players.findIndex((p) => p.isBot);
      if (botIdx >= 0) {
        room.players.splice(botIdx, 1);
      } else {
        this.send(ws, { type: 'error', code: 'room_full' });
        return;
      }
    }

    const usedColors = new Set(room.players.map((p) => p.color));
    const color =
      PLAYER_AVATAR_COLORS.find((c) => !usedColors.has(c)) ??
      PLAYER_AVATAR_COLORS[room.players.length % PLAYER_AVATAR_COLORS.length];

    const playerId = crypto.randomUUID();
    const numTag = String(10 + randomInt(90));
    const isHost = !room.players.some((p) => !p.isBot && p.connected);

    const player: InternalPlayer = {
      id: playerId,
      tag: `P${room.players.filter((p) => !p.isBot).length + 1} #${numTag}`,
      color,
      isBot: false,
      connected: true,
      coins: 0,
      clears: 0,
      bestCombo: 1,
      isHost,
      ws,
      lastActionMs: Date.now(),
      actionCountInWindow: 0,
    };

    room.players.push(player);
    this.socketMeta.set(ws, { roomCode: code, playerId });
    room.lastEvent = {
      id: room.eventCounter++,
      kind: 'join',
      playerId: player.id,
      playerColor: player.color,
    };

    this.send(ws, { type: 'welcome', playerId, room: this.snapshot(room) });
    this.broadcastState(room);
  }

  public handleDisconnect(ws: WebSocket): void {
    const meta = this.socketMeta.get(ws);
    if (!meta) return;
    this.socketMeta.delete(ws);

    const room = this.rooms.get(meta.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return;

    player.ws = null;
    player.connected = false;
    room.lastActivityMs = Date.now();

    // Transfer host to next connected human if needed
    if (player.isHost) {
      player.isHost = false;
      const nextHost = room.players.find((p) => !p.isBot && p.connected);
      if (nextHost) nextHost.isHost = true;
    }

    this.broadcastState(room);
  }

  public handleAddBot(ws: WebSocket): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== 'lobby' || room.players.length >= COIN_RUSH_MAX_PLAYERS) return;

    const botCount = room.players.filter((p) => p.isBot).length;
    const usedColors = new Set(room.players.map((p) => p.color));
    const color =
      PLAYER_AVATAR_COLORS.find((c) => !usedColors.has(c)) ??
      PLAYER_AVATAR_COLORS[room.players.length % PLAYER_AVATAR_COLORS.length];

    room.players.push({
      id: `bot-${crypto.randomUUID()}`,
      tag: BOT_TAGS[botCount % BOT_TAGS.length],
      color,
      isBot: true,
      connected: true,
      coins: 0,
      clears: 0,
      bestCombo: 1,
      isHost: false,
      ws: null,
      lastActionMs: Date.now(),
      actionCountInWindow: 0,
      botCooldownMs: 2200 + randomInt(1600),
    });
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }

  public handleRemoveBot(ws: WebSocket): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== 'lobby') return;

    for (let i = room.players.length - 1; i >= 0; i--) {
      if (room.players[i].isBot) {
        room.players.splice(i, 1);
        room.lastActivityMs = Date.now();
        this.broadcastState(room);
        break;
      }
    }
  }

  public handleStart(ws: WebSocket): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase === 'playing') return;
    if (room.players.length < 2) {
      this.send(ws, { type: 'error', code: 'need_players' });
      return;
    }

    this.startMatch(room);
  }

  private startMatch(room: InternalRoom): void {
    room.phase = 'playing';
    room.winnerId = null;
    room.timeLeftSec = COIN_RUSH_DURATION_SEC;
    room.endsAtMs = Date.now() + COIN_RUSH_DURATION_SEC * 1000;
    room.lastActivityMs = Date.now();
    for (const p of room.players) {
      p.coins = 0;
      p.clears = 0;
      p.bestCombo = 1;
      if (p.isBot) p.botCooldownMs = 2000 + randomInt(1800);
    }
    this.seedBoard(room);
    room.lastEvent = null;
    this.broadcastState(room);
  }

  public handlePlace(ws: WebSocket, bayIndex: number, cellKey: string): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    this.executeMove(room, player, bayIndex, cellKey);
  }

  public handleEmote(ws: WebSocket, emote: CoinRushEmoteId): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (!ALLOWED_EMOTES.includes(emote)) return;

    room.lastEvent = {
      id: room.eventCounter++,
      kind: 'emote',
      playerId: player.id,
      playerColor: player.color,
      emote,
    };
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }

  private executeMove(
    room: InternalRoom,
    player: InternalPlayer,
    bayIndex: number,
    cellKey: string
  ): boolean {
    if (room.phase !== 'playing') return false;
    if (!Number.isInteger(bayIndex) || bayIndex < 0 || bayIndex > 2) return false;
    if (typeof cellKey !== 'string') return false;

    const stack = room.bays[bayIndex];
    const target = room.cells.get(cellKey);
    if (!stack || !target || target.stack.length > 0) return false;

    // Place tiles on board authoritatively
    target.stack = [...stack];
    target.lastBy = player.id;

    // Refill bay with a fresh weighted stack
    room.bays[bayIndex] = this.spawnStack(room);

    // Run the exact shared Hexa Flow cascade engine on the server
    const logicCells = new Map<string, HexCellData>();
    room.cells.forEach((cell, key) => {
      logicCells.set(key, {
        key: cell.key,
        q: cell.q,
        r: cell.r,
        stack: [...cell.stack],
        iceHp: 0,
      });
    });

    const plan = planCascade(logicCells, cellKey);

    // Apply authoritative resulting stacks back to room
    plan.finalCells.forEach((updated, key) => {
      const dest = room.cells.get(key);
      if (dest) {
        dest.stack = updated.stack;
      }
    });

    // Compute real competitive Coin Rush payout (+ 2× Final Rush climax!)
    const goldenHit =
      plan.clears.some((cl) => room.cells.get(cl.cellKey)?.golden) ||
      plan.bombBlasts.some((bb) => room.cells.get(bb.centerKey)?.golden);
    const inFinalRush = room.timeLeftSec > 0 && room.timeLeftSec <= 15;
    const mult = (goldenHit ? 2 : 1) * (inFinalRush ? 2 : 1);

    let coinsEarned = inFinalRush ? 2 : 1; // Hustle coin per placement
    if (plan.totalClearedTiles > 0) {
      coinsEarned += plan.totalClearedTiles * 2 * Math.max(1, plan.finalCombo) * mult;
      player.clears += plan.clears.length + plan.bombBlasts.length;
      if (plan.finalCombo > player.bestCombo) player.bestCombo = plan.finalCombo;
    } else if (plan.transfers.length > 0) {
      coinsEarned += Math.min(8, plan.transfers.length) * (inFinalRush ? 2 : 1);
    }

    player.coins += coinsEarned;
    room.lastActivityMs = Date.now();

    room.lastEvent = {
      id: room.eventCounter++,
      kind:
        plan.bombBlasts.length > 0
          ? 'bomb'
          : plan.totalClearedTiles > 0
            ? 'clear'
            : 'place',
      playerId: player.id,
      playerColor: player.color,
      amount: coinsEarned,
      combo: Math.max(1, plan.finalCombo),
      golden: goldenHit,
      cellKey,
    };

    // Keep board playable forever in Coin Rush: if < 3 empty cells left, clear 3 smallest stacks!
    let emptyCount = 0;
    room.cells.forEach((c) => {
      if (c.stack.length === 0) emptyCount += 1;
    });
    if (emptyCount < 3) {
      const occupied = Array.from(room.cells.values())
        .filter((c) => c.stack.length > 0)
        .sort((a, b) => a.stack.length - b.stack.length)
        .slice(0, 4);
      for (const c of occupied) {
        c.stack = [];
        c.lastBy = undefined;
      }
    }

    this.broadcastState(room);
    return true;
  }

  private onTick(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      // Cleanup stale idle rooms with no connected humans
      const hasHuman = room.players.some((p) => !p.isBot && p.connected);
      if (!hasHuman && now - room.lastActivityMs > ROOM_IDLE_TTL_MS) {
        this.rooms.delete(code);
        continue;
      }

      if (room.phase !== 'playing') continue;

      const remaining = Math.max(0, Math.ceil((room.endsAtMs - now) / 1000));
      room.timeLeftSec = remaining;

      if (remaining <= 0) {
        room.phase = 'finished';
        const ranked = [...room.players].sort((a, b) => b.coins - a.coins || b.clears - a.clears);
        room.winnerId = ranked[0]?.id ?? null;
        room.lastEvent = {
          id: room.eventCounter++,
          kind: 'timeout',
          playerId: room.winnerId ?? '',
          playerColor: ranked[0]?.color ?? '#d99a2b',
        };
        this.broadcastState(room);
        continue;
      }

      // Advance optional server-driven Practice Bots honestly
      let botMoved = false;
      for (const p of room.players) {
        if (!p.isBot) continue;
        p.botCooldownMs = (p.botCooldownMs ?? 2500) - 1000;
        if (p.botCooldownMs <= 0 && !botMoved) {
          this.performBotMove(room, p);
          p.botCooldownMs = 2400 + randomInt(1900);
          botMoved = true;
        }
      }

      this.broadcastState(room);
    }
  }

  private performBotMove(room: InternalRoom, bot: InternalPlayer): void {
    const emptyCells = Array.from(room.cells.values()).filter((c) => c.stack.length === 0);
    if (emptyCells.length === 0) return;

    // Pick a move that maximizes immediate cascade coins (smart yet beatable!)
    let bestBay = 0;
    let bestKey = emptyCells[0].key;
    let bestScore = -1;

    for (let bi = 0; bi < 3; bi++) {
      const stack = room.bays[bi];
      if (!stack) continue;
      for (let i = 0; i < Math.min(8, emptyCells.length); i++) {
        const cell = emptyCells[randomInt(emptyCells.length)];
        const logicCells = new Map<string, HexCellData>();
        room.cells.forEach((c, k) => {
          logicCells.set(k, { key: c.key, q: c.q, r: c.r, stack: [...c.stack], iceHp: 0 });
        });
        logicCells.get(cell.key)!.stack = [...stack];
        const plan = planCascade(logicCells, cell.key);
        const s =
          plan.totalClearedTiles * (cell.golden ? 12 : 6) +
          plan.transfers.length * 2 +
          (cell.golden ? 3 : 0);
        if (s > bestScore) {
          bestScore = s;
          bestBay = bi;
          bestKey = cell.key;
        }
      }
    }

    this.executeMove(room, bot, bestBay, bestKey);
  }

  private resolveContext(ws: WebSocket): { room: InternalRoom; player: InternalPlayer } | null {
    const meta = this.socketMeta.get(ws);
    if (!meta) return null;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return null;
    return { room, player };
  }

  private snapshot(room: InternalRoom): CoinRushRoomSnapshot {
    return {
      roomCode: room.code,
      phase: room.phase,
      players: room.players.map((p) => ({
        id: p.id,
        tag: p.tag,
        color: p.color,
        isBot: p.isBot,
        connected: p.connected,
        coins: p.coins,
        clears: p.clears,
        bestCombo: p.bestCombo,
        isHost: p.isHost,
      })),
      cells: Array.from(room.cells.values()).map((c) => ({
        key: c.key,
        q: c.q,
        r: c.r,
        stack: [...c.stack],
        golden: c.golden,
        lastBy: c.lastBy,
      })),
      bays: room.bays.map((b) => (b ? [...b] : null)),
      timeLeftSec: room.timeLeftSec,
      durationSec: COIN_RUSH_DURATION_SEC,
      goldenKeys: [...room.goldenKeys],
      lastEvent: room.lastEvent ? { ...room.lastEvent } : null,
      winnerId: room.winnerId,
    };
  }

  private broadcastState(room: InternalRoom): void {
    const msg: CoinRushServerMsg = { type: 'state', room: this.snapshot(room) };
    const payload = JSON.stringify(msg);
    for (const p of room.players) {
      if (p.ws && p.ws.readyState === 1 /* WebSocket.OPEN */) {
        p.ws.send(payload);
      }
    }
  }

  private send(ws: WebSocket, msg: CoinRushServerMsg): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }
}
