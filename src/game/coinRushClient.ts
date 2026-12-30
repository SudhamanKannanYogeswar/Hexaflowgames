import {
  ROOM_CODE_REGEX,
  type CoinRushClientMsg,
  type CoinRushEmoteId,
  type CoinRushRoomSnapshot,
  type CoinRushServerMsg,
} from './coinRushTypes';
import {
  buildPublicShareBaseUrl,
  resolveApiUrl,
  resolveWebSocketUrl,
} from '../lib/serverConfig';

export interface CoinRushClientCallbacks {
  onStatus: (status: 'connecting' | 'connected' | 'reconnecting' | 'offline') => void;
  onWelcome: (playerId: string, room: CoinRushRoomSnapshot) => void;
  onState: (room: CoinRushRoomSnapshot) => void;
  onError: (code: string) => void;
}

export function parseRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    if (!raw) return null;
    const normalized = raw.trim().toUpperCase();
    return ROOM_CODE_REGEX.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function buildRoomShareUrl(roomCode: string): string {
  try {
    const url = new URL(buildPublicShareBaseUrl());
    url.search = '';
    url.searchParams.set('room', roomCode.toUpperCase());
    return url.toString();
  } catch {
    return window.location.origin;
  }
}

export async function createCoinRushRoom(): Promise<string | null> {
  try {
    const res = await fetch(resolveApiUrl('/api/rooms'), { method: 'POST' });
    if (!res.ok) return null;
    const data = (await res.json()) as { roomCode?: string };
    return data.roomCode && ROOM_CODE_REGEX.test(data.roomCode) ? data.roomCode : null;
  } catch {
    return null;
  }
}

export class CoinRushClient {
  private ws: WebSocket | null = null;
  private roomCode: string | null = null;
  private playerId: string | undefined;
  private callbacks: CoinRushClientCallbacks;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempts = 0;
  private closedByUser = false;

  constructor(callbacks: CoinRushClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(roomCode: string): void {
    const normalized = roomCode.trim().toUpperCase();
    if (!ROOM_CODE_REGEX.test(normalized)) {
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
        // ignore close errors
      }
      this.ws = null;
    }

    this.callbacks.onStatus(this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting');

    const wsUrl = resolveWebSocketUrl('/ws/coin-rush');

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
          const msg = JSON.parse(String(ev.data)) as CoinRushServerMsg;
          if (msg.type === 'welcome') {
            this.playerId = msg.playerId;
            this.callbacks.onWelcome(msg.playerId, msg.room);
          } else if (msg.type === 'state') {
            this.callbacks.onState(msg.room);
          } else if (msg.type === 'error') {
            this.callbacks.onError(msg.code);
          }
        } catch {
          // ignore malformed server frame
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.cleanupTimers();
        if (this.closedByUser) return;
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        // Let onclose drive reconnect cleanly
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

  private send(msg: CoinRushClientMsg): void {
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

  public sendEmote(emote: CoinRushEmoteId): void {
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
