import crypto from 'crypto';
import type { WebSocket } from 'ws';
import { planCascade } from '../src/game/gameLogic.ts';
import { hexKey } from '../src/game/hexMath.ts';
import {
  DUEL_ALLOWED_EMOTES,
  DUEL_AVATAR_COLORS,
  DUEL_CODE_REGEX,
  HEXA_DUEL_COLOR_COUNT,
  HEXA_DUEL_DURATION_SEC,
  HEXA_DUEL_MAX_PLAYERS,
  HEXA_DUEL_MAX_SHIELDS,
  HEXA_DUEL_SHIELD_COST,
  type DuelCell,
  type DuelEventBanner,
  type DuelPlayerSnapshot,
  type HexaDuelEmoteId,
  type HexaDuelPhase,
  type HexaDuelRoomSnapshot,
  type HexaDuelServerMsg,
} from '../src/game/hexaDuelTypes.ts';
import { BOMB_COLOR, WILD_COLOR, type HexCellData } from '../src/game/types.ts';

interface InternalDuelPlayer {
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
  rushUntilMs: number;
  isHost: boolean;
  cells: Map<string, DuelCell>;
  bays: Array<number[] | null>;
  spawnCounter: number;
  ws: WebSocket | null;
  lastActionMs: number;
  actionCountInWindow: number;
  botCooldownMs?: number;
}

interface InternalDuelRoom {
  code: string;
  phase: HexaDuelPhase;
  players: InternalDuelPlayer[];
  timeLeftSec: number;
  endsAtMs: number;
  lastEvent: DuelEventBanner | null;
  eventCounter: number;
  winnerId: string | null;
  lastActivityMs: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;

function randomInt(max: number): number {
  return crypto.randomInt(0, max);
}

function generateDuelCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    }
    if (!existing.has(code) && DUEL_CODE_REGEX.test(code)) {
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

const DUEL_BOARD_COORDS = create19HexCoords();

export class HexaDuelManager {
  private rooms = new Map<string, InternalDuelRoom>();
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

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public createRoom(): string {
    const code = generateDuelCode(new Set(this.rooms.keys()));
    const room: InternalDuelRoom = {
      code,
      phase: 'lobby',
      players: [],
      timeLeftSec: HEXA_DUEL_DURATION_SEC,
      endsAtMs: 0,
      lastEvent: null,
      eventCounter: 1,
      winnerId: null,
      lastActivityMs: Date.now(),
    };
    this.rooms.set(code, room);
    return code;
  }

  public getRoomSummary(code: string): { exists: boolean; playerCount: number; phase: HexaDuelPhase } | null {
    const normalized = code.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(normalized)) return null;
    const room = this.rooms.get(normalized);
    if (!room) return { exists: false, playerCount: 0, phase: 'lobby' };
    return { exists: true, playerCount: room.players.length, phase: room.phase };
  }

  private seedPlayerBoard(player: InternalDuelPlayer): void {
    player.cells.clear();
    for (const c of DUEL_BOARD_COORDS) {
      const key = hexKey(c.q, c.r);
      player.cells.set(key, { key, q: c.q, r: c.r, stack: [], iceHp: 0 });
    }
    // 5 identical-feel starter stacks for instant combo momentum
    const nonCenter = DUEL_BOARD_COORDS.filter((c) => !(c.q === 0 && c.r === 0));
    const shuffled = [...nonCenter].sort(() => randomInt(3) - 1);
    for (let i = 0; i < 5; i++) {
      const cell = player.cells.get(hexKey(shuffled[i].q, shuffled[i].r));
      if (!cell) continue;
      const color = i % HEXA_DUEL_COLOR_COUNT;
      const len = 3 + randomInt(3);
      cell.stack = Array.from({ length: len }, () => color);
    }
    player.spawnCounter = 0;
    player.bays = [
      this.spawnStack(player),
      this.spawnStack(player),
      this.spawnStack(player),
    ];
  }

  private spawnStack(player: InternalDuelPlayer): number[] {
    player.spawnCounter += 1;
    if (player.spawnCounter % 10 === 0) return [WILD_COLOR, WILD_COLOR];
    if (player.spawnCounter % 13 === 0) return [BOMB_COLOR];

    const exposed = new Set<number>();
    player.cells.forEach((cell) => {
      if (cell.iceHp === 0 && cell.stack.length > 0) {
        const top = cell.stack[cell.stack.length - 1];
        if (top >= 0) exposed.add(top);
      }
    });
    const exposedArr = Array.from(exposed);
    const pickColor = () => {
      if (exposedArr.length > 0 && randomInt(100) < 68) {
        return exposedArr[randomInt(exposedArr.length)];
      }
      return randomInt(HEXA_DUEL_COLOR_COUNT);
    };

    const len = 3 + randomInt(3);
    const primary = pickColor();
    if (randomInt(100) < 60) {
      return Array.from({ length: len }, () => primary);
    }
    const secondary = pickColor();
    const split = Math.max(1, Math.floor(len / 2));
    return Array.from({ length: len }, (_, i) => (i < split ? secondary : primary));
  }

  private checkRateLimit(player: InternalDuelPlayer): boolean {
    const now = Date.now();
    if (now - player.lastActionMs > 1000) {
      player.lastActionMs = now;
      player.actionCountInWindow = 1;
      return true;
    }
    player.actionCountInWindow += 1;
    return player.actionCountInWindow <= 15;
  }

  public joinRoom(ws: WebSocket, rawCode: string, requestedPlayerId?: string): void {
    const code = rawCode.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(code)) {
      this.send(ws, { type: 'error', code: 'invalid_room' });
      return;
    }
    let room = this.rooms.get(code);
    if (!room) {
      room = {
        code,
        phase: 'lobby',
        players: [],
        timeLeftSec: HEXA_DUEL_DURATION_SEC,
        endsAtMs: 0,
        lastEvent: null,
        eventCounter: 1,
        winnerId: null,
        lastActivityMs: Date.now(),
      };
      this.rooms.set(code, room);
    }
    room.lastActivityMs = Date.now();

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

    this.handleDisconnect(ws);

    if (room.players.length >= HEXA_DUEL_MAX_PLAYERS) {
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
      DUEL_AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? DUEL_AVATAR_COLORS[0];

    const player: InternalDuelPlayer = {
      id: crypto.randomUUID(),
      tag: `P${room.players.filter((p) => !p.isBot).length + 1} #${10 + randomInt(90)}`,
      color,
      isBot: false,
      connected: true,
      coins: 0,
      score: 0,
      clears: 0,
      bestCombo: 1,
      winStreak: 0,
      shields: 0,
      attacksSent: 0,
      rushUntilMs: 0,
      isHost: !room.players.some((p) => !p.isBot && p.connected),
      cells: new Map(),
      bays: [null, null, null],
      spawnCounter: 0,
      ws,
      lastActionMs: Date.now(),
      actionCountInWindow: 0,
    };
    this.seedPlayerBoard(player);
    room.players.push(player);
    this.socketMeta.set(ws, { roomCode: code, playerId: player.id });
    room.lastEvent = {
      id: room.eventCounter++,
      kind: 'join',
      playerId: player.id,
      playerColor: player.color,
    };

    this.send(ws, { type: 'welcome', playerId: player.id, room: this.snapshot(room) });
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
    if (player.isHost) {
      player.isHost = false;
      const next = room.players.find((p) => !p.isBot && p.connected);
      if (next) next.isHost = true;
    }
    this.broadcastState(room);
  }

  public handleAddBot(ws: WebSocket): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== 'lobby' || room.players.length >= HEXA_DUEL_MAX_PLAYERS) return;

    const usedColors = new Set(room.players.map((p) => p.color));
    const color =
      DUEL_AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? DUEL_AVATAR_COLORS[1];

    const bot: InternalDuelPlayer = {
      id: `bot-${crypto.randomUUID()}`,
      tag: 'BOT 01',
      color,
      isBot: true,
      connected: true,
      coins: 0,
      score: 0,
      clears: 0,
      bestCombo: 1,
      winStreak: 0,
      shields: 0,
      attacksSent: 0,
      rushUntilMs: 0,
      isHost: false,
      cells: new Map(),
      bays: [null, null, null],
      spawnCounter: 0,
      ws: null,
      lastActionMs: Date.now(),
      actionCountInWindow: 0,
      botCooldownMs: 2400 + randomInt(1400),
    };
    this.seedPlayerBoard(bot);
    room.players.push(bot);
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }

  public handleRemoveBot(ws: WebSocket): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== 'lobby') return;

    const idx = room.players.findIndex((p) => p.isBot);
    if (idx >= 0) {
      room.players.splice(idx, 1);
      room.lastActivityMs = Date.now();
      this.broadcastState(room);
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

    room.phase = 'playing';
    room.winnerId = null;
    room.timeLeftSec = HEXA_DUEL_DURATION_SEC;
    room.endsAtMs = Date.now() + HEXA_DUEL_DURATION_SEC * 1000;
    room.lastEvent = null;
    room.lastActivityMs = Date.now();

    for (const p of room.players) {
      p.coins = 0;
      p.score = 0;
      p.clears = 0;
      p.bestCombo = 1;
      p.shields = 0;
      p.attacksSent = 0;
      p.rushUntilMs = 0;
      this.seedPlayerBoard(p);
      if (p.isBot) p.botCooldownMs = 2400 + randomInt(1400);
    }
    this.broadcastState(room);
  }

  public handleBuyShield(ws: WebSocket): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== 'playing') return;
    if (player.coins < HEXA_DUEL_SHIELD_COST || player.shields >= HEXA_DUEL_MAX_SHIELDS) {
      this.send(ws, { type: 'error', code: 'cannot_shield' });
      return;
    }

    player.coins -= HEXA_DUEL_SHIELD_COST;
    player.shields += 1;
    room.lastEvent = {
      id: room.eventCounter++,
      kind: 'shield',
      playerId: player.id,
      playerColor: player.color,
      amount: player.shields,
    };
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }

  public handleEmote(ws: WebSocket, emote: HexaDuelEmoteId): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (!DUEL_ALLOWED_EMOTES.includes(emote)) return;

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

  public handlePlace(ws: WebSocket, bayIndex: number, cellKey: string): void {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    this.executeMove(room, player, bayIndex, cellKey);
  }

  private executeMove(
    room: InternalDuelRoom,
    player: InternalDuelPlayer,
    bayIndex: number,
    cellKey: string
  ): boolean {
    if (room.phase !== 'playing') return false;
    if (!Number.isInteger(bayIndex) || bayIndex < 0 || bayIndex > 2) return false;
    if (typeof cellKey !== 'string') return false;

    const stack = player.bays[bayIndex];
    const target = player.cells.get(cellKey);
    if (!stack || !target || target.iceHp > 0 || target.stack.length > 0) return false;

    target.stack = [...stack];
    player.bays[bayIndex] = this.spawnStack(player);

    const logicCells = new Map<string, HexCellData>();
    player.cells.forEach((c, k) => {
      logicCells.set(k, {
        key: c.key,
        q: c.q,
        r: c.r,
        stack: [...c.stack],
        iceHp: c.iceHp,
      });
    });

    const plan = planCascade(logicCells, cellKey);
    plan.finalCells.forEach((updated, k) => {
      const dest = player.cells.get(k);
      if (dest) {
        dest.stack = updated.stack;
        dest.iceHp = updated.iceHp;
      }
    });

    const now = Date.now();
    const inFinalRush = room.timeLeftSec > 0 && room.timeLeftSec <= 15;
    const rushMult = inFinalRush ? 2 : 1;
    const scoreGain = Math.max(4, plan.totalScoreGain) * rushMult;
    player.score += scoreGain;
    player.coins += (2 + Math.floor(plan.totalClearedTiles * 0.8) + plan.finalCombo * 2) * rushMult;
    if (plan.finalCombo > player.bestCombo) player.bestCombo = plan.finalCombo;

    // Trigger Sabotage Attacks on opponent when clearing 10+ or detonating a Bomb!
    const opponent = room.players.find((p) => p.id !== player.id);
    const hasClear = plan.clears.length > 0;
    const hasBomb = plan.bombBlasts.length > 0;

    if (hasClear || hasBomb) {
      player.clears += plan.clears.length + plan.bombBlasts.length;
    }

    if (opponent && (hasClear || hasBomb)) {
      const iceAttackCount = hasBomb || plan.finalCombo >= 2 ? 2 : 1;
      if (opponent.shields > 0) {
        opponent.shields -= 1;
        room.lastEvent = {
          id: room.eventCounter++,
          kind: 'blocked',
          playerId: player.id,
          targetId: opponent.id,
          playerColor: opponent.color,
          amount: iceAttackCount,
        };
      } else {
        this.applyIceAttack(opponent, iceAttackCount);
        if (hasBomb || plan.finalCombo >= 2) {
          opponent.rushUntilMs = now + 6000;
        }
        player.attacksSent += iceAttackCount;
        room.lastEvent = {
          id: room.eventCounter++,
          kind: 'attack',
          playerId: player.id,
          targetId: opponent.id,
          playerColor: player.color,
          amount: iceAttackCount,
          combo: Math.max(1, plan.finalCombo),
        };
      }
    } else if (hasClear || hasBomb) {
      room.lastEvent = {
        id: room.eventCounter++,
        kind: hasBomb ? 'bomb' : 'clear',
        playerId: player.id,
        playerColor: player.color,
        amount: scoreGain,
        combo: Math.max(1, plan.finalCombo),
      };
    }

    // Safety valve: keep duel board playable with at least 2 open unlocked hexes
    this.ensurePlayableSpace(player);

    room.lastActivityMs = now;
    this.broadcastState(room);
    return true;
  }

  private applyIceAttack(target: InternalDuelPlayer, count: number): void {
    const emptyCells = Array.from(target.cells.values()).filter(
      (c) => c.iceHp === 0 && c.stack.length === 0
    );
    const shuffled = [...emptyCells].sort(() => randomInt(3) - 1);
    const toFreeze = Math.min(count, Math.max(0, shuffled.length - 3));
    for (let i = 0; i < toFreeze; i++) {
      shuffled[i].iceHp = 1;
    }
  }

  private ensurePlayableSpace(player: InternalDuelPlayer): void {
    const open = Array.from(player.cells.values()).filter(
      (c) => c.iceHp === 0 && c.stack.length === 0
    );
    if (open.length >= 2) return;

    // First thaw up to 2 ice cells
    const iced = Array.from(player.cells.values()).filter((c) => c.iceHp > 0);
    for (let i = 0; i < Math.min(2, iced.length); i++) {
      iced[i].iceHp = 0;
    }
    // Then clear up to 2 smallest stacks if still tight
    const occupied = Array.from(player.cells.values())
      .filter((c) => c.stack.length > 0)
      .sort((a, b) => a.stack.length - b.stack.length);
    for (let i = 0; i < Math.min(2, occupied.length); i++) {
      occupied[i].stack = [];
    }
  }

  private onTick(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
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
        const ranked = [...room.players].sort((a, b) => b.score - a.score || b.clears - a.clears);
        room.winnerId = ranked[0]?.id ?? null;
        for (const p of room.players) {
          if (p.id === room.winnerId) {
            p.winStreak += 1;
          } else {
            p.winStreak = 0;
          }
        }
        room.lastEvent = {
          id: room.eventCounter++,
          kind: 'timeout',
          playerId: room.winnerId ?? '',
          playerColor: ranked[0]?.color ?? '#d99a2b',
        };
        this.broadcastState(room);
        continue;
      }

      for (const p of room.players) {
        if (!p.isBot) continue;
        p.botCooldownMs = (p.botCooldownMs ?? 2600) - 1000;
        if (p.botCooldownMs <= 0) {
          this.performBotMove(room, p);
          p.botCooldownMs = 2500 + randomInt(1700);
        }
      }

      this.broadcastState(room);
    }
  }

  private performBotMove(room: InternalDuelRoom, bot: InternalDuelPlayer): void {
    // Occasionally buy a shield when wealthy
    if (bot.coins >= HEXA_DUEL_SHIELD_COST && bot.shields === 0 && randomInt(100) < 40) {
      bot.coins -= HEXA_DUEL_SHIELD_COST;
      bot.shields += 1;
    }

    const empty = Array.from(bot.cells.values()).filter(
      (c) => c.iceHp === 0 && c.stack.length === 0
    );
    if (empty.length === 0) return;

    let bestBay = 0;
    let bestKey = empty[0].key;
    let bestVal = -1;

    for (let bi = 0; bi < 3; bi++) {
      const stack = bot.bays[bi];
      if (!stack) continue;
      for (let i = 0; i < Math.min(7, empty.length); i++) {
        const cell = empty[randomInt(empty.length)];
        const logic = new Map<string, HexCellData>();
        bot.cells.forEach((c, k) => {
          logic.set(k, { key: c.key, q: c.q, r: c.r, stack: [...c.stack], iceHp: c.iceHp });
        });
        logic.get(cell.key)!.stack = [...stack];
        const plan = planCascade(logic, cell.key);
        const val = plan.totalClearedTiles * 8 + plan.transfers.length * 2;
        if (val > bestVal) {
          bestVal = val;
          bestBay = bi;
          bestKey = cell.key;
        }
      }
    }

    this.executeMove(room, bot, bestBay, bestKey);
  }

  private resolveContext(
    ws: WebSocket
  ): { room: InternalDuelRoom; player: InternalDuelPlayer } | null {
    const meta = this.socketMeta.get(ws);
    if (!meta) return null;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return null;
    return { room, player };
  }

  private snapshot(room: InternalDuelRoom): HexaDuelRoomSnapshot {
    const now = Date.now();
    const players: DuelPlayerSnapshot[] = room.players.map((p) => ({
      id: p.id,
      tag: p.tag,
      color: p.color,
      isBot: p.isBot,
      connected: p.connected,
      coins: p.coins,
      score: p.score,
      clears: p.clears,
      bestCombo: p.bestCombo,
      winStreak: p.winStreak,
      shields: p.shields,
      attacksSent: p.attacksSent,
      rushActive: p.rushUntilMs > now,
      isHost: p.isHost,
      cells: Array.from(p.cells.values()).map((c) => ({
        key: c.key,
        q: c.q,
        r: c.r,
        stack: [...c.stack],
        iceHp: c.iceHp,
      })),
      bays: p.bays.map((b) => (b ? [...b] : null)),
    }));
    return {
      roomCode: room.code,
      phase: room.phase,
      players,
      timeLeftSec: room.timeLeftSec,
      durationSec: HEXA_DUEL_DURATION_SEC,
      lastEvent: room.lastEvent ? { ...room.lastEvent } : null,
      winnerId: room.winnerId,
    };
  }

  private broadcastState(room: InternalDuelRoom): void {
    const msg: HexaDuelServerMsg = { type: 'state', room: this.snapshot(room) };
    const payload = JSON.stringify(msg);
    for (const p of room.players) {
      if (p.ws && p.ws.readyState === 1) {
        p.ws.send(payload);
      }
    }
  }

  private send(ws: WebSocket, msg: HexaDuelServerMsg): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }
}
