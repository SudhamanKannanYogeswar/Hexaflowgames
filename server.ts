import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, type WebSocket } from 'ws';
import { CoinRushManager } from './server/coinRushManager.ts';
import { HexaDuelManager } from './server/hexaDuelManager.ts';
import {
  ALLOWED_EMOTES,
  ROOM_CODE_REGEX,
  type CoinRushClientMsg,
  type CoinRushEmoteId,
} from './src/game/coinRushTypes.ts';
import {
  DUEL_ALLOWED_EMOTES,
  DUEL_CODE_REGEX,
  type HexaDuelClientMsg,
  type HexaDuelEmoteId,
} from './src/game/hexaDuelTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4kb' }));

  // Baseline security headers (avoid X-Frame-Options: DENY so preview iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Lightweight bounded per-IP limiter for room creation (prevents spam/RAM exhaustion)
  const createHits = new Map<string, { count: number; resetAt: number }>();
  const RATE_WINDOW_MS = 60_000;
  const RATE_MAX_ROOMS = 30;
  const allowRoomCreate = (ip: string): boolean => {
    const now = Date.now();
    if (createHits.size > 2000) {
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

  const allowedOrigins = new Set<string>([
    'capacitor://localhost',
    'ionic://localhost',
    'https://localhost',
    'http://localhost',
  ]);
  const appUrlRaw = process.env.APP_URL?.trim();
  if (appUrlRaw) {
    try {
      allowedOrigins.add(new URL(appUrlRaw).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const extraOrigins = process.env.ALLOWED_ORIGINS?.split(',') ?? [];
  for (const raw of extraOrigins) {
    const trimmed = raw.trim();
    if (trimmed) allowedOrigins.add(trimmed);
  }

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const server = http.createServer(app);
  const coinRush = new CoinRushManager();
  const hexaDuel = new HexaDuelManager();

  // Lightweight REST endpoints for Coin Rush & Hexa Duel room creation
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: coinRush.getActiveRoomCount(),
      duels: hexaDuel.getActiveRoomCount(),
    });
  });

  app.post('/api/rooms', (req, res) => {
    const clientIp = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local').split(',')[0].trim();
    if (!allowRoomCreate(clientIp)) {
      res.status(429).json({ error: 'rate_limited' });
      return;
    }
    const roomCode = coinRush.createRoom();
    res.status(201).json({ roomCode });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const rawCode = typeof req.params.code === 'string' ? req.params.code : '';
    const normalized = rawCode.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(normalized)) {
      res.status(400).json({ error: 'invalid_room' });
      return;
    }
    const summary = coinRush.getRoomSummary(normalized);
    res.json(summary ?? { exists: false, playerCount: 0, phase: 'lobby' });
  });

  app.post('/api/duels', (req, res) => {
    const clientIp = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local').split(',')[0].trim();
    if (!allowRoomCreate(clientIp)) {
      res.status(429).json({ error: 'rate_limited' });
      return;
    }
    const roomCode = hexaDuel.createRoom();
    res.status(201).json({ roomCode });
  });

  app.get('/api/duels/:code', (req, res) => {
    const rawCode = typeof req.params.code === 'string' ? req.params.code : '';
    const normalized = rawCode.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(normalized)) {
      res.status(400).json({ error: 'invalid_room' });
      return;
    }
    const summary = hexaDuel.getRoomSummary(normalized);
    res.json(summary ?? { exists: false, playerCount: 0, phase: 'lobby' });
  });

  // Two isolated noServer WebSocketServers routed explicitly on HTTP upgrade
  const coinRushWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const hexaDuelWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });

  coinRushWss.on('connection', (ws: WebSocket) => {
    ws.on('message', (data) => {
      let msg: CoinRushClientMsg;
      try {
        msg = JSON.parse(String(data)) as CoinRushClientMsg;
      } catch {
        ws.send(JSON.stringify({ type: 'error', code: 'bad_json' }));
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'join':
          if (typeof msg.roomCode === 'string') {
            coinRush.joinRoom(
              ws,
              msg.roomCode,
              typeof msg.playerId === 'string' ? msg.playerId : undefined
            );
          }
          break;
        case 'addBot':
          coinRush.handleAddBot(ws);
          break;
        case 'removeBot':
          coinRush.handleRemoveBot(ws);
          break;
        case 'start':
        case 'rematch':
          coinRush.handleStart(ws);
          break;
        case 'place':
          if (typeof msg.bayIndex === 'number' && typeof msg.cellKey === 'string') {
            coinRush.handlePlace(ws, msg.bayIndex, msg.cellKey);
          }
          break;
        case 'emote':
          if (
            typeof msg.emote === 'string' &&
            ALLOWED_EMOTES.includes(msg.emote as CoinRushEmoteId)
          ) {
            coinRush.handleEmote(ws, msg.emote as CoinRushEmoteId);
          }
          break;
        case 'ping':
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    });
    ws.on('close', () => coinRush.handleDisconnect(ws));
    ws.on('error', () => coinRush.handleDisconnect(ws));
  });

  hexaDuelWss.on('connection', (ws: WebSocket) => {
    ws.on('message', (data) => {
      let msg: HexaDuelClientMsg;
      try {
        msg = JSON.parse(String(data)) as HexaDuelClientMsg;
      } catch {
        ws.send(JSON.stringify({ type: 'error', code: 'bad_json' }));
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'join':
          if (typeof msg.roomCode === 'string') {
            hexaDuel.joinRoom(
              ws,
              msg.roomCode,
              typeof msg.playerId === 'string' ? msg.playerId : undefined
            );
          }
          break;
        case 'addBot':
          hexaDuel.handleAddBot(ws);
          break;
        case 'removeBot':
          hexaDuel.handleRemoveBot(ws);
          break;
        case 'start':
        case 'rematch':
          hexaDuel.handleStart(ws);
          break;
        case 'place':
          if (typeof msg.bayIndex === 'number' && typeof msg.cellKey === 'string') {
            hexaDuel.handlePlace(ws, msg.bayIndex, msg.cellKey);
          }
          break;
        case 'buyShield':
          hexaDuel.handleBuyShield(ws);
          break;
        case 'emote':
          if (
            typeof msg.emote === 'string' &&
            DUEL_ALLOWED_EMOTES.includes(msg.emote as HexaDuelEmoteId)
          ) {
            hexaDuel.handleEmote(ws, msg.emote as HexaDuelEmoteId);
          }
          break;
        case 'ping':
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    });
    ws.on('close', () => hexaDuel.handleDisconnect(ws));
    ws.on('error', () => hexaDuel.handleDisconnect(ws));
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      if (url.pathname === '/ws/coin-rush') {
        coinRushWss.handleUpgrade(req, socket, head, (ws) => {
          coinRushWss.emit('connection', ws, req);
        });
      } else if (url.pathname === '/ws/hexa-duel') {
        hexaDuelWss.handleUpgrade(req, socket, head, (ws) => {
          hexaDuelWss.emit('connection', ws, req);
        });
      }
      // Leave other upgrade paths (if any) untouched
    } catch {
      socket.destroy();
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.startsWith('/ws/')) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      next();
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Hexa Flow server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    coinRush.dispose();
    hexaDuel.dispose();
    coinRushWss.close();
    hexaDuelWss.close();
    server.close();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
