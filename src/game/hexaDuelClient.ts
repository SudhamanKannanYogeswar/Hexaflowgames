import {
  DUEL_CODE_REGEX,
  type HexaDuelClientMsg,
  type HexaDuelEmoteId,
  type HexaDuelRoomSnapshot,
  type HexaDuelServerMsg,
} from './hexaDuelTypes';
import {
  buildPublicShareBaseUrl,
  resolveApiUrl,
  resolveWebSocketUrl,
} from '../lib/serverConfig';

export interface HexaDuelClientCallbacks {
  onStatus: (status: 'connecting' | 'connected' | 'reconnecting' | 'offline') => void;
  onWelcome: (playerId: string, room: HexaDuelRoomSnapshot) => void;
  onState: (room: HexaDuelRoomSnapshot) => void;
  onError: (code: string) => void;
}

export function parseDuelCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('duel');
    if (!raw) return null;
    const normalized = raw.trim().toUpperCase();
    return DUEL_CODE_REGEX.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function buildDuelShareUrl(roomCode: string): string {
  try {
    const url = new URL(buildPublicShareBaseUrl());
    url.search = '';
    url.searchParams.set('duel', roomCode.toUpperCase());
    return url.toString();
  } catch {
    return window.location.origin;
  }
}

export async function createHexaDuelRoom(): Promise<string | null> {
  try {
    const res = await fetch(resolveApiUrl('/api/duels'), { method: 'POST' });
    if (!res.ok) return null;
    const data = (await res.json()) as { roomCode?: string };
    return data.roomCode && DUEL_CODE_REGEX.test(data.roomCode) ? data.roomCode : null;
  } catch {
    return null;
  }
}

export class HexaDuelClient {
  private ws: WebSocket | null = null;
  private roomCode: string | null = null;
  private playerId: string | undefined;
  private callbacks: HexaDuelClientCallbacks;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempts = 0;
  private closedByUser = false;

  constructor(callbacks: HexaDuelClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(roomCode: string): void {
    const normalized = roomCode.trim().toUpperCase();
    if (!DUEL_CODE_REGEX.test(normalized)) {
      this.callbacks.onError('invalid_room');
      return;
    }
    this.roomCode = normalized;
    this.closedByUser = false;
    this.reconnectAttempts = 0;
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.roomCode || this.closedByUser) return;
    this.cleanupTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.callbacks.onStatus(this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting');

    const wsUrl = resolveWebSocketUrl('/ws/hexa-duel');

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws || this.closedByUser) return;
        this.reconnectAttempts = 0;
        this.callbacks.onStatus('connected');
        this.send({
          type: 'join',
          roomCode: this.roomCode!,
          playerId: this.playerId,
        });
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping' });
        }, 20000);
      };

      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        try {
          const msg = JSON.parse(String(ev.data)) as HexaDuelServerMsg;
          if (msg.type === 'welcome') {
            this.playerId = msg.playerId;
            this.callbacks.onWelcome(msg.playerId, msg.room);
          } else if (msg.type === 'state') {
            this.callbacks.onState(msg.room);
          } else if (msg.type === 'error') {
            this.callbacks.onError(msg.code);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.cleanupTimers();
        if (this.closedByUser) return;
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        // Let onclose handle reconnect cleanly
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.closedByUser || this.reconnectAttempts >= 6) {
      this.callbacks.onStatus('offline');
      return;
    }
    this.reconnectAttempts += 1;
    this.callbacks.onStatus('reconnecting');
    const delayMs = Math.min(8000, 700 * Math.pow(1.6, this.reconnectAttempts - 1));
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket();
    }, delayMs);
  }

  private cleanupTimers(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(msg: HexaDuelClientMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public addBot(): void {
    this.send({ type: 'addBot' });
  }

  public removeBot(): void {
    this.send({ type: 'removeBot' });
  }

  public startMatch(): void {
    this.send({ type: 'start' });
  }

  public rematch(): void {
    this.send({ type: 'rematch' });
  }

  public placeTile(bayIndex: number, cellKey: string): void {
    this.send({ type: 'place', bayIndex, cellKey });
  }

  public buyShield(): void {
    this.send({ type: 'buyShield' });
  }

  public sendEmote(emote: HexaDuelEmoteId): void {
    this.send({ type: 'emote', emote });
  }

  public disconnect(): void {
    this.closedByUser = true;
    this.cleanupTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.roomCode = null;
    this.playerId = undefined;
  }
}
