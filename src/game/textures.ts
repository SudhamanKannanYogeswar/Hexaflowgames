import * as THREE from 'three';
import type { ThemeConfig } from './themes';

export interface ProceduralTextureSet {
  tableMap: THREE.CanvasTexture;
  tableRoughness: THREE.CanvasTexture;
  backdropMap: THREE.CanvasTexture;
  tileBumpMap: THREE.CanvasTexture;
  beltMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  slotGlowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawHexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Lush vertical + radial studio gradient backdrop with soft translucent hex bokeh accents */
function createStudioBackdropTexture(theme: ThemeConfig): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 1024);

  const vGrad = ctx.createLinearGradient(0, 0, 0, 1024);
  vGrad.addColorStop(0, theme.bgTop);
  vGrad.addColorStop(0.55, theme.background);
  vGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 1024);

  // Soft overhead studio light pool behind the 3D board
  const rGrad = ctx.createRadialGradient(256, 460, 40, 256, 460, 420);
  rGrad.addColorStop(0, theme.isDark ? 'rgba(42, 134, 255, 0.42)' : 'rgba(255, 255, 255, 0.58)');
  rGrad.addColorStop(0.55, theme.isDark ? 'rgba(24, 92, 224, 0.14)' : 'rgba(255, 255, 255, 0.18)');
  rGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rGrad;
  ctx.fillRect(0, 0, 512, 1024);

  // Subtle decorative hexagonal bokeh silhouettes around the edges
  const hexBokeh = [
    { x: 64, y: 170, r: 46, a: 0.11 },
    { x: 452, y: 210, r: 58, a: 0.1 },
    { x: 48, y: 420, r: 34, a: 0.08 },
    { x: 468, y: 520, r: 42, a: 0.09 },
    { x: 108, y: 760, r: 64, a: 0.08 },
    { x: 416, y: 810, r: 52, a: 0.1 },
    { x: 268, y: 120, r: 30, a: 0.07 },
  ];
  for (const h of hexBokeh) {
    drawHexPath(ctx, h.x, h.y, h.r);
    ctx.fillStyle = theme.isDark
      ? `rgba(110, 185, 255, ${h.a})`
      : `rgba(255, 255, 255, ${h.a * 1.9})`;
    ctx.fill();
    ctx.strokeStyle = theme.isDark
      ? `rgba(140, 210, 255, ${h.a * 1.4})`
      : `rgba(255, 255, 255, ${h.a * 2.4})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Soft studio diagonal light sheen for depth
  ctx.save();
  ctx.translate(256, 320);
  ctx.rotate(-0.45);
  const beam = ctx.createLinearGradient(0, -180, 0, 180);
  beam.addColorStop(0, 'rgba(255,255,255,0)');
  beam.addColorStop(0.5, theme.isDark ? 'rgba(84,182,255,0.08)' : 'rgba(255,255,255,0.2)');
  beam.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(-450, -180, 900, 360);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Clean studio tabletop surface with soft diagonal glossy light bands and subtle hex watermark */
function createStudioTableTextures(
  theme: ThemeConfig,
  maxAniso: number
): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(512, 512);
  const [rc, rctx] = makeCanvas(512, 512);

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, theme.tableColor);
  grad.addColorStop(1, theme.tableSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  rctx.fillStyle = theme.isDark ? '#5c5c5c' : '#808080';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle geometric hexagonal surface pattern for tactile scale & depth
  const r = 42;
  const dx = r * Math.sqrt(3);
  const dy = r * 1.5;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = theme.isDark
    ? 'rgba(80, 165, 255, 0.14)'
    : 'rgba(255, 255, 255, 0.34)';
  rctx.strokeStyle = 'rgba(200, 200, 200, 0.4)';
  rctx.lineWidth = 2;

  for (let row = -1; row <= Math.ceil(512 / dy) + 1; row++) {
    for (let col = -1; col <= Math.ceil(512 / dx) + 1; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      drawHexPath(ctx, cx, cy, r * 0.92);
      ctx.stroke();
      if ((row + col) % 4 === 0) {
        ctx.fillStyle = theme.isDark
          ? 'rgba(56, 148, 255, 0.08)'
          : 'rgba(255, 255, 255, 0.2)';
        ctx.fill();
      }
      rctx.stroke();
    }
  }

  // Soft studio glossy sweep bands
  const sheen = ctx.createLinearGradient(0, 0, 512, 256);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.45, theme.isDark ? 'rgba(60,165,255,0.06)' : 'rgba(255,255,255,0.14)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 512);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.5, 3.5);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const rough = new THREE.CanvasTexture(rc);
  rough.wrapS = THREE.RepeatWrapping;
  rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(3.5, 3.5);
  rough.anisotropy = maxAniso;

  return { map, rough };
}

function createTileBumpTexture(theme: ThemeConfig, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Pronounced pillowed resin dome with subtle recessed perimeter rim for razor-sharp specular sheen
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, theme.isDark ? '#b8b8b8' : '#b2b2b2');
  grad.addColorStop(0.58, '#8a8a8a');
  grad.addColorStop(0.84, '#646464');
  grad.addColorStop(1, '#4c4c4c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Ultra-fine lacquer micro-polish so close-up reflections read like real cast acrylic
  for (let i = 0; i < 480; i++) {
    const x = (i * 61) % 256;
    const y = (i * 117) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(170,170,170,0.06)' : 'rgba(90,90,90,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBeltTexture(theme: ThemeConfig, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = theme.conveyorBelt;
  ctx.fillRect(0, 0, 256, 128);

  // Deep machined metallic tread slats with crisp brushed specular edge highlights
  const slatCount = 8;
  const w = 256 / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const x = i * w;
    const sg = ctx.createLinearGradient(x + 2, 0, x + w - 3, 0);
    sg.addColorStop(0, theme.conveyorSlat);
    sg.addColorStop(0.35, 'rgba(255,255,255,0.22)');
    sg.addColorStop(0.65, theme.conveyorSlat);
    sg.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = sg;
    ctx.fillRect(x + 2, 8, w - 5, 112);

    // Top specular ridge line
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 2, 8, 2.5, 112);
    // Dark recessed groove
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + w - 4, 6, 3, 116);
  }

  // Soft glossy horizontal glass sheen down the center of the track
  const trackSheen = ctx.createLinearGradient(0, 0, 0, 128);
  trackSheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  trackSheen.addColorStop(0.18, 'rgba(255,255,255,0.03)');
  trackSheen.addColorStop(0.82, 'rgba(0,0,0,0.06)');
  trackSheen.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = trackSheen;
  ctx.fillRect(0, 0, 256, 128);

  // Bright luminous directional chevron arrows running along the belt
  ctx.strokeStyle = theme.isDark ? 'rgba(64, 226, 255, 0.78)' : 'rgba(130, 224, 255, 0.68)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const cx = i * 64 + 32;
    ctx.beginPath();
    ctx.moveTo(cx + 10, 42);
    ctx.lineTo(cx - 6, 64);
    ctx.lineTo(cx + 10, 86);
    ctx.stroke();
  }

  // Outer twin glowing cyan guide lanes
  ctx.fillStyle = theme.isDark ? 'rgba(64, 226, 255, 0.6)' : 'rgba(120, 218, 255, 0.5)';
  ctx.fillRect(0, 3, 256, 4);
  ctx.fillRect(0, 121, 256, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3.2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(theme: ThemeConfig): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  if (theme.isDark) {
    grad.addColorStop(0, 'rgba(0, 5, 22, 0.88)');
    grad.addColorStop(0.5, 'rgba(0, 10, 42, 0.52)');
    grad.addColorStop(0.82, 'rgba(0, 12, 48, 0.16)');
    grad.addColorStop(1, 'rgba(0, 12, 48, 0)');
  } else {
    // Rich cool indigo-blue grounded studio shadow so floating boards & stacks unmistakably pop!
    grad.addColorStop(0, 'rgba(18, 28, 74, 0.58)');
    grad.addColorStop(0.48, 'rgba(24, 38, 92, 0.3)');
    grad.addColorStop(0.8, 'rgba(24, 38, 92, 0.09)');
    grad.addColorStop(1, 'rgba(24, 38, 92, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Electric radial glow texture used under hovered/active board cells while dragging */
function createSlotGlowTexture(theme: ThemeConfig): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, theme.isDark ? 'rgba(84, 232, 255, 0.92)' : 'rgba(12, 168, 255, 0.72)');
  grad.addColorStop(0.52, theme.isDark ? 'rgba(24, 178, 255, 0.48)' : 'rgba(38, 194, 255, 0.32)');
  grad.addColorStop(1, 'rgba(24, 178, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildThemeTextures(
  theme: ThemeConfig,
  maxAniso: number
): ProceduralTextureSet {
  const table = createStudioTableTextures(theme, maxAniso);
  const backdropMap = createStudioBackdropTexture(theme);
  const tileBumpMap = createTileBumpTexture(theme, maxAniso);
  const beltMap = createBeltTexture(theme, maxAniso);
  const contactShadowMap = createContactShadowTexture(theme);
  const slotGlowMap = createSlotGlowTexture(theme);

  return {
    tableMap: table.map,
    tableRoughness: table.rough,
    backdropMap,
    tileBumpMap,
    beltMap,
    contactShadowMap,
    slotGlowMap,
    dispose: () => {
      table.map.dispose();
      table.rough.dispose();
      backdropMap.dispose();
      tileBumpMap.dispose();
      beltMap.dispose();
      contactShadowMap.dispose();
      slotGlowMap.dispose();
    },
  };
}
