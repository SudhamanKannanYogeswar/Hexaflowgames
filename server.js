// server.ts
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";

// server/coinRushManager.ts
import crypto from "crypto";

// src/game/hexMath.ts
var SQRT3 = Math.sqrt(3);
var AXIAL_DIRS = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 }
];
function hexKey(q, r) {
  return `${q},${r}`;
}
function parseHexKey(key) {
  const [q, r] = key.split(",").map(Number);
  return { q, r };
}
function getNeighborKeys(q, r) {
  return AXIAL_DIRS.map((d) => hexKey(q + d.q, r + d.r));
}
function getTopRunLength(stack) {
  if (stack.length === 0) return 0;
  const top = stack[stack.length - 1];
  let count = 0;
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i] === top) count++;
    else break;
  }
  return count;
}
function getTopColor(stack) {
  if (stack.length === 0) return null;
  return stack[stack.length - 1];
}

// src/game/types.ts
var WILD_COLOR = -1;
var BOMB_COLOR = -2;
var CLEAR_THRESHOLD = 10;

// src/game/gameLogic.ts
function cloneCells(cells) {
  const copy = /* @__PURE__ */ new Map();
  cells.forEach((cell, key) => {
    copy.set(key, {
      key: cell.key,
      q: cell.q,
      r: cell.r,
      stack: [...cell.stack],
      iceHp: cell.iceHp
    });
  });
  return copy;
}
function addColorCount(map, color, count) {
  if (color < 0) return;
  map[color] = (map[color] ?? 0) + count;
}
function planCascade(currentCells, placedKey) {
  const cells = cloneCells(currentCells);
  const transfers = [];
  const clears = [];
  const wildTransforms = [];
  const bombBlasts = [];
  const clearedByColor = {};
  let cursorMs = 95;
  let combo = 0;
  let totalClearedTiles = 0;
  let totalScoreGain = 0;
  let waveIndex = 0;
  const dirty = /* @__PURE__ */ new Set([placedKey]);
  const MAX_ITERATIONS = 52;
  let iterations = 0;
  while (iterations++ < MAX_ITERATIONS) {
    const bombCellKey = Array.from(dirty).find((key) => {
      const c = cells.get(key);
      return c && c.iceHp === 0 && getTopColor(c.stack) === BOMB_COLOR;
    });
    if (bombCellKey) {
      const bCell = cells.get(bombCellKey);
      const neighbors = getNeighborKeys(bCell.q, bCell.r).map((nk) => cells.get(nk)).filter((n) => Boolean(n));
      const occupiedNeighbors = neighbors.filter((n) => n.iceHp === 0 && n.stack.length > 0).sort((a, b) => b.stack.length - a.stack.length).slice(0, 2);
      const blastedKeys = [];
      const centerTiles = [...bCell.stack];
      blastedKeys.push({ key: bCell.key, tiles: centerTiles });
      bCell.stack = [];
      let blastCount = 0;
      for (const ct of centerTiles) {
        if (ct >= 0) {
          addColorCount(clearedByColor, ct, 1);
          blastCount += 1;
        }
      }
      for (const target of occupiedNeighbors) {
        const tiles = [...target.stack];
        blastedKeys.push({ key: target.key, tiles });
        target.stack = [];
        for (const t of tiles) {
          if (t >= 0) {
            addColorCount(clearedByColor, t, 1);
            blastCount += 1;
          }
        }
        dirty.add(target.key);
      }
      const unlockedIceKeys = [];
      for (const n of neighbors) {
        if (n.iceHp > 0) {
          n.iceHp -= 1;
          unlockedIceKeys.push(n.key);
          dirty.add(n.key);
        }
      }
      combo += 1;
      const countedTiles = Math.max(1, blastCount);
      totalClearedTiles += blastCount;
      const scoreGain = countedTiles * 22 * combo;
      totalScoreGain += scoreGain;
      bombBlasts.push({
        centerKey: bombCellKey,
        blastedKeys,
        unlockedIceKeys,
        delayMs: cursorMs,
        scoreGain,
        combo
      });
      cursorMs += 420;
      dirty.delete(bombCellKey);
      continue;
    }
    let wildAdopted = false;
    const wildKeys = Array.from(dirty).filter((k) => {
      const c = cells.get(k);
      return c && c.iceHp === 0 && getTopColor(c.stack) === WILD_COLOR;
    });
    const placedCell = cells.get(placedKey);
    if (placedCell) {
      for (const nk of getNeighborKeys(placedCell.q, placedCell.r)) {
        const nc = cells.get(nk);
        if (nc && nc.iceHp === 0 && getTopColor(nc.stack) === WILD_COLOR && !wildKeys.includes(nk)) {
          wildKeys.push(nk);
        }
      }
    }
    for (const wk of wildKeys) {
      const wCell = cells.get(wk);
      const neighborScores = /* @__PURE__ */ new Map();
      for (const nk of getNeighborKeys(wCell.q, wCell.r)) {
        const n = cells.get(nk);
        if (!n || n.iceHp > 0 || n.stack.length === 0) continue;
        const nc = getTopColor(n.stack);
        if (nc < 0) continue;
        neighborScores.set(nc, (neighborScores.get(nc) ?? 0) + getTopRunLength(n.stack));
      }
      if (neighborScores.size === 0) continue;
      let bestColor = -1;
      let bestScore2 = -1;
      neighborScores.forEach((sc, col) => {
        if (sc > bestScore2) {
          bestScore2 = sc;
          bestColor = col;
        }
      });
      if (bestColor < 0) continue;
      const wildRun = getTopRunLength(wCell.stack);
      for (let i = wCell.stack.length - wildRun; i < wCell.stack.length; i++) {
        wCell.stack[i] = bestColor;
      }
      wildTransforms.push({
        cellKey: wk,
        toColor: bestColor,
        count: wildRun,
        delayMs: cursorMs
      });
      cursorMs += 180;
      dirty.add(wk);
      wildAdopted = true;
      break;
    }
    if (wildAdopted) continue;
    let clearedThisStep = false;
    const clearCandidates = Array.from(dirty).filter((key) => {
      const c = cells.get(key);
      if (!c || c.iceHp > 0) return false;
      const top = getTopColor(c.stack);
      return top !== null && top >= 0 && getTopRunLength(c.stack) >= CLEAR_THRESHOLD;
    });
    if (clearCandidates.length > 0) {
      for (const key of clearCandidates) {
        const cell = cells.get(key);
        const topColor = getTopColor(cell.stack);
        const runLen = getTopRunLength(cell.stack);
        cell.stack.splice(cell.stack.length - runLen, runLen);
        combo += 1;
        totalClearedTiles += runLen;
        addColorCount(clearedByColor, topColor, runLen);
        const scoreGain = runLen * 15 * combo;
        totalScoreGain += scoreGain;
        const unlockedIceKeys = [];
        for (const nk of getNeighborKeys(cell.q, cell.r)) {
          const n = cells.get(nk);
          if (n && n.iceHp > 0) {
            n.iceHp -= 1;
            unlockedIceKeys.push(nk);
            dirty.add(nk);
          } else if (n && n.stack.length > 0) {
            dirty.add(nk);
          }
        }
        clears.push({
          cellKey: key,
          color: topColor,
          count: runLen,
          remainingCount: cell.stack.length,
          unlockedIceKeys,
          combo,
          delayMs: cursorMs,
          scoreGain
        });
        cursorMs += Math.min(480, runLen * 42 + 120);
        dirty.add(key);
        clearedThisStep = true;
      }
      if (clearedThisStep) continue;
    }
    let bestTargetKey = null;
    let bestDonors = [];
    let bestScore = -1;
    for (const key of Array.from(dirty)) {
      const cell = cells.get(key);
      if (!cell || cell.iceHp > 0 || cell.stack.length === 0) continue;
      const color = getTopColor(cell.stack);
      if (color < 0) continue;
      const matchingNeighbors = [];
      for (const nk of getNeighborKeys(cell.q, cell.r)) {
        const n = cells.get(nk);
        if (n && n.iceHp === 0 && n.stack.length > 0 && getTopColor(n.stack) === color) {
          matchingNeighbors.push(nk);
        }
      }
      if (matchingNeighbors.length === 0) continue;
      const myRun = getTopRunLength(cell.stack);
      const isPure = myRun === cell.stack.length;
      const placedBonus = key === placedKey ? 3 : 0;
      const neighborRunSum = matchingNeighbors.reduce(
        (acc, nk) => acc + getTopRunLength(cells.get(nk).stack),
        0
      );
      const wouldClearBonus = myRun + neighborRunSum >= CLEAR_THRESHOLD ? 100 : 0;
      const candidateScore = wouldClearBonus + myRun * 4 + (isPure ? 5 : 0) + matchingNeighbors.length * 6 + placedBonus;
      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        bestTargetKey = key;
        bestDonors = matchingNeighbors;
      }
    }
    if (!bestTargetKey || bestDonors.length === 0) break;
    bestDonors.sort(
      (a, b) => getTopRunLength(cells.get(a).stack) - getTopRunLength(cells.get(b).stack)
    );
    const targetCell = cells.get(bestTargetKey);
    const matchColor = getTopColor(targetCell.stack);
    waveIndex += 1;
    let stepOffset = 0;
    for (const donorKey of bestDonors) {
      const donorCell = cells.get(donorKey);
      while (donorCell.stack.length > 0 && getTopColor(donorCell.stack) === matchColor) {
        const fromIdx = donorCell.stack.length - 1;
        donorCell.stack.pop();
        const toIdx = targetCell.stack.length;
        targetCell.stack.push(matchColor);
        transfers.push({
          fromKey: donorKey,
          toKey: bestTargetKey,
          color: matchColor,
          tileIndexFrom: fromIdx,
          tileIndexTo: toIdx,
          delayMs: cursorMs + stepOffset * 60,
          waveIndex
        });
        stepOffset += 1;
      }
      dirty.add(donorKey);
      const donorPos = parseHexKey(donorKey);
      for (const nk of getNeighborKeys(donorPos.q, donorPos.r)) {
        const n = cells.get(nk);
        if (n && n.iceHp === 0 && n.stack.length > 0) dirty.add(nk);
      }
    }
    if (stepOffset > 0) {
      cursorMs += stepOffset * 60 + 210;
      totalScoreGain += stepOffset * 4;
      dirty.add(bestTargetKey);
    } else {
      break;
    }
  }
  return {
    transfers,
    clears,
    wildTransforms,
    bombBlasts,
    finalCombo: combo,
    totalClearedTiles,
    clearedByColor,
    totalScoreGain,
    totalDurationMs: cursorMs,
    finalCells: cells
  };
}

// src/game/coinRushTypes.ts
var COIN_RUSH_DURATION_SEC = 60;
var COIN_RUSH_MAX_PLAYERS = 4;
var COIN_RUSH_COLOR_COUNT = 4;
var ROOM_CODE_REGEX = /^[A-Z0-9]{5}$/;
var PLAYER_AVATAR_COLORS = [
  "#d95f4a",
  // Coral
  "#3b828e",
  // Teal
  "#d99a2b",
  // Amber
  "#7a5c88"
  // Plum
];
var ALLOWED_EMOTES = [
  "clap",
  "fire",
  "crown",
  "bolt"
];

// server/coinRushManager.ts
var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var ROOM_IDLE_TTL_MS = 15 * 60 * 1e3;
var BOT_TAGS = ["BOT 01", "BOT 02", "BOT 03"];
function randomInt(max) {
  return crypto.randomInt(0, max);
}
function generateRoomCode(existing) {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    }
    if (!existing.has(code) && ROOM_CODE_REGEX.test(code)) {
      return code;
    }
  }
  return crypto.randomBytes(3).toString("hex").slice(0, 5).toUpperCase();
}
function create19HexCoords() {
  const coords = [];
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
var SHARED_BOARD_COORDS = create19HexCoords();
var CoinRushManager = class {
  constructor() {
    this.rooms = /* @__PURE__ */ new Map();
    this.socketMeta = /* @__PURE__ */ new Map();
    this.tickHandle = setInterval(() => this.onTick(), 1e3);
  }
  dispose() {
    clearInterval(this.tickHandle);
    this.rooms.clear();
    this.socketMeta.clear();
  }
  createRoom() {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const room = {
      code,
      phase: "lobby",
      players: [],
      cells: /* @__PURE__ */ new Map(),
      bays: [null, null, null],
      goldenKeys: [],
      timeLeftSec: COIN_RUSH_DURATION_SEC,
      endsAtMs: 0,
      lastEvent: null,
      eventCounter: 1,
      winnerId: null,
      lastActivityMs: Date.now(),
      spawnCounter: 0
    };
    this.seedBoard(room);
    this.rooms.set(code, room);
    return code;
  }
  getRoomSummary(code) {
    const normalized = code.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(normalized)) return null;
    const room = this.rooms.get(normalized);
    if (!room) return { exists: false, playerCount: 0, phase: "lobby" };
    return {
      exists: true,
      playerCount: room.players.length,
      phase: room.phase
    };
  }
  getActiveRoomCount() {
    return this.rooms.size;
  }
  seedBoard(room) {
    room.cells.clear();
    for (const c of SHARED_BOARD_COORDS) {
      const key = hexKey(c.q, c.r);
      room.cells.set(key, { key, q: c.q, r: c.r, stack: [], golden: false });
    }
    const nonCenter = SHARED_BOARD_COORDS.filter((c) => !(c.q === 0 && c.r === 0));
    const goldenSet = /* @__PURE__ */ new Set();
    while (goldenSet.size < 2 && goldenSet.size < nonCenter.length) {
      const pick = nonCenter[randomInt(nonCenter.length)];
      goldenSet.add(hexKey(pick.q, pick.r));
    }
    room.goldenKeys = Array.from(goldenSet);
    for (const gk of room.goldenKeys) {
      const cell = room.cells.get(gk);
      if (cell) cell.golden = true;
    }
    const starters = SHARED_BOARD_COORDS.filter((c) => !(c.q === 0 && c.r === 0));
    const shuffled = [...starters].sort(() => randomInt(3) - 1);
    for (let i = 0; i < 6; i++) {
      const c = shuffled[i];
      const cell = room.cells.get(hexKey(c.q, c.r));
      if (!cell) continue;
      const color = i % COIN_RUSH_COLOR_COUNT;
      const count = 2 + randomInt(4);
      cell.stack = Array.from({ length: count }, () => color);
    }
    room.bays = [
      this.spawnStack(room),
      this.spawnStack(room),
      this.spawnStack(room)
    ];
  }
  spawnStack(room) {
    room.spawnCounter += 1;
    if (room.spawnCounter % 11 === 0) {
      return [WILD_COLOR, WILD_COLOR];
    }
    if (room.spawnCounter % 15 === 0) {
      return [BOMB_COLOR];
    }
    const exposed = /* @__PURE__ */ new Set();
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
    const len = 3 + randomInt(3);
    const primary = pickColor();
    if (randomInt(100) < 55) {
      return Array.from({ length: len }, () => primary);
    }
    const secondary = pickColor();
    const split = Math.max(1, Math.floor(len / 2));
    return Array.from({ length: len }, (_, idx) => idx < split ? secondary : primary);
  }
  checkRateLimit(player) {
    const now = Date.now();
    if (now - player.lastActionMs > 1e3) {
      player.lastActionMs = now;
      player.actionCountInWindow = 1;
      return true;
    }
    player.actionCountInWindow += 1;
    return player.actionCountInWindow <= 15;
  }
  joinRoom(ws, rawCode, requestedPlayerId) {
    const code = rawCode.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(code)) {
      this.send(ws, { type: "error", code: "invalid_room" });
      return;
    }
    let room = this.rooms.get(code);
    if (!room) {
      room = {
        code,
        phase: "lobby",
        players: [],
        cells: /* @__PURE__ */ new Map(),
        bays: [null, null, null],
        goldenKeys: [],
        timeLeftSec: COIN_RUSH_DURATION_SEC,
        endsAtMs: 0,
        lastEvent: null,
        eventCounter: 1,
        winnerId: null,
        lastActivityMs: Date.now(),
        spawnCounter: 0
      };
      this.seedBoard(room);
      this.rooms.set(code, room);
    }
    room.lastActivityMs = Date.now();
    if (requestedPlayerId && typeof requestedPlayerId === "string") {
      const existing = room.players.find((p) => !p.isBot && p.id === requestedPlayerId);
      if (existing) {
        existing.ws = ws;
        existing.connected = true;
        this.socketMeta.set(ws, { roomCode: code, playerId: existing.id });
        this.send(ws, { type: "welcome", playerId: existing.id, room: this.snapshot(room) });
        this.broadcastState(room);
        return;
      }
    }
    this.handleDisconnect(ws);
    if (room.players.length >= COIN_RUSH_MAX_PLAYERS) {
      const botIdx = room.players.findIndex((p) => p.isBot);
      if (botIdx >= 0) {
        room.players.splice(botIdx, 1);
      } else {
        this.send(ws, { type: "error", code: "room_full" });
        return;
      }
    }
    const usedColors = new Set(room.players.map((p) => p.color));
    const color = PLAYER_AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_AVATAR_COLORS[room.players.length % PLAYER_AVATAR_COLORS.length];
    const playerId = crypto.randomUUID();
    const numTag = String(10 + randomInt(90));
    const isHost = !room.players.some((p) => !p.isBot && p.connected);
    const player = {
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
      actionCountInWindow: 0
    };
    room.players.push(player);
    this.socketMeta.set(ws, { roomCode: code, playerId });
    room.lastEvent = {
      id: room.eventCounter++,
      kind: "join",
      playerId: player.id,
      playerColor: player.color
    };
    this.send(ws, { type: "welcome", playerId, room: this.snapshot(room) });
    this.broadcastState(room);
  }
  handleDisconnect(ws) {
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
      const nextHost = room.players.find((p) => !p.isBot && p.connected);
      if (nextHost) nextHost.isHost = true;
    }
    this.broadcastState(room);
  }
  handleAddBot(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== "lobby" || room.players.length >= COIN_RUSH_MAX_PLAYERS) return;
    const botCount = room.players.filter((p) => p.isBot).length;
    const usedColors = new Set(room.players.map((p) => p.color));
    const color = PLAYER_AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_AVATAR_COLORS[room.players.length % PLAYER_AVATAR_COLORS.length];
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
      botCooldownMs: 2200 + randomInt(1600)
    });
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }
  handleRemoveBot(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== "lobby") return;
    for (let i = room.players.length - 1; i >= 0; i--) {
      if (room.players[i].isBot) {
        room.players.splice(i, 1);
        room.lastActivityMs = Date.now();
        this.broadcastState(room);
        break;
      }
    }
  }
  handleStart(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase === "playing") return;
    if (room.players.length < 2) {
      this.send(ws, { type: "error", code: "need_players" });
      return;
    }
    this.startMatch(room);
  }
  startMatch(room) {
    room.phase = "playing";
    room.winnerId = null;
    room.timeLeftSec = COIN_RUSH_DURATION_SEC;
    room.endsAtMs = Date.now() + COIN_RUSH_DURATION_SEC * 1e3;
    room.lastActivityMs = Date.now();
    for (const p of room.players) {
      p.coins = 0;
      p.clears = 0;
      p.bestCombo = 1;
      if (p.isBot) p.botCooldownMs = 2e3 + randomInt(1800);
    }
    this.seedBoard(room);
    room.lastEvent = null;
    this.broadcastState(room);
  }
  handlePlace(ws, bayIndex, cellKey) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    this.executeMove(room, player, bayIndex, cellKey);
  }
  handleEmote(ws, emote) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (!ALLOWED_EMOTES.includes(emote)) return;
    room.lastEvent = {
      id: room.eventCounter++,
      kind: "emote",
      playerId: player.id,
      playerColor: player.color,
      emote
    };
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }
  executeMove(room, player, bayIndex, cellKey) {
    if (room.phase !== "playing") return false;
    if (!Number.isInteger(bayIndex) || bayIndex < 0 || bayIndex > 2) return false;
    if (typeof cellKey !== "string") return false;
    const stack = room.bays[bayIndex];
    const target = room.cells.get(cellKey);
    if (!stack || !target || target.stack.length > 0) return false;
    target.stack = [...stack];
    target.lastBy = player.id;
    room.bays[bayIndex] = this.spawnStack(room);
    const logicCells = /* @__PURE__ */ new Map();
    room.cells.forEach((cell, key) => {
      logicCells.set(key, {
        key: cell.key,
        q: cell.q,
        r: cell.r,
        stack: [...cell.stack],
        iceHp: 0
      });
    });
    const plan = planCascade(logicCells, cellKey);
    plan.finalCells.forEach((updated, key) => {
      const dest = room.cells.get(key);
      if (dest) {
        dest.stack = updated.stack;
      }
    });
    const goldenHit = plan.clears.some((cl) => room.cells.get(cl.cellKey)?.golden) || plan.bombBlasts.some((bb) => room.cells.get(bb.centerKey)?.golden);
    const inFinalRush = room.timeLeftSec > 0 && room.timeLeftSec <= 15;
    const mult = (goldenHit ? 2 : 1) * (inFinalRush ? 2 : 1);
    let coinsEarned = inFinalRush ? 2 : 1;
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
      kind: plan.bombBlasts.length > 0 ? "bomb" : plan.totalClearedTiles > 0 ? "clear" : "place",
      playerId: player.id,
      playerColor: player.color,
      amount: coinsEarned,
      combo: Math.max(1, plan.finalCombo),
      golden: goldenHit,
      cellKey
    };
    let emptyCount = 0;
    room.cells.forEach((c) => {
      if (c.stack.length === 0) emptyCount += 1;
    });
    if (emptyCount < 3) {
      const occupied = Array.from(room.cells.values()).filter((c) => c.stack.length > 0).sort((a, b) => a.stack.length - b.stack.length).slice(0, 4);
      for (const c of occupied) {
        c.stack = [];
        c.lastBy = void 0;
      }
    }
    this.broadcastState(room);
    return true;
  }
  onTick() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const hasHuman = room.players.some((p) => !p.isBot && p.connected);
      if (!hasHuman && now - room.lastActivityMs > ROOM_IDLE_TTL_MS) {
        this.rooms.delete(code);
        continue;
      }
      if (room.phase !== "playing") continue;
      const remaining = Math.max(0, Math.ceil((room.endsAtMs - now) / 1e3));
      room.timeLeftSec = remaining;
      if (remaining <= 0) {
        room.phase = "finished";
        const ranked = [...room.players].sort((a, b) => b.coins - a.coins || b.clears - a.clears);
        room.winnerId = ranked[0]?.id ?? null;
        room.lastEvent = {
          id: room.eventCounter++,
          kind: "timeout",
          playerId: room.winnerId ?? "",
          playerColor: ranked[0]?.color ?? "#d99a2b"
        };
        this.broadcastState(room);
        continue;
      }
      let botMoved = false;
      for (const p of room.players) {
        if (!p.isBot) continue;
        p.botCooldownMs = (p.botCooldownMs ?? 2500) - 1e3;
        if (p.botCooldownMs <= 0 && !botMoved) {
          this.performBotMove(room, p);
          p.botCooldownMs = 2400 + randomInt(1900);
          botMoved = true;
        }
      }
      this.broadcastState(room);
    }
  }
  performBotMove(room, bot) {
    const emptyCells = Array.from(room.cells.values()).filter((c) => c.stack.length === 0);
    if (emptyCells.length === 0) return;
    let bestBay = 0;
    let bestKey = emptyCells[0].key;
    let bestScore = -1;
    for (let bi = 0; bi < 3; bi++) {
      const stack = room.bays[bi];
      if (!stack) continue;
      for (let i = 0; i < Math.min(8, emptyCells.length); i++) {
        const cell = emptyCells[randomInt(emptyCells.length)];
        const logicCells = /* @__PURE__ */ new Map();
        room.cells.forEach((c, k) => {
          logicCells.set(k, { key: c.key, q: c.q, r: c.r, stack: [...c.stack], iceHp: 0 });
        });
        logicCells.get(cell.key).stack = [...stack];
        const plan = planCascade(logicCells, cell.key);
        const s = plan.totalClearedTiles * (cell.golden ? 12 : 6) + plan.transfers.length * 2 + (cell.golden ? 3 : 0);
        if (s > bestScore) {
          bestScore = s;
          bestBay = bi;
          bestKey = cell.key;
        }
      }
    }
    this.executeMove(room, bot, bestBay, bestKey);
  }
  resolveContext(ws) {
    const meta = this.socketMeta.get(ws);
    if (!meta) return null;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return null;
    return { room, player };
  }
  snapshot(room) {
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
        isHost: p.isHost
      })),
      cells: Array.from(room.cells.values()).map((c) => ({
        key: c.key,
        q: c.q,
        r: c.r,
        stack: [...c.stack],
        golden: c.golden,
        lastBy: c.lastBy
      })),
      bays: room.bays.map((b) => b ? [...b] : null),
      timeLeftSec: room.timeLeftSec,
      durationSec: COIN_RUSH_DURATION_SEC,
      goldenKeys: [...room.goldenKeys],
      lastEvent: room.lastEvent ? { ...room.lastEvent } : null,
      winnerId: room.winnerId
    };
  }
  broadcastState(room) {
    const msg = { type: "state", room: this.snapshot(room) };
    const payload = JSON.stringify(msg);
    for (const p of room.players) {
      if (p.ws && p.ws.readyState === 1) {
        p.ws.send(payload);
      }
    }
  }
  send(ws, msg) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }
};

// server/hexaDuelManager.ts
import crypto2 from "crypto";

// src/game/hexaDuelTypes.ts
var HEXA_DUEL_DURATION_SEC = 60;
var HEXA_DUEL_COLOR_COUNT = 4;
var HEXA_DUEL_MAX_PLAYERS = 2;
var HEXA_DUEL_SHIELD_COST = 15;
var HEXA_DUEL_MAX_SHIELDS = 3;
var DUEL_CODE_REGEX = /^[A-Z0-9]{5}$/;
var DUEL_AVATAR_COLORS = ["#d95f4a", "#3b828e"];
var DUEL_ALLOWED_EMOTES = [
  "clap",
  "fire",
  "crown",
  "bolt"
];

// server/hexaDuelManager.ts
var CODE_CHARS2 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var ROOM_IDLE_TTL_MS2 = 15 * 60 * 1e3;
function randomInt2(max) {
  return crypto2.randomInt(0, max);
}
function generateDuelCode(existing) {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS2[randomInt2(CODE_CHARS2.length)];
    }
    if (!existing.has(code) && DUEL_CODE_REGEX.test(code)) {
      return code;
    }
  }
  return crypto2.randomBytes(3).toString("hex").slice(0, 5).toUpperCase();
}
function create19HexCoords2() {
  const coords = [];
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
var DUEL_BOARD_COORDS = create19HexCoords2();
var HexaDuelManager = class {
  constructor() {
    this.rooms = /* @__PURE__ */ new Map();
    this.socketMeta = /* @__PURE__ */ new Map();
    this.tickHandle = setInterval(() => this.onTick(), 1e3);
  }
  dispose() {
    clearInterval(this.tickHandle);
    this.rooms.clear();
    this.socketMeta.clear();
  }
  getActiveRoomCount() {
    return this.rooms.size;
  }
  createRoom() {
    const code = generateDuelCode(new Set(this.rooms.keys()));
    const room = {
      code,
      phase: "lobby",
      players: [],
      timeLeftSec: HEXA_DUEL_DURATION_SEC,
      endsAtMs: 0,
      lastEvent: null,
      eventCounter: 1,
      winnerId: null,
      lastActivityMs: Date.now()
    };
    this.rooms.set(code, room);
    return code;
  }
  getRoomSummary(code) {
    const normalized = code.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(normalized)) return null;
    const room = this.rooms.get(normalized);
    if (!room) return { exists: false, playerCount: 0, phase: "lobby" };
    return { exists: true, playerCount: room.players.length, phase: room.phase };
  }
  seedPlayerBoard(player) {
    player.cells.clear();
    for (const c of DUEL_BOARD_COORDS) {
      const key = hexKey(c.q, c.r);
      player.cells.set(key, { key, q: c.q, r: c.r, stack: [], iceHp: 0 });
    }
    const nonCenter = DUEL_BOARD_COORDS.filter((c) => !(c.q === 0 && c.r === 0));
    const shuffled = [...nonCenter].sort(() => randomInt2(3) - 1);
    for (let i = 0; i < 5; i++) {
      const cell = player.cells.get(hexKey(shuffled[i].q, shuffled[i].r));
      if (!cell) continue;
      const color = i % HEXA_DUEL_COLOR_COUNT;
      const len = 3 + randomInt2(3);
      cell.stack = Array.from({ length: len }, () => color);
    }
    player.spawnCounter = 0;
    player.bays = [
      this.spawnStack(player),
      this.spawnStack(player),
      this.spawnStack(player)
    ];
  }
  spawnStack(player) {
    player.spawnCounter += 1;
    if (player.spawnCounter % 10 === 0) return [WILD_COLOR, WILD_COLOR];
    if (player.spawnCounter % 13 === 0) return [BOMB_COLOR];
    const exposed = /* @__PURE__ */ new Set();
    player.cells.forEach((cell) => {
      if (cell.iceHp === 0 && cell.stack.length > 0) {
        const top = cell.stack[cell.stack.length - 1];
        if (top >= 0) exposed.add(top);
      }
    });
    const exposedArr = Array.from(exposed);
    const pickColor = () => {
      if (exposedArr.length > 0 && randomInt2(100) < 68) {
        return exposedArr[randomInt2(exposedArr.length)];
      }
      return randomInt2(HEXA_DUEL_COLOR_COUNT);
    };
    const len = 3 + randomInt2(3);
    const primary = pickColor();
    if (randomInt2(100) < 60) {
      return Array.from({ length: len }, () => primary);
    }
    const secondary = pickColor();
    const split = Math.max(1, Math.floor(len / 2));
    return Array.from({ length: len }, (_, i) => i < split ? secondary : primary);
  }
  checkRateLimit(player) {
    const now = Date.now();
    if (now - player.lastActionMs > 1e3) {
      player.lastActionMs = now;
      player.actionCountInWindow = 1;
      return true;
    }
    player.actionCountInWindow += 1;
    return player.actionCountInWindow <= 15;
  }
  joinRoom(ws, rawCode, requestedPlayerId) {
    const code = rawCode.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(code)) {
      this.send(ws, { type: "error", code: "invalid_room" });
      return;
    }
    let room = this.rooms.get(code);
    if (!room) {
      room = {
        code,
        phase: "lobby",
        players: [],
        timeLeftSec: HEXA_DUEL_DURATION_SEC,
        endsAtMs: 0,
        lastEvent: null,
        eventCounter: 1,
        winnerId: null,
        lastActivityMs: Date.now()
      };
      this.rooms.set(code, room);
    }
    room.lastActivityMs = Date.now();
    if (requestedPlayerId && typeof requestedPlayerId === "string") {
      const existing = room.players.find((p) => !p.isBot && p.id === requestedPlayerId);
      if (existing) {
        existing.ws = ws;
        existing.connected = true;
        this.socketMeta.set(ws, { roomCode: code, playerId: existing.id });
        this.send(ws, { type: "welcome", playerId: existing.id, room: this.snapshot(room) });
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
        this.send(ws, { type: "error", code: "room_full" });
        return;
      }
    }
    const usedColors = new Set(room.players.map((p) => p.color));
    const color = DUEL_AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? DUEL_AVATAR_COLORS[0];
    const player = {
      id: crypto2.randomUUID(),
      tag: `P${room.players.filter((p) => !p.isBot).length + 1} #${10 + randomInt2(90)}`,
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
      cells: /* @__PURE__ */ new Map(),
      bays: [null, null, null],
      spawnCounter: 0,
      ws,
      lastActionMs: Date.now(),
      actionCountInWindow: 0
    };
    this.seedPlayerBoard(player);
    room.players.push(player);
    this.socketMeta.set(ws, { roomCode: code, playerId: player.id });
    room.lastEvent = {
      id: room.eventCounter++,
      kind: "join",
      playerId: player.id,
      playerColor: player.color
    };
    this.send(ws, { type: "welcome", playerId: player.id, room: this.snapshot(room) });
    this.broadcastState(room);
  }
  handleDisconnect(ws) {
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
  handleAddBot(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== "lobby" || room.players.length >= HEXA_DUEL_MAX_PLAYERS) return;
    const usedColors = new Set(room.players.map((p) => p.color));
    const color = DUEL_AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? DUEL_AVATAR_COLORS[1];
    const bot = {
      id: `bot-${crypto2.randomUUID()}`,
      tag: "BOT 01",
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
      cells: /* @__PURE__ */ new Map(),
      bays: [null, null, null],
      spawnCounter: 0,
      ws: null,
      lastActionMs: Date.now(),
      actionCountInWindow: 0,
      botCooldownMs: 2400 + randomInt2(1400)
    };
    this.seedPlayerBoard(bot);
    room.players.push(bot);
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }
  handleRemoveBot(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== "lobby") return;
    const idx = room.players.findIndex((p) => p.isBot);
    if (idx >= 0) {
      room.players.splice(idx, 1);
      room.lastActivityMs = Date.now();
      this.broadcastState(room);
    }
  }
  handleStart(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase === "playing") return;
    if (room.players.length < 2) {
      this.send(ws, { type: "error", code: "need_players" });
      return;
    }
    room.phase = "playing";
    room.winnerId = null;
    room.timeLeftSec = HEXA_DUEL_DURATION_SEC;
    room.endsAtMs = Date.now() + HEXA_DUEL_DURATION_SEC * 1e3;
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
      if (p.isBot) p.botCooldownMs = 2400 + randomInt2(1400);
    }
    this.broadcastState(room);
  }
  handleBuyShield(ws) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (room.phase !== "playing") return;
    if (player.coins < HEXA_DUEL_SHIELD_COST || player.shields >= HEXA_DUEL_MAX_SHIELDS) {
      this.send(ws, { type: "error", code: "cannot_shield" });
      return;
    }
    player.coins -= HEXA_DUEL_SHIELD_COST;
    player.shields += 1;
    room.lastEvent = {
      id: room.eventCounter++,
      kind: "shield",
      playerId: player.id,
      playerColor: player.color,
      amount: player.shields
    };
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }
  handleEmote(ws, emote) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    if (!DUEL_ALLOWED_EMOTES.includes(emote)) return;
    room.lastEvent = {
      id: room.eventCounter++,
      kind: "emote",
      playerId: player.id,
      playerColor: player.color,
      emote
    };
    room.lastActivityMs = Date.now();
    this.broadcastState(room);
  }
  handlePlace(ws, bayIndex, cellKey) {
    const ctx = this.resolveContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!this.checkRateLimit(player)) return;
    this.executeMove(room, player, bayIndex, cellKey);
  }
  executeMove(room, player, bayIndex, cellKey) {
    if (room.phase !== "playing") return false;
    if (!Number.isInteger(bayIndex) || bayIndex < 0 || bayIndex > 2) return false;
    if (typeof cellKey !== "string") return false;
    const stack = player.bays[bayIndex];
    const target = player.cells.get(cellKey);
    if (!stack || !target || target.iceHp > 0 || target.stack.length > 0) return false;
    target.stack = [...stack];
    player.bays[bayIndex] = this.spawnStack(player);
    const logicCells = /* @__PURE__ */ new Map();
    player.cells.forEach((c, k) => {
      logicCells.set(k, {
        key: c.key,
        q: c.q,
        r: c.r,
        stack: [...c.stack],
        iceHp: c.iceHp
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
          kind: "blocked",
          playerId: player.id,
          targetId: opponent.id,
          playerColor: opponent.color,
          amount: iceAttackCount
        };
      } else {
        this.applyIceAttack(opponent, iceAttackCount);
        if (hasBomb || plan.finalCombo >= 2) {
          opponent.rushUntilMs = now + 6e3;
        }
        player.attacksSent += iceAttackCount;
        room.lastEvent = {
          id: room.eventCounter++,
          kind: "attack",
          playerId: player.id,
          targetId: opponent.id,
          playerColor: player.color,
          amount: iceAttackCount,
          combo: Math.max(1, plan.finalCombo)
        };
      }
    } else if (hasClear || hasBomb) {
      room.lastEvent = {
        id: room.eventCounter++,
        kind: hasBomb ? "bomb" : "clear",
        playerId: player.id,
        playerColor: player.color,
        amount: scoreGain,
        combo: Math.max(1, plan.finalCombo)
      };
    }
    this.ensurePlayableSpace(player);
    room.lastActivityMs = now;
    this.broadcastState(room);
    return true;
  }
  applyIceAttack(target, count) {
    const emptyCells = Array.from(target.cells.values()).filter(
      (c) => c.iceHp === 0 && c.stack.length === 0
    );
    const shuffled = [...emptyCells].sort(() => randomInt2(3) - 1);
    const toFreeze = Math.min(count, Math.max(0, shuffled.length - 3));
    for (let i = 0; i < toFreeze; i++) {
      shuffled[i].iceHp = 1;
    }
  }
  ensurePlayableSpace(player) {
    const open = Array.from(player.cells.values()).filter(
      (c) => c.iceHp === 0 && c.stack.length === 0
    );
    if (open.length >= 2) return;
    const iced = Array.from(player.cells.values()).filter((c) => c.iceHp > 0);
    for (let i = 0; i < Math.min(2, iced.length); i++) {
      iced[i].iceHp = 0;
    }
    const occupied = Array.from(player.cells.values()).filter((c) => c.stack.length > 0).sort((a, b) => a.stack.length - b.stack.length);
    for (let i = 0; i < Math.min(2, occupied.length); i++) {
      occupied[i].stack = [];
    }
  }
  onTick() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const hasHuman = room.players.some((p) => !p.isBot && p.connected);
      if (!hasHuman && now - room.lastActivityMs > ROOM_IDLE_TTL_MS2) {
        this.rooms.delete(code);
        continue;
      }
      if (room.phase !== "playing") continue;
      const remaining = Math.max(0, Math.ceil((room.endsAtMs - now) / 1e3));
      room.timeLeftSec = remaining;
      if (remaining <= 0) {
        room.phase = "finished";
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
          kind: "timeout",
          playerId: room.winnerId ?? "",
          playerColor: ranked[0]?.color ?? "#d99a2b"
        };
        this.broadcastState(room);
        continue;
      }
      for (const p of room.players) {
        if (!p.isBot) continue;
        p.botCooldownMs = (p.botCooldownMs ?? 2600) - 1e3;
        if (p.botCooldownMs <= 0) {
          this.performBotMove(room, p);
          p.botCooldownMs = 2500 + randomInt2(1700);
        }
      }
      this.broadcastState(room);
    }
  }
  performBotMove(room, bot) {
    if (bot.coins >= HEXA_DUEL_SHIELD_COST && bot.shields === 0 && randomInt2(100) < 40) {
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
        const cell = empty[randomInt2(empty.length)];
        const logic = /* @__PURE__ */ new Map();
        bot.cells.forEach((c, k) => {
          logic.set(k, { key: c.key, q: c.q, r: c.r, stack: [...c.stack], iceHp: c.iceHp });
        });
        logic.get(cell.key).stack = [...stack];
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
  resolveContext(ws) {
    const meta = this.socketMeta.get(ws);
    if (!meta) return null;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return null;
    return { room, player };
  }
  snapshot(room) {
    const now = Date.now();
    const players = room.players.map((p) => ({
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
        iceHp: c.iceHp
      })),
      bays: p.bays.map((b) => b ? [...b] : null)
    }));
    return {
      roomCode: room.code,
      phase: room.phase,
      players,
      timeLeftSec: room.timeLeftSec,
      durationSec: HEXA_DUEL_DURATION_SEC,
      lastEvent: room.lastEvent ? { ...room.lastEvent } : null,
      winnerId: room.winnerId
    };
  }
  broadcastState(room) {
    const msg = { type: "state", room: this.snapshot(room) };
    const payload = JSON.stringify(msg);
    for (const p of room.players) {
      if (p.ws && p.ws.readyState === 1) {
        p.ws.send(payload);
      }
    }
  }
  send(ws, msg) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }
};

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var isProd = process.env.NODE_ENV === "production";
async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "4kb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  const createHits = /* @__PURE__ */ new Map();
  const RATE_WINDOW_MS = 6e4;
  const RATE_MAX_ROOMS = 30;
  const allowRoomCreate = (ip) => {
    const now = Date.now();
    if (createHits.size > 2e3) {
      for (const [key, entry] of createHits) {
        if (entry.resetAt <= now) createHits.delete(key);
      }
    }
    const existing = createHits.get(ip);
    if (!existing || existing.resetAt <= now) {
      createHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return true;
    }
    if (existing.count >= RATE_MAX_ROOMS) return false;
    existing.count += 1;
    return true;
  };
  const allowedOrigins = /* @__PURE__ */ new Set([
    "capacitor://localhost",
    "ionic://localhost",
    "https://localhost",
    "http://localhost"
  ]);
  const appUrlRaw = process.env.APP_URL?.trim();
  if (appUrlRaw) {
    try {
      allowedOrigins.add(new URL(appUrlRaw).origin);
    } catch {
    }
  }
  const extraOrigins = process.env.ALLOWED_ORIGINS?.split(",") ?? [];
  for (const raw of extraOrigins) {
    const trimmed = raw.trim();
    if (trimmed) allowedOrigins.add(trimmed);
  }
  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === "string" && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  const server = http.createServer(app);
  const coinRush = new CoinRushManager();
  const hexaDuel = new HexaDuelManager();
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      rooms: coinRush.getActiveRoomCount(),
      duels: hexaDuel.getActiveRoomCount()
    });
  });
  app.post("/api/rooms", (req, res) => {
    const clientIp = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "local").split(",")[0].trim();
    if (!allowRoomCreate(clientIp)) {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    const roomCode = coinRush.createRoom();
    res.status(201).json({ roomCode });
  });
  app.get("/api/rooms/:code", (req, res) => {
    const rawCode = typeof req.params.code === "string" ? req.params.code : "";
    const normalized = rawCode.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(normalized)) {
      res.status(400).json({ error: "invalid_room" });
      return;
    }
    const summary = coinRush.getRoomSummary(normalized);
    res.json(summary ?? { exists: false, playerCount: 0, phase: "lobby" });
  });
  app.post("/api/duels", (req, res) => {
    const clientIp = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "local").split(",")[0].trim();
    if (!allowRoomCreate(clientIp)) {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    const roomCode = hexaDuel.createRoom();
    res.status(201).json({ roomCode });
  });
  app.get("/api/duels/:code", (req, res) => {
    const rawCode = typeof req.params.code === "string" ? req.params.code : "";
    const normalized = rawCode.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(normalized)) {
      res.status(400).json({ error: "invalid_room" });
      return;
    }
    const summary = hexaDuel.getRoomSummary(normalized);
    res.json(summary ?? { exists: false, playerCount: 0, phase: "lobby" });
  });
  const coinRushWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const hexaDuelWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  coinRushWss.on("connection", (ws) => {
    ws.on("message", (data) => {
      let msg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        ws.send(JSON.stringify({ type: "error", code: "bad_json" }));
        return;
      }
      if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;
      switch (msg.type) {
        case "join":
          if (typeof msg.roomCode === "string") {
            coinRush.joinRoom(
              ws,
              msg.roomCode,
              typeof msg.playerId === "string" ? msg.playerId : void 0
            );
          }
          break;
        case "addBot":
          coinRush.handleAddBot(ws);
          break;
        case "removeBot":
          coinRush.handleRemoveBot(ws);
          break;
        case "start":
        case "rematch":
          coinRush.handleStart(ws);
          break;
        case "place":
          if (typeof msg.bayIndex === "number" && typeof msg.cellKey === "string") {
            coinRush.handlePlace(ws, msg.bayIndex, msg.cellKey);
          }
          break;
        case "emote":
          if (typeof msg.emote === "string" && ALLOWED_EMOTES.includes(msg.emote)) {
            coinRush.handleEmote(ws, msg.emote);
          }
          break;
        case "ping":
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: "pong" }));
          break;
      }
    });
    ws.on("close", () => coinRush.handleDisconnect(ws));
    ws.on("error", () => coinRush.handleDisconnect(ws));
  });
  hexaDuelWss.on("connection", (ws) => {
    ws.on("message", (data) => {
      let msg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        ws.send(JSON.stringify({ type: "error", code: "bad_json" }));
        return;
      }
      if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;
      switch (msg.type) {
        case "join":
          if (typeof msg.roomCode === "string") {
            hexaDuel.joinRoom(
              ws,
              msg.roomCode,
              typeof msg.playerId === "string" ? msg.playerId : void 0
            );
          }
          break;
        case "addBot":
          hexaDuel.handleAddBot(ws);
          break;
        case "removeBot":
          hexaDuel.handleRemoveBot(ws);
          break;
        case "start":
        case "rematch":
          hexaDuel.handleStart(ws);
          break;
        case "place":
          if (typeof msg.bayIndex === "number" && typeof msg.cellKey === "string") {
            hexaDuel.handlePlace(ws, msg.bayIndex, msg.cellKey);
          }
          break;
        case "buyShield":
          hexaDuel.handleBuyShield(ws);
          break;
        case "emote":
          if (typeof msg.emote === "string" && DUEL_ALLOWED_EMOTES.includes(msg.emote)) {
            hexaDuel.handleEmote(ws, msg.emote);
          }
          break;
        case "ping":
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: "pong" }));
          break;
      }
    });
    ws.on("close", () => hexaDuel.handleDisconnect(ws));
    ws.on("error", () => hexaDuel.handleDisconnect(ws));
  });
  server.on("upgrade", (req, socket, head) => {
    try {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      if (url.pathname === "/ws/coin-rush") {
        coinRushWss.handleUpgrade(req, socket, head, (ws) => {
          coinRushWss.emit("connection", ws, req);
        });
      } else if (url.pathname === "/ws/hexa-duel") {
        hexaDuelWss.handleUpgrade(req, socket, head, (ws) => {
          hexaDuelWss.emit("connection", ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method === "GET" && !req.path.startsWith("/api/") && !req.path.startsWith("/ws/")) {
        res.sendFile(path.join(distDir, "index.html"));
        return;
      }
      next();
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Hexa Flow server listening on http://0.0.0.0:${PORT}`);
  });
  const shutdown = () => {
    coinRush.dispose();
    hexaDuel.dispose();
    coinRushWss.close();
    hexaDuelWss.close();
    server.close();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
