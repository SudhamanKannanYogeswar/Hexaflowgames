import * as THREE from 'three';
import { HEX_RADIUS } from './hexMath';

export interface ObstacleVisualHandles {
  root: THREE.Group;
  jellyMesh?: THREE.Group;
  tarMesh?: THREE.Group;
  crateMesh?: THREE.Group;
  ribbonMesh?: THREE.Group;
  mysteryMesh?: THREE.Group;
  bombTimerMesh?: THREE.Group;
  portalMesh?: THREE.Group;
  lavaMesh?: THREE.Group;
  /** Current state snapshot used to avoid unnecessary geometry rebuilds */
  sig: string;
}

export interface ObstacleStateSnapshot {
  frostingHp: number;
  tarHp: number;
  crateHp: number;
  ribbonHp: number;
  mysteryHidden: boolean;
  countdownMoves: number;
  isPortal: boolean;
  lavaActive: boolean;
  lavaCooldown: number;
  stackHeight: number;
}

function createRoundedHexShape(radius: number, cornerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
  }
  for (let i = 0; i < 6; i++) {
    const prev = pts[(i + 5) % 6];
    const curr = pts[i];
    const next = pts[(i + 1) % 6];
    const d1 = new THREE.Vector2().subVectors(prev, curr).normalize().multiplyScalar(cornerRadius);
    const d2 = new THREE.Vector2().subVectors(next, curr).normalize().multiplyScalar(cornerRadius);
    const p1 = new THREE.Vector2().addVectors(curr, d1);
    const p2 = new THREE.Vector2().addVectors(curr, d2);
    if (i === 0) shape.moveTo(p1.x, p1.y);
    else shape.lineTo(p1.x, p1.y);
    shape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
  }
  shape.closePath();
  return shape;
}

function createRingGeo(outerR: number, innerR: number, height: number): THREE.ExtrudeGeometry {
  const shape = createRoundedHexShape(outerR, 0.1);
  const hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Procedurally paints a crisp glowing swirl texture for Licorice Crates & Candy Jelly */
function createSwirlTexture(bgHex: string, stripeHex: string): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = stripeHex;
    ctx.lineWidth = 10;
    for (let arm = 0; arm < 4; arm++) {
      ctx.save();
      ctx.rotate((arm * Math.PI) / 2);
      ctx.beginPath();
      for (let t = 0; t < 2.2; t += 0.08) {
        const r = t * 24;
        const x = Math.cos(t * 2.5) * r;
        const y = Math.sin(t * 2.5) * r;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedurally paints a bold high-contrast glowing numeral texture for Bomb Countdown rings */
function createCountdownBadgeTexture(num: number, urgent: boolean): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, 56);
    if (urgent) {
      grad.addColorStop(0, '#ff4d4d');
      grad.addColorStop(1, '#7f1d1d');
    } else {
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(1, '#78350f');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = urgent ? '#fde047' : '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 66px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.max(0, num)), size / 2, size / 2 + 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedurally paints a glossy golden `?` prism face for Mystery Stacks */
function createQuestionTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2e1065';
    ctx.fillRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, 64);
    grad.addColorStop(0, '#a855f7');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 76px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', size / 2, size / 2 + 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedurally paints glowing magma veins for Rising Lava cells */
function createLavaTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b0a0a';
    ctx.fillRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, 64);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.32, '#f97316');
    grad.addColorStop(0.7, '#dc2626');
    grad.addColorStop(1, '#450a0a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      const a = (i / 6) * Math.PI * 2;
      ctx.moveTo(size / 2 + Math.cos(a) * 16, size / 2 + Math.sin(a) * 16);
      ctx.lineTo(size / 2 + Math.cos(a + 0.35) * 60, size / 2 + Math.sin(a + 0.35) * 60);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared procedural PBR geometry & material library for all 3D Candy Crush–style obstacles.
 * Uses composite multi-part models with roughness/metalness contrast, clearcoat resin,
 * glowing emissive accents, and contact shadows — zero flat 2D sprites or external files!
 */
export class Obstacle3DLibrary {
  private readonly jellyGeo1: THREE.ExtrudeGeometry;
  private readonly jellyGeo2: THREE.ExtrudeGeometry;
  private readonly hexPlateGeo: THREE.ExtrudeGeometry;
  private readonly collarRingGeo: THREE.ExtrudeGeometry;
  private readonly tarCoreGeo: THREE.SphereGeometry;
  private readonly tarBlobGeo: THREE.SphereGeometry;
  private readonly crateBodyGeo: THREE.BoxGeometry;
  private readonly crateBandGeo: THREE.BoxGeometry;
  private readonly crateBoltGeo: THREE.CylinderGeometry;
  private readonly ribbonBandGeo: THREE.TorusGeometry;
  private readonly ribbonKnotGeo: THREE.TorusKnotGeometry;
  private readonly mysteryShellGeo: THREE.OctahedronGeometry;
  private readonly mysteryOrbitGeo: THREE.TorusGeometry;
  private readonly bombSphereGeo: THREE.SphereGeometry;
  private readonly bombBandGeo: THREE.TorusGeometry;
  private readonly bombBadgeGeo: THREE.CircleGeometry;
  private readonly portalOuterGeo: THREE.TorusGeometry;
  private readonly portalInnerGeo: THREE.TorusGeometry;
  private readonly lavaBubbleGeo: THREE.SphereGeometry;
  private readonly glowDiscGeo: THREE.CircleGeometry;

  private readonly licoriceTex: THREE.CanvasTexture;
  private readonly questionTex: THREE.CanvasTexture;
  private readonly lavaTex: THREE.CanvasTexture;
  private readonly badgeCache = new Map<string, THREE.MeshBasicMaterial>();

  private readonly jellyMat1: THREE.MeshPhysicalMaterial;
  private readonly jellyMat2: THREE.MeshPhysicalMaterial;
  private readonly jellyTrimMat: THREE.MeshStandardMaterial;
  private readonly tarMat: THREE.MeshPhysicalMaterial;
  private readonly tarCaramelMat: THREE.MeshStandardMaterial;
  private readonly crateCoreMat: THREE.MeshPhysicalMaterial;
  private readonly crateBrassMat: THREE.MeshStandardMaterial;
  private readonly ribbonMatA: THREE.MeshPhysicalMaterial;
  private readonly ribbonMatB: THREE.MeshPhysicalMaterial;
  private readonly goldTrimMat: THREE.MeshStandardMaterial;
  private readonly mysteryMat: THREE.MeshPhysicalMaterial;
  private readonly mysteryFaceMat: THREE.MeshStandardMaterial;
  private readonly bombBodyMat: THREE.MeshPhysicalMaterial;
  private readonly bombFuseMat: THREE.MeshStandardMaterial;
  private readonly portalOuterMat: THREE.MeshStandardMaterial;
  private readonly portalInnerMat: THREE.MeshStandardMaterial;
  private readonly portalGlowMat: THREE.MeshBasicMaterial;
  private readonly lavaMat: THREE.MeshPhysicalMaterial;
  private readonly lavaBubbleMat: THREE.MeshStandardMaterial;

  constructor(private readonly isSoftwareGl: boolean) {
    const jellyShape1 = createRoundedHexShape(HEX_RADIUS * 0.89, 0.14);
    this.jellyGeo1 = new THREE.ExtrudeGeometry(jellyShape1, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    this.jellyGeo1.rotateX(-Math.PI / 2);

    const jellyShape2 = createRoundedHexShape(HEX_RADIUS * 0.78, 0.12);
    this.jellyGeo2 = new THREE.ExtrudeGeometry(jellyShape2, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.028,
      bevelSegments: 2,
    });
    this.jellyGeo2.rotateX(-Math.PI / 2);

    const plateShape = createRoundedHexShape(HEX_RADIUS * 0.86, 0.14);
    this.hexPlateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    this.hexPlateGeo.rotateX(-Math.PI / 2);

    this.collarRingGeo = createRingGeo(HEX_RADIUS * 0.88, HEX_RADIUS * 0.62, 0.09);

    this.tarCoreGeo = new THREE.SphereGeometry(0.46, 20, 14);
    this.tarBlobGeo = new THREE.SphereGeometry(0.24, 14, 10);

    this.crateBodyGeo = new THREE.BoxGeometry(0.96, 0.68, 0.96);
    this.crateBandGeo = new THREE.BoxGeometry(1.04, 0.11, 1.04);
    this.crateBoltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8);

    this.ribbonBandGeo = new THREE.TorusGeometry(0.56, 0.065, 10, 28);
    this.ribbonKnotGeo = new THREE.TorusKnotGeometry(0.16, 0.048, 36, 8, 2, 3);

    this.mysteryShellGeo = new THREE.OctahedronGeometry(0.48, 0);
    this.mysteryOrbitGeo = new THREE.TorusGeometry(0.62, 0.036, 10, 32);

    this.bombSphereGeo = new THREE.SphereGeometry(0.24, 16, 12);
    this.bombBandGeo = new THREE.TorusGeometry(0.26, 0.03, 8, 20);
    this.bombBadgeGeo = new THREE.CircleGeometry(0.24, 20);

    this.portalOuterGeo = new THREE.TorusGeometry(0.62, 0.058, 12, 32);
    this.portalInnerGeo = new THREE.TorusGeometry(0.4, 0.042, 10, 28);
    this.glowDiscGeo = new THREE.CircleGeometry(0.56, 24);
    this.lavaBubbleGeo = new THREE.SphereGeometry(0.13, 12, 10);

    this.licoriceTex = createSwirlTexture('#1e1b29', '#e11d48');
    this.questionTex = createQuestionTexture();
    this.lavaTex = createLavaTexture();

    // Candy-resin Jelly / Frosting layers (translucent glossy coat + warm cream trim)
    this.jellyMat1 = new THREE.MeshPhysicalMaterial({
      color: 0xf472b6,
      emissive: 0x9d174d,
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.jellyMat2 = new THREE.MeshPhysicalMaterial({
      color: 0xfdf2f8,
      emissive: 0xf472b6,
      emissiveIntensity: 0.48,
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.88,
    });
    this.jellyTrimMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.75,
    });

    // Molten Chocolate / Spreading Tar (deep glossy cocoa + matte caramel drips)
    this.tarMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b1f14,
      emissive: 0x2a0f08,
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
    });
    this.tarCaramelMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      emissive: 0x9a3412,
      emissiveIntensity: 0.3,
      roughness: 0.42,
      metalness: 0.1,
    });

    // Licorice Swirl Heavy Crate (patterned dark resin + brushed gold bands)
    this.crateCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.licoriceTex,
      roughness: 0.26,
      metalness: 0.12,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    });
    this.crateBrassMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.92,
    });

    // Satin Ribbon Locks (high-sheen crossed loops + gold knot clasp)
    this.ribbonMatA = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0x881337,
      emissiveIntensity: 0.38,
      roughness: 0.18,
      metalness: 0.28,
      clearcoat: 0.9,
    });
    this.ribbonMatB = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x075985,
      emissiveIntensity: 0.38,
      roughness: 0.18,
      metalness: 0.28,
      clearcoat: 0.9,
    });
    this.goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xb45309,
      emissiveIntensity: 0.4,
      roughness: 0.2,
      metalness: 0.92,
    });

    // Mystery `?` Prism Shell (iridescent violet crystal + gold astrolabe)
    this.mysteryMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c3aed,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.45,
      clearcoat: 1.0,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.88 : 0.82,
    });
    this.mysteryFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.questionTex,
      emissive: 0xa855f7,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.35,
    });

    // Countdown Bomb Timer Sphere
    this.bombBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.2,
      metalness: 0.88,
      clearcoat: 0.9,
    });
    this.bombFuseMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xff5a1f,
      emissiveIntensity: 1.2,
      roughness: 0.3,
    });

    // Conveyor Portal Vortex Rings
    this.portalOuterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.78,
    });
    this.portalInnerMat = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0xa21caf,
      emissiveIntensity: 0.88,
      roughness: 0.18,
      metalness: 0.65,
    });
    this.portalGlowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Rising Magma / Lava Floor
    this.lavaMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.lavaTex,
      emissive: 0xf97316,
      emissiveIntensity: 0.95,
      roughness: 0.32,
      metalness: 0.15,
      clearcoat: 0.6,
    });
    this.lavaBubbleMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xea580c,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
  }

  private getBadgeMat(num: number): THREE.MeshBasicMaterial {
    const urgent = num <= 3;
    const key = `${num}-${urgent ? 1 : 0}`;
    const existing = this.badgeCache.get(key);
    if (existing) return existing;
    const mat = new THREE.MeshBasicMaterial({
      map: createCountdownBadgeTexture(num, urgent),
      transparent: true,
      depthTest: true,
    });
    this.badgeCache.set(key, mat);
    return mat;
  }

  public createHandles(): ObstacleVisualHandles {
    const root = new THREE.Group();
    root.name = 'cell-obstacles';
    return { root, sig: '' };
  }

  public sync(handles: ObstacleVisualHandles, snap: ObstacleStateSnapshot): void {
    const sig = [
      snap.frostingHp,
      snap.tarHp,
      snap.crateHp,
      snap.ribbonHp,
      snap.mysteryHidden ? 1 : 0,
      snap.countdownMoves,
      snap.isPortal ? 1 : 0,
      snap.lavaActive ? 1 : 0,
      snap.lavaCooldown,
      snap.stackHeight,
    ].join('|');
    if (handles.sig === sig) return;
    handles.sig = sig;

    while (handles.root.children.length > 0) {
      handles.root.remove(handles.root.children[0]);
    }
    handles.jellyMesh = undefined;
    handles.tarMesh = undefined;
    handles.crateMesh = undefined;
    handles.ribbonMesh = undefined;
    handles.mysteryMesh = undefined;
    handles.bombTimerMesh = undefined;
    handles.portalMesh = undefined;
    handles.lavaMesh = undefined;

    // 1. Multi-layer glossy Jelly / Frosting plate underneath socket
    if (snap.frostingHp > 0) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(this.jellyGeo1, this.jellyMat1);
      base.position.y = 0.04;
      base.receiveShadow = true;
      g.add(base);
      const collar = new THREE.Mesh(this.collarRingGeo, this.jellyTrimMat);
      collar.position.y = 0.075;
      g.add(collar);
      if (snap.frostingHp >= 2) {
        const layer2 = new THREE.Mesh(this.jellyGeo2, this.jellyMat2);
        layer2.position.y = 0.092;
        layer2.receiveShadow = true;
        g.add(layer2);
      }
      handles.jellyMesh = g;
      handles.root.add(g);
    }

    // 2. Conveyor Portal Vortex Rings embedded on cell
    if (snap.isPortal) {
      const g = new THREE.Group();
      g.position.y = 0.09;
      const glow = new THREE.Mesh(this.glowDiscGeo, this.portalGlowMat);
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.01;
      g.add(glow);
      const outer = new THREE.Mesh(this.portalOuterGeo, this.portalOuterMat);
      outer.rotation.x = Math.PI / 2;
      g.add(outer);
      const inner = new THREE.Mesh(this.portalInnerGeo, this.portalInnerMat);
      inner.rotation.x = Math.PI / 2;
      inner.position.y = 0.03;
      g.add(inner);
      handles.portalMesh = g;
      handles.root.add(g);
    }

    // 3. Rising Lava / Magma Floor crust + glowing bubbles
    if (snap.lavaActive) {
      const g = new THREE.Group();
      const crust = new THREE.Mesh(this.hexPlateGeo, this.lavaMat);
      crust.position.y = 0.08;
      crust.castShadow = true;
      crust.receiveShadow = true;
      g.add(crust);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.3;
        const b = new THREE.Mesh(this.lavaBubbleGeo, this.lavaBubbleMat);
        b.position.set(Math.cos(a) * 0.32, 0.16, Math.sin(a) * 0.32);
        b.userData.phase = i * 2.1;
        g.add(b);
      }
      handles.lavaMesh = g;
      handles.root.add(g);
    }

    // 4. Spreading Chocolate Tar mound (glossy composite organic blobs)
    if (snap.tarHp > 0) {
      const g = new THREE.Group();
      g.position.y = 0.12;
      const collar = new THREE.Mesh(this.collarRingGeo, this.tarCaramelMat);
      collar.position.y = -0.02;
      collar.receiveShadow = true;
      g.add(collar);
      const core = new THREE.Mesh(this.tarCoreGeo, this.tarMat);
      core.scale.set(1.05, 0.62 + snap.tarHp * 0.16, 1.05);
      core.position.y = 0.16;
      core.castShadow = true;
      core.receiveShadow = true;
      g.add(core);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const drip = new THREE.Mesh(this.tarBlobGeo, i % 2 === 0 ? this.tarMat : this.tarCaramelMat);
        drip.position.set(Math.cos(a) * 0.34, 0.13 + (i % 2) * 0.08, Math.sin(a) * 0.34);
        drip.scale.set(1.0, 0.72, 1.0);
        drip.castShadow = true;
        g.add(drip);
      }
      handles.tarMesh = g;
      handles.root.add(g);
    }

    // 5. Licorice Swirl Heavy Crate (reinforced armored box + brushed gold bands + bolts)
    if (snap.crateHp > 0) {
      const g = new THREE.Group();
      const hScale = 0.72 + snap.crateHp * 0.16;
      const body = new THREE.Mesh(this.crateBodyGeo, this.crateCoreMat);
      body.scale.set(1, hScale, 1);
      body.position.y = 0.08 + 0.34 * hScale;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const bandTop = new THREE.Mesh(this.crateBandGeo, this.crateBrassMat);
      bandTop.position.y = 0.08 + 0.56 * hScale;
      bandTop.castShadow = true;
      g.add(bandTop);
      if (snap.crateHp >= 2) {
        const bandBot = new THREE.Mesh(this.crateBandGeo, this.crateBrassMat);
        bandBot.position.y = 0.08 + 0.16 * hScale;
        g.add(bandBot);
      }
      for (let i = 0; i < 4; i++) {
        const sx = i % 2 === 0 ? -0.36 : 0.36;
        const sz = i < 2 ? -0.36 : 0.36;
        const bolt = new THREE.Mesh(this.crateBoltGeo, this.goldTrimMat);
        bolt.position.set(sx, 0.08 + 0.68 * hScale + 0.03, sz);
        g.add(bolt);
      }
      handles.crateMesh = g;
      handles.root.add(g);
    }

    // 6. Cross-linked Satin Ribbon Lock (straps over a tile stack!)
    if (snap.ribbonHp > 0) {
      const g = new THREE.Group();
      const midY = Math.max(0.28, 0.12 + snap.stackHeight * 0.11);
      const b1 = new THREE.Mesh(this.ribbonBandGeo, this.ribbonMatA);
      b1.rotation.y = Math.PI / 4;
      b1.scale.set(1, 0.68, 1);
      b1.position.y = midY;
      b1.castShadow = true;
      g.add(b1);
      if (snap.ribbonHp >= 2) {
        const b2 = new THREE.Mesh(this.ribbonBandGeo, this.ribbonMatB);
        b2.rotation.y = -Math.PI / 4;
        b2.scale.set(1, 0.68, 1);
        b2.position.y = midY;
        b2.castShadow = true;
        g.add(b2);
      }
      const knot = new THREE.Mesh(this.ribbonKnotGeo, this.goldTrimMat);
      knot.position.y = midY + 0.42;
      knot.castShadow = true;
      g.add(knot);
      handles.ribbonMesh = g;
      handles.root.add(g);
    }

    // 7. Mystery `?` Crystal Shell (floats & spins over disguised stack)
    if (snap.mysteryHidden) {
      const g = new THREE.Group();
      const yBase = Math.max(0.45, 0.22 + snap.stackHeight * 0.2);
      g.position.y = yBase;
      g.userData.baseY = yBase;
      const shell = new THREE.Mesh(this.mysteryShellGeo, this.mysteryMat);
      shell.scale.set(1.0, 0.85, 1.0);
      shell.castShadow = true;
      g.add(shell);
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.48, 0.48),
        this.mysteryFaceMat
      );
      g.add(cube);
      const ring = new THREE.Mesh(this.mysteryOrbitGeo, this.goldTrimMat);
      ring.rotation.x = Math.PI / 2.6;
      g.add(ring);
      handles.mysteryMesh = g;
      handles.root.add(g);
    }

    // 8. Countdown Bomb Timer Orb (floating rotating badge + brass fuse ring above stack!)
    if (snap.countdownMoves > 0) {
      const g = new THREE.Group();
      const yBase = Math.max(0.85, 0.52 + snap.stackHeight * 0.21);
      g.position.y = yBase;
      g.userData.baseY = yBase;
      const body = new THREE.Mesh(this.bombSphereGeo, this.bombBodyMat);
      body.castShadow = true;
      g.add(body);
      const ring = new THREE.Mesh(this.bombBandGeo, snap.countdownMoves <= 3 ? this.lavaBubbleMat : this.goldTrimMat);
      ring.rotation.x = Math.PI / 2.4;
      g.add(ring);
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this.bombFuseMat);
      spark.position.set(0.14, 0.24, 0);
      g.add(spark);
      const badge = new THREE.Mesh(this.bombBadgeGeo, this.getBadgeMat(snap.countdownMoves));
      badge.position.set(0, 0, 0.26);
      g.add(badge);
      handles.bombTimerMesh = g;
      handles.root.add(g);
    }
  }

  /** Smooth per-frame 3D animation update (zero GC allocations). */
  public animate(handles: ObstacleVisualHandles, nowSec: number, cameraQuat: THREE.Quaternion, phaseSeed: number): void {
    if (handles.tarMesh) {
      const wobble = 1 + Math.sin(nowSec * 3.1 + phaseSeed) * 0.055;
      handles.tarMesh.scale.set(wobble, 1 / Math.sqrt(wobble), wobble);
    }
    if (handles.crateMesh) {
      handles.crateMesh.rotation.y = Math.sin(nowSec * 1.4 + phaseSeed) * 0.025;
    }
    if (handles.ribbonMesh) {
      const knot = handles.ribbonMesh.children[handles.ribbonMesh.children.length - 1];
      if (knot) knot.rotation.y = nowSec * 1.8 + phaseSeed;
    }
    if (handles.mysteryMesh) {
      const baseY = (handles.mysteryMesh.userData.baseY as number) || 0.55;
      handles.mysteryMesh.rotation.y = nowSec * 1.65 + phaseSeed;
      handles.mysteryMesh.position.y = baseY + Math.sin(nowSec * 3.2 + phaseSeed) * 0.055;
      const ring = handles.mysteryMesh.children[2];
      if (ring) ring.rotation.z = nowSec * 2.2;
    }
    if (handles.bombTimerMesh) {
      const baseY = (handles.bombTimerMesh.userData.baseY as number) || 0.9;
      const pulse = 1 + Math.abs(Math.sin(nowSec * 5.2 + phaseSeed)) * 0.1;
      handles.bombTimerMesh.position.y = baseY + Math.sin(nowSec * 4.4 + phaseSeed) * 0.04;
      handles.bombTimerMesh.scale.setScalar(pulse);
      handles.bombTimerMesh.quaternion.copy(cameraQuat);
    }
    if (handles.portalMesh) {
      const outer = handles.portalMesh.children[1];
      const inner = handles.portalMesh.children[2];
      if (outer) outer.rotation.z = nowSec * 1.6 + phaseSeed;
      if (inner) inner.rotation.z = -nowSec * 2.9 + phaseSeed;
    }
    if (handles.lavaMesh) {
      for (let i = 1; i < handles.lavaMesh.children.length; i++) {
        const bubble = handles.lavaMesh.children[i];
        const ph = (bubble.userData.phase as number) || 0;
        const t = (nowSec * 1.4 + ph) % 1;
        bubble.position.y = 0.12 + Math.sin(t * Math.PI) * 0.16;
        const s = 0.65 + Math.sin(t * Math.PI) * 0.55;
        bubble.scale.setScalar(s);
      }
    }
  }

  public dispose(): void {
    this.jellyGeo1.dispose();
    this.jellyGeo2.dispose();
    this.hexPlateGeo.dispose();
    this.collarRingGeo.dispose();
    this.tarCoreGeo.dispose();
    this.tarBlobGeo.dispose();
    this.crateBodyGeo.dispose();
    this.crateBandGeo.dispose();
    this.crateBoltGeo.dispose();
    this.ribbonBandGeo.dispose();
    this.ribbonKnotGeo.dispose();
    this.mysteryShellGeo.dispose();
    this.mysteryOrbitGeo.dispose();
    this.bombSphereGeo.dispose();
    this.bombBandGeo.dispose();
    this.bombBadgeGeo.dispose();
    this.portalOuterGeo.dispose();
    this.portalInnerGeo.dispose();
    this.lavaBubbleGeo.dispose();
    this.glowDiscGeo.dispose();
    this.licoriceTex.dispose();
    this.questionTex.dispose();
    this.lavaTex.dispose();
    this.badgeCache.forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
    this.badgeCache.clear();
    this.jellyMat1.dispose();
    this.jellyMat2.dispose();
    this.jellyTrimMat.dispose();
    this.tarMat.dispose();
    this.tarCaramelMat.dispose();
    this.crateCoreMat.dispose();
    this.crateBrassMat.dispose();
    this.ribbonMatA.dispose();
    this.ribbonMatB.dispose();
    this.goldTrimMat.dispose();
    this.mysteryMat.dispose();
    this.mysteryFaceMat.dispose();
    this.bombBodyMat.dispose();
    this.bombFuseMat.dispose();
    this.portalOuterMat.dispose();
    this.portalInnerMat.dispose();
    this.portalGlowMat.dispose();
    this.lavaMat.dispose();
    this.lavaBubbleMat.dispose();
  }
}
