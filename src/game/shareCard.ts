import { axialToWorld } from './hexMath';
import { THEMES } from './themes';
import type { AxialCoord, GameMode, ThemeId } from './types';

export interface ScoreCardOptions {
  mode: GameMode;
  level: number;
  score: number;
  bestCombo: number;
  dailyStreak: number;
  dailyDateKey?: string;
  challengeSeed?: number;
  themeId: ThemeId;
  boardCoords: AxialCoord[];
  shareUrl: string;
  shareText: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    const x = cx + radius * Math.cos(ang);
    const y = cy + radius * Math.sin(ang);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export async function renderScoreCardBlob(opts: ScoreCardOptions): Promise<Blob | null> {
  try {
    const canvas = document.createElement('canvas');
    const size = 1080;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const theme = THEMES[opts.themeId];

    // Warm full-bleed background matching active theme
    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, theme.background);
    bgGrad.addColorStop(1, theme.tableColor);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle decorative corner glow
    ctx.save();
    ctx.globalAlpha = theme.isDark ? 0.24 : 0.16;
    const rad = ctx.createRadialGradient(size * 0.5, size * 0.42, 40, size * 0.5, size * 0.42, 480);
    rad.addColorStop(0, theme.hudAccent);
    rad.addColorStop(1, 'transparent');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    // Crisp outer card frame
    drawRoundedRect(ctx, 72, 72, size - 144, size - 144, 56);
    ctx.fillStyle = theme.hudBg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.hudBorder;
    ctx.stroke();

    // Brand mark
    ctx.fillStyle = theme.hudText;
    ctx.font = '800 56px Outfit, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HEXA FLOW', size / 2, 168);

    // Mode tag badge
    const badgeLabel =
      opts.mode === 'daily' && opts.dailyDateKey
        ? `${opts.dailyDateKey}  ·  ${opts.dailyStreak > 0 ? `🔥 ${opts.dailyStreak}` : 'DAILY'}`
        : opts.mode === 'challenge' && opts.challengeSeed
          ? `#${opts.challengeSeed}`
          : `L${opts.level}`;

    ctx.font = '700 32px Outfit, system-ui, sans-serif';
    const textW = ctx.measureText(badgeLabel).width;
    const pillW = Math.max(190, textW + 64);
    drawRoundedRect(ctx, (size - pillW) / 2, 224, pillW, 62, 20);
    ctx.fillStyle = theme.hudAccent;
    ctx.fill();
    ctx.fillStyle = theme.hudAccentText;
    ctx.fillText(badgeLabel, size / 2, 256);

    // Board silhouette miniature drawn directly from real hex coordinates
    const coords = opts.boardCoords.length > 0 ? opts.boardCoords : [{ q: 0, r: 0 }];
    const worldPts = coords.map((c) => axialToWorld(c.q, c.r));
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    worldPts.forEach((p) => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    });
    const span = Math.max(1, maxX - minX + 1.8, maxZ - minZ + 1.8);
    const scale = 340 / span;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const boardCenterY = 500;

    worldPts.forEach((p, idx) => {
      const sx = size / 2 + (p.x - midX) * scale;
      const sy = boardCenterY + (p.z - midZ) * scale;
      const swatch = theme.tiles[idx % 6];
      drawHex(ctx, sx, sy + 5, scale * 0.82);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fill();
      drawHex(ctx, sx, sy, scale * 0.82);
      ctx.fillStyle = swatch.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.stroke();
    });

    // Hero Score & Combo row
    ctx.fillStyle = theme.hudText;
    ctx.font = '800 132px Outfit, system-ui, sans-serif';
    ctx.fillText(String(opts.score), size / 2, 792);

    ctx.fillStyle = theme.hudAccent;
    ctx.font = '800 46px Outfit, system-ui, sans-serif';
    ctx.fillText(`×${opts.bestCombo}`, size / 2, 886);

    // Subtle footer divider + seed/host hint
    ctx.fillStyle = theme.hudMuted;
    ctx.font = '600 24px Outfit, system-ui, sans-serif';
    const hostHint =
      typeof window !== 'undefined' && window.location.host
        ? window.location.host
        : 'hexa-flow';
    ctx.fillText(hostHint, size / 2, 956);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png', 0.94);
    });
  } catch {
    return null;
  }
}

export async function shareScoreCard(opts: ScoreCardOptions): Promise<boolean> {
  try {
    const blob = await renderScoreCardBlob(opts);
    const fullText = opts.shareUrl ? `${opts.shareText}\n${opts.shareUrl}` : opts.shareText;

    if (blob && typeof File !== 'undefined' && navigator.share) {
      const file = new File([blob], 'hexa-flow-score.png', { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (nav.canShare && nav.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Hexa Flow',
          text: fullText,
          files: [file],
        });
        return true;
      }
    }

    if (navigator.share) {
      await navigator.share({
        title: 'Hexa Flow',
        text: opts.shareText,
        url: opts.shareUrl || undefined,
      });
      return true;
    }

    // Desktop fallback: copy text + link cleanly and offer PNG download
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(fullText);
    }
    if (blob) {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'hexa-flow-score.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    }
    return true;
  } catch {
    return false;
  }
}
