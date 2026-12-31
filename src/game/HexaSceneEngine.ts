import * as THREE from 'three';
import { evaluateAchievements } from './achievements';
import { AudioHapticEngine } from './audio';
import { BELT_FINISH_ORDER, BELT_FINISHES, computeBeltFinishUnlocks } from './beltFinishes';
import { generateChallengeConfig, parseChallengeFromUrl } from './challengeLink';
import { generateDailyConfig, getTodayKey, getYesterdayKey, STREAK_REWARDS } from './daily';
import { evaluateActiveEvent, getActiveEventWindow, sanitizeEventProgress } from './events';
import { countIceCells, hasEmptyCell, planCascade } from './gameLogic';
import { axialToWorld, getNeighborKeys, HEX_RADIUS, hexKey } from './hexMath';
import { Obstacle3DLibrary, type ObstacleVisualHandles } from './obstacles3d';
import { generateConveyorStack, generateLevelConfig } from './levelGenerator';
import { recordRun } from './leaderboard';
import { getPlatformBridge } from './platformHooks';
import { DAILY_QUEST_BONUS_COINS, evaluateDailyQuests, sanitizeDailyQuests } from './quests';
import { loadStreakFreezeCount, saveStreakFreezeCount } from './retention';
import { computeSkinMilestoneUnlocks, SKIN_ORDER, TILE_SKINS } from './skins';
import { rollSpinReward } from './spinWheel';
import { computeMilestoneUnlocks, loadSave, persistSave } from './storage';
import { buildThemeTextures, type ProceduralTextureSet } from './textures';
import { THEME_ORDER, THEMES, type ThemeConfig } from './themes';
import { getWorldInfoForLevel } from './worldMap';
import {
  BOMB_COLOR,
  BOOSTER_COSTS,
  BOOSTER_PACKS,
  WILD_COLOR,
  type AchievementId,
  type AxialCoord,
  type BeltFinishId,
  type BombBlastEvent,
  type BoosterInventory,
  type BoosterKind,
  type DominoClearEvent,
  type FloatingPopup,
  type GameMode,
  type GamePhase,
  type GameScreen,
  type HapticStrength,
  type HexCellData,
  type HudSnapshot,
  type LeaderboardEntry,
  type LevelConfig,
  type MergeTransferStep,
  type PersistentSave,
  type SpinReward,
  type ThemeId,
  type TileSkinId,
  type TurnSnapshot,
  type WildTransformEvent,
} from './types';

export interface MultiplayerBoardCell {
  key: string;
  q: number;
  r: number;
  stack: number[];
  iceHp?: number;
  golden?: boolean;
}

// Reusable scratch math objects (zero allocations in render loop)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _v2 = new THREE.Vector2();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _feverColor = new THREE.Color('#ffd166');
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);

const TILE_BEVEL = 0.052;
const TILE_BODY_DEPTH = 0.14;
const ACTUAL_TILE_TOP = TILE_BODY_DEPTH + TILE_BEVEL * 2; // 0.244 exact top face height!
const TILE_STACK_GAP = 0.012;
const TILE_STEP = ACTUAL_TILE_TOP + TILE_STACK_GAP;
const BASE_SURFACE_Y = 0.26;
const CONVEYOR_SURFACE_Y = 0.24;
const BAY_SPACING = 2.02;
const MAX_PARTICLES = 140;

interface FlyingTileAnim {
  mesh: THREE.Group;
  color: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  arcHeight: number;
  elapsed: number;
  delay: number;
  duration: number;
  started: boolean;
  onStart?: () => void;
  onLand?: () => void;
}

interface DominoTileAnim {
  mesh: THREE.Group;
  color: number;
  startPos: THREE.Vector3;
  elapsed: number;
  delay: number;
  duration: number;
  started: boolean;
  spinAxis: number;
  driftX: number;
  driftZ: number;
  onPop?: () => void;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface BayEntry {
  index: number;
  stack: number[] | null;
  group: THREE.Group;
  shadowMesh: THREE.Mesh;
  tileMeshes: THREE.Group[];
  currentX: number;
  targetX: number;
  velX: number;
  scaleY: number;
  velScale: number;
}

interface CellVisual {
  data: HexCellData;
  socketGroup: THREE.Group;
  socketMat: THREE.MeshPhysicalMaterial;
  highlightMesh: THREE.Mesh;
  highlightGlowMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  stackShadowMesh: THREE.Mesh;
  iceGroup: THREE.Group;
  obstacles: ObstacleVisualHandles;
  tileMeshes: THREE.Group[];
  bounceVel: number;
  bounceOffset: number;
  squashScale: number;
  squashVel: number;
  worldX: number;
  worldZ: number;
}

/**
 * Custom high-contrast studio reflection scene for PMREMGenerator.
 * Unlike Three.js RoomEnvironment (bright white on all 6 sides, which washes out colors),
 * this gives dark cool fill walls with crisp softbox strips so glossy bevels catch sparkling
 * specular highlights while shadow sides stay deep, rich, and saturated!
 */
function createStudioEnvScene(): THREE.Scene {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x2d406b);

  // Soft cool sky dome overhead for lush top-rim sheen without washing out saturated colors
  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  overhead.position.set(3, 10, 3);
  overhead.lookAt(0, 0, 0);
  env.add(overhead);

  // Warm sharp front-right softbox strip catching rounded tile bevels cleanly
  const keyStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff6e0, side: THREE.DoubleSide })
  );
  keyStrip.position.set(10, 5.5, 6);
  keyStrip.lookAt(0, 0, 0);
  env.add(keyStrip);

  // Crisp cyan-white back-left rim strip carving jewel silhouettes against the background
  const rimStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 12),
    new THREE.MeshBasicMaterial({ color: 0x8de0ff, side: THREE.DoubleSide })
  );
  rimStrip.position.set(-10, 6, -8);
  rimStrip.lookAt(0, 0, 0);
  env.add(rimStrip);

  // Small sharp specular glint card right above camera angle for candy-resin shine
  const glint = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 7.5),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  glint.position.set(-4, 9, 9);
  glint.lookAt(0, 0, 0);
  env.add(glint);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: 0x10182f, side: THREE.DoubleSide })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -6;
  env.add(floor);

  return env;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPopup: (popup: FloatingPopup) => void;
  onContextError: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Creates a rounded-corner pointy-top hexagonal THREE.Shape */
function createRoundedHexShape(radius: number, cornerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i + Math.PI / 6; // pointy-top
    pts.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    });
  }
  for (let i = 0; i < 6; i++) {
    const prev = pts[(i + 5) % 6];
    const curr = pts[i];
    const next = pts[(i + 1) % 6];
    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    const d = Math.min(cornerRadius, l1 * 0.28, l2 * 0.28);
    const p1x = curr.x + (v1x / l1) * d;
    const p1y = curr.y + (v1y / l1) * d;
    const p2x = curr.x + (v2x / l2) * d;
    const p2y = curr.y + (v2y / l2) * d;
    if (i === 0) shape.moveTo(p1x, p1y);
    else shape.lineTo(p1x, p1y);
    shape.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }
  shape.closePath();
  return shape;
}

/** Creates crisp engraved-look top emblem geometries inspired by glossy tactile stack games (indices 0..5). */
function createEmblemGeometry(colorIdx: number): THREE.BufferGeometry {
  switch (colorIdx % 6) {
    case 0: {
      // Crisp continuous 4-leaf clover silhouette via polar curve
      const flower = new THREE.Shape();
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const r = 0.19 + 0.085 * Math.cos(4 * t);
        const x = Math.cos(t) * r;
        const y = Math.sin(t) * r;
        if (i === 0) flower.moveTo(x, y);
        else flower.lineTo(x, y);
      }
      flower.closePath();
      return new THREE.ExtrudeGeometry(flower, { depth: 0.028, bevelEnabled: false });
    }
    case 1: {
      // 6-ray starburst asterisk
      const star = new THREE.Shape();
      const rays = 6;
      for (let i = 0; i < rays * 2; i++) {
        const a = (i / (rays * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? 0.27 : 0.095;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) star.moveTo(x, y);
        else star.lineTo(x, y);
      }
      star.closePath();
      return new THREE.ExtrudeGeometry(star, { depth: 0.028, bevelEnabled: false });
    }
    case 2: {
      // Bold cross / plus emblem
      const w = 0.09;
      const l = 0.24;
      const c = new THREE.Shape();
      c.moveTo(-w, -l);
      c.lineTo(w, -l);
      c.lineTo(w, -w);
      c.lineTo(l, -w);
      c.lineTo(l, w);
      c.lineTo(w, w);
      c.lineTo(w, l);
      c.lineTo(-w, l);
      c.lineTo(-w, w);
      c.lineTo(-l, w);
      c.lineTo(-l, -w);
      c.lineTo(-w, -w);
      c.closePath();
      return new THREE.ExtrudeGeometry(c, { depth: 0.028, bevelEnabled: false });
    }
    case 3: {
      // Crisp 4-sided diamond emblem
      const d = new THREE.Shape();
      d.moveTo(0, 0.25);
      d.lineTo(0.22, 0);
      d.lineTo(0, -0.25);
      d.lineTo(-0.22, 0);
      d.closePath();
      return new THREE.ExtrudeGeometry(d, { depth: 0.028, bevelEnabled: false });
    }
    case 4: {
      // Bold ring halo
      return new THREE.TorusGeometry(0.19, 0.055, 8, 20);
    }
    default: {
      // Crisp inner hexagon frame
      const h = new THREE.Shape();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        const x = Math.cos(a) * 0.25;
        const y = Math.sin(a) * 0.25;
        if (i === 0) h.moveTo(x, y);
        else h.lineTo(x, y);
      }
      h.closePath();
      const inner = new THREE.Path();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        const x = Math.cos(a) * 0.125;
        const y = Math.sin(a) * 0.125;
        if (i === 0) inner.moveTo(x, y);
        else inner.lineTo(x, y);
      }
      inner.closePath();
      h.holes.push(inner);
      return new THREE.ExtrudeGeometry(h, { depth: 0.028, bevelEnabled: false });
    }
  }
}

export class HexaSceneEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio = new AudioHapticEngine();

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator!: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;

  // Lights
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  // Shared Geometries
  private tileGeo!: THREE.BufferGeometry;
  private tileRimGeo!: THREE.BufferGeometry;
  private socketGeo!: THREE.BufferGeometry;
  private highlightGeo!: THREE.BufferGeometry;
  private highlightGlowGeo!: THREE.BufferGeometry;
  private stackShadowGeo!: THREE.BufferGeometry;
  private iceCapGeo!: THREE.BufferGeometry;
  private hitCylinderGeo!: THREE.BufferGeometry;
  private particleGeo!: THREE.BufferGeometry;
  private emblemGeos: THREE.BufferGeometry[] = [];
  private wildCrownGeo!: THREE.BufferGeometry;
  private bombCoreGeo!: THREE.BufferGeometry;
  private bombRingGeo!: THREE.BufferGeometry;

  // Theme Materials & Textures
  private textures: ProceduralTextureSet | null = null;
  private obstacleLib!: Obstacle3DLibrary;
  private tileMats: THREE.MeshPhysicalMaterial[] = [];
  private emblemMats: THREE.MeshStandardMaterial[] = [];
  private rimMats: THREE.MeshStandardMaterial[] = [];
  private wildBodyMat!: THREE.MeshPhysicalMaterial;
  private wildCrownMat!: THREE.MeshStandardMaterial;
  private bombBodyMat!: THREE.MeshStandardMaterial;
  private bombCoreMat!: THREE.MeshStandardMaterial;
  private tableMat!: THREE.MeshStandardMaterial;
  private boardBaseMat!: THREE.MeshPhysicalMaterial;
  private boardTrimMat!: THREE.MeshStandardMaterial;
  private boardTrayMat!: THREE.MeshStandardMaterial;
  private iceMat!: THREE.MeshPhysicalMaterial;
  private highlightMat!: THREE.MeshBasicMaterial;
  private highlightGlowMat!: THREE.MeshBasicMaterial;
  private conveyorFrameMat!: THREE.MeshPhysicalMaterial;
  private conveyorBeltMat!: THREE.MeshStandardMaterial;
  private conveyorRailMat!: THREE.MeshStandardMaterial;
  private bayPadMat!: THREE.MeshPhysicalMaterial;
  private timerFillMat!: THREE.MeshBasicMaterial;
  private timerTrackMat!: THREE.MeshBasicMaterial;
  private contactShadowMat!: THREE.MeshBasicMaterial;

  // Scene Groups
  private rootGroup = new THREE.Group();
  private boardPivot = new THREE.Group();
  private boardGroup = new THREE.Group();
  private pedestalGroup = new THREE.Group();
  private conveyorGroup = new THREE.Group();
  private flyingGroup = new THREE.Group();
  private envPropsGroup = new THREE.Group();
  private lastBoardHalfX = 4.2;
  private lastBoardHalfZ = 4.2;
  private tableMesh!: THREE.Mesh;
  private rollerLeft!: THREE.Mesh;
  private rollerRight!: THREE.Mesh;
  private timerFillMesh!: THREE.Mesh;

  // Particles & Atmosphere
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private ambientMesh!: THREE.InstancedMesh;
  private ambientGeo!: THREE.BufferGeometry;
  private ambientMat!: THREE.MeshBasicMaterial;
  private ambientData: Array<{
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    phase: number;
    scale: number;
    rot: number;
    rotSpd: number;
  }> = [];
  private shockwaveGeo!: THREE.RingGeometry;
  private shockwaves: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    active: boolean;
    elapsed: number;
    duration: number;
    maxScale: number;
  }> = [];

  // Game State
  private themeId: ThemeId = 'nordic';
  private unlockedThemes: ThemeId[] = ['nordic'];
  private activeSkin: TileSkinId = 'classic';
  private unlockedSkins: TileSkinId[] = ['classic'];
  private activeBeltFinish: BeltFinishId = 'classic';
  private unlockedBeltFinishes: BeltFinishId[] = ['classic'];
  private boosterInventory: BoosterInventory = { hammer: 0, shuffle: 0, undo: 0 };
  private lastSpinDate: string | undefined;
  private emblemsEnabled = true;
  private leaderboard: LeaderboardEntry[] = [];
  private level = 1;
  private screen: GameScreen = 'home';
  private mode: GameMode = 'classic';
  private winStreak = 0;
  private winStreakBackup = 0;
  private challengeSeed: number | null = null;
  private challengeTargetScore: number | null = null;
  private dailyDateKey = getTodayKey();
  private totalClears = 0;
  private dailyStreak = 0;
  private lastClaimDate: string | undefined;
  private dailyCompletedDates: string[] = [];
  private claimedAchievements: AchievementId[] = [];
  private eventProgress: NonNullable<PersistentSave['eventProgress']> = sanitizeEventProgress(undefined);
  private dailyQuests: NonNullable<PersistentSave['dailyQuests']> = sanitizeDailyQuests(undefined);
  private savedClassicBoard: PersistentSave['activeBoard'] | undefined;
  private levelConfig!: LevelConfig;
  private cells = new Map<string, CellVisual>();
  private bays: BayEntry[] = [];
  private clearedTiles = 0;
  private colorCleared: Record<number, number> = {};
  private score = 0;
  private highScore = 0;
  private coins = 80;
  private bestCombo = 1;
  private levelBestCombo = 1;
  private lastRewardCoins = 0;
  private lastClearDurationSec = 0;
  private lastSpeedBonusCoins = 0;
  private lastLuckyBonusCoins = 0;
  private levelStartedAtMs = Date.now();
  private moves = 0;
  private phase: GamePhase = 'playing';
  private mpActive = false;
  private mpInteractive = false;
  private mpOnPlace: ((bayIndex: number, cellKey: string) => void) | null = null;
  private mpSavedScreen: GameScreen = 'home';
  private mpSavedBoard: PersistentSave['activeBoard'] | undefined;
  private mpGoldenKeys = new Set<string>();
  private hammerMode = false;
  private beltPaused = false;
  private pauseUsedThisTurn = false;
  private conveyorTimerMs = 0;
  private conveyorBeltOffset = 0;
  private conveyorTargetOffset = 0;
  private nextSpawnSerial = 0;
  private undoStack: TurnSnapshot[] = [];
  private activeCombo = 0;
  private feverPulse = 0;
  private feverCharge = 0;
  private feverRemainingMs = 0;
  private lastFeverUiTickSec = 0;
  private secondChanceUsed = false;
  private isResolving = false;
  private popupIdCounter = 1;
  private beltSurgeAnnounced = false;
  private lastAppliedEraIndex = -1;

  // Animations & Micro-shake
  private flyingAnims: FlyingTileAnim[] = [];
  private dominoAnims: DominoTileAnim[] = [];
  private scheduledTimeouts: number[] = [];
  private shakeIntensity = 0;
  private cameraBasePos = new THREE.Vector3(0, 12, 12);
  private cameraBaseTarget = new THREE.Vector3(0, 0, 1.1);
  private cameraWorkPos = new THREE.Vector3(0, 12, 12);
  private cameraWorkTarget = new THREE.Vector3(0, 0, 1.1);
  private homeZoomBlend = 1; // 1 = airy floating hero view on Home, 0 = locked gameplay view
  private playIntroT = 0; // 1 -> 0 cinematic pan-in swoop on enterPlay()
  private conveyorZ = 5.4;

  // Dragging State
  private raycaster = new THREE.Raycaster();
  private draggingBayIndex: number | null = null;
  private draggingGroup: THREE.Group | null = null;
  private dragCurrentPos = new THREE.Vector3();
  private dragTargetPos = new THREE.Vector3();
  private dragVel = new THREE.Vector3();
  private hoveredCellKey: string | null = null;
  private activePointerId: number | null = null;
  private bayHitMeshes: THREE.Mesh[] = [];
  private cellHitMeshes: THREE.Mesh[] = [];
  private dragShadowMesh!: THREE.Mesh;
  private dragGlowMesh!: THREE.Mesh;
  private dragGlowMat!: THREE.MeshBasicMaterial;
  private dragArrowGroup = new THREE.Group();
  private dragArrowDots: THREE.Mesh[] = [];
  private conveyorLedMat!: THREE.MeshStandardMaterial;

  // Board Rotation State (horizontal drag on board/empty space + 60° button snaps)
  private boardYaw = 0;
  private boardTargetYaw = 0;
  private boardYawVel = 0;
  private isRotatingBoard = false;
  private rotatePointerId: number | null = null;
  private lastRotateClientX = 0;
  private lastRotateMoveTime = 0;

  // Loop & Lifecycle
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private reducedMotion = false;
  private lastHudEmitTime = 0;
  private contextLost = false;
  private ro: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const save = loadSave();
    this.level = save.level;
    this.coins = save.coins;
    this.highScore = save.highScore;
    this.bestCombo = save.bestCombo;
    this.totalClears = save.totalClears ?? 0;
    this.dailyStreak = save.dailyStreak ?? 0;
    this.winStreak = save.winStreak ?? 0;
    this.lastClaimDate = save.lastClaimDate;
    this.dailyCompletedDates = save.dailyCompletedDates ? [...save.dailyCompletedDates] : [];
    this.claimedAchievements = save.claimedAchievements ? [...save.claimedAchievements] : [];
    this.eventProgress = sanitizeEventProgress(save.eventProgress);
    this.dailyQuests = sanitizeDailyQuests(save.dailyQuests);
    this.savedClassicBoard = save.activeBoard;
    this.unlockedThemes = computeMilestoneUnlocks(this.level, save.unlockedThemes);
    this.themeId = this.unlockedThemes.includes(save.activeTheme) ? save.activeTheme : 'nordic';
    this.unlockedSkins = computeSkinMilestoneUnlocks(
      this.level,
      save.unlockedSkins ? [...save.unlockedSkins] : ['classic']
    );
    this.activeSkin =
      save.activeSkin && this.unlockedSkins.includes(save.activeSkin)
        ? save.activeSkin
        : 'classic';
    this.unlockedBeltFinishes = computeBeltFinishUnlocks(
      this.level,
      save.unlockedBeltFinishes ? [...save.unlockedBeltFinishes] : ['classic']
    );
    this.activeBeltFinish =
      save.activeBeltFinish && this.unlockedBeltFinishes.includes(save.activeBeltFinish)
        ? save.activeBeltFinish
        : 'classic';
    this.boosterInventory = save.boosterInventory
      ? { ...save.boosterInventory }
      : { hammer: 0, shuffle: 0, undo: 0 };
    this.lastSpinDate = save.lastSpinDate;
    this.emblemsEnabled = save.emblemsEnabled ?? true;
    this.leaderboard = save.leaderboard ? [...save.leaderboard] : [];
    this.audio.soundEnabled = save.soundEnabled;
    this.audio.hapticStrength = save.hapticStrength ?? (save.hapticsEnabled ? 'strong' : 'off');
    this.audio.hapticsEnabled = this.audio.hapticStrength !== 'off';

    if (!this.initRenderer()) {
      callbacks.onContextError();
      return;
    }

    this.initScene();
    this.initSharedGeometries();
    this.initParticles();
    this.initAmbientAndShockwaves();
    this.applyTheme(this.themeId, true);

    const parsedLink = parseChallengeFromUrl();
    if (parsedLink?.kind === 'daily') {
      this.mode = 'daily';
      this.dailyDateKey = parsedLink.dateKey;
      this.challengeTargetScore = parsedLink.targetScore;
      this.loadLevel(this.level, undefined, generateDailyConfig(parsedLink.dateKey));
    } else if (parsedLink?.kind === 'seed') {
      this.mode = 'challenge';
      this.challengeSeed = parsedLink.seed;
      this.challengeTargetScore = parsedLink.targetScore;
      this.loadLevel(this.level, undefined, generateChallengeConfig(parsedLink.seed));
    } else {
      this.loadLevel(this.level, save.activeBoard);
    }
    this.bindEvents();
    this.handleResize();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud(true);
    this.lastTime = performance.now();
    this.tick();
  }

  private initRenderer(): boolean {
    try {
      this.isSoftwareGl = detectSoftwareWebGL();
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.obstacleLib = new Obstacle3DLibrary(this.isSoftwareGl);

      const dom = this.renderer.domElement;
      dom.style.width = '100%';
      dom.style.height = '100%';
      dom.style.display = 'block';
      dom.style.touchAction = 'none';
      dom.setAttribute('aria-label', 'Hexa Flow 3D Puzzle Board');
      this.container.appendChild(dom);
      return true;
    } catch {
      return false;
    }
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 9 / 16, 0.5, 110);

    // High-contrast custom studio softbox environment (vivid shadows + sparkling specular bevels)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(createStudioEnvScene(), 0.05);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.28;
    this.pmremGenerator.dispose();

    // High-contrast 3-point studio lighting rig with crisp directional shadows on all devices
    this.hemiLight = new THREE.HemisphereLight(0xeef5ff, 0x384d78, 0.42);
    this.hemiLight.position.set(0, 22, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffaf0, 2.55);
    this.keyLight.position.set(11.5, 16.5, 7.5);
    this.keyLight.castShadow = true;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 46;
    const d = 11.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.024;
    this.keyLight.shadow.radius = 3.2;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x90d0ff, 0.78);
    this.rimLight.position.set(-11, 8.5, -10);
    this.scene.add(this.rimLight);

    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.boardPivot);
    this.boardPivot.add(this.pedestalGroup);
    this.boardPivot.add(this.boardGroup);
    this.boardPivot.add(this.flyingGroup);
    this.rootGroup.add(this.conveyorGroup);
    this.scene.add(this.envPropsGroup);

    // Soft studio shadow-catching floor blended seamlessly over the gradient backdrop
    this.tableMat = new THREE.MeshStandardMaterial({
      roughness: 0.42,
      metalness: 0.02,
      transparent: true,
      opacity: 0.56,
    });
    const tableGeo = new THREE.PlaneGeometry(80, 80);
    this.tableMesh = new THREE.Mesh(tableGeo, this.tableMat);
    this.tableMesh.rotation.x = -Math.PI / 2;
    this.tableMesh.position.y = 0;
    this.tableMesh.receiveShadow = true;
    this.scene.add(this.tableMesh);

    // Sculpted glossy porcelain structural materials
    this.boardBaseMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.95,
    });
    this.boardTrimMat = new THREE.MeshStandardMaterial({
      roughness: 0.18,
      metalness: 0.42,
      envMapIntensity: 1.15,
    });
    this.boardTrayMat = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.06 });
    this.iceMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.12,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      envMapIntensity: 1.35,
    });
    this.highlightMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.highlightGlowMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.conveyorFrameMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.26,
      metalness: 0.08,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    });
    this.conveyorBeltMat = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.14 });
    this.conveyorRailMat = new THREE.MeshStandardMaterial({
      roughness: 0.18,
      metalness: 0.62,
      envMapIntensity: 1.2,
    });
    this.bayPadMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.22,
      metalness: 0.03,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    this.timerFillMat = new THREE.MeshBasicMaterial({ color: 0x18a8ff });
    this.timerTrackMat = new THREE.MeshBasicMaterial({ color: 0x0a2552, transparent: true, opacity: 0.26 });
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });

    // Soft floating shadow beneath dragged stack
    const dsGeo = new THREE.PlaneGeometry(2.3, 2.3);
    this.dragShadowMesh = new THREE.Mesh(dsGeo, this.contactShadowMat);
    this.dragShadowMesh.rotation.x = -Math.PI / 2;
    this.dragShadowMesh.position.y = BASE_SURFACE_Y + 0.05;
    this.dragShadowMesh.visible = false;
    this.scene.add(this.dragShadowMesh);

    // Electric neon-cyan aura halo under dragged stack (matching reference drag juice!)
    this.dragGlowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ff,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dgGeo = new THREE.PlaneGeometry(2.55, 2.55);
    this.dragGlowMesh = new THREE.Mesh(dgGeo, this.dragGlowMat);
    this.dragGlowMesh.rotation.x = -Math.PI / 2;
    this.dragGlowMesh.visible = false;
    this.scene.add(this.dragGlowMesh);

    // Animated glowing curved 3D drag arc beads linking stack → target slot
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.24);
    arrowShape.lineTo(0.24, -0.14);
    arrowShape.lineTo(0, -0.04);
    arrowShape.lineTo(-0.24, -0.14);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dragArrowDots = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(arrowGeo, arrowMat);
      this.dragArrowGroup.add(m);
      this.dragArrowDots.push(m);
    }
    this.dragArrowGroup.visible = false;
    this.scene.add(this.dragArrowGroup);

    // Glowing side LED accent tube material for the arcade conveyor housing
    this.conveyorLedMat = new THREE.MeshStandardMaterial({
      color: 0x38d6ff,
      emissive: new THREE.Color(0x0cbfff),
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.2,
    });
  }

  private initSharedGeometries(): void {
    // Plump, chunky, pillowed candy-resin hexagonal tile (exact top at y = ACTUAL_TILE_TOP!)
    const tileShape = createRoundedHexShape(HEX_RADIUS * 0.87, 0.18);
    const tileExtrude = new THREE.ExtrudeGeometry(tileShape, {
      depth: TILE_BODY_DEPTH,
      bevelEnabled: true,
      bevelThickness: TILE_BEVEL,
      bevelSize: 0.048,
      bevelSegments: 4,
      curveSegments: 10,
    });
    tileExtrude.rotateX(-Math.PI / 2);
    tileExtrude.translate(0, TILE_BEVEL, 0); // Bottom flush at y=0, top flush at y=ACTUAL_TILE_TOP
    tileExtrude.computeVertexNormals();
    this.tileGeo = tileExtrude;

    // Subtle glowing/accent rim ring for tiles
    const rimOuter = createRoundedHexShape(HEX_RADIUS * 0.9, 0.16);
    const rimInner = createRoundedHexShape(HEX_RADIUS * 0.74, 0.12);
    rimOuter.holes.push(rimInner);
    const rimGeo = new THREE.ExtrudeGeometry(rimOuter, {
      depth: 0.022,
      bevelEnabled: false,
    });
    rimGeo.rotateX(-Math.PI / 2);
    rimGeo.translate(0, ACTUAL_TILE_TOP - 0.02, 0);
    this.tileRimGeo = rimGeo;

    // Thick sculpted floating porcelain ceramic socket pad (matches reference cushion blocks!)
    const socketShape = createRoundedHexShape(HEX_RADIUS * 0.93, 0.19);
    const socketGeo = new THREE.ExtrudeGeometry(socketShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.048,
      bevelSize: 0.044,
      bevelSegments: 4,
      curveSegments: 10,
    });
    socketGeo.rotateX(-Math.PI / 2);
    socketGeo.translate(0, -0.055, 0);
    socketGeo.computeVertexNormals();
    this.socketGeo = socketGeo;

    // Electric active hover ring + soft radiant inner halo
    const hiOuter = createRoundedHexShape(HEX_RADIUS * 1.0, 0.16);
    const hiInner = createRoundedHexShape(HEX_RADIUS * 0.78, 0.12);
    hiOuter.holes.push(hiInner);
    this.highlightGeo = new THREE.ShapeGeometry(hiOuter);
    this.highlightGeo.rotateX(-Math.PI / 2);

    this.highlightGlowGeo = new THREE.PlaneGeometry(HEX_RADIUS * 2.35, HEX_RADIUS * 2.35);
    this.highlightGlowGeo.rotateX(-Math.PI / 2);

    this.stackShadowGeo = new THREE.PlaneGeometry(HEX_RADIUS * 2.28, HEX_RADIUS * 2.28);
    this.stackShadowGeo.rotateX(-Math.PI / 2);

    // Faceted crystal ice hex cap
    const iceShape = createRoundedHexShape(HEX_RADIUS * 0.87, 0.08);
    const iceGeo = new THREE.ExtrudeGeometry(iceShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    iceGeo.rotateX(-Math.PI / 2);
    iceGeo.translate(0, 0.06, 0);
    this.iceCapGeo = iceGeo;

    // Simplified proxy raycast cylinder
    this.hitCylinderGeo = new THREE.CylinderGeometry(HEX_RADIUS * 0.96, HEX_RADIUS * 0.96, 1.4, 6);
    this.hitCylinderGeo.translate(0, 0.65, 0);

    // Particle shard geometry
    this.particleGeo = new THREE.OctahedronGeometry(0.11, 0);

    // 6 distinct engraved-look top emblem geometries (all flat-lying cleanly on top face)
    this.emblemGeos = [];
    for (let i = 0; i < 6; i++) {
      const eg = createEmblemGeometry(i);
      eg.rotateX(-Math.PI / 2);
      if (i === 4) eg.scale(1, 0.55, 1); // match extruded emblem relief height (~0.03)
      this.emblemGeos.push(eg);
    }

    // Special tile geometries & materials (reused across all Wildcard / Bomb tiles)
    this.wildCrownGeo = new THREE.OctahedronGeometry(0.22, 0);
    this.bombCoreGeo = new THREE.SphereGeometry(0.2, 16, 12);
    this.bombRingGeo = new THREE.TorusGeometry(0.28, 0.048, 10, 24);
    this.bombRingGeo.rotateX(Math.PI / 2);

    this.wildBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffc83b,
      roughness: 0.16,
      metalness: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: new THREE.Color('#ff9d00'),
      emissiveIntensity: 0.28,
    });
    this.wildCrownMat = new THREE.MeshStandardMaterial({
      color: 0xffe875,
      roughness: 0.16,
      metalness: 0.85,
      emissive: new THREE.Color('#ffa200'),
      emissiveIntensity: 0.52,
    });
    this.bombBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x262d3d,
      roughness: 0.28,
      metalness: 0.72,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    });
    this.bombCoreMat = new THREE.MeshStandardMaterial({
      color: 0xff4e26,
      roughness: 0.2,
      metalness: 0.12,
      emissive: new THREE.Color('#ff2f0a'),
      emissiveIntensity: 1.05,
    });
  }

  private initParticles(): void {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.25,
      metalness: 0.12,
      color: 0xffffff,
    });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, mat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        scale: 1,
        color: new THREE.Color(0xffffff),
      });
      _scale.set(0, 0, 0);
      _mat4.compose(_v3a.set(0, -10, 0), _quat.identity(), _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.set(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private initAmbientAndShockwaves(): void {
    const count = this.reducedMotion ? 0 : this.isSoftwareGl ? 10 : 20;
    // Chunky glossy floating mini-hexagon gems in the studio backdrop!
    const miniHexShape = createRoundedHexShape(0.16, 0.04);
    this.ambientGeo = new THREE.ExtrudeGeometry(miniHexShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.022,
      bevelSegments: 2,
    });
    this.ambientGeo.center();
    this.ambientMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ambientMesh = new THREE.InstancedMesh(this.ambientGeo, this.ambientMat, Math.max(1, count));
    this.ambientMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ambientMesh.frustumCulled = false;
    this.ambientMesh.visible = count > 0;

    this.ambientData = [];
    for (let i = 0; i < count; i++) {
      // Cluster floating ambient hex gems gently around the outer frame so the board stays clear
      const angle = (i / Math.max(1, count)) * Math.PI * 2;
      const dist = 5.4 + Math.random() * 2.8;
      this.ambientData.push({
        x: Math.cos(angle) * dist,
        y: 0.6 + Math.random() * 5.2,
        z: Math.sin(angle) * dist * 0.85,
        vx: (Math.random() - 0.5) * 0.22,
        vy: 0.14 + Math.random() * 0.2,
        vz: (Math.random() - 0.5) * 0.16,
        phase: Math.random() * Math.PI * 2,
        scale: 0.65 + Math.random() * 0.95,
        rot: Math.random() * Math.PI,
        rotSpd: (Math.random() - 0.5) * 1.15,
      });
    }
    this.scene.add(this.ambientMesh);

    // 4 pooled expanding shockwave rings for Bomb blasts & 3x+ Fever clears
    this.shockwaveGeo = new THREE.RingGeometry(0.72, 1.0, 32);
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    this.shockwaves = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        elapsed: 0,
        duration: 0.55,
        maxScale: 4.5,
      });
    }
  }

  private spawnShockwave(wx: number, wy: number, wz: number, hexColor: string, maxScale = 4.2): void {
    if (this.reducedMotion) return;
    const slot = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    if (!slot) return;
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = 0.52;
    slot.maxScale = maxScale;
    slot.mat.color.set(hexColor);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(wx, wy, wz);
    slot.mesh.scale.set(0.5, 1, 0.5);
    slot.mesh.visible = true;
  }

  private spawnBurst(x: number, y: number, z: number, hexColor: string, count = 14, power = 4.2): void {
    const baseColor = _color.set(hexColor);
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.42;
      p.scale = 0.75 + Math.random() * 0.85;
      p.pos.set(
        x + (Math.random() - 0.5) * 0.55,
        y + (Math.random() - 0.5) * 0.25,
        z + (Math.random() - 0.5) * 0.55
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * power;
      p.vel.set(Math.cos(ang) * spd * 0.75, 2.8 + Math.random() * power, Math.sin(ang) * spd * 0.75);
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      p.color.copy(baseColor);
      p.color.offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.14);
      spawned++;
    }
  }

  private applyTheme(themeId: ThemeId, skipSave = false): void {
    const theme: ThemeConfig = THEMES[themeId];
    this.themeId = themeId;

    if (this.textures) {
      this.textures.dispose();
    }
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = buildThemeTextures(theme, maxAniso);

    const worldInfo = this.mode === 'classic' ? getWorldInfoForLevel(this.level) : null;
    const worldTheme = worldInfo && worldInfo.eraIndex > 0 ? worldInfo.tileTheme : null;
    this.lastAppliedEraIndex = worldInfo ? worldInfo.eraIndex : -1;

    this.scene.background = this.textures.backdropMap;
    this.scene.fog = new THREE.Fog(
      worldTheme ? worldTheme.fogTint : theme.fogColor,
      theme.fogNear,
      theme.fogFar
    );
    this.scene.environmentIntensity = theme.isDark ? 0.68 : 0.48;
    this.renderer.toneMappingExposure = theme.exposure;

    this.keyLight.color.set(theme.keyColor);
    this.keyLight.intensity = theme.keyIntensity;
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.rimLight.color.set(worldTheme ? worldTheme.rimColor : theme.rimColor);
    this.rimLight.intensity = worldTheme ? Math.max(theme.rimIntensity, 0.92) : theme.rimIntensity;

    // Soft studio shadow-catching floor blended subtly over the vibrant gradient backdrop
    this.tableMat.map = this.textures.tableMap;
    this.tableMat.roughnessMap = this.textures.tableRoughness;
    this.tableMat.color.set(0xffffff);
    this.tableMat.roughness = theme.isDark ? 0.38 : 0.56;
    this.tableMat.opacity = theme.isDark ? 0.4 : 0.18;
    this.tableMat.needsUpdate = true;

    const beltFinish = BELT_FINISHES[this.activeBeltFinish];
    this.boardBaseMat.color.set(theme.boardBase);
    this.boardBaseMat.roughness = theme.isDark ? 0.24 : 0.22;
    this.boardBaseMat.metalness = theme.isDark ? 0.22 : 0.04;
    this.boardBaseMat.clearcoat = 0.88;
    this.boardBaseMat.clearcoatRoughness = 0.14;
    this.boardTrimMat.color.set(
      beltFinish.trimColor ?? (worldTheme ? worldTheme.boardTrim : theme.boardTrim)
    );
    this.boardTrimMat.roughness = beltFinish.trimColor ? beltFinish.railRoughness : 0.18;
    this.boardTrimMat.metalness = beltFinish.trimColor ? beltFinish.railMetalness : theme.isDark ? 0.65 : 0.35;
    this.boardTrayMat.color.set(theme.boardTray);

    this.iceMat.color.set(worldTheme ? worldTheme.iceColor : theme.iceColor);
    this.iceMat.emissive.set(worldTheme ? worldTheme.iceEmissive : theme.iceEmissive);
    this.iceMat.emissiveIntensity = theme.isDark ? 0.52 : 0.24;
    this.iceMat.transmission = this.isSoftwareGl ? 0 : theme.useFrostedGlass ? 0.36 : 0.22;
    this.iceMat.opacity = theme.isDark ? 0.78 : 0.84;
    this.iceMat.needsUpdate = true;

    this.highlightMat.color.set(theme.cellHighlightGlow);
    this.highlightGlowMat.map = this.textures.slotGlowMap;
    this.highlightGlowMat.color.set(theme.cellHighlight);
    this.highlightGlowMat.needsUpdate = true;

    this.conveyorFrameMat.color.set(beltFinish.frameColor ?? theme.conveyorFrame);
    this.conveyorFrameMat.metalness = beltFinish.frameColor ? beltFinish.frameMetalness : theme.isDark ? 0.35 : 0.06;
    this.conveyorBeltMat.map = this.textures.beltMap;
    this.conveyorBeltMat.emissiveMap = this.textures.beltMap;
    this.conveyorBeltMat.emissive.set(theme.isDark ? '#19d3ff' : '#9ee8ff');
    this.conveyorBeltMat.emissiveIntensity = this.activeBeltFinish === 'cyber' ? 0.36 : 0.08;
    this.conveyorBeltMat.color.set(0xffffff);
    this.conveyorBeltMat.needsUpdate = true;
    this.conveyorRailMat.color.set(beltFinish.railColor ?? theme.conveyorRail);
    this.conveyorRailMat.metalness = beltFinish.railColor ? beltFinish.railMetalness : theme.isDark ? 0.78 : 0.45;
    this.conveyorRailMat.roughness = beltFinish.railColor ? beltFinish.railRoughness : 0.18;
    this.conveyorRailMat.emissive.set(beltFinish.railEmissive);
    this.conveyorRailMat.emissiveIntensity = beltFinish.railEmissiveIntensity;
    this.bayPadMat.color.set(theme.bayBase);

    this.contactShadowMat.map = this.textures.contactShadowMap;
    this.contactShadowMat.opacity = theme.isDark ? 0.88 : 0.72;
    this.contactShadowMat.needsUpdate = true;
    this.dragGlowMat.color.set(theme.cellHighlight);
    this.conveyorLedMat.color.set(theme.cellHighlightGlow);
    this.conveyorLedMat.emissive.set(theme.cellHighlight);

    // Update or create 6 glossy PBR tile materials
    if (this.tileMats.length === 0) {
      for (let i = 0; i < 6; i++) {
        this.tileMats.push(new THREE.MeshPhysicalMaterial());
        this.emblemMats.push(new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.04 }));
        this.rimMats.push(new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.25 }));
      }
    }

    const skin = TILE_SKINS[this.activeSkin];
    const showRim = theme.useNeonRim || theme.useFrostedGlass || skin.forceRim;
    const useTransmission = !this.isSoftwareGl && theme.tileTransmission > 0;
    const obsidianTint = new THREE.Color('#191f2d');
    const porcelainTint = new THREE.Color('#fffaf0');
    for (let i = 0; i < 6; i++) {
      const sw = theme.tiles[i];
      const worldHex = worldTheme ? worldTheme.tiles[i] : sw.color;
      const mat = this.tileMats[i];
      mat.color.set(worldHex);
      // Distinct, unmistakable 3D skin finishes while keeping all 6 colors readable!
      if (skin.id === 'obsidian') {
        mat.color.lerp(obsidianTint, 0.46);
      } else if (skin.id === 'porcelain') {
        mat.color.lerp(porcelainTint, 0.32);
      }
      mat.roughness = Math.max(0.05, Math.min(1, theme.tileRoughness * skin.roughnessMul));
      mat.metalness = Math.max(0, Math.min(0.95, theme.tileMetalness + skin.metalnessAdd));
      mat.clearcoat = Math.max(0.82, Math.min(1, theme.tileClearcoat + skin.clearcoatAdd));
      mat.clearcoatRoughness =
        skin.id === 'prism'
          ? 0.03
          : skin.id === 'porcelain'
            ? 0.04
            : skin.id === 'obsidian'
              ? 0.06
              : 0.065;
      mat.envMapIntensity =
        skin.id === 'obsidian' ? 1.15 : skin.id === 'prism' ? 1.1 : theme.isDark ? 0.88 : 0.68;
      mat.bumpMap = this.textures.tileBumpMap;
      mat.bumpScale = skin.id === 'porcelain' || skin.id === 'prism' ? 0.008 : 0.016;
      mat.transmission = useTransmission ? theme.tileTransmission : 0;
      mat.thickness = useTransmission ? 0.55 : 0;
      mat.ior = skin.id === 'prism' ? 1.62 : 1.5;
      mat.transparent = theme.useFrostedGlass;
      mat.opacity = useTransmission ? 0.96 : theme.tileOpacity;
      mat.emissive.set(
        skin.id === 'prism' ? sw.color : skin.id === 'obsidian' ? sw.color : sw.emissive
      );
      mat.emissiveIntensity =
        theme.tileEmissiveIntensity +
        (skin.id === 'prism' ? 0.22 : skin.id === 'obsidian' ? 0.06 : 0);
      mat.needsUpdate = true;

      // High-contrast engraved emblem tuned per skin
      const em = this.emblemMats[i];
      em.color.set(
        skin.id === 'obsidian'
          ? '#ffe08a'
          : skin.id === 'prism'
            ? '#ffffff'
            : sw.emblem
      );
      em.emissive.set(
        skin.id === 'obsidian' ? '#d99a1e' : skin.id === 'prism' ? sw.color : '#000000'
      );
      em.emissiveIntensity = skin.id === 'obsidian' ? 0.24 : skin.id === 'prism' ? 0.42 : 0;
      em.roughness = skin.id === 'obsidian' ? 0.2 : 0.36;
      em.metalness = skin.emblemMetalness;
      em.needsUpdate = true;

      const rm = this.rimMats[i];
      rm.color.set(
        skin.id === 'obsidian'
          ? '#ffd266'
          : skin.id === 'porcelain'
            ? '#ffffff'
            : skin.id === 'prism'
              ? '#e8f8ff'
              : sw.accent
      );
      rm.emissive.set(
        skin.id === 'obsidian'
          ? '#d9981c'
          : skin.id === 'porcelain'
            ? '#fff9eb'
            : theme.useNeonRim || skin.rimEmissiveBoost > 0
              ? sw.color
              : '#000000'
      );
      rm.emissiveIntensity =
        (theme.useNeonRim ? 0.85 : 0) + skin.rimEmissiveBoost;
      rm.roughness = skin.rimRoughness;
      rm.metalness = skin.rimMetalness;
      rm.needsUpdate = true;
    }

    // Update existing glossy cell socket pads, rims, and emblems
    this.cells.forEach((cv) => {
      const isGolden = this.mpActive && this.mpGoldenKeys.has(cv.data.key);
      cv.socketMat.color.set(isGolden ? '#ffd24a' : theme.cellEmpty);
      cv.socketMat.roughness = isGolden ? 0.16 : theme.isDark ? 0.3 : 0.26;
      cv.socketMat.metalness = isGolden ? 0.32 : 0.03;
      cv.socketMat.clearcoat = isGolden ? 0.94 : 0.56;
      cv.socketMat.clearcoatRoughness = isGolden ? 0.08 : 0.16;
      cv.socketMat.envMapIntensity = isGolden ? 0.92 : theme.isDark ? 0.45 : 0.28;
      cv.socketMat.needsUpdate = true;
      cv.tileMeshes.forEach((tm) => {
        const rim = tm.getObjectByName('tileRim');
        if (rim) rim.visible = showRim;
        const emb = tm.getObjectByName('tileEmblem');
        if (emb) emb.visible = this.emblemsEnabled;
      });
    });
    this.bays.forEach((bay) => {
      bay.tileMeshes.forEach((tm) => {
        const rim = tm.getObjectByName('tileRim');
        if (rim) rim.visible = showRim;
        const emb = tm.getObjectByName('tileEmblem');
        if (emb) emb.visible = this.emblemsEnabled;
      });
    });

    // Update theme-specific ambient atmosphere palette
    if (this.ambientMat) {
      const ambientHex =
        themeId === 'kyoto'
          ? '#ff9ec2'
          : themeId === 'glasshouse'
            ? '#ffe29e'
            : themeId === 'cyber'
              ? '#42e8ff'
              : '#c9f0ff';
      this.ambientMat.color.set(ambientHex);
      this.ambientMat.opacity = themeId === 'cyber' ? 0.72 : themeId === 'kyoto' ? 0.82 : 0.56;
      this.ambientMat.needsUpdate = true;
    }

    this.buildThemeDioramaProps(themeId);

    if (!skipSave) {
      this.saveProgress();
      this.emitHud(true);
    }
  }

  private clearEnvProps(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.envPropsGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) geometries.add(m.geometry);
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mm) => materials.add(mm));
        else materials.add(m.material);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    while (this.envPropsGroup.children.length > 0) {
      this.envPropsGroup.remove(this.envPropsGroup.children[0]);
    }
  }

  /** Builds rich, theme-specific 3D diorama scenery framing the board (leaves, sandstone walls, crystal pillars, neon rings). */
  private buildThemeDioramaProps(themeId: ThemeId): void {
    this.clearEnvProps();
    const mx = Math.max(3.6, this.lastBoardHalfX);
    const mz = Math.max(3.6, this.lastBoardHalfZ);
    const cz = this.conveyorZ || mz + 2.35;

    if (themeId === 'nordic') {
      // Reference Screen 1: Lush sculpted 3D botanical corner leaves + soft sky-blue/ivory floating hex prisms
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0);
      leafShape.bezierCurveTo(0.45, 0.25, 0.56, 1.05, 0, 1.72);
      leafShape.bezierCurveTo(-0.56, 1.05, -0.45, 0.25, 0, 0);
      const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
      leafGeo.rotateX(-Math.PI / 2);

      const leafGreen = new THREE.MeshPhysicalMaterial({
        color: '#2fd13e',
        roughness: 0.26,
        metalness: 0.02,
        clearcoat: 0.82,
        clearcoatRoughness: 0.12,
      });
      const leafLime = new THREE.MeshPhysicalMaterial({
        color: '#6ce635',
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.78,
        clearcoatRoughness: 0.14,
      });

      const leafPlacements = [
        { x: -mx - 0.9, z: cz + 0.55, ry: -0.78, s: 1.15, mat: leafGreen },
        { x: -mx - 0.45, z: cz + 1.05, ry: -0.35, s: 0.92, mat: leafLime },
        { x: -mx - 1.25, z: cz - 0.25, ry: -1.18, s: 0.82, mat: leafLime },
        { x: mx + 0.9, z: cz + 0.55, ry: 0.78, s: 1.15, mat: leafGreen },
        { x: mx + 0.45, z: cz + 1.05, ry: 0.35, s: 0.92, mat: leafLime },
        { x: mx + 1.25, z: cz - 0.25, ry: 1.18, s: 0.82, mat: leafLime },
        { x: -mx - 1.1, z: -mz - 0.5, ry: -2.25, s: 0.85, mat: leafLime },
        { x: mx + 1.1, z: -mz - 0.5, ry: 2.25, s: 0.85, mat: leafGreen },
      ];
      for (const lp of leafPlacements) {
        const mesh = new THREE.Mesh(leafGeo, lp.mat);
        mesh.position.set(lp.x, 0.06, lp.z);
        mesh.rotation.set(0.14, lp.ry, 0);
        mesh.scale.setScalar(lp.s);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.envPropsGroup.add(mesh);
      }

      // Soft translucent decorative hex tiles framing upper backdrop
      const decoHexGeo = new THREE.ExtrudeGeometry(createRoundedHexShape(0.82, 0.14), {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      decoHexGeo.rotateX(-Math.PI / 2);
      const blueMat = new THREE.MeshPhysicalMaterial({
        color: '#8bc8ff',
        roughness: 0.22,
        clearcoat: 0.75,
        transparent: true,
        opacity: 0.65,
      });
      const whiteMat = new THREE.MeshPhysicalMaterial({
        color: '#f2f7ff',
        roughness: 0.28,
        clearcoat: 0.65,
        transparent: true,
        opacity: 0.78,
      });
      const stones = [
        { x: -mx - 1.15, y: 0.04, z: -mz + 0.8, mat: blueMat, s: 1.05 },
        { x: mx + 1.15, y: 0.04, z: -mz + 0.6, mat: whiteMat, s: 1.1 },
        { x: mx + 1.35, y: 0.04, z: -mz + 2.2, mat: blueMat, s: 0.78 },
        { x: -mx - 1.35, y: 0.04, z: 0.4, mat: whiteMat, s: 0.82 },
      ];
      for (const st of stones) {
        const mesh = new THREE.Mesh(decoHexGeo, st.mat);
        mesh.position.set(st.x, st.y, st.z);
        mesh.scale.setScalar(st.s);
        mesh.receiveShadow = true;
        this.envPropsGroup.add(mesh);
      }
      return;
    }

    if (themeId === 'glasshouse') {
      // Reference Screen 2: Sunlit sandstone courtyard stepped ruin blocks casting diagonal shadows!
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#e8d5b7',
        roughness: 0.68,
        metalness: 0.02,
      });
      const stoneLightMat = new THREE.MeshStandardMaterial({
        color: '#f5ead6',
        roughness: 0.62,
        metalness: 0.02,
      });
      const capMat = new THREE.MeshPhysicalMaterial({
        color: '#d9c09c',
        roughness: 0.52,
        clearcoat: 0.18,
      });

      const addBlock = (x: number, z: number, w: number, h: number, d: number, ry = 0) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
        body.position.y = h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.12, d + 0.14), capMat);
        cap.position.y = h + 0.06;
        cap.castShadow = true;
        cap.receiveShadow = true;
        g.add(cap);
        g.position.set(x, 0, z);
        g.rotation.y = ry;
        this.envPropsGroup.add(g);
      };

      // Corner temple ruins framing board cleanly outside playable area
      addBlock(-mx - 1.15, -mz - 0.65, 1.55, 1.45, 1.55, 0.12);
      addBlock(-mx - 2.1, -mz + 0.45, 0.95, 0.85, 1.1, 0.05);
      addBlock(mx + 1.15, -mz - 0.65, 1.65, 1.6, 1.45, -0.1);
      addBlock(mx + 2.05, -mz + 0.55, 0.95, 0.78, 0.95, -0.04);
      addBlock(-mx - 1.45, cz + 0.55, 1.1, 0.65, 1.1, 0.16);
      addBlock(mx + 1.45, cz + 0.55, 1.1, 0.65, 1.1, -0.16);

      // Subtle inlaid sandstone floor tiles around perimeter
      const padGeo = new THREE.BoxGeometry(1.75, 0.04, 1.75);
      for (let gx = -3; gx <= 3; gx += 2) {
        for (let gz = -2; gz <= 2; gz += 2) {
          if (Math.abs(gx) <= 1 && Math.abs(gz) <= 0) continue;
          const tile = new THREE.Mesh(padGeo, stoneLightMat);
          tile.position.set(gx * 2.15, 0.01, gz * 2.15);
          tile.receiveShadow = true;
          this.envPropsGroup.add(tile);
        }
      }
      return;
    }

    if (themeId === 'kyoto') {
      // Reference Screen 5: Pastel lilac stepped crystal hex pillars + pearl accents
      const pillarShape = createRoundedHexShape(0.62, 0.12);
      const pillarGeo = new THREE.ExtrudeGeometry(pillarShape, {
        depth: 1,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
      });
      pillarGeo.rotateX(-Math.PI / 2);

      const lilacMat = new THREE.MeshPhysicalMaterial({
        color: '#c29eff',
        roughness: 0.18,
        metalness: 0.04,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
      });
      const pearlMat = new THREE.MeshPhysicalMaterial({
        color: '#f5edff',
        roughness: 0.22,
        clearcoat: 0.85,
      });
      const orchidMat = new THREE.MeshPhysicalMaterial({
        color: '#f078ff',
        roughness: 0.2,
        clearcoat: 0.9,
        emissive: new THREE.Color('#b53dff'),
        emissiveIntensity: 0.12,
      });

      const pillars = [
        { x: -mx - 1.1, z: -mz - 0.55, h: 1.55, s: 1.05, mat: lilacMat },
        { x: -mx - 1.9, z: -mz + 0.35, h: 0.95, s: 0.78, mat: pearlMat },
        { x: mx + 1.1, z: -mz - 0.55, h: 1.7, s: 1.05, mat: lilacMat },
        { x: mx + 1.95, z: -mz + 0.4, h: 0.9, s: 0.76, mat: orchidMat },
        { x: -mx - 1.35, z: cz + 0.55, h: 0.55, s: 0.85, mat: pearlMat },
        { x: mx + 1.35, z: cz + 0.55, h: 0.55, s: 0.85, mat: orchidMat },
      ];
      for (const p of pillars) {
        const mesh = new THREE.Mesh(pillarGeo, p.mat);
        mesh.position.set(p.x, 0.02, p.z);
        mesh.scale.set(p.s, p.h, p.s);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.envPropsGroup.add(mesh);
      }

      // Soft radiant floor halo ring beneath board
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(mx, mz) + 0.35, Math.max(mx, mz) + 0.72, 48),
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(0, 0.02, 0);
      this.envPropsGroup.add(halo);
      return;
    }

    // cyber (Royal Blue Arcade — Reference Screen 3): Glowing electric floor rings + dark-chrome corner pylons
    const pylonMat = new THREE.MeshPhysicalMaterial({
      color: '#122966',
      roughness: 0.22,
      metalness: 0.72,
      clearcoat: 0.9,
    });
    const neonMat = new THREE.MeshBasicMaterial({
      color: '#2be4ff',
      transparent: true,
      opacity: 0.9,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#24b6ff',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(mx, mz) + 0.35, Math.max(mx, mz) + 0.56, 64),
      ringMat
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(0, 0.025, 0);
    this.envPropsGroup.add(outerRing);

    const innerGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(mx, mz) + 0.88, Math.max(mx, mz) + 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: '#63d8ff',
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    innerGlowRing.rotation.x = -Math.PI / 2;
    innerGlowRing.position.set(0, 0.022, 0);
    this.envPropsGroup.add(innerGlowRing);

    const pylonGeo = new THREE.CylinderGeometry(0.42, 0.54, 1.35, 6);
    const capRingGeo = new THREE.TorusGeometry(0.42, 0.055, 8, 6);
    capRingGeo.rotateX(Math.PI / 2);

    const corners = [
      { x: -mx - 1.15, z: -mz - 0.65 },
      { x: mx + 1.15, z: -mz - 0.65 },
      { x: -mx - 1.4, z: cz + 0.5 },
      { x: mx + 1.4, z: cz + 0.5 },
    ];
    for (const c of corners) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(pylonGeo, pylonMat);
      body.position.y = 0.675;
      body.castShadow = true;
      grp.add(body);
      const glow = new THREE.Mesh(capRingGeo, neonMat);
      glow.position.y = 1.36;
      grp.add(glow);
      grp.position.set(c.x, 0, c.z);
      this.envPropsGroup.add(grp);
    }
  }

  private tileColorHex(colorIdx: number): string {
    if (colorIdx === WILD_COLOR) return '#ffd166';
    if (colorIdx === BOMB_COLOR) return '#ff6b4a';
    const safeIdx = ((colorIdx % 6) + 6) % 6;
    if (this.mode === 'classic') {
      const world = getWorldInfoForLevel(this.level);
      if (world.eraIndex > 0) return world.tileTheme.tiles[safeIdx];
    }
    return THEMES[this.themeId].tiles[safeIdx].color;
  }

  private createTileMesh(colorIdx: number): THREE.Group {
    const group = new THREE.Group();
    group.userData.color = colorIdx;

    if (colorIdx === WILD_COLOR) {
      const body = new THREE.Mesh(this.tileGeo, this.wildBodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const crown = new THREE.Mesh(this.wildCrownGeo, this.wildCrownMat);
      crown.name = 'wildCrown';
      crown.position.y = ACTUAL_TILE_TOP + 0.19;
      crown.scale.set(1.05, 1.38, 1.05);
      group.add(crown);

      const ring = new THREE.Mesh(this.bombRingGeo, this.wildCrownMat);
      ring.position.y = ACTUAL_TILE_TOP + 0.022;
      ring.scale.set(1.12, 1.12, 1.12);
      group.add(ring);
      return group;
    }

    if (colorIdx === BOMB_COLOR) {
      const body = new THREE.Mesh(this.tileGeo, this.bombBodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const core = new THREE.Mesh(this.bombCoreGeo, this.bombCoreMat);
      core.name = 'bombCore';
      core.position.y = ACTUAL_TILE_TOP + 0.14;
      group.add(core);

      const ring = new THREE.Mesh(this.bombRingGeo, this.bombCoreMat);
      ring.position.y = ACTUAL_TILE_TOP + 0.022;
      group.add(ring);
      return group;
    }

    const safeIdx = ((colorIdx % 6) + 6) % 6;
    const theme = THEMES[this.themeId];

    const body = new THREE.Mesh(this.tileGeo, this.tileMats[safeIdx]);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Placed cleanly ABOVE ACTUAL_TILE_TOP so all 6 carved emblems (clover, starburst, cross, diamond, ring, hex) are razor-sharp!
    const emblem = new THREE.Mesh(this.emblemGeos[safeIdx], this.emblemMats[safeIdx]);
    emblem.name = 'tileEmblem';
    emblem.position.y = ACTUAL_TILE_TOP + 0.002;
    emblem.visible = this.emblemsEnabled;
    group.add(emblem);

    const rim = new THREE.Mesh(this.tileRimGeo, this.rimMats[safeIdx]);
    rim.name = 'tileRim';
    rim.visible = theme.useNeonRim || theme.useFrostedGlass || TILE_SKINS[this.activeSkin].forceRim;
    group.add(rim);

    return group;
  }

  private clearBoardVisuals(): void {
    this.clearScheduledTimeouts();
    this.flyingAnims.forEach((a) => this.flyingGroup.remove(a.mesh));
    this.flyingAnims = [];
    this.dominoAnims.forEach((a) => this.flyingGroup.remove(a.mesh));
    this.dominoAnims = [];

    this.cells.forEach((cv) => {
      this.buildIceVisual(cv.iceGroup, 0);
      cv.socketMat.dispose();
    });
    this.cells.clear();
    this.cellHitMeshes = [];

    while (this.boardGroup.children.length > 0) {
      this.boardGroup.remove(this.boardGroup.children[0]);
    }
    while (this.pedestalGroup.children.length > 0) {
      const child = this.pedestalGroup.children[0];
      this.pedestalGroup.remove(child);
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
    }
    while (this.conveyorGroup.children.length > 0) {
      this.conveyorGroup.remove(this.conveyorGroup.children[0]);
    }
    this.bays = [];
    this.bayHitMeshes = [];
  }

  private buildPedestal(maxX: number, maxZ: number): void {
    const outerRadius = Math.max(maxX, maxZ) + 1.15;
    // Deep directional studio drop shadow offset away from top-right key light (always visible!)
    const shadowGeo = new THREE.PlaneGeometry(outerRadius * 2.75, outerRadius * 2.75);
    const shadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(-0.55, 0.012, 0.65);
    this.pedestalGroup.add(shadow);

    // Secondary crisp tight ambient occlusion ring directly under board island
    const aoGeo = new THREE.PlaneGeometry(outerRadius * 2.15, outerRadius * 2.15);
    const ao = new THREE.Mesh(aoGeo, this.contactShadowMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(-0.22, 0.018, 0.28);
    this.pedestalGroup.add(ao);

    // Soft sculpted ceramic hex island piers for non-classic silhouettes (NO harsh dark honeycomb collars!)
    if (this.levelConfig.shape !== 'classic') {
      const pierShape = createRoundedHexShape(HEX_RADIUS * 1.01, 0.18);
      const pierGeo = new THREE.ExtrudeGeometry(pierShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.036,
        bevelSize: 0.034,
        bevelSegments: 2,
      });
      pierGeo.rotateX(-Math.PI / 2);
      pierGeo.translate(0, 0.04, 0);

      const count = this.cells.size;
      const piers = new THREE.InstancedMesh(pierGeo, this.boardBaseMat, count);
      piers.castShadow = true;
      piers.receiveShadow = true;

      let idx = 0;
      _scale.set(1, 1, 1);
      _quat.identity();
      this.cells.forEach((cv) => {
        _mat4.compose(_v3a.set(cv.worldX, 0, cv.worldZ), _quat, _scale);
        piers.setMatrixAt(idx, _mat4);
        idx++;
      });
      piers.instanceMatrix.needsUpdate = true;
      piers.computeBoundingSphere();
      this.pedestalGroup.add(piers);
      return;
    }

    // Tier 1: Wide plinth base (6-sided rounded hex)
    const plinthShape = createRoundedHexShape(outerRadius, 0.55);
    const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.07,
      bevelSegments: 2,
    });
    plinthGeo.rotateX(-Math.PI / 2);
    plinthGeo.translate(0, 0.04, 0);
    const plinth = new THREE.Mesh(plinthGeo, this.boardBaseMat);
    plinth.castShadow = !this.isSoftwareGl;
    plinth.receiveShadow = true;
    this.pedestalGroup.add(plinth);

    // Tier 2: Brushed accent trim collar
    const trimShape = createRoundedHexShape(outerRadius * 0.96, 0.5);
    const trimHole = createRoundedHexShape(outerRadius * 0.89, 0.45);
    trimShape.holes.push(trimHole);
    const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    trimGeo.rotateX(-Math.PI / 2);
    trimGeo.translate(0, 0.21, 0);
    const trim = new THREE.Mesh(trimGeo, this.boardTrimMat);
    trim.receiveShadow = true;
    this.pedestalGroup.add(trim);

    // Tier 3: Recessed dark tray bed
    const trayShape = createRoundedHexShape(outerRadius * 0.9, 0.44);
    const trayGeo = new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.04,
      bevelEnabled: false,
    });
    trayGeo.rotateX(-Math.PI / 2);
    trayGeo.translate(0, 0.2, 0);
    const tray = new THREE.Mesh(trayGeo, this.boardTrayMat);
    tray.receiveShadow = true;
    this.pedestalGroup.add(tray);
  }

  private buildConveyor(): void {
    const beltWidth = BAY_SPACING * 3 + 1.55;
    const beltDepth = 2.05;
    const y = 0;

    // Rich offset directional drop shadow under conveyor housing
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(beltWidth + 1.9, beltDepth + 1.7),
      this.contactShadowMat
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(-0.35, 0.012, this.conveyorZ + 0.42);
    this.conveyorGroup.add(sh);

    // Rounded beveled arcade conveyor outer chassis (no sharp raw box edges!)
    const hw = (beltWidth + 0.54) / 2;
    const hd = (beltDepth + 0.44) / 2;
    const r = 0.46;
    const chShape = new THREE.Shape();
    chShape.moveTo(-hw + r, -hd);
    chShape.lineTo(hw - r, -hd);
    chShape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    chShape.lineTo(hw, hd - r);
    chShape.quadraticCurveTo(hw, hd, hw - r, hd);
    chShape.lineTo(-hw + r, hd);
    chShape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    chShape.lineTo(-hw, -hd + r);
    chShape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    chShape.closePath();

    const housingGeo = new THREE.ExtrudeGeometry(chShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    housingGeo.rotateX(-Math.PI / 2);
    const housing = new THREE.Mesh(housingGeo, this.conveyorFrameMat);
    housing.position.set(0, y + 0.04, this.conveyorZ);
    housing.castShadow = true;
    housing.receiveShadow = true;
    this.conveyorGroup.add(housing);

    // Front & rear sculpted chrome metallic bumper rails + glowing LED energy tubes
    const railGeo = new THREE.BoxGeometry(beltWidth + 0.24, 0.09, 0.14);
    const railFront = new THREE.Mesh(railGeo, this.conveyorRailMat);
    railFront.position.set(0, y + 0.27, this.conveyorZ + beltDepth / 2 + 0.15);
    this.conveyorGroup.add(railFront);
    const railBack = new THREE.Mesh(railGeo, this.conveyorRailMat);
    railBack.position.set(0, y + 0.27, this.conveyorZ - beltDepth / 2 - 0.15);
    this.conveyorGroup.add(railBack);

    const ledGeo = new THREE.CylinderGeometry(0.032, 0.032, beltWidth + 0.08, 10);
    ledGeo.rotateZ(Math.PI / 2);
    const ledFront = new THREE.Mesh(ledGeo, this.conveyorLedMat);
    ledFront.position.set(0, y + 0.31, this.conveyorZ + beltDepth / 2 + 0.2);
    this.conveyorGroup.add(ledFront);
    const ledBack = new THREE.Mesh(ledGeo, this.conveyorLedMat);
    ledBack.position.set(0, y + 0.31, this.conveyorZ - beltDepth / 2 - 0.2);
    this.conveyorGroup.add(ledBack);

    // Chunky rotating cylinder end-cap drums with visible fluted gear ribs!
    const rollerGeo = new THREE.CylinderGeometry(0.18, 0.18, beltDepth + 0.08, 10);
    rollerGeo.rotateX(Math.PI / 2);
    this.rollerLeft = new THREE.Mesh(rollerGeo, this.conveyorRailMat);
    this.rollerLeft.position.set(-beltWidth / 2 - 0.06, y + 0.18, this.conveyorZ);
    this.conveyorGroup.add(this.rollerLeft);

    this.rollerRight = new THREE.Mesh(rollerGeo, this.conveyorRailMat);
    this.rollerRight.position.set(beltWidth / 2 + 0.06, y + 0.18, this.conveyorZ);
    this.conveyorGroup.add(this.rollerRight);

    // Moving glossy metallic belt tread strip
    const treadGeo = new THREE.BoxGeometry(beltWidth + 0.04, 0.05, beltDepth - 0.06);
    const tread = new THREE.Mesh(treadGeo, this.conveyorBeltMat);
    tread.position.set(0, y + 0.245, this.conveyorZ);
    tread.receiveShadow = true;
    this.conveyorGroup.add(tread);

    // Recessed glowing energy progress bar embedded cleanly along front chrome lip
    const trackWidth = beltWidth - 0.52;
    const trackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(trackWidth, 0.052, 0.09),
      this.timerTrackMat
    );
    trackMesh.position.set(0, y + 0.32, this.conveyorZ + beltDepth / 2 + 0.14);
    this.conveyorGroup.add(trackMesh);

    const fillGeo = new THREE.BoxGeometry(trackWidth, 0.062, 0.1);
    fillGeo.translate(trackWidth / 2, 0, 0); // anchor left
    this.timerFillMesh = new THREE.Mesh(fillGeo, this.timerFillMat);
    this.timerFillMesh.position.set(-trackWidth / 2, y + 0.325, this.conveyorZ + beltDepth / 2 + 0.14);
    this.timerFillMesh.userData.fullWidth = trackWidth;
    this.conveyorGroup.add(this.timerFillMesh);

    // 3 Pickup Bays with subtle recessed marker pads + hitboxes
    for (let i = 0; i < 3; i++) {
      const bayX = (i - 1) * BAY_SPACING;

      const pad = new THREE.Mesh(this.socketGeo, this.bayPadMat);
      pad.scale.set(0.92, 0.4, 0.92);
      pad.position.set(bayX, CONVEYOR_SURFACE_Y + 0.012, this.conveyorZ);
      pad.receiveShadow = true;
      this.conveyorGroup.add(pad);

      // Invisible generous touch hitbox for effortless mobile grabbing
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hit = new THREE.Mesh(new THREE.BoxGeometry(BAY_SPACING * 0.96, 1.9, 2.2), hitMat);
      hit.position.set(bayX, CONVEYOR_SURFACE_Y + 0.8, this.conveyorZ);
      hit.userData.bayIndex = i;
      this.conveyorGroup.add(hit);
      this.bayHitMeshes.push(hit);

      const group = new THREE.Group();
      group.position.set(bayX, CONVEYOR_SURFACE_Y + 0.04, this.conveyorZ);
      this.conveyorGroup.add(group);

      const bayShadow = new THREE.Mesh(this.stackShadowGeo, this.contactShadowMat);
      bayShadow.position.set(-0.14, 0.018, 0.18);
      bayShadow.scale.set(0.88, 1, 0.88);
      group.add(bayShadow);

      this.bays.push({
        index: i,
        stack: null,
        group,
        shadowMesh: bayShadow,
        tileMeshes: [],
        currentX: bayX,
        targetX: bayX,
        velX: 0,
        scaleY: 1,
        velScale: 0,
      });
    }
  }

  private buildIceVisual(iceGroup: THREE.Group, hp: number): void {
    iceGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && m.geometry !== this.iceCapGeo) m.geometry.dispose();
      if (m.material && !Array.isArray(m.material) && m.material !== this.iceMat) {
        m.material.dispose();
      }
    });
    while (iceGroup.children.length > 0) iceGroup.remove(iceGroup.children[0]);
    if (hp <= 0) return;

    const cap = new THREE.Mesh(this.iceCapGeo, this.iceMat);
    cap.castShadow = !this.isSoftwareGl;
    cap.receiveShadow = true;
    iceGroup.add(cap);

    // Sculpted 3D metallic padlock clasp scaled & tinted unmistakably by armor HP (1–4+)
    const isHeavyVault = hp >= 4;
    const isRubyLock = hp === 3;
    const isGold = hp >= 2;
    const lockGroup = new THREE.Group();
    const lockBodyGeo = new THREE.BoxGeometry(0.46, 0.36, 0.16);
    const lockColor = isHeavyVault
      ? '#262b3d'
      : isRubyLock
        ? '#e11d48'
        : isGold
          ? '#ffbe1a'
          : '#d6f0ff';
    const lockEmissive = isHeavyVault
      ? '#f43f5e'
      : isRubyLock
        ? '#881337'
        : isGold
          ? '#b35c00'
          : '#0284c7';
    const lockBodyMat = new THREE.MeshPhysicalMaterial({
      color: lockColor,
      roughness: 0.2,
      metalness: isHeavyVault ? 0.85 : isGold ? 0.72 : 0.35,
      clearcoat: 0.9,
      emissive: new THREE.Color(lockEmissive),
      emissiveIntensity: isHeavyVault ? 0.32 : isGold ? 0.18 : 0.2,
    });
    const body = new THREE.Mesh(lockBodyGeo, lockBodyMat);
    body.position.y = 0.0;
    lockGroup.add(body);

    // U-shaped metallic padlock shackle arch
    const shackleGeo = new THREE.TorusGeometry(0.14, 0.044, 8, 16, Math.PI);
    const shackleMat = new THREE.MeshStandardMaterial({
      color: isHeavyVault ? '#ffd021' : isRubyLock ? '#ffe4e6' : isGold ? '#fff2b8' : '#ffffff',
      roughness: 0.18,
      metalness: 0.85,
    });
    const shackle = new THREE.Mesh(shackleGeo, shackleMat);
    shackle.position.y = 0.16;
    lockGroup.add(shackle);

    // Dark keyhole silhouette on front face for unmistakable instant readability
    const holeMat = new THREE.MeshBasicMaterial({
      color: isHeavyVault ? '#ffd021' : isRubyLock ? '#4c0519' : isGold ? '#3b1f00' : '#0c3b66',
    });
    const holeTop = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), holeMat);
    holeTop.position.set(0, 0.025, 0.085);
    lockGroup.add(holeTop);
    const holeStem = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.09, 0.01), holeMat);
    holeStem.position.set(0, -0.045, 0.085);
    lockGroup.add(holeStem);

    // Small armored bolt studs showing multi-HP lock strength visually
    if (hp >= 2) {
      const pipCount = Math.min(4, hp);
      const pipGeo = new THREE.SphereGeometry(0.036, 8, 8);
      const pipMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const spacing = 0.11;
      for (let p = 0; p < pipCount; p++) {
        const pip = new THREE.Mesh(pipGeo, pipMat);
        pip.position.set((p - (pipCount - 1) / 2) * spacing, 0.34, 0.02);
        lockGroup.add(pip);
      }
    }

    // Tilt gracefully toward the player camera so lock strength always reads clearly!
    lockGroup.position.set(0, 0.56, 0.14);
    lockGroup.rotation.x = -0.58;
    iceGroup.add(lockGroup);

    // Extra inner frost/armor core if HP >= 2
    if (isGold) {
      const core = new THREE.Mesh(this.iceCapGeo, this.iceMat);
      core.scale.set(hp >= 3 ? 0.78 : 0.62, hp >= 3 ? 0.68 : 0.52, hp >= 3 ? 0.78 : 0.62);
      core.position.y = hp >= 3 ? 0.16 : 0.12;
      iceGroup.add(core);
    }
  }

  public loadLevel(
    level: number,
    restored?: NonNullable<PersistentSave['activeBoard']>,
    customConfig?: LevelConfig
  ): void {
    this.clearBoardVisuals();
    if (customConfig) {
      this.levelConfig = customConfig;
    } else {
      this.level = Math.max(1, Math.floor(level));
      this.levelConfig = generateLevelConfig(this.level);
      this.unlockedThemes = computeMilestoneUnlocks(this.level, this.unlockedThemes);
    }

    this.phase = 'playing';
    this.hammerMode = false;
    this.beltPaused = false;
    this.undoStack = [];
    this.activeCombo = 0;
    this.feverPulse = 0;
    this.feverCharge = 0;
    this.feverRemainingMs = 0;
    this.lastFeverUiTickSec = 0;
    this.secondChanceUsed = false;
    this.isResolving = false;
    this.beltSurgeAnnounced = false;

    // Auto-sync 3D tile colors & arena atmosphere when crossing into a new 100-level World
    const nextEra = this.mode === 'classic' ? getWorldInfoForLevel(this.level).eraIndex : -1;
    if (nextEra !== this.lastAppliedEraIndex) {
      this.applyTheme(this.themeId, true);
    }

    const theme = THEMES[this.themeId];
    let maxX = 0;
    let maxZ = 0;

    // Create cells from config
    const canRestore = this.mode === 'classic' && Boolean(restored && restored.level === this.level);
    const restoredMap = new Map<string, { stack: number[]; iceHp: number }>();
    if (canRestore && restored) {
      restored.cells.forEach((c) => restoredMap.set(c.key, { stack: c.stack, iceHp: c.iceHp }));
    }

    const iceMap = new Map<string, number>();
    this.levelConfig.iceCells.forEach((ic) => iceMap.set(hexKey(ic.q, ic.r), ic.hp));

    const starterMap = new Map<string, number[]>();
    this.levelConfig.starterStacks.forEach((st) => starterMap.set(hexKey(st.q, st.r), st.stack));

    // Tiered Win-Streak Power-Ups:
    // - Tier 2 (3-4 wins): Free Rainbow Wildcard pre-loaded on a fresh board
    // - Tier 3 (5+ wins, SUPER HEXA): Free Rainbow Wildcard + Free Bomb pre-loaded!
    let streakWildApplied = false;
    let streakBombApplied = false;
    const isSuperHexa =
      !canRestore &&
      this.mode === 'classic' &&
      this.level >= 2 &&
      this.winStreak >= 5;
    const grantStreakWild =
      !canRestore &&
      this.mode === 'classic' &&
      this.level >= 2 &&
      this.winStreak >= 3 &&
      this.levelConfig.starterStacks.length > 0;

    for (const c of this.levelConfig.cellCoords) {
      const key = hexKey(c.q, c.r);
      const { x, z } = axialToWorld(c.q, c.r);
      maxX = Math.max(maxX, Math.abs(x) + HEX_RADIUS);
      maxZ = Math.max(maxZ, Math.abs(z) + HEX_RADIUS);

      const savedCell = restoredMap.get(key);
      const stack = savedCell ? [...savedCell.stack] : [...(starterMap.get(key) ?? [])];
      if (grantStreakWild && !streakWildApplied && stack.length > 0) {
        stack[stack.length - 1] = WILD_COLOR;
        streakWildApplied = true;
      } else if (isSuperHexa && !streakBombApplied && stack.length > 0) {
        stack[stack.length - 1] = BOMB_COLOR;
        streakBombApplied = true;
      }
      const iceHp = savedCell ? savedCell.iceHp : (iceMap.get(key) ?? 0);

      const cellData: HexCellData = { key, q: c.q, r: c.r, stack, iceHp };

      const socketGroup = new THREE.Group();
      socketGroup.position.set(x, BASE_SURFACE_Y, z);

      const socketMat = new THREE.MeshPhysicalMaterial({
        color: theme.cellEmpty,
        roughness: theme.isDark ? 0.24 : 0.2,
        metalness: 0.03,
        clearcoat: 0.78,
        clearcoatRoughness: 0.12,
        envMapIntensity: theme.isDark ? 0.5 : 0.36,
      });
      const socketMesh = new THREE.Mesh(this.socketGeo, socketMat);
      socketMesh.castShadow = true;
      socketMesh.receiveShadow = true;
      socketGroup.add(socketMesh);

      // Grounded directional contact shadow beneath any stack resting on this cell
      const stackShadowMesh = new THREE.Mesh(this.stackShadowGeo, this.contactShadowMat);
      stackShadowMesh.position.set(-0.16, 0.095, 0.2);
      stackShadowMesh.visible = false;
      socketGroup.add(stackShadowMesh);

      const highlightMesh = new THREE.Mesh(this.highlightGeo, this.highlightMat);
      highlightMesh.position.y = 0.096;
      highlightMesh.visible = false;
      socketGroup.add(highlightMesh);

      const highlightGlowMesh = new THREE.Mesh(this.highlightGlowGeo, this.highlightGlowMat);
      highlightGlowMesh.position.y = 0.078;
      highlightGlowMesh.visible = false;
      socketGroup.add(highlightGlowMesh);

      const iceGroup = new THREE.Group();
      iceGroup.position.y = 0.06;
      this.buildIceVisual(iceGroup, iceHp);
      socketGroup.add(iceGroup);

      const obstacles = this.obstacleLib.createHandles();
      socketGroup.add(obstacles.root);

      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(this.hitCylinderGeo, hitMat);
      hitMesh.userData.cellKey = key;
      socketGroup.add(hitMesh);
      this.cellHitMeshes.push(hitMesh);

      this.boardGroup.add(socketGroup);

      const cv: CellVisual = {
        data: cellData,
        socketGroup,
        socketMat,
        highlightMesh,
        highlightGlowMesh,
        hitMesh,
        stackShadowMesh,
        iceGroup,
        obstacles,
        tileMeshes: [],
        bounceVel: 0,
        bounceOffset: 0,
        squashScale: 1,
        squashVel: 0,
        worldX: x,
        worldZ: z,
      };
      this.rebuildCellTileMeshes(cv);
      this.cells.set(key, cv);
    }

    // Populate Candy Crush–style 3D World obstacles (only on fresh classic runs)
    if (!canRestore && this.mode === 'classic') {
      this.levelConfig.frostingCells?.forEach((fc) => {
        const cv = this.cells.get(hexKey(fc.q, fc.r));
        if (cv) cv.data.frostingHp = fc.hp;
      });
      this.levelConfig.tarCells?.forEach((tc) => {
        const cv = this.cells.get(hexKey(tc.q, tc.r));
        if (cv && cv.data.iceHp === 0) cv.data.tarHp = tc.hp;
      });
      this.levelConfig.crateCells?.forEach((cc) => {
        const cv = this.cells.get(hexKey(cc.q, cc.r));
        if (cv && cv.data.iceHp === 0 && !cv.data.tarHp) cv.data.crateHp = cc.hp;
      });
      this.levelConfig.ribbonCells?.forEach((rc) => {
        const cv = this.cells.get(hexKey(rc.q, rc.r));
        if (cv && cv.data.stack.length > 0) cv.data.ribbonHp = rc.hp;
      });
      this.levelConfig.mysteryCells?.forEach((mc) => {
        const cv = this.cells.get(hexKey(mc.q, mc.r));
        if (cv && cv.data.stack.length > 0 && !cv.data.ribbonHp) cv.data.mysteryHidden = true;
      });
      this.levelConfig.countdownCells?.forEach((cc) => {
        const cv = this.cells.get(hexKey(cc.q, cc.r));
        if (cv && cv.data.stack.length > 0) cv.data.countdownMoves = cc.moves;
      });
      this.levelConfig.portalCells?.forEach((pc) => {
        const cv = this.cells.get(hexKey(pc.q, pc.r));
        if (cv) cv.data.isPortal = true;
      });
      this.levelConfig.lavaCells?.forEach((lc) => {
        const cv = this.cells.get(hexKey(lc.q, lc.r));
        if (cv && cv.data.iceHp === 0 && cv.data.stack.length === 0) {
          cv.data.lavaActive = true;
          cv.data.lavaCooldown = 3;
        }
      });
      this.cells.forEach((cv) => this.syncCellObstacles(cv));
    }

    this.buildPedestal(maxX, maxZ);

    // Balanced floating gap between board island bottom tip and conveyor belt
    this.conveyorZ = maxZ + 2.35;
    this.buildConveyor();

    if (canRestore && restored) {
      this.clearedTiles = restored.clearedTiles;
      this.colorCleared = restored.colorCleared ? { ...restored.colorCleared } : {};
      this.score = restored.score;
      this.levelBestCombo = restored.levelBestCombo || 1;
      this.moves = restored.moves || 0;
      this.pauseUsedThisTurn = Boolean(restored.pauseUsedThisTurn);
      this.conveyorTimerMs = (restored.conveyorProgress || 0) * this.levelConfig.conveyorIntervalMs;
      this.nextSpawnSerial = restored.nextSpawnSerial || 0;
      for (let i = 0; i < 3; i++) {
        const s = restored.bays[i];
        this.setBayStack(i, Array.isArray(s) && s.length > 0 ? [...s] : this.spawnNextStack(), false);
      }
    } else {
      this.clearedTiles = 0;
      this.colorCleared = {};
      this.score = 0;
      this.levelBestCombo = 1;
      this.moves = 0;
      this.pauseUsedThisTurn = false;
      this.conveyorTimerMs = 0;
      this.nextSpawnSerial = 0;
      this.levelStartedAtMs = Date.now();
      this.lastSpeedBonusCoins = 0;
      this.lastLuckyBonusCoins = 0;
      for (let i = 0; i < 3; i++) {
        this.setBayStack(i, this.spawnNextStack(), true, i * 0.65);
      }
      if (this.mode === 'classic' && this.level >= 50 && this.level % 50 === 0) {
        const isWorldBoss = this.level % 100 === 0;
        this.schedule(() => {
          this.emitWorldPopup(
            0,
            BASE_SURFACE_Y + 1.55,
            0.4,
            isWorldBoss ? 'WORLD BOSS!' : 'MINI BOSS!',
            isWorldBoss ? '#ffd021' : '#ff6b4a',
            true
          );
          this.audio.playClearChord(isWorldBoss ? 4 : 3);
        }, 420);
      }
    }

    this.updateCameraFraming(maxX, maxZ);
    this.saveProgress();
    this.emitHud(true);
  }

  private spawnNextStack(highMatch = false): number[] {
    const logicMap = this.buildLogicCellMap();
    const serial = this.nextSpawnSerial++;
    const neededColors = this.levelConfig.colorTargets
      .filter((ct) => (this.colorCleared[ct.color] ?? 0) < ct.target)
      .map((ct) => ct.color);
    const stack = generateConveyorStack(this.levelConfig, logicMap, serial, {
      highMatch,
      level1Intro: this.mode === 'classic' && this.level === 1 && serial < 3 && !highMatch,
      neededColors,
    });
    return stack;
  }

  private syncCellObstacles(cv: CellVisual): void {
    if (!this.obstacleLib || !cv.obstacles) return;
    this.obstacleLib.sync(cv.obstacles, {
      frostingHp: cv.data.frostingHp ?? 0,
      tarHp: cv.data.tarHp ?? 0,
      crateHp: cv.data.crateHp ?? 0,
      ribbonHp: cv.data.ribbonHp ?? 0,
      mysteryHidden: Boolean(cv.data.mysteryHidden),
      countdownMoves: cv.data.countdownMoves ?? 0,
      isPortal: Boolean(cv.data.isPortal),
      lavaActive: Boolean(cv.data.lavaActive),
      lavaCooldown: cv.data.lavaCooldown ?? 0,
      stackHeight: cv.data.stack.length,
    });
  }

  private isCellBlocked(cv: CellVisual): boolean {
    return (
      cv.data.iceHp > 0 ||
      (cv.data.tarHp ?? 0) > 0 ||
      (cv.data.crateHp ?? 0) > 0 ||
      Boolean(cv.data.lavaActive)
    );
  }

  private hasActiveObstacle(cv: CellVisual): boolean {
    return (
      cv.data.iceHp > 0 ||
      (cv.data.frostingHp ?? 0) > 0 ||
      (cv.data.tarHp ?? 0) > 0 ||
      (cv.data.crateHp ?? 0) > 0 ||
      (cv.data.ribbonHp ?? 0) > 0 ||
      Boolean(cv.data.mysteryHidden) ||
      (cv.data.countdownMoves ?? 0) > 0 ||
      Boolean(cv.data.lavaActive)
    );
  }

  private buildLogicCellMap(): Map<string, HexCellData> {
    const m = new Map<string, HexCellData>();
    this.cells.forEach((cv, key) => {
      const effectivelyLocked =
        cv.data.iceHp > 0 ||
        (cv.data.tarHp ?? 0) > 0 ||
        (cv.data.crateHp ?? 0) > 0 ||
        (cv.data.ribbonHp ?? 0) > 0 ||
        Boolean(cv.data.mysteryHidden) ||
        Boolean(cv.data.lavaActive);
      m.set(key, {
        key: cv.data.key,
        q: cv.data.q,
        r: cv.data.r,
        stack: [...cv.data.stack],
        iceHp: effectivelyLocked ? Math.max(1, cv.data.iceHp) : 0,
      });
    });
    return m;
  }

  private rebuildCellTileMeshes(cv: CellVisual): void {
    cv.tileMeshes.forEach((tm) => cv.socketGroup.remove(tm));
    cv.tileMeshes = [];
    for (let i = 0; i < cv.data.stack.length; i++) {
      const tm = this.createTileMesh(cv.data.stack[i]);
      tm.position.y = 0.06 + i * TILE_STEP;
      cv.socketGroup.add(tm);
      cv.tileMeshes.push(tm);
    }
    const len = cv.data.stack.length;
    cv.stackShadowMesh.visible = len > 0;
    if (len > 0) {
      const shScale = Math.min(1.42, 0.86 + len * 0.06);
      cv.stackShadowMesh.scale.set(shScale, 1, shScale);
      cv.stackShadowMesh.position.set(-0.08 - len * 0.032, 0.095, 0.1 + len * 0.038);
    }
    this.syncCellObstacles(cv);
  }

  private setBayStack(index: number, stack: number[] | null, slideIn = false, delayOffset = 0): void {
    const bay = this.bays[index];
    if (!bay) return;
    bay.tileMeshes.forEach((tm) => bay.group.remove(tm));
    bay.tileMeshes = [];
    bay.stack = stack ? [...stack] : null;
    bay.targetX = (index - 1) * BAY_SPACING;

    if (slideIn) {
      bay.currentX = bay.targetX + 3.4 + delayOffset;
      bay.velX = 0;
    } else {
      bay.currentX = bay.targetX;
    }
    bay.group.position.set(bay.currentX, CONVEYOR_SURFACE_Y + 0.04, this.conveyorZ);
    bay.group.rotation.set(0, 0, 0);
    bay.group.scale.set(1, 1, 1);

    bay.shadowMesh.visible = Boolean(bay.stack && bay.stack.length > 0);
    if (bay.stack) {
      const shScale = Math.min(1.36, 0.86 + bay.stack.length * 0.065);
      bay.shadowMesh.scale.set(shScale, 1, shScale);
      for (let i = 0; i < bay.stack.length; i++) {
        const tm = this.createTileMesh(bay.stack[i]);
        tm.position.y = i * TILE_STEP;
        bay.group.add(tm);
        bay.tileMeshes.push(tm);
      }
    }
  }

  private updateCameraFraming(boardHalfX?: number, boardHalfZ?: number): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    let maxX = boardHalfX ?? 4.2;
    let maxZ = boardHalfZ ?? 4.2;
    if (boardHalfX === undefined || boardHalfZ === undefined) {
      maxX = 0;
      maxZ = 0;
      this.cells.forEach((cv) => {
        maxX = Math.max(maxX, Math.abs(cv.worldX) + HEX_RADIUS);
        maxZ = Math.max(maxZ, Math.abs(cv.worldZ) + HEX_RADIUS);
      });
    }
    if (
      Math.abs(maxX - this.lastBoardHalfX) > 0.2 ||
      Math.abs(maxZ - this.lastBoardHalfZ) > 0.2
    ) {
      this.lastBoardHalfX = maxX;
      this.lastBoardHalfZ = maxZ;
      this.buildThemeDioramaProps(this.themeId);
    }

    const totalWidth = Math.max(maxX * 2 + 1.0, BAY_SPACING * 3 + 1.15);
    const totalDepth = maxZ * 2 + 4.45; // tight bold framing so board + conveyor fill the screen like reference!
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(fovRad / 2) * aspect);

    const distH = (totalWidth * 0.49) / Math.tan(hFov / 2);
    const distV = (totalDepth * 0.5) / Math.tan(fovRad / 2);
    const dist = Math.max(distH, distV, 10.6);

    const centerZ = this.conveyorZ * 0.28;
    // Crisp high 3/4 isometric view showing bright pillowed tops AND sculpted side walls!
    const pitch = aspect < 0.78 ? 0.88 : 0.82;
    const camY = Math.sin(pitch) * dist;
    const camZ = centerZ + Math.cos(pitch) * dist;

    this.cameraBaseTarget.set(0, 0.25, centerZ);
    this.cameraBasePos.set(0, camY, camZ);
    this.camera.position.copy(this.cameraBasePos);
    this.camera.lookAt(this.cameraBaseTarget);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestored, false);

    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.handleResize());
      this.ro.observe(this.container);
    }
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'playing' || this.disposed) return;
    if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowLeft') {
      this.rotateBoard(-Math.PI / 3);
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowRight') {
      this.rotateBoard(Math.PI / 3);
    } else if (e.key === 'r' || e.key === 'R') {
      this.resetBoardRotation();
    }
  };

  /** Converts local board-pivot coordinates to world XZ/Y position. */
  private boardLocalToWorld(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    out.set(lx, ly, lz);
    this.boardPivot.updateMatrixWorld();
    return this.boardPivot.localToWorld(out);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.applyTheme(this.themeId, true);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.updateCameraFraming();
  };

  private updateRayFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _v2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _v2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_v2, this.camera);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.screen !== 'playing') return;
    if (this.phase !== 'playing' || this.isResolving || this.contextLost) return;
    if (this.activePointerId !== null) return;

    this.updateRayFromEvent(e);

    // Hammer Mode: tap any occupied non-ice cell to shatter & clear it
    if (this.hammerMode) {
      const hits = this.raycaster.intersectObjects(this.cellHitMeshes, false);
      if (hits.length > 0) {
        const key = hits[0].object.userData.cellKey as string;
        const cv = this.cells.get(key);
        if (cv && (cv.data.stack.length > 0 || this.hasActiveObstacle(cv))) {
          this.executeHammerOnCell(cv);
        } else {
          this.audio.playInvalidDrop();
        }
      }
      return;
    }

    // Grab from conveyor pickup bay
    if (this.mpActive && !this.mpInteractive) return;
    const bayHits = this.raycaster.intersectObjects(this.bayHitMeshes, false);
    if (bayHits.length > 0) {
      const bayIdx = bayHits[0].object.userData.bayIndex as number;
      const bay = this.bays[bayIdx];
      if (!bay || !bay.stack || bay.stack.length === 0) return;

      this.activePointerId = e.pointerId;
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }

      this.draggingBayIndex = bayIdx;
      this.draggingGroup = bay.group;
      this.dragCurrentPos.copy(bay.group.position);
      this.dragVel.set(0, 0, 0);

      if (this.raycaster.ray.intersectPlane(_dragPlane, _v3a)) {
        // Lift slightly above pointer so finger never obscures stack on mobile
        this.dragTargetPos.set(_v3a.x, 1.38, _v3a.z - 0.55);
      }
      this.dragShadowMesh.visible = true;
      this.audio.playPickup();
      this.updateHoverHighlight();
      this.emitHud(true);
      return;
    }

    // Otherwise, horizontal drag rotates the hex board smoothly around its center!
    if (this.rotatePointerId === null) {
      this.isRotatingBoard = true;
      this.rotatePointerId = e.pointerId;
      this.lastRotateClientX = e.clientX;
      this.lastRotateMoveTime = performance.now();
      this.boardYawVel = 0;
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.isRotatingBoard && e.pointerId === this.rotatePointerId) {
      const now = performance.now();
      const dx = e.clientX - this.lastRotateClientX;
      const dtSec = Math.max(0.008, (now - this.lastRotateMoveTime) / 1000);
      const deltaYaw = dx * 0.0078;
      this.boardTargetYaw += deltaYaw;
      this.boardYawVel = THREE.MathUtils.clamp(deltaYaw / dtSec, -4.5, 4.5);
      this.lastRotateClientX = e.clientX;
      this.lastRotateMoveTime = now;
      return;
    }

    if (this.draggingBayIndex === null || e.pointerId !== this.activePointerId) {
      if (this.hammerMode && !this.isResolving && this.phase === 'playing') {
        this.updateRayFromEvent(e);
        const hits = this.raycaster.intersectObjects(this.cellHitMeshes, false);
        const nextKey = hits.length > 0 ? (hits[0].object.userData.cellKey as string) : null;
        this.setHoveredCell(nextKey, true);
      }
      return;
    }

    this.updateRayFromEvent(e);
    if (this.raycaster.ray.intersectPlane(_dragPlane, _v3a)) {
      this.dragTargetPos.set(_v3a.x, 1.38, _v3a.z - 0.55);
    }
    this.updateHoverHighlight();
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.isRotatingBoard && e.pointerId === this.rotatePointerId) {
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.isRotatingBoard = false;
      this.rotatePointerId = null;
      // Add subtle coasting momentum from flick gesture
      this.boardTargetYaw += this.boardYawVel * 0.14;
      this.boardYawVel = 0;
      return;
    }

    if (this.draggingBayIndex === null || e.pointerId !== this.activePointerId) return;
    const bayIdx = this.draggingBayIndex;
    const bay = this.bays[bayIdx];
    const targetKey = this.hoveredCellKey;

    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    this.activePointerId = null;
    this.draggingBayIndex = null;
    this.draggingGroup = null;
    this.dragShadowMesh.visible = false;
    this.dragGlowMesh.visible = false;
    this.dragArrowGroup.visible = false;
    this.setHoveredCell(null, false);

    if (bay && bay.stack && targetKey) {
      const cv = this.cells.get(targetKey);
      if (cv && cv.data.iceHp === 0 && cv.data.stack.length === 0) {
        if (this.mpActive) {
          if (this.mpInteractive && this.mpOnPlace) {
            const topColorHex = this.tileColorHex(bay.stack[bay.stack.length - 1]);
            cv.bounceOffset = -0.14;
            cv.bounceVel = 2.8;
            cv.squashScale = 0.82;
            cv.squashVel = 4.2;
            this.audio.playPlace();
            this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.14, cv.worldZ, _v3c);
            this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, topColorHex, 10, 2.5);
            this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.12, _v3c.z, topColorHex, 2.3);
            this.mpOnPlace(bayIdx, cv.data.key);
            bay.group.rotation.set(0, 0, 0);
          }
          return;
        }
        this.placeBayOnCell(bay, cv);
        return;
      }
    }

    // Spring back to conveyor bay
    if (bay) {
      this.audio.playInvalidDrop();
      bay.group.rotation.set(0, 0, 0);
      this.emitHud(true);
    }
  };

  private setHoveredCell(key: string | null, hammerPreview: boolean): void {
    if (this.hoveredCellKey === key) return;
    if (this.hoveredCellKey) {
      const prev = this.cells.get(this.hoveredCellKey);
      if (prev) {
        prev.highlightMesh.visible = false;
        prev.highlightGlowMesh.visible = false;
      }
    }
    this.hoveredCellKey = key;
    if (key) {
      const cv = this.cells.get(key);
      if (cv) {
        const valid = hammerPreview
          ? cv.data.iceHp === 0 && cv.data.stack.length > 0
          : cv.data.iceHp === 0 && cv.data.stack.length === 0;
        cv.highlightMesh.visible = valid;
        cv.highlightGlowMesh.visible = valid;
        if (valid && !hammerPreview) {
          this.audio.playHoverSlot();
        }
      }
    }
  }

  private updateHoverHighlight(): void {
    let bestKey: string | null = null;
    let bestDist = 1.28; // forgiving magnetic snap radius
    this.boardPivot.updateMatrixWorld();
    this.cells.forEach((cv, key) => {
      if (this.isCellBlocked(cv) || cv.data.stack.length > 0) return;
      _v3c.set(cv.worldX, BASE_SURFACE_Y, cv.worldZ);
      this.boardPivot.localToWorld(_v3c);
      const dx = this.dragTargetPos.x - _v3c.x;
      const dz = this.dragTargetPos.z - _v3c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist) {
        bestDist = dist;
        bestKey = key;
      }
    });
    this.setHoveredCell(bestKey, false);
  }

  private pushUndoSnapshot(): void {
    const snap: TurnSnapshot = {
      cells: Array.from(this.cells.values()).map((cv) => ({
        key: cv.data.key,
        stack: [...cv.data.stack],
        iceHp: cv.data.iceHp,
      })),
      bays: this.bays.map((b) => (b.stack ? [...b.stack] : null)),
      clearedTiles: this.clearedTiles,
      colorCleared: { ...this.colorCleared },
      score: this.score,
      bestCombo: this.levelBestCombo,
      moves: this.moves,
      pauseUsedThisTurn: this.pauseUsedThisTurn,
    };
    this.undoStack.push(snap);
    if (this.undoStack.length > 10) this.undoStack.shift();
  }

  private placeBayOnCell(bay: BayEntry, cv: CellVisual): void {
    if (!bay.stack) return;
    this.pushUndoSnapshot();

    const placedStack = [...bay.stack];
    cv.data.stack = placedStack;
    cv.bounceOffset = -0.18;
    cv.bounceVel = 3.2;
    cv.squashScale = 0.78;
    cv.squashVel = 4.6;
    this.rebuildCellTileMeshes(cv);

    this.moves += 1;
    this.beltPaused = false;
    this.pauseUsedThisTurn = false;
    this.conveyorTimerMs = 0;

    // Advance conveyor bay smoothly
    this.advanceBayAfterPlacement(bay.index);
    this.audio.playPlace();

    // Crisp shockwave landing ring + juicy burst puff (aligned to rotated board!)
    const topColorHex = this.tileColorHex(placedStack[placedStack.length - 1]);
    this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.14, cv.worldZ, _v3c);
    this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, topColorHex, 10, 2.5);
    this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.12, _v3c.z, topColorHex, 2.35);

    // Plan deterministic auto-merge & 10+ domino-flip cascade!
    this.runCascadeFrom(cv.data.key);

    // Real World 2+ Blocker: Periodic Frost Pulse re-freezes 1 open cell if ice remains
    const pulseEvery = this.levelConfig.frostPulseEveryMoves ?? 0;
    if (
      this.mode === 'classic' &&
      this.phase === 'playing' &&
      pulseEvery > 0 &&
      this.moves % pulseEvery === 0 &&
      countIceCells(this.buildLogicCellMap()) > 0
    ) {
      this.triggerFrostPulse(cv.data.key);
    }

    // Trigger Candy Crush–style per-move 3D obstacles
    if (this.mode === 'classic' && this.phase === 'playing') {
      this.processWorldObstaclesAfterMove(cv);
    }
  }

  private processWorldObstaclesAfterMove(placedCv: CellVisual): void {
    // 1. Reveal any adjacent Mystery `?` crystal stacks with a dramatic burst
    getNeighborKeys(placedCv.data.q, placedCv.data.r).forEach((nk) => {
      const ncv = this.cells.get(nk);
      if (ncv && ncv.data.mysteryHidden) {
        ncv.data.mysteryHidden = false;
        ncv.bounceVel = Math.max(ncv.bounceVel, 2.8);
        ncv.squashScale = 0.84;
        this.syncCellObstacles(ncv);
        this.boardLocalToWorld(ncv.worldX, BASE_SURFACE_Y + 0.65, ncv.worldZ, _v3c);
        this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#a855f7', 16, 4.0);
        this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.2, _v3c.z, '#fde047', 2.4);
        this.audio.playWildTransform();
        this.emitWorldPopup(ncv.worldX, BASE_SURFACE_Y + 1.0, ncv.worldZ, 'REVEALED!', '#c084fc', true);
      }
    });

    // 2. Tick active 3D Countdown Bomb orbs
    this.cells.forEach((cell) => {
      if ((cell.data.countdownMoves ?? 0) > 0) {
        if (cell.data.stack.length === 0) {
          cell.data.countdownMoves = 0;
          this.syncCellObstacles(cell);
          return;
        }
        cell.data.countdownMoves = (cell.data.countdownMoves ?? 1) - 1;
        if (cell.data.countdownMoves <= 0) {
          // Detonates into a scorched Chocolate Tar hazard + camera shake!
          cell.data.countdownMoves = 0;
          cell.data.stack = [];
          cell.data.tarHp = Math.min(2, (cell.data.tarHp ?? 0) + 1);
          this.shakeIntensity = 0.18;
          this.rebuildCellTileMeshes(cell);
          this.boardLocalToWorld(cell.worldX, BASE_SURFACE_Y + 0.45, cell.worldZ, _v3c);
          this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.18, _v3c.z, '#ef4444', 4.6);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#f97316', 24, 5.2);
          this.audio.playBombBlast();
          this.emitWorldPopup(cell.worldX, BASE_SURFACE_Y + 1.05, cell.worldZ, 'BOOM! TAR', '#ff5a5f', true);
        } else {
          if (cell.data.countdownMoves <= 3) {
            cell.bounceVel = Math.max(cell.bounceVel, 2.0);
          }
          this.syncCellObstacles(cell);
        }
      }
    });

    // 3. Spread Molten Chocolate Tar every N moves (never soft-locks: keeps >= 3 empty cells)
    const tarEvery = this.levelConfig.tarSpreadEveryMoves ?? 0;
    if (tarEvery > 0 && this.moves % tarEvery === 0) {
      const tarSources: CellVisual[] = [];
      const openCount: CellVisual[] = [];
      this.cells.forEach((cell) => {
        if ((cell.data.tarHp ?? 0) > 0) tarSources.push(cell);
        if (!this.isCellBlocked(cell) && cell.data.stack.length === 0) openCount.push(cell);
      });
      if (tarSources.length > 0 && openCount.length >= 4) {
        const adjTargets: CellVisual[] = [];
        for (const src of tarSources) {
          for (const nk of getNeighborKeys(src.data.q, src.data.r)) {
            const ncv = this.cells.get(nk);
            if (ncv && !this.isCellBlocked(ncv) && ncv.data.stack.length === 0 && ncv.data.key !== placedCv.data.key) {
              adjTargets.push(ncv);
            }
          }
        }
        if (adjTargets.length > 0) {
          const target = adjTargets[Math.floor(Math.random() * adjTargets.length)];
          target.data.tarHp = 1;
          target.bounceVel = Math.max(target.bounceVel, 2.4);
          this.syncCellObstacles(target);
          this.boardLocalToWorld(target.worldX, BASE_SURFACE_Y + 0.3, target.worldZ, _v3c);
          this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.16, _v3c.z, '#9a3412', 2.4);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#7c2d12', 12, 2.8);
          this.emitWorldPopup(target.worldX, BASE_SURFACE_Y + 0.9, target.worldZ, 'TAR SPREAD', '#fb923c', true);
        }
      }
    }

    // 4. Conveyor Vortex Portals warp occupied stacks every N moves
    const portalEvery = this.levelConfig.portalEveryMoves ?? 0;
    if (portalEvery > 0 && this.moves % portalEvery === 0) {
      const portals: CellVisual[] = [];
      this.cells.forEach((cell) => {
        if (cell.data.isPortal && !this.isCellBlocked(cell)) portals.push(cell);
      });
      if (portals.length >= 2 && portals[0].data.stack.length !== portals[1].data.stack.length) {
        const a = portals[0];
        const b = portals[1];
        const tmpStack = [...a.data.stack];
        a.data.stack = [...b.data.stack];
        b.data.stack = tmpStack;
        a.bounceVel = 2.6;
        b.bounceVel = 2.6;
        this.rebuildCellTileMeshes(a);
        this.rebuildCellTileMeshes(b);
        this.boardLocalToWorld(a.worldX, BASE_SURFACE_Y + 0.4, a.worldZ, _v3c);
        this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#22d3ee', 14, 3.8);
        this.boardLocalToWorld(b.worldX, BASE_SURFACE_Y + 0.4, b.worldZ, _v3c);
        this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#e879f9', 14, 3.8);
        this.emitWorldPopup(b.worldX, BASE_SURFACE_Y + 1.0, b.worldZ, 'WARP!', '#22d3ee', true);
      }
    }

    // 5. Rising Lava Floor cycles crust cooling & erupting
    const lavaEvery = this.levelConfig.lavaEveryMoves ?? 0;
    if (lavaEvery > 0 && this.moves % lavaEvery === 0) {
      this.levelConfig.lavaCells?.forEach((lc) => {
        const cell = this.cells.get(hexKey(lc.q, lc.r));
        if (!cell) return;
        if (cell.data.lavaActive) {
          cell.data.lavaActive = false;
          this.syncCellObstacles(cell);
          this.boardLocalToWorld(cell.worldX, BASE_SURFACE_Y + 0.25, cell.worldZ, _v3c);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#94a3b8', 10, 2.2);
        } else if (!this.isCellBlocked(cell) && cell.data.stack.length === 0 && cell.data.key !== placedCv.data.key) {
          cell.data.lavaActive = true;
          cell.bounceVel = 2.2;
          this.syncCellObstacles(cell);
          this.boardLocalToWorld(cell.worldX, BASE_SURFACE_Y + 0.3, cell.worldZ, _v3c);
          this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.16, _v3c.z, '#f97316', 2.6);
          this.emitWorldPopup(cell.worldX, BASE_SURFACE_Y + 0.9, cell.worldZ, 'LAVA!', '#fb923c', true);
        }
      });
    }
  }

  private damageCellObstacles(cv: CellVisual, includeUnderlayJelly: boolean): void {
    let changed = false;
    if (includeUnderlayJelly && (cv.data.frostingHp ?? 0) > 0) {
      cv.data.frostingHp = (cv.data.frostingHp ?? 1) - 1;
      changed = true;
      this.score += 35;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.25, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#f472b6', 14, 3.8);
      this.emitWorldPopup(cv.worldX, BASE_SURFACE_Y + 0.85, cv.worldZ, 'JELLY!', '#f472b6', false);
    }
    if (includeUnderlayJelly && (cv.data.countdownMoves ?? 0) > 0) {
      cv.data.countdownMoves = 0;
      changed = true;
      this.score += 60;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.55, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#fde047', 16, 4.4);
      this.emitWorldPopup(cv.worldX, BASE_SURFACE_Y + 1.1, cv.worldZ, 'DEFUSED!', '#fde047', true);
    }
    if ((cv.data.tarHp ?? 0) > 0) {
      cv.data.tarHp = (cv.data.tarHp ?? 1) - 1;
      changed = true;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.35, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#7c2d12', 14, 3.8);
    }
    if ((cv.data.crateHp ?? 0) > 0) {
      cv.data.crateHp = (cv.data.crateHp ?? 1) - 1;
      changed = true;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.45, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#fbbf24', 16, 4.2);
    }
    if ((cv.data.ribbonHp ?? 0) > 0) {
      cv.data.ribbonHp = (cv.data.ribbonHp ?? 1) - 1;
      changed = true;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.45, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#f43f5e', 14, 3.8);
    }
    if (cv.data.mysteryHidden) {
      cv.data.mysteryHidden = false;
      changed = true;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.55, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#a855f7', 16, 4.0);
    }
    if (cv.data.lavaActive) {
      cv.data.lavaActive = false;
      changed = true;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.3, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#f97316', 14, 3.4);
    }
    if (changed) {
      cv.bounceVel = Math.max(cv.bounceVel, 2.2);
      this.syncCellObstacles(cv);
    }
  }

  private damageAdjacentObstacles(centerCv: CellVisual): void {
    getNeighborKeys(centerCv.data.q, centerCv.data.r).forEach((nk) => {
      const ncv = this.cells.get(nk);
      if (ncv) this.damageCellObstacles(ncv, false);
    });
  }

  private triggerFrostPulse(excludeKey: string): void {
    const emptyCells: CellVisual[] = [];
    this.cells.forEach((cv) => {
      if (!this.isCellBlocked(cv) && cv.data.stack.length === 0 && cv.data.key !== excludeKey) {
        emptyCells.push(cv);
      }
    });
    // Never soft-lock the player: keep at least 3 open empty cells free!
    if (emptyCells.length < 4) return;
    const pick = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    pick.data.iceHp = 1;
    this.buildIceVisual(pick.iceGroup, 1);
    this.boardLocalToWorld(pick.worldX, BASE_SURFACE_Y + 0.16, pick.worldZ, _v3c);
    this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.16, _v3c.z, '#66e0ff', 2.8);
    this.spawnBurst(_v3c.x, _v3c.y + 0.1, _v3c.z, '#8ae8ff', 10, 2.4);
    this.audio.playIceBreak();
    this.emitWorldPopup(pick.worldX, BASE_SURFACE_Y + 0.9, pick.worldZ, 'FROST PULSE', '#66e0ff', true);
  }

  private advanceBayAfterPlacement(usedBayIdx: number): void {
    // Shift bays right->left into empty gap and spawn fresh stack entering from right
    const remaining: Array<number[] | null> = [];
    for (let i = 0; i < 3; i++) {
      if (i !== usedBayIdx) {
        const s = this.bays[i].stack;
        remaining.push(s ? [...s] : null);
      }
    }
    remaining.push(this.spawnNextStack());

    for (let i = 0; i < 3; i++) {
      const slideIn = i === 2;
      this.setBayStack(i, remaining[i], slideIn, 0.2);
      if (!slideIn) {
        this.bays[i].currentX = this.bays[i].targetX + BAY_SPACING * 0.55;
      }
    }
    this.conveyorTargetOffset -= 0.72;
    this.audio.playConveyorAdvance();
  }

  private cycleConveyorTick(): void {
    if (this.phase !== 'playing' || this.isResolving || this.draggingBayIndex !== null) return;
    // Shift oldest bay out (left) and bring fresh smart-weighted stack in (right)
    const nextBays: Array<number[] | null> = [
      this.bays[1].stack ? [...this.bays[1].stack] : null,
      this.bays[2].stack ? [...this.bays[2].stack] : null,
      this.spawnNextStack(),
    ];
    for (let i = 0; i < 3; i++) {
      this.setBayStack(i, nextBays[i], i === 2, 0.2);
      if (i < 2) {
        this.bays[i].currentX = this.bays[i].targetX + BAY_SPACING;
      }
    }
    this.conveyorTargetOffset -= 1.05;
    this.conveyorTimerMs = 0;
    this.audio.playConveyorAdvance();
    this.saveProgress();
  }

  private schedule(fn: () => void, delayMs: number): void {
    const id = window.setTimeout(() => {
      this.scheduledTimeouts = this.scheduledTimeouts.filter((t) => t !== id);
      if (!this.disposed) fn();
    }, delayMs);
    this.scheduledTimeouts.push(id);
  }

  private clearScheduledTimeouts(): void {
    for (const id of this.scheduledTimeouts) {
      window.clearTimeout(id);
    }
    this.scheduledTimeouts = [];
  }

  private runCascadeFrom(placedKey: string): void {
    const plan = planCascade(this.buildLogicCellMap(), placedKey);
    if (
      plan.transfers.length === 0 &&
      plan.clears.length === 0 &&
      plan.wildTransforms.length === 0 &&
      plan.bombBlasts.length === 0
    ) {
      this.finishTurnCheck();
      return;
    }

    this.isResolving = true;
    this.activeCombo = 0;
    this.emitHud(true);

    let mergeSoundStep = 0;
    const theme = THEMES[this.themeId];

    // Queue Bomb detonations
    for (const bb of plan.bombBlasts) {
      this.scheduleBombBlast(bb, theme);
    }

    // Queue Rainbow Wildcard transformations
    for (const wt of plan.wildTransforms) {
      this.scheduleWildTransform(wt, theme);
    }

    // Queue flying parabolic tile transfers
    for (const tr of plan.transfers) {
      this.scheduleTransfer(tr, () => {
        this.audio.playMergeStep(mergeSoundStep++);
      });
    }

    // Queue domino-flip clears & ice breaks
    for (const cl of plan.clears) {
      this.scheduleClear(cl, theme);
    }

    // Commit exact final logic state after cascade finishes
    this.schedule(() => {
      this.cells.forEach((cv, key) => {
        const finalData = plan.finalCells.get(key);
        if (finalData) {
          cv.data.stack = [...finalData.stack];
          cv.data.iceHp = finalData.iceHp;
          this.rebuildCellTileMeshes(cv);
          this.buildIceVisual(cv.iceGroup, cv.data.iceHp);
        }
      });
      // Reconcile per-color clears safely
      Object.entries(plan.clearedByColor).forEach(([col, amt]) => {
        const c = Number(col);
        this.colorCleared[c] = (this.colorCleared[c] ?? 0) + amt;
      });
      const alreadyAddedScore =
        plan.clears.reduce((a, b) => a + b.scoreGain, 0) +
        plan.bombBlasts.reduce((a, b) => a + b.scoreGain, 0);
      this.score += Math.max(0, plan.totalScoreGain - alreadyAddedScore);
      if (this.score > this.highScore) this.highScore = this.score;
      this.isResolving = false;
      this.activeCombo = 0;
      this.finishTurnCheck();
    }, plan.totalDurationMs + 140);
  }

  private scheduleWildTransform(wt: WildTransformEvent, theme: ThemeConfig): void {
    const cv = this.cells.get(wt.cellKey);
    if (!cv) return;
    this.schedule(() => {
      this.audio.playWildTransform();
      this.recordQuestProgress('useWildcard', 1);
      const targetHex = theme.tiles[wt.toColor % 6].color;
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.55, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#ffd166', 16, 4.2);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, targetHex, 10, 3.6);
      // Morph top wild meshes into adopted color
      const startIdx = Math.max(0, cv.tileMeshes.length - wt.count);
      for (let i = startIdx; i < cv.tileMeshes.length; i++) {
        cv.socketGroup.remove(cv.tileMeshes[i]);
        const morphed = this.createTileMesh(wt.toColor);
        morphed.position.y = 0.06 + i * TILE_STEP;
        cv.socketGroup.add(morphed);
        cv.tileMeshes[i] = morphed;
      }
      cv.bounceVel = Math.max(cv.bounceVel, 2.2);
    }, wt.delayMs);
  }

  private scheduleBombBlast(bb: BombBlastEvent, theme: ThemeConfig): void {
    this.schedule(() => {
      this.activeCombo = bb.combo;
      this.audio.playBombBlast();
      this.shakeIntensity = 0.16;
      this.feverPulse = Math.max(this.feverPulse, 0.72);
      const feverActiveNow = this.feverRemainingMs > 0;
      this.score += bb.scoreGain * (feverActiveNow ? 2 : 1);
      if (!feverActiveNow) {
        this.addFeverCharge(this.winStreak >= 5 ? 0.42 : 0.34);
      }
      if (this.score > this.highScore) this.highScore = this.score;
      if (bb.combo > this.levelBestCombo) this.levelBestCombo = bb.combo;
      if (bb.combo > this.bestCombo) this.bestCombo = bb.combo;

      let totalBlasted = 0;
      for (const b of bb.blastedKeys) {
        const cv = this.cells.get(b.key);
        if (!cv) continue;
        this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.55, cv.worldZ, _v3c);
        this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#ff6b4a', 18, 5.8);
        this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#ffd166', 10, 4.4);
        b.tiles.forEach((t) => {
          if (t >= 0) totalBlasted += 1;
        });
        cv.data.stack = [];
        cv.bounceOffset = -0.18;
        cv.bounceVel = 3.2;
        this.rebuildCellTileMeshes(cv);
      }

      const centerCv = this.cells.get(bb.centerKey);
      if (centerCv) {
        this.boardLocalToWorld(centerCv.worldX, BASE_SURFACE_Y + 0.14, centerCv.worldZ, _v3c);
        this.spawnShockwave(_v3c.x, _v3c.y, _v3c.z, '#ff6b4a', 5.2);
        this.damageCellObstacles(centerCv, true);
        this.damageAdjacentObstacles(centerCv);
      }

      this.recordQuestProgress('playBomb', 1);
      if (totalBlasted > 0) {
        this.clearedTiles += totalBlasted;
        this.recordEventTiles(totalBlasted);
        this.recordQuestProgress('clearTiles', totalBlasted);
        if (centerCv) {
          this.emitWorldPopup(centerCv.worldX, BASE_SURFACE_Y + 1.1, centerCv.worldZ, `+${totalBlasted}`, '#ff6b4a', true);
        }
      }

      if (bb.unlockedIceKeys.length > 0) {
        this.recordQuestProgress('breakIce', bb.unlockedIceKeys.length);
        this.audio.playIceBreak();
        for (const ik of bb.unlockedIceKeys) {
          const icv = this.cells.get(ik);
          if (!icv) continue;
          icv.data.iceHp = Math.max(0, icv.data.iceHp - 1);
          this.buildIceVisual(icv.iceGroup, icv.data.iceHp);
          this.boardLocalToWorld(icv.worldX, BASE_SURFACE_Y + 0.4, icv.worldZ, _v3c);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, theme.iceColor, 16, 4.4);
        }
      }
      this.emitHud(true);
    }, bb.delayMs);
  }

  private scheduleTransfer(tr: MergeTransferStep, onSound: () => void): void {
    const fromCv = this.cells.get(tr.fromKey);
    const toCv = this.cells.get(tr.toKey);
    if (!fromCv || !toCv) return;

    const startPos = new THREE.Vector3(
      fromCv.worldX,
      BASE_SURFACE_Y + 0.06 + tr.tileIndexFrom * TILE_STEP,
      fromCv.worldZ
    );
    const endPos = new THREE.Vector3(
      toCv.worldX,
      BASE_SURFACE_Y + 0.06 + tr.tileIndexTo * TILE_STEP,
      toCv.worldZ
    );
    const flyingMesh = this.createTileMesh(tr.color);
    flyingMesh.visible = false;
    this.flyingGroup.add(flyingMesh);

    const anim: FlyingTileAnim = {
      mesh: flyingMesh,
      color: tr.color,
      startPos,
      endPos,
      arcHeight: 1.55 + Math.min(0.6, Math.abs(tr.tileIndexTo - tr.tileIndexFrom) * 0.08),
      elapsed: 0,
      delay: tr.delayMs / 1000,
      duration: this.reducedMotion ? 0.14 : 0.24,
      started: false,
      onStart: () => {
        flyingMesh.visible = true;
        // Remove top visual mesh from donor immediately
        const popped = fromCv.tileMeshes.pop();
        if (popped) fromCv.socketGroup.remove(popped);
        onSound();
      },
      onLand: () => {
        this.flyingGroup.remove(flyingMesh);
        const landed = this.createTileMesh(tr.color);
        landed.position.y = 0.06 + tr.tileIndexTo * TILE_STEP;
        toCv.socketGroup.add(landed);
        toCv.tileMeshes.push(landed);
        // Elastic squash-and-stretch + micro sparkle puff on every landing tile
        toCv.bounceVel = Math.max(toCv.bounceVel, 1.85);
        toCv.squashScale = Math.min(toCv.squashScale, 0.9);
        toCv.squashVel = Math.max(toCv.squashVel, 2.8);
        const len = toCv.tileMeshes.length;
        toCv.stackShadowMesh.visible = true;
        const shScale = Math.min(1.42, 0.86 + len * 0.06);
        toCv.stackShadowMesh.scale.set(shScale, 1, shScale);
        toCv.stackShadowMesh.position.set(-0.08 - len * 0.032, 0.095, 0.1 + len * 0.038);
        this.boardLocalToWorld(toCv.worldX, BASE_SURFACE_Y + 0.18 + tr.tileIndexTo * TILE_STEP, toCv.worldZ, _v3c);
        this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, this.tileColorHex(tr.color), 3, 1.6);
      },
    };
    this.flyingAnims.push(anim);
  }

  private scheduleClear(cl: DominoClearEvent, theme: ThemeConfig): void {
    const cv = this.cells.get(cl.cellKey);
    if (!cv) return;

    this.schedule(() => {
      this.activeCombo = cl.combo;
      this.clearedTiles += cl.count;
      this.totalClears += 1;
      this.recordEventTiles(cl.count);
      this.recordQuestProgress('clearTiles', cl.count);
      this.recordQuestProgress('dominoClears', 1);
      this.recordQuestMax('comboHits', cl.combo);
      const feverActiveNow = this.feverRemainingMs > 0;
      this.score += cl.scoreGain * (feverActiveNow ? 2 : 1);
      if (this.score > this.highScore) this.highScore = this.score;
      if (cl.combo > this.levelBestCombo) this.levelBestCombo = cl.combo;
      if (cl.combo > this.bestCombo) this.bestCombo = cl.combo;

      const swatch = theme.tiles[cl.color % 6];
      this.audio.playClearChord(cl.combo);
      this.shakeIntensity = Math.min(0.14, 0.06 + cl.combo * 0.025);
      if (!feverActiveNow) {
        const superBoost = this.winStreak >= 5 ? 1.25 : 1;
        this.addFeverCharge((0.26 + Math.min(0.24, (cl.combo - 1) * 0.12)) * superBoost);
      }
      if (cl.combo >= 3) {
        this.feverPulse = 1.0;
        this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.14, cv.worldZ, _v3c);
        this.spawnShockwave(_v3c.x, _v3c.y, _v3c.z, '#ffd166', 4.6);
      } else if (cl.combo === 2) {
        this.feverPulse = Math.max(this.feverPulse, 0.45);
      }

      // Emit floating score + combo popup projected from 3D stack top
      const topY = BASE_SURFACE_Y + 0.06 + (cl.remainingCount + cl.count * 0.5) * TILE_STEP;
      this.emitWorldPopup(cv.worldX, topY, cv.worldZ, `+${cl.count}`, swatch.color, false);
      if (cl.combo >= 2) {
        this.emitWorldPopup(
          cv.worldX,
          topY + 0.85,
          cv.worldZ,
          `×${cl.combo}`,
          theme.hudAccent,
          cl.combo >= 3
        );
      }

      // Domino-flip upward cascade on each cleared tile
      const popCount = Math.min(cl.count, cv.tileMeshes.length);
      for (let i = 0; i < popCount; i++) {
        const mesh = cv.tileMeshes.pop();
        if (!mesh) break;
        cv.socketGroup.remove(mesh);
        const startPos = new THREE.Vector3(
          cv.worldX,
          BASE_SURFACE_Y + 0.06 + (cl.remainingCount + popCount - 1 - i) * TILE_STEP,
          cv.worldZ
        );
        mesh.position.copy(startPos);
        this.flyingGroup.add(mesh);

        const ang = (i / Math.max(1, popCount)) * Math.PI * 2;
        this.dominoAnims.push({
          mesh,
          color: cl.color,
          startPos,
          elapsed: 0,
          delay: i * 0.04,
          duration: this.reducedMotion ? 0.16 : 0.36,
          started: false,
          spinAxis: i % 2 === 0 ? 1 : -1,
          driftX: Math.cos(ang) * 0.55,
          driftZ: Math.sin(ang) * 0.55,
          onPop: () => {
            this.audio.playDominoFlipTile(i);
            this.boardLocalToWorld(startPos.x, startPos.y + 0.25, startPos.z, _v3c);
            this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, swatch.color, 5, 3.6);
          },
        });
      }

      // Crack Jelly/Defuse Bomb under cleared stack + hit adjacent Candy Crush obstacles!
      this.damageCellObstacles(cv, true);
      this.damageAdjacentObstacles(cv);

      // Unlock adjacent ice cells!
      if (cl.unlockedIceKeys.length > 0) {
        this.recordQuestProgress('breakIce', cl.unlockedIceKeys.length);
        this.audio.playIceBreak();
        for (const ik of cl.unlockedIceKeys) {
          const icv = this.cells.get(ik);
          if (!icv) continue;
          icv.data.iceHp = Math.max(0, icv.data.iceHp - 1);
          this.buildIceVisual(icv.iceGroup, icv.data.iceHp);
          this.boardLocalToWorld(icv.worldX, BASE_SURFACE_Y + 0.4, icv.worldZ, _v3c);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, theme.iceColor, 16, 4.4);
        }
      }

      this.emitHud(true);
    }, cl.delayMs);
  }

  private emitWorldPopup(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    accent: string,
    isComboBanner: boolean
  ): void {
    const rect = this.container.getBoundingClientRect();
    this.boardLocalToWorld(wx, wy, wz, _v3b);
    _v3b.project(this.camera);
    const sx = ((_v3b.x + 1) * 0.5) * rect.width;
    const sy = ((-_v3b.y + 1) * 0.5) * rect.height;
    this.callbacks.onPopup({
      id: this.popupIdCounter++,
      x: Math.max(48, Math.min(rect.width - 48, sx)),
      y: Math.max(88, Math.min(rect.height - 120, sy)),
      text,
      accent,
      isComboBanner,
    });
  }

  private allObjectivesMet(): boolean {
    if (this.levelConfig.colorTargets.length > 0) {
      return this.levelConfig.colorTargets.every(
        (ct) => (this.colorCleared[ct.color] ?? 0) >= ct.target
      );
    }
    return this.clearedTiles >= this.levelConfig.targetQuota;
  }

  private finishTurnCheck(): void {
    // Win condition (either all color targets cleared or total quota met)
    if (this.allObjectivesMet()) {
      this.phase = 'won';
      const elapsedSec = Math.max(
        5,
        Math.round((Date.now() - this.levelStartedAtMs) / 1000)
      );
      this.lastClearDurationSec = elapsedSec;
      const speedBonus = elapsedSec <= 65 ? 20 : elapsedSec <= 90 ? 10 : 0;
      // Variable ratio "Lucky Bonus" reward (classic Skinner-box delight: 0, +10, +15, +25, or +35!)
      const luckyRoll = Math.random();
      const luckyBonus =
        luckyRoll > 0.92 ? 35 : luckyRoll > 0.72 ? 25 : luckyRoll > 0.42 ? 15 : 10;
      this.lastSpeedBonusCoins = speedBonus;
      this.lastLuckyBonusCoins = luckyBonus;

      const comboBonus = Math.max(0, this.levelBestCombo - 1) * 12;
      if (this.mode === 'daily') {
        const effectiveStreak = this.getActiveStreak();
        this.lastRewardCoins =
          60 + Math.min(6, effectiveStreak) * 15 + comboBonus + speedBonus + luckyBonus;
        this.coins += this.lastRewardCoins;
        if (!this.dailyCompletedDates.includes(this.dailyDateKey)) {
          this.dailyCompletedDates = [...this.dailyCompletedDates, this.dailyDateKey].slice(-60);
        }
      } else if (this.mode === 'challenge') {
        this.lastRewardCoins = 50 + comboBonus + speedBonus + luckyBonus;
        this.coins += this.lastRewardCoins;
      } else {
        const ascensionTier =
          this.level >= 1001 ? Math.floor((this.level - 1001) / 100) + 1 : 0;
        const bossBonus =
          this.level >= 100 && this.level % 100 === 0
            ? 250
            : this.level >= 50 && this.level % 50 === 0
              ? 100
              : 0;
        const baseCoins = Math.min(260, 30 + this.level * 4) + ascensionTier * 15 + bossBonus;
        this.lastRewardCoins = baseCoins + comboBonus + speedBonus + luckyBonus;
        this.coins += this.lastRewardCoins;
        this.winStreak += 1;
        this.unlockedThemes = computeMilestoneUnlocks(this.level + 1, this.unlockedThemes);
        this.unlockedSkins = computeSkinMilestoneUnlocks(this.level + 1, this.unlockedSkins);
        this.unlockedBeltFinishes = computeBeltFinishUnlocks(
          this.level + 1,
          this.unlockedBeltFinishes
        );
      }

      // Record real completed run in personal Hall of Fame & notify optional native bridge
      if (this.mode === 'classic' || this.mode === 'daily') {
        this.leaderboard = recordRun(this.leaderboard, {
          mode: this.mode,
          score: this.score,
          level: this.level,
          bestCombo: this.levelBestCombo,
          dateKey: this.mode === 'daily' ? this.dailyDateKey : undefined,
        });
        const latestRun = this.leaderboard.find(
          (e) => e.mode === this.mode && e.score === this.score
        );
        if (latestRun) {
          void getPlatformBridge().submitScore(latestRun).catch(() => {});
        }
      }
      this.audio.playWin();

      // Celebratory confetti burst around board
      const theme = THEMES[this.themeId];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        this.spawnBurst(
          Math.cos(ang) * 2.2,
          1.4,
          Math.sin(ang) * 2.2,
          theme.tiles[i].color,
          14,
          5.6
        );
      }
      this.saveProgress(this.mode === 'classic');
      this.emitHud(true);
      return;
    }

    // Fail condition: board completely full
    if (!hasEmptyCell(this.buildLogicCellMap())) {
      this.phase = 'lost';
      if (this.mode === 'classic') {
        this.winStreakBackup = this.winStreak;
        this.winStreak = 0;
      }
      this.audio.playFail();
      this.saveProgress();
      this.emitHud(true);
      return;
    }

    this.saveProgress();
    this.emitHud(true);
  }

  // ---- Boosters & Controls (Public API) ----

  public toggleHammerMode(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.isResolving) return;
    if (
      !this.hammerMode &&
      this.boosterInventory.hammer <= 0 &&
      this.coins < BOOSTER_COSTS.hammer
    ) {
      this.audio.playInvalidDrop();
      return;
    }
    this.hammerMode = !this.hammerMode;
    this.setHoveredCell(null, false);
    this.audio.playPickup();
    this.emitHud(true);
  }

  private executeHammerOnCell(cv: CellVisual): void {
    if (this.boosterInventory.hammer > 0) {
      this.pushUndoSnapshot();
      this.boosterInventory = {
        ...this.boosterInventory,
        hammer: this.boosterInventory.hammer - 1,
      };
    } else if (this.coins >= BOOSTER_COSTS.hammer) {
      this.pushUndoSnapshot();
      this.coins -= BOOSTER_COSTS.hammer;
    } else {
      this.hammerMode = false;
      this.emitHud(true);
      return;
    }
    this.hammerMode = false;
    this.setHoveredCell(null, false);

    const theme = THEMES[this.themeId];
    this.audio.playHammerSmash();
    this.shakeIntensity = 0.12;

    if (cv.data.iceHp > 0) {
      cv.data.iceHp = Math.max(0, cv.data.iceHp - 1);
      this.buildIceVisual(cv.iceGroup, cv.data.iceHp);
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.45, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, theme.iceColor, 20, 4.8);
    } else if (this.hasActiveObstacle(cv)) {
      this.damageCellObstacles(cv, true);
    } else {
      const colorIdx = cv.data.stack[cv.data.stack.length - 1] ?? 0;
      const burstHex = this.tileColorHex(colorIdx);
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.5, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, burstHex, 26, 5.2);
      cv.data.stack = [];
      this.rebuildCellTileMeshes(cv);
    }

    if (this.phase === 'lost') this.phase = 'playing';
    this.saveProgress();
    this.emitHud(true);
  }

  /** Near-miss Second Chance: clears 2 random occupied stacks to save the run. */
  public useSecondChance(): void {
    this.audio.unlock();
    if (this.phase !== 'lost' || this.secondChanceUsed) return;
    if (this.coins < BOOSTER_COSTS.secondChance) {
      this.audio.playInvalidDrop();
      return;
    }

    const candidates: CellVisual[] = [];
    this.cells.forEach((cv) => {
      if (cv.data.iceHp === 0 && cv.data.stack.length > 0) candidates.push(cv);
    });
    if (candidates.length === 0) return;

    this.coins -= BOOSTER_COSTS.secondChance;
    this.secondChanceUsed = true;
    if (this.mode === 'classic' && this.winStreakBackup > this.winStreak) {
      this.winStreak = this.winStreakBackup;
    }

    // Prefer clearing 2 tallest stacks for immediate breathing room
    candidates.sort((a, b) => b.data.stack.length - a.data.stack.length);
    const toClear = candidates.slice(0, Math.min(2, candidates.length));

    toClear.forEach((cv, idx) => {
      const colorIdx = cv.data.stack[cv.data.stack.length - 1] ?? 0;
      const burstHex = this.tileColorHex(colorIdx);
      this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.5, cv.worldZ, _v3c);
      this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, burstHex, 24, 5.4);
      cv.data.stack = [];
      cv.bounceOffset = -0.15;
      cv.bounceVel = 3.0;
      this.rebuildCellTileMeshes(cv);
      if (idx === 0) this.audio.playHammerSmash();
    });

    this.audio.playClearChord(2);
    this.shakeIntensity = 0.12;
    this.phase = 'playing';
    this.beltPaused = false;
    this.conveyorTimerMs = 0;
    this.saveProgress();
    this.emitHud(true);
  }

  public useShuffle(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.isResolving) return;
    if (this.boosterInventory.shuffle > 0) {
      this.boosterInventory = {
        ...this.boosterInventory,
        shuffle: this.boosterInventory.shuffle - 1,
      };
    } else if (this.coins >= BOOSTER_COSTS.shuffle) {
      this.coins -= BOOSTER_COSTS.shuffle;
    } else {
      this.audio.playInvalidDrop();
      return;
    }
    this.hammerMode = false;
    this.audio.playShuffle();

    for (let i = 0; i < 3; i++) {
      const smartStack = this.spawnNextStack(true);
      this.setBayStack(i, smartStack, true, i * 0.5);
    }
    this.conveyorTimerMs = 0;
    this.saveProgress();
    this.emitHud(true);
  }

  public useUndo(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.isResolving) return;
    if (
      this.undoStack.length === 0 ||
      (this.boosterInventory.undo <= 0 && this.coins < BOOSTER_COSTS.undo)
    ) {
      this.audio.playInvalidDrop();
      return;
    }
    const snap = this.undoStack.pop()!;
    if (this.boosterInventory.undo > 0) {
      this.boosterInventory = {
        ...this.boosterInventory,
        undo: this.boosterInventory.undo - 1,
      };
    } else {
      this.coins -= BOOSTER_COSTS.undo;
    }
    this.hammerMode = false;

    for (const sc of snap.cells) {
      const cv = this.cells.get(sc.key);
      if (!cv) continue;
      cv.data.stack = [...sc.stack];
      cv.data.iceHp = sc.iceHp;
      this.rebuildCellTileMeshes(cv);
      this.buildIceVisual(cv.iceGroup, cv.data.iceHp);
    }
    for (let i = 0; i < 3; i++) {
      this.setBayStack(i, snap.bays[i], false);
    }
    this.clearedTiles = snap.clearedTiles;
    this.colorCleared = { ...snap.colorCleared };
    this.score = snap.score;
    this.levelBestCombo = snap.bestCombo;
    this.moves = snap.moves;
    this.pauseUsedThisTurn = snap.pauseUsedThisTurn;
    this.beltPaused = false;
    this.conveyorTimerMs = 0;

    this.audio.playUndo();
    this.saveProgress();
    this.emitHud(true);
  }

  public toggleBeltPause(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.isResolving) return;
    if (this.beltPaused) {
      this.beltPaused = false;
      this.audio.playPauseToggle(false);
    } else if (!this.pauseUsedThisTurn) {
      this.beltPaused = true;
      this.pauseUsedThisTurn = true;
      this.audio.playPauseToggle(true);
    } else {
      this.audio.playInvalidDrop();
      return;
    }
    this.emitHud(true);
  }

  public selectOrUnlockTheme(themeId: ThemeId): boolean {
    this.audio.unlock();
    if (this.unlockedThemes.includes(themeId)) {
      this.applyTheme(themeId);
      this.audio.playPickup();
      return true;
    }
    const cfg = THEMES[themeId];
    if (this.coins >= cfg.unlockCoins || this.level >= cfg.unlockLevel) {
      if (this.level < cfg.unlockLevel) {
        this.coins -= cfg.unlockCoins;
      }
      this.unlockedThemes = [...this.unlockedThemes, themeId];
      this.applyTheme(themeId);
      this.audio.playClearChord(2);
      return true;
    }
    this.audio.playInvalidDrop();
    return false;
  }

  public toggleSound(): void {
    this.audio.soundEnabled = !this.audio.soundEnabled;
    if (this.audio.soundEnabled) {
      this.audio.unlock();
      this.audio.playPickup();
    }
    this.saveProgress();
    this.emitHud(true);
  }

  public selectOrUnlockSkin(skinId: TileSkinId): boolean {
    this.audio.unlock();
    if (this.unlockedSkins.includes(skinId)) {
      this.activeSkin = skinId;
      this.applyTheme(this.themeId);
      this.audio.playPickup();
      return true;
    }
    const cfg = TILE_SKINS[skinId];
    if (this.coins >= cfg.unlockCoins || this.level >= cfg.unlockLevel) {
      if (this.level < cfg.unlockLevel) {
        this.coins -= cfg.unlockCoins;
      }
      this.unlockedSkins = [...this.unlockedSkins, skinId];
      this.activeSkin = skinId;
      this.applyTheme(this.themeId);
      this.audio.playClearChord(2);
      return true;
    }
    this.audio.playInvalidDrop();
    return false;
  }

  public selectOrUnlockBeltFinish(finishId: BeltFinishId): boolean {
    this.audio.unlock();
    if (this.unlockedBeltFinishes.includes(finishId)) {
      this.activeBeltFinish = finishId;
      this.applyTheme(this.themeId);
      this.audio.playPickup();
      return true;
    }
    const cfg = BELT_FINISHES[finishId];
    if (this.coins >= cfg.unlockCoins || this.level >= cfg.unlockLevel) {
      if (this.level < cfg.unlockLevel) {
        this.coins -= cfg.unlockCoins;
      }
      this.unlockedBeltFinishes = [...this.unlockedBeltFinishes, finishId];
      this.activeBeltFinish = finishId;
      this.applyTheme(this.themeId);
      this.audio.playClearChord(2);
      return true;
    }
    this.audio.playInvalidDrop();
    return false;
  }

  public buyBoosterPack(kind: BoosterKind): boolean {
    this.audio.unlock();
    const pack = BOOSTER_PACKS[kind];
    if (this.coins < pack.cost) {
      this.audio.playInvalidDrop();
      return false;
    }
    this.coins -= pack.cost;
    this.boosterInventory = {
      ...this.boosterInventory,
      [kind]: Math.min(99, this.boosterInventory[kind] + pack.count),
    };
    this.audio.playClearChord(2);
    this.audio.vibrate([12, 20, 14]);
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  public spinDailyWheel(): SpinReward | null {
    this.audio.unlock();
    const today = getTodayKey();
    if (this.lastSpinDate === today) return null;
    const reward = rollSpinReward();
    this.lastSpinDate = today;
    if (reward.kind === 'coins') {
      this.coins += reward.amount;
    } else {
      this.boosterInventory = {
        ...this.boosterInventory,
        [reward.kind]: Math.min(99, this.boosterInventory[reward.kind] + reward.amount),
      };
    }
    this.audio.playShuffle();
    this.saveProgress();
    this.emitHud(true);
    return reward;
  }

  public playSpinWinChime(): void {
    this.audio.unlock();
    this.audio.playClearChord(3);
    this.audio.vibrate([14, 24, 22]);
  }

  public awardCoins(amount: number): void {
    const safe = Math.floor(amount);
    if (!Number.isFinite(safe) || safe <= 0) return;
    this.coins += safe;
    this.audio.unlock();
    this.audio.playClearChord(2);
    this.saveProgress();
    this.emitHud(true);
  }

  public spendCoins(amount: number): boolean {
    const safe = Math.floor(amount);
    if (!Number.isFinite(safe) || safe <= 0 || this.coins < safe) return false;
    this.coins -= safe;
    this.audio.unlock();
    this.audio.playPickup();
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  public getSaveSnapshot(): PersistentSave {
    return {
      version: 1,
      level: this.level,
      coins: this.coins,
      highScore: this.highScore,
      bestCombo: this.bestCombo,
      activeTheme: this.themeId,
      unlockedThemes: [...this.unlockedThemes],
      activeSkin: this.activeSkin,
      unlockedSkins: [...this.unlockedSkins],
      activeBeltFinish: this.activeBeltFinish,
      unlockedBeltFinishes: [...this.unlockedBeltFinishes],
      boosterInventory: { ...this.boosterInventory },
      lastSpinDate: this.lastSpinDate,
      soundEnabled: this.audio.soundEnabled,
      hapticsEnabled: this.audio.hapticsEnabled,
      hapticStrength: this.audio.hapticStrength,
      emblemsEnabled: this.emblemsEnabled,
      leaderboard: this.leaderboard,
      totalClears: this.totalClears,
      dailyStreak: this.dailyStreak,
      winStreak: this.winStreak,
      lastClaimDate: this.lastClaimDate,
      dailyCompletedDates: [...this.dailyCompletedDates],
      claimedAchievements: [...this.claimedAchievements],
      eventProgress: this.eventProgress,
      dailyQuests: this.dailyQuests,
    };
  }

  public applyCloudSaveMerge(merged: Partial<PersistentSave>): void {
    if (typeof merged.level === 'number' && merged.level > this.level) {
      this.level = Math.floor(merged.level);
    }
    if (typeof merged.coins === 'number' && merged.coins > this.coins) {
      this.coins = Math.floor(merged.coins);
    }
    if (typeof merged.highScore === 'number' && merged.highScore > this.highScore) {
      this.highScore = Math.floor(merged.highScore);
    }
    if (typeof merged.bestCombo === 'number' && merged.bestCombo > this.bestCombo) {
      this.bestCombo = Math.floor(merged.bestCombo);
    }
    if (typeof merged.totalClears === 'number' && merged.totalClears > this.totalClears) {
      this.totalClears = Math.floor(merged.totalClears);
    }
    if (typeof merged.dailyStreak === 'number' && merged.dailyStreak > this.dailyStreak) {
      this.dailyStreak = Math.floor(merged.dailyStreak);
    }
    if (typeof merged.winStreak === 'number' && merged.winStreak > this.winStreak) {
      this.winStreak = Math.floor(merged.winStreak);
    }
    if (typeof merged.lastClaimDate === 'string') {
      if (!this.lastClaimDate || merged.lastClaimDate > this.lastClaimDate) {
        this.lastClaimDate = merged.lastClaimDate;
      }
    }
    if (typeof merged.lastSpinDate === 'string') {
      if (!this.lastSpinDate || merged.lastSpinDate > this.lastSpinDate) {
        this.lastSpinDate = merged.lastSpinDate;
      }
    }
    if (Array.isArray(merged.unlockedThemes)) {
      this.unlockedThemes = Array.from(new Set([...this.unlockedThemes, ...merged.unlockedThemes]));
    }
    if (Array.isArray(merged.unlockedSkins)) {
      this.unlockedSkins = Array.from(new Set([...this.unlockedSkins, ...merged.unlockedSkins]));
    }
    if (Array.isArray(merged.unlockedBeltFinishes)) {
      this.unlockedBeltFinishes = Array.from(
        new Set([...this.unlockedBeltFinishes, ...merged.unlockedBeltFinishes])
      );
    }
    if (merged.boosterInventory) {
      this.boosterInventory = {
        hammer: Math.max(this.boosterInventory.hammer, merged.boosterInventory.hammer),
        shuffle: Math.max(this.boosterInventory.shuffle, merged.boosterInventory.shuffle),
        undo: Math.max(this.boosterInventory.undo, merged.boosterInventory.undo),
      };
    }
    this.unlockedThemes = computeMilestoneUnlocks(this.level, this.unlockedThemes);
    this.unlockedSkins = computeSkinMilestoneUnlocks(this.level, this.unlockedSkins);
    this.unlockedBeltFinishes = computeBeltFinishUnlocks(this.level, this.unlockedBeltFinishes);
    this.saveProgress();
    this.emitHud(true);
  }


  public setHapticStrength(strength: HapticStrength): void {
    this.audio.hapticStrength = strength;
    this.audio.hapticsEnabled = strength !== 'off';
    if (strength !== 'off') this.audio.vibrate(strength === 'light' ? 10 : 14);
    this.saveProgress();
    this.emitHud(true);
  }

  public toggleEmblems(): void {
    this.emblemsEnabled = !this.emblemsEnabled;
    this.applyTheme(this.themeId);
    this.audio.playPickup();
  }

  public toggleHaptics(): void {
    const next: HapticStrength = this.audio.hapticsEnabled ? 'off' : 'strong';
    this.setHapticStrength(next);
  }

  public enterPlay(): void {
    this.audio.unlock();
    this.screen = 'playing';
    this.resetBoardRotation();
    if (!this.reducedMotion) {
      this.playIntroT = 1.0;
      this.feverPulse = Math.max(this.feverPulse, 0.85);
      // Radiant shockwave + playful rim sparkle burst welcoming the player into the board!
      const theme = THEMES[this.themeId];
      this.spawnShockwave(0, BASE_SURFACE_Y + 0.22, 0, '#ffd021', 6.4);
      this.spawnShockwave(0, BASE_SURFACE_Y + 0.16, 0, theme.hudAccent, 5.2);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        this.spawnBurst(
          Math.cos(ang) * 2.4,
          1.15,
          Math.sin(ang) * 2.4,
          theme.tiles[i % theme.tiles.length].color,
          10,
          4.8
        );
      }
      // Subtle domino pop-in on conveyor tray stacks
      this.bays.forEach((bay, idx) => {
        if (bay.stack) {
          bay.currentX = bay.targetX + 0.75 + idx * 0.45;
        }
      });
    }
    this.audio.playClearChord(2);
    this.audio.vibrate([10, 18, 12]);
    this.emitHud(true);
  }

  public returnToHome(): void {
    this.audio.unlock();
    this.screen = 'home';
    this.hammerMode = false;
    this.playIntroT = 0;
    this.audio.playPickup();
    this.emitHud(true);
  }

  /** Switches the live 3D WebGL stage to a real multiplayer board using the player's active skin, belt finish & theme. */
  public enterMultiplayer(
    cells: MultiplayerBoardCell[],
    bays: Array<number[] | null>,
    onPlace: (bayIndex: number, cellKey: string) => void
  ): void {
    this.audio.unlock();
    if (!this.mpActive) {
      this.mpSavedScreen = this.screen;
      this.mpSavedBoard =
        this.mode === 'classic' ? this.snapshotCurrentBoard() : this.savedClassicBoard;
    }
    this.mpActive = true;
    this.mpInteractive = true;
    this.mpOnPlace = onPlace;
    this.mpGoldenKeys.clear();
    this.screen = 'playing';
    this.phase = 'playing';
    this.hammerMode = false;
    this.beltPaused = false;
    this.isResolving = false;
    this.draggingBayIndex = null;
    this.draggingGroup = null;
    this.dragShadowMesh.visible = false;
    this.dragGlowMesh.visible = false;
    this.dragArrowGroup.visible = false;
    this.clearBoardVisuals();
    this.resetBoardRotation();

    const theme = THEMES[this.themeId];
    let maxX = 0;
    let maxZ = 0;

    for (const c of cells) {
      const { x, z } = axialToWorld(c.q, c.r);
      maxX = Math.max(maxX, Math.abs(x) + HEX_RADIUS);
      maxZ = Math.max(maxZ, Math.abs(z) + HEX_RADIUS);

      const isGolden = Boolean(c.golden);
      if (isGolden) this.mpGoldenKeys.add(c.key);
      const cellData: HexCellData = {
        key: c.key,
        q: c.q,
        r: c.r,
        stack: [...c.stack],
        iceHp: c.iceHp ?? 0,
      };

      const socketGroup = new THREE.Group();
      socketGroup.position.set(x, BASE_SURFACE_Y, z);

      const socketMat = new THREE.MeshPhysicalMaterial({
        color: isGolden ? '#ffd24a' : theme.cellEmpty,
        roughness: isGolden ? 0.16 : theme.isDark ? 0.24 : 0.2,
        metalness: isGolden ? 0.32 : 0.03,
        clearcoat: isGolden ? 0.94 : 0.78,
        clearcoatRoughness: isGolden ? 0.08 : 0.12,
        envMapIntensity: isGolden ? 0.92 : theme.isDark ? 0.5 : 0.36,
      });
      const socketMesh = new THREE.Mesh(this.socketGeo, socketMat);
      socketMesh.castShadow = true;
      socketMesh.receiveShadow = true;
      socketGroup.add(socketMesh);

      const stackShadowMesh = new THREE.Mesh(this.stackShadowGeo, this.contactShadowMat);
      stackShadowMesh.position.set(-0.16, 0.095, 0.2);
      stackShadowMesh.visible = false;
      socketGroup.add(stackShadowMesh);

      const highlightMesh = new THREE.Mesh(this.highlightGeo, this.highlightMat);
      highlightMesh.position.y = 0.096;
      highlightMesh.visible = false;
      socketGroup.add(highlightMesh);

      const highlightGlowMesh = new THREE.Mesh(this.highlightGlowGeo, this.highlightGlowMat);
      highlightGlowMesh.position.y = 0.078;
      highlightGlowMesh.visible = false;
      socketGroup.add(highlightGlowMesh);

      const iceGroup = new THREE.Group();
      iceGroup.position.y = 0.06;
      this.buildIceVisual(iceGroup, cellData.iceHp);
      socketGroup.add(iceGroup);

      const obstacles = this.obstacleLib.createHandles();
      socketGroup.add(obstacles.root);

      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(this.hitCylinderGeo, hitMat);
      hitMesh.userData.cellKey = c.key;
      socketGroup.add(hitMesh);
      this.cellHitMeshes.push(hitMesh);

      this.boardGroup.add(socketGroup);

      const cv: CellVisual = {
        data: cellData,
        socketGroup,
        socketMat,
        highlightMesh,
        highlightGlowMesh,
        hitMesh,
        stackShadowMesh,
        iceGroup,
        obstacles,
        tileMeshes: [],
        bounceVel: 0,
        bounceOffset: 0,
        squashScale: 1,
        squashVel: 0,
        worldX: x,
        worldZ: z,
      };
      this.rebuildCellTileMeshes(cv);
      this.cells.set(c.key, cv);
    }

    this.buildPedestal(maxX, maxZ);
    this.conveyorZ = maxZ + 2.35;
    this.buildConveyor();

    for (let i = 0; i < 3; i++) {
      const s = bays[i];
      this.setBayStack(i, s && s.length > 0 ? [...s] : null, true, i * 0.45);
    }

    this.updateCameraFraming(maxX, maxZ);
    this.emitHud(true);
  }

  /** Incrementally syncs server multiplayer board & conveyor bay snapshots into the live 3D WebGL scene. */
  public syncMultiplayerState(
    cells: MultiplayerBoardCell[],
    bays: Array<number[] | null>,
    opts?: { locked?: boolean }
  ): void {
    if (!this.mpActive) return;
    this.mpInteractive = !opts?.locked;
    if (opts?.locked && this.draggingBayIndex !== null) {
      this.draggingBayIndex = null;
      this.draggingGroup = null;
      this.dragShadowMesh.visible = false;
      this.dragGlowMesh.visible = false;
      this.dragArrowGroup.visible = false;
      this.setHoveredCell(null, false);
    }

    const theme = THEMES[this.themeId];
    for (const next of cells) {
      const cv = this.cells.get(next.key);
      if (!cv) continue;

      const prevStack = cv.data.stack;
      const stackChanged =
        prevStack.length !== next.stack.length ||
        prevStack.some((v, idx) => v !== next.stack[idx]);
      if (stackChanged) {
        const hadTiles = prevStack.length > 0;
        const cleared = next.stack.length < prevStack.length && prevStack.length >= 6;
        cv.data.stack = [...next.stack];
        this.rebuildCellTileMeshes(cv);
        cv.bounceOffset = -0.1;
        cv.bounceVel = cleared ? 3.8 : 2.6;
        cv.squashScale = cleared ? 1.14 : 0.88;
        cv.squashVel = 3.8;
        if (cleared) {
          const burstColor = this.tileColorHex(prevStack[prevStack.length - 1]);
          this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.5, cv.worldZ, _v3c);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, burstColor, 16, 4.4);
          this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.14, _v3c.z, burstColor, 2.8);
          this.audio.playClearChord(1);
        } else if (!hadTiles && next.stack.length > 0) {
          const placeColor = this.tileColorHex(next.stack[next.stack.length - 1]);
          this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.14, cv.worldZ, _v3c);
          this.spawnShockwave(_v3c.x, BASE_SURFACE_Y + 0.12, _v3c.z, placeColor, 2.1);
        }
      }

      const nextIce = next.iceHp ?? 0;
      if (cv.data.iceHp !== nextIce) {
        const froze = nextIce > cv.data.iceHp;
        cv.data.iceHp = nextIce;
        this.buildIceVisual(cv.iceGroup, nextIce);
        if (froze) {
          this.boardLocalToWorld(cv.worldX, BASE_SURFACE_Y + 0.35, cv.worldZ, _v3c);
          this.spawnBurst(_v3c.x, _v3c.y, _v3c.z, '#66dcff', 12, 3.2);
          this.audio.playIceBreak();
        }
      }

      const wasGolden = this.mpGoldenKeys.has(next.key);
      const isGolden = Boolean(next.golden);
      if (wasGolden !== isGolden) {
        if (isGolden) this.mpGoldenKeys.add(next.key);
        else this.mpGoldenKeys.delete(next.key);
        cv.socketMat.color.set(isGolden ? '#ffd24a' : theme.cellEmpty);
        cv.socketMat.roughness = isGolden ? 0.16 : theme.isDark ? 0.24 : 0.2;
        cv.socketMat.metalness = isGolden ? 0.32 : 0.03;
        cv.socketMat.clearcoat = isGolden ? 0.94 : 0.78;
        cv.socketMat.needsUpdate = true;
      }
    }

    for (let i = 0; i < 3; i++) {
      const bay = this.bays[i];
      if (!bay) continue;
      const nextStack = bays[i];
      const curStack = bay.stack;
      const same =
        (!curStack && (!nextStack || nextStack.length === 0)) ||
        (curStack &&
          nextStack &&
          curStack.length === nextStack.length &&
          curStack.every((v, idx) => v === nextStack[idx]));
      if (same) continue;
      if (this.draggingBayIndex === i && nextStack && nextStack.length > 0) continue;
      if (this.draggingBayIndex === i) {
        this.draggingBayIndex = null;
        this.draggingGroup = null;
        this.dragShadowMesh.visible = false;
        this.dragGlowMesh.visible = false;
        this.dragArrowGroup.visible = false;
        this.setHoveredCell(null, false);
      }
      this.setBayStack(i, nextStack && nextStack.length > 0 ? [...nextStack] : null, Boolean(nextStack && nextStack.length > 0));
    }
  }

  /** Exits multiplayer 3D board mode and cleanly restores the player's solo level & board. */
  public exitMultiplayer(): void {
    if (!this.mpActive) return;
    this.mpActive = false;
    this.mpInteractive = false;
    this.mpOnPlace = null;
    this.mpGoldenKeys.clear();
    this.activePointerId = null;
    this.draggingBayIndex = null;
    this.draggingGroup = null;
    this.dragShadowMesh.visible = false;
    this.dragGlowMesh.visible = false;
    this.dragArrowGroup.visible = false;
    this.setHoveredCell(null, false);
    this.screen = this.mpSavedScreen;
    this.loadLevel(this.level, this.mpSavedBoard);
    this.emitHud(true);
  }

  public getBoardCoords(): AxialCoord[] {
    return this.levelConfig?.cellCoords ? [...this.levelConfig.cellCoords] : [];
  }

  public startSeedChallenge(seed: number, targetScore: number | null = null): void {
    this.audio.unlock();
    if (this.mode === 'classic' && this.phase === 'playing') {
      this.savedClassicBoard = this.snapshotCurrentBoard();
    }
    this.mode = 'challenge';
    this.challengeSeed = seed;
    this.challengeTargetScore = targetScore;
    this.screen = 'playing';
    this.audio.playPickup();
    this.loadLevel(this.level, undefined, generateChallengeConfig(seed));
  }

  public nextLevel(): void {
    this.audio.unlock();
    this.audio.playPickup();
    if (this.mode !== 'classic') {
      this.returnToClassic();
      return;
    }
    this.savedClassicBoard = undefined;
    this.loadLevel(this.level + 1);
  }

  public playSpecificLevel(targetLevel: number): void {
    const safeLevel = Math.max(1, Math.floor(targetLevel));
    if (!Number.isFinite(safeLevel)) return;
    this.audio.unlock();
    this.mode = 'classic';
    this.challengeSeed = null;
    this.challengeTargetScore = null;
    this.savedClassicBoard = undefined;
    this.screen = 'playing';
    this.resetBoardRotation();
    this.loadLevel(safeLevel);
    if (!this.reducedMotion) {
      this.playIntroT = 0.85;
      this.feverPulse = Math.max(this.feverPulse, 0.7);
      const theme = THEMES[this.themeId];
      this.spawnShockwave(0, BASE_SURFACE_Y + 0.2, 0, '#ffd021', 5.8);
      this.spawnShockwave(0, BASE_SURFACE_Y + 0.14, 0, theme.hudAccent, 4.6);
    }
    this.audio.playClearChord(2);
    this.audio.vibrate([10, 14]);
    this.emitHud(true);
  }

  public unlockAllForTester(): void {
    this.unlockedThemes = [...THEME_ORDER];
    this.unlockedSkins = [...SKIN_ORDER];
    this.unlockedBeltFinishes = [...BELT_FINISH_ORDER];
    this.boosterInventory = {
      hammer: Math.max(15, this.boosterInventory.hammer),
      shuffle: Math.max(15, this.boosterInventory.shuffle),
      undo: Math.max(15, this.boosterInventory.undo),
    };
    this.coins = Math.max(5000, this.coins);
    this.saveProgress();
    this.emitHud(true);
  }

  public grantTesterBoosters(amount = 5): void {
    const safe = Math.max(1, Math.min(50, Math.floor(amount)));
    this.boosterInventory = {
      hammer: Math.min(99, this.boosterInventory.hammer + safe),
      shuffle: Math.min(99, this.boosterInventory.shuffle + safe),
      undo: Math.min(99, this.boosterInventory.undo + safe),
    };
    this.audio.unlock();
    this.audio.playClearChord(2);
    this.saveProgress();
    this.emitHud(true);
  }

  public restartLevel(): void {
    this.audio.unlock();
    this.audio.playPickup();
    if (this.mode === 'daily') {
      this.dailyDateKey = getTodayKey();
      this.loadLevel(this.level, undefined, generateDailyConfig(this.dailyDateKey));
      return;
    }
    if (this.mode === 'challenge' && this.challengeSeed !== null) {
      this.loadLevel(this.level, undefined, generateChallengeConfig(this.challengeSeed));
      return;
    }
    this.savedClassicBoard = undefined;
    this.loadLevel(this.level);
  }

  public startDailyChallenge(): void {
    this.audio.unlock();
    if (this.mode === 'classic' && this.phase === 'playing') {
      this.savedClassicBoard = this.snapshotCurrentBoard();
    }
    this.dailyDateKey = getTodayKey();
    this.challengeSeed = null;
    this.challengeTargetScore = null;
    this.mode = 'daily';
    this.screen = 'playing';
    this.audio.playPickup();
    this.loadLevel(this.level, undefined, generateDailyConfig(this.dailyDateKey));
  }

  public returnToClassic(): void {
    this.audio.unlock();
    if (this.mode === 'classic') return;
    this.mode = 'classic';
    this.challengeSeed = null;
    this.challengeTargetScore = null;
    this.audio.playPickup();
    this.loadLevel(this.level, this.savedClassicBoard);
  }

  private getActiveStreak(): number {
    if (!this.lastClaimDate) return 0;
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    if (this.lastClaimDate === today || this.lastClaimDate === yesterday) {
      return this.dailyStreak;
    }
    // Preserve active streak visually if the player holds a Streak Freeze Shield
    if (loadStreakFreezeCount() > 0 && this.dailyStreak > 0) {
      return this.dailyStreak;
    }
    return 0;
  }

  public claimDailyReward(): boolean {
    this.audio.unlock();
    const today = getTodayKey();
    if (this.lastClaimDate === today) return false;
    const yesterday = getYesterdayKey();
    if (this.lastClaimDate === yesterday) {
      this.dailyStreak = this.dailyStreak + 1;
    } else if (this.dailyStreak > 0 && loadStreakFreezeCount() > 0) {
      // Real Streak Freeze protection: consume 1 shield and keep the streak growing!
      saveStreakFreezeCount(loadStreakFreezeCount() - 1);
      this.dailyStreak = this.dailyStreak + 1;
    } else {
      this.dailyStreak = 1;
    }
    const reward = STREAK_REWARDS[Math.min(STREAK_REWARDS.length - 1, this.dailyStreak - 1)];
    this.coins += reward;
    this.lastClaimDate = today;
    this.dailyDateKey = today;
    this.audio.playClearChord(2);
    this.audio.vibrate([12, 30, 18]);
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  private syncEventRollover(): void {
    const { cycleKey } = getActiveEventWindow();
    if (this.eventProgress.cycleKey !== cycleKey) {
      this.eventProgress = { cycleKey, tilesCleared: 0, claimedTiers: [] };
    }
  }

  private syncQuestRollover(): void {
    const today = getTodayKey();
    if (this.dailyQuests.dateKey !== today) {
      this.dailyQuests = { dateKey: today, counts: {}, claimedIds: [], bonusClaimed: false };
    }
  }

  private recordEventTiles(count: number): void {
    this.syncEventRollover();
    this.eventProgress = {
      ...this.eventProgress,
      tilesCleared: this.eventProgress.tilesCleared + Math.max(0, Math.floor(count)),
    };
  }

  private recordQuestProgress(kind: string, delta: number): void {
    this.syncQuestRollover();
    const prev = this.dailyQuests.counts[kind] ?? 0;
    this.dailyQuests = {
      ...this.dailyQuests,
      counts: {
        ...this.dailyQuests.counts,
        [kind]: prev + Math.max(0, Math.floor(delta)),
      },
    };
  }

  private recordQuestMax(kind: string, value: number): void {
    this.syncQuestRollover();
    const prev = this.dailyQuests.counts[kind] ?? 0;
    if (value > prev) {
      this.dailyQuests = {
        ...this.dailyQuests,
        counts: { ...this.dailyQuests.counts, [kind]: Math.floor(value) },
      };
    }
  }

  public claimEventTier(tierIndex: number): boolean {
    this.audio.unlock();
    this.syncEventRollover();
    const activeEvent = evaluateActiveEvent(this.eventProgress, this.unlockedSkins);
    const tier = activeEvent.tiers.find((t) => t.tier === tierIndex);
    if (!tier || !tier.claimable) return false;
    this.eventProgress = {
      ...this.eventProgress,
      claimedTiers: [...this.eventProgress.claimedTiers, tierIndex],
    };
    this.coins += tier.coins;
    if (tier.unlocksSkin && !this.unlockedSkins.includes(tier.unlocksSkin)) {
      this.unlockedSkins = [...this.unlockedSkins, tier.unlocksSkin];
    }
    this.audio.playClearChord(tierIndex >= 4 ? 3 : 2);
    this.audio.vibrate([14, 26, 20]);
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  /** Grants Crown Chest variable loot directly into coins & booster inventory */
  public claimCrownChestReward(
    coins: number,
    booster: BoosterKind,
    boosterCount: number
  ): void {
    this.audio.unlock();
    const safeCoins = Math.max(0, Math.floor(coins));
    const safeCount = Math.max(0, Math.floor(boosterCount));
    this.coins += safeCoins;
    this.boosterInventory = {
      ...this.boosterInventory,
      [booster]: this.boosterInventory[booster] + safeCount,
    };
    this.audio.playWin();
    this.audio.vibrate([16, 28, 22]);
    this.saveProgress();
    this.emitHud(true);
  }

  private addFeverCharge(delta: number): void {
    if (this.mpActive || this.phase !== 'playing') return;
    this.feverCharge = Math.min(1, this.feverCharge + delta);
    if (this.feverCharge >= 1) {
      this.feverCharge = 0;
      this.feverRemainingMs = 10000;
      this.feverPulse = 1.0;
      this.lastFeverUiTickSec = 10;
      this.audio.playClearChord(3);
      this.audio.vibrate([18, 24, 18]);
      this.spawnShockwave(0, BASE_SURFACE_Y + 0.35, 0, '#ffd021', 5.8);
      this.emitWorldPopup(0, BASE_SURFACE_Y + 1.8, 0, 'FEVER ×2!', '#ffb800', true);
    }
  }

  public claimQuest(questId: string): boolean {
    this.audio.unlock();
    this.syncQuestRollover();
    const quests = evaluateDailyQuests(this.dailyQuests);
    const target = quests.items.find((q) => q.id === questId);
    if (!target || !target.unlocked || target.claimed) return false;
    this.dailyQuests = {
      ...this.dailyQuests,
      claimedIds: [...this.dailyQuests.claimedIds, questId],
    };
    this.coins += target.rewardCoins;
    this.audio.playClearChord(2);
    this.audio.vibrate([12, 22, 16]);
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  public claimQuestBonus(): boolean {
    this.audio.unlock();
    this.syncQuestRollover();
    const quests = evaluateDailyQuests(this.dailyQuests);
    if (!quests.bonusReady) return false;
    this.dailyQuests = { ...this.dailyQuests, bonusClaimed: true };
    this.coins += DAILY_QUEST_BONUS_COINS;
    this.audio.playWin();
    this.audio.vibrate([18, 30, 24, 30, 32]);
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  public claimAchievement(id: AchievementId): boolean {
    this.audio.unlock();
    const evaluated = this.computeAchievements();
    const target = evaluated.find((a) => a.id === id);
    if (!target || !target.unlocked || target.claimed) return false;
    this.claimedAchievements = [...this.claimedAchievements, id];
    this.coins += target.rewardCoins;
    this.audio.playClearChord(2);
    this.audio.vibrate([12, 24, 16]);
    this.saveProgress();
    this.emitHud(true);
    return true;
  }

  private computeAchievements() {
    return evaluateAchievements({
      totalClears: this.totalClears,
      bestCombo: this.bestCombo,
      maxLevelReached: this.level,
      dailyCompletedCount: this.dailyCompletedDates.length,
      claimedIds: this.claimedAchievements,
    });
  }

  /** Smoothly rotates the hex board by deltaRad (e.g. ±Math.PI / 3 for crisp 60° hex steps). */
  public rotateBoard(deltaRad: number): void {
    this.audio.unlock();
    this.boardTargetYaw += deltaRad;
    this.audio.playHoverSlot();
    this.audio.vibrate(6);
  }

  public resetBoardRotation(): void {
    this.audio.unlock();
    // Take shortest arc back to 0°
    const wrapped = Math.atan2(Math.sin(this.boardTargetYaw), Math.cos(this.boardTargetYaw));
    this.boardYaw = wrapped;
    this.boardTargetYaw = 0;
    this.audio.playHoverSlot();
  }

  private snapshotCurrentBoard(): NonNullable<PersistentSave['activeBoard']> {
    return {
      level: this.level,
      cells: Array.from(this.cells.values()).map((cv) => ({
        key: cv.data.key,
        stack: [...cv.data.stack],
        iceHp: cv.data.iceHp,
      })),
      bays: this.bays.map((b) => (b.stack ? [...b.stack] : null)),
      clearedTiles: this.clearedTiles,
      colorCleared: { ...this.colorCleared },
      score: this.score,
      levelBestCombo: this.levelBestCombo,
      moves: this.moves,
      pauseUsedThisTurn: this.pauseUsedThisTurn,
      conveyorProgress: Math.min(1, this.conveyorTimerMs / this.levelConfig.conveyorIntervalMs),
      nextSpawnSerial: this.nextSpawnSerial,
    };
  }

  private saveProgress(clearActiveBoard = false): void {
    if (this.mpActive) return;
    let activeBoardToSave: PersistentSave['activeBoard'] | undefined;
    if (this.mode !== 'classic') {
      // Never overwrite the saved Classic board while playing Daily or Friend Challenge
      activeBoardToSave = this.savedClassicBoard;
    } else if (clearActiveBoard) {
      this.savedClassicBoard = undefined;
      activeBoardToSave = undefined;
    } else {
      this.savedClassicBoard = this.snapshotCurrentBoard();
      activeBoardToSave = this.savedClassicBoard;
    }

    persistSave({
      version: 1,
      level: this.level,
      coins: this.coins,
      highScore: this.highScore,
      bestCombo: this.bestCombo,
      activeTheme: this.themeId,
      unlockedThemes: this.unlockedThemes,
      activeSkin: this.activeSkin,
      unlockedSkins: this.unlockedSkins,
      activeBeltFinish: this.activeBeltFinish,
      unlockedBeltFinishes: this.unlockedBeltFinishes,
      boosterInventory: this.boosterInventory,
      lastSpinDate: this.lastSpinDate,
      soundEnabled: this.audio.soundEnabled,
      hapticsEnabled: this.audio.hapticsEnabled,
      hapticStrength: this.audio.hapticStrength,
      emblemsEnabled: this.emblemsEnabled,
      leaderboard: this.leaderboard,
      totalClears: this.totalClears,
      dailyStreak: this.dailyStreak,
      winStreak: this.winStreak,
      lastClaimDate: this.lastClaimDate,
      dailyCompletedDates: this.dailyCompletedDates,
      claimedAchievements: this.claimedAchievements,
      eventProgress: this.eventProgress,
      dailyQuests: this.dailyQuests,
      activeBoard: activeBoardToSave,
    });
  }

  private computeOnboardingHint(): { fromX: number; fromY: number; toX: number; toY: number } | null {
    if (
      this.screen !== 'playing' ||
      this.mode !== 'classic' ||
      this.level !== 1 ||
      this.moves > 0 ||
      this.phase !== 'playing' ||
      this.draggingBayIndex !== null ||
      this.isResolving ||
      !this.bays[0] ||
      !this.bays[0].stack
    ) {
      return null;
    }
    const targetCv = this.cells.get(hexKey(0, 0));
    if (!targetCv || targetCv.data.stack.length > 0 || targetCv.data.iceHp > 0) return null;

    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    // Project Bay 0 top center
    _v3b.set(this.bays[0].group.position.x, CONVEYOR_SURFACE_Y + 0.85, this.conveyorZ).project(this.camera);
    const fromX = ((_v3b.x + 1) * 0.5) * rect.width;
    const fromY = ((-_v3b.y + 1) * 0.5) * rect.height;

    // Project Cell (0,0) center (tracks board rotation automatically)
    this.boardLocalToWorld(targetCv.worldX, BASE_SURFACE_Y + 0.12, targetCv.worldZ, _v3b);
    _v3b.project(this.camera);
    const toX = ((_v3b.x + 1) * 0.5) * rect.width;
    const toY = ((-_v3b.y + 1) * 0.5) * rect.height;

    return { fromX, fromY, toX, toY };
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitTime < 120) return;
    this.lastHudEmitTime = now;

    const today = getTodayKey();
    this.syncEventRollover();
    this.syncQuestRollover();
    const dailyCompletedToday = this.dailyCompletedDates.includes(today);
    const dailyClaimAvailable = this.lastClaimDate !== today;
    const achievements = this.computeAchievements();
    const activeEvent = evaluateActiveEvent(this.eventProgress, this.unlockedSkins);
    const dailyQuests = evaluateDailyQuests(this.dailyQuests, today);
    const hasPendingReward =
      dailyClaimAvailable ||
      !dailyCompletedToday ||
      achievements.some((a) => a.unlocked && !a.claimed);
    const hasEventPendingReward =
      activeEvent.tiers.some((t) => t.claimable) ||
      dailyQuests.items.some((q) => q.unlocked && !q.claimed) ||
      dailyQuests.bonusReady;
    const dailySpinAvailable = this.lastSpinDate !== today;
    const hasShopBadge = dailySpinAvailable;

    const colorTargets = this.levelConfig.colorTargets.map((ct) => ({
      color: ct.color,
      target: ct.target,
      cleared: Math.min(ct.target, this.colorCleared[ct.color] ?? 0),
    }));

    this.callbacks.onHudUpdate({
      level: this.level,
      screen: this.screen,
      mode: this.mode,
      winStreak: this.winStreak,
      challengeSeed: this.challengeSeed,
      challengeTargetScore: this.challengeTargetScore,
      dailyDateKey: today,
      dailyCompletedToday,
      dailyStreak: this.getActiveStreak(),
      dailyClaimAvailable,
      dailyCompletedCount: this.dailyCompletedDates.length,
      achievements,
      hasPendingReward,
      activeEvent,
      dailyQuests,
      hasEventPendingReward,
      boardShape: this.levelConfig.shape,
      clearedTiles: this.clearedTiles,
      targetQuota: this.levelConfig.targetQuota,
      colorTargets,
      score: this.score,
      highScore: this.highScore,
      coins: this.coins,
      bestCombo: this.bestCombo,
      levelBestCombo: this.levelBestCombo,
      lastRewardCoins: this.lastRewardCoins,
      lastClearDurationSec: this.lastClearDurationSec,
      lastSpeedBonusCoins: this.lastSpeedBonusCoins,
      lastLuckyBonusCoins: this.lastLuckyBonusCoins,
      phase: this.phase,
      activeTheme: this.themeId,
      unlockedThemes: this.unlockedThemes,
      activeSkin: this.activeSkin,
      unlockedSkins: this.unlockedSkins,
      activeBeltFinish: this.activeBeltFinish,
      unlockedBeltFinishes: this.unlockedBeltFinishes,
      boosterInventory: { ...this.boosterInventory },
      dailySpinAvailable,
      hasShopBadge,
      soundEnabled: this.audio.soundEnabled,
      hapticsEnabled: this.audio.hapticsEnabled,
      hapticStrength: this.audio.hapticStrength,
      emblemsEnabled: this.emblemsEnabled,
      leaderboard: this.leaderboard,
      hammerMode: this.hammerMode,
      canUndo:
        this.undoStack.length > 0 &&
        (this.boosterInventory.undo > 0 || this.coins >= BOOSTER_COSTS.undo),
      beltPaused: this.beltPaused,
      pauseAvailable: !this.pauseUsedThisTurn || this.beltPaused,
      conveyorProgress: Math.min(1, this.conveyorTimerMs / this.levelConfig.conveyorIntervalMs),
      isBusy: this.isResolving,
      activeCombo: this.activeCombo,
      feverActive: this.feverRemainingMs > 0 || this.feverPulse > 0.25,
      feverCharge: this.feverCharge,
      feverTimeLeftSec: Math.ceil(this.feverRemainingMs / 1000),
      superHexaActive: this.mode === 'classic' && this.winStreak >= 5,
      canSecondChance: !this.secondChanceUsed && this.coins >= BOOSTER_COSTS.secondChance,
      onboardingHint: this.computeOnboardingHint(),
      totalIceLeft: countIceCells(this.buildLogicCellMap()),
      webglError: false,
    });
  }

  // ---- Animation Loop ----

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.contextLost) {
      this.updateSimulation(dt, now);
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateSimulation(dt: number, nowMs: number): void {
    // 0. Smooth spring-damped board rotation (gently orbits on Home or MP lobby!)
    if ((this.screen === 'home' || (this.mpActive && !this.mpInteractive)) && !this.reducedMotion && !this.isRotatingBoard) {
      this.boardTargetYaw += dt * 0.18;
    }
    this.boardYaw = THREE.MathUtils.damp(this.boardYaw, this.boardTargetYaw, 10, dt);
    this.boardPivot.rotation.y = this.boardYaw;

    // 0. Live Fever Mode countdown (slows conveyor by 35% & bathes board in gold!)
    if (!this.mpActive && this.screen === 'playing' && this.phase === 'playing') {
      if (this.feverRemainingMs > 0) {
        this.feverRemainingMs = Math.max(0, this.feverRemainingMs - dt * 1000);
        this.feverPulse = Math.max(this.feverPulse, 0.58 + Math.sin(nowMs * 0.009) * 0.14);
        const secNow = Math.ceil(this.feverRemainingMs / 1000);
        if (secNow !== this.lastFeverUiTickSec) {
          this.lastFeverUiTickSec = secNow;
          this.emitHud(true);
        }
      } else if (this.feverCharge > 0 && !this.isResolving) {
        // Very gentle decay so momentum stays exciting without punishing short pauses
        this.feverCharge = Math.max(0, this.feverCharge - dt * 0.012);
      }
    }

    // 1. Conveyor pressure timer (pauses cleanly on Home, Multiplayer, dragging, resolving, or player-paused)
    const surgeThreshold = this.levelConfig.beltSurgeAtPct ?? 0;
    const progressRatio = this.clearedTiles / Math.max(1, this.levelConfig.targetQuota);
    const beltSurgeActive =
      !this.mpActive &&
      this.mode === 'classic' &&
      surgeThreshold > 0 &&
      progressRatio >= surgeThreshold;
    if (beltSurgeActive && !this.beltSurgeAnnounced && this.phase === 'playing') {
      this.beltSurgeAnnounced = true;
      this.audio.playPickup();
      this.emitWorldPopup(0, BASE_SURFACE_Y + 1.4, 0.8, 'BELT SURGE 1.45×', '#ff9f1c', true);
    }

    if (
      !this.mpActive &&
      this.screen === 'playing' &&
      this.phase === 'playing' &&
      !this.isResolving &&
      !this.beltPaused &&
      this.draggingBayIndex === null
    ) {
      const feverSlowFactor = this.feverRemainingMs > 0 ? 0.65 : 1;
      const surgeFactor = beltSurgeActive ? 1.45 : 1;
      this.conveyorTimerMs += dt * 1000 * feverSlowFactor * surgeFactor;
      if (this.conveyorTimerMs >= this.levelConfig.conveyorIntervalMs) {
        this.cycleConveyorTick();
      }
    }

    const progress = Math.min(1, this.conveyorTimerMs / this.levelConfig.conveyorIntervalMs);
    if (this.timerFillMesh) {
      this.timerFillMesh.scale.x = Math.max(0.001, 1 - progress);
      if (this.beltPaused) {
        this.timerFillMat.color.set('#5fa8d3');
      } else if (progress > 0.78 || beltSurgeActive) {
        this.timerFillMat.color.set('#e05a47');
      } else {
        this.timerFillMat.color.set(THEMES[this.themeId].hudAccent);
      }
    }

    // Smooth belt texture scroll & rollers (visibly faster during Belt Surge!)
    if (!this.beltPaused && !this.reducedMotion && this.screen === 'playing') {
      this.conveyorTargetOffset += dt * (beltSurgeActive ? 0.58 : 0.22);
    }
    const prevOffset = this.conveyorBeltOffset;
    this.conveyorBeltOffset = THREE.MathUtils.damp(
      this.conveyorBeltOffset,
      this.conveyorTargetOffset,
      8.5,
      dt
    );
    const deltaBelt = this.conveyorBeltOffset - prevOffset;
    if (this.textures?.beltMap) {
      this.textures.beltMap.offset.x = -this.conveyorBeltOffset * 0.28;
    }
    if (this.rollerLeft && this.rollerRight) {
      // Spin rollers around their actual Z cylinder axis so they stay neatly inside the chassis!
      this.rollerLeft.rotation.z -= deltaBelt * 2.2;
      this.rollerRight.rotation.z -= deltaBelt * 2.2;
    }

    // 2. Spring-eased pickup bay motion + gentle inviting breathing bob
    for (let i = 0; i < this.bays.length; i++) {
      const bay = this.bays[i];
      if (this.draggingBayIndex === i) continue;
      // Spring damping toward bay slot
      const force = (bay.targetX - bay.currentX) * 180;
      bay.velX = (bay.velX + force * dt) * Math.exp(-13 * dt);
      bay.currentX += bay.velX * dt;
      const idleBob =
        !this.reducedMotion && bay.stack && bay.stack.length > 0
          ? Math.sin(nowMs * 0.0032 + i * 1.35) * 0.042
          : 0;
      bay.group.position.x = THREE.MathUtils.damp(bay.group.position.x, bay.currentX, 16, dt);
      bay.group.position.y = THREE.MathUtils.damp(
        bay.group.position.y,
        CONVEYOR_SURFACE_Y + 0.055 + idleBob,
        14,
        dt
      );
      bay.group.position.z = THREE.MathUtils.damp(bay.group.position.z, this.conveyorZ, 14, dt);
      bay.group.rotation.x = THREE.MathUtils.damp(bay.group.rotation.x, 0, 14, dt);
      bay.group.rotation.z = THREE.MathUtils.damp(bay.group.rotation.z, 0, 14, dt);
    }

    // 3. Spring-eased dragged stack with inertia tilt, neon under-halo & live curved 3D drag arrow!
    if (this.draggingGroup) {
      const prevX = this.dragCurrentPos.x;
      const prevZ = this.dragCurrentPos.z;
      this.dragCurrentPos.x = THREE.MathUtils.damp(this.dragCurrentPos.x, this.dragTargetPos.x, 22, dt);
      this.dragCurrentPos.y = THREE.MathUtils.damp(this.dragCurrentPos.y, this.dragTargetPos.y, 20, dt);
      this.dragCurrentPos.z = THREE.MathUtils.damp(this.dragCurrentPos.z, this.dragTargetPos.z, 22, dt);
      const vx = (this.dragCurrentPos.x - prevX) / dt;
      const vz = (this.dragCurrentPos.z - prevZ) / dt;

      this.draggingGroup.position.copy(this.dragCurrentPos);
      this.draggingGroup.rotation.z = THREE.MathUtils.clamp(-vx * 0.022, -0.24, 0.24);
      this.draggingGroup.rotation.x = THREE.MathUtils.clamp(vz * 0.02, -0.22, 0.22);

      this.dragShadowMesh.position.set(this.dragCurrentPos.x, BASE_SURFACE_Y + 0.08, this.dragCurrentPos.z);
      const liftScale = 1 + Math.max(0, this.dragCurrentPos.y - 0.8) * 0.22;
      this.dragShadowMesh.scale.set(liftScale, liftScale, 1);

      // Vivid electric glow halo floating underneath the grabbed stack
      this.dragGlowMesh.visible = true;
      this.dragGlowMesh.position.set(this.dragCurrentPos.x, this.dragCurrentPos.y - 0.08, this.dragCurrentPos.z);
      const auraS = 1.02 + Math.sin(nowMs * 0.01) * 0.08;
      this.dragGlowMesh.scale.set(auraS, auraS, 1);
      this.dragGlowMat.opacity = 0.62 + Math.sin(nowMs * 0.01) * 0.2;

      // Live glowing curved 3D arrow sweeping from dragged stack → hovered target cell
      const targetCv = this.hoveredCellKey ? this.cells.get(this.hoveredCellKey) : null;
      if (targetCv && targetCv.data.iceHp === 0 && targetCv.data.stack.length === 0) {
        this.boardLocalToWorld(targetCv.worldX, BASE_SURFACE_Y + 0.26, targetCv.worldZ, _v3c);
        const dx = _v3c.x - this.dragCurrentPos.x;
        const dz = _v3c.z - this.dragCurrentPos.z;
        const yaw = Math.atan2(dx, dz);
        const flowPhase = (nowMs * 0.0022) % 1;
        this.dragArrowGroup.visible = Math.hypot(dx, dz) > 0.28;
        for (let i = 0; i < this.dragArrowDots.length; i++) {
          const dot = this.dragArrowDots[i];
          const t = (flowPhase + i / this.dragArrowDots.length) % 1;
          const x = THREE.MathUtils.lerp(this.dragCurrentPos.x, _v3c.x, t);
          const z = THREE.MathUtils.lerp(this.dragCurrentPos.z, _v3c.z, t);
          const y = THREE.MathUtils.lerp(this.dragCurrentPos.y + 0.16, _v3c.y, t) + Math.sin(t * Math.PI) * 0.72;
          dot.position.set(x, y, z);
          dot.rotation.set(0, yaw, 0);
          const sc = 0.78 + Math.sin(t * Math.PI) * 0.52;
          dot.scale.set(sc, sc, sc);
        }
      } else {
        this.dragArrowGroup.visible = false;
      }
    } else {
      this.dragGlowMesh.visible = false;
      this.dragArrowGroup.visible = false;
    }

    // 4. Ludo-style spring squash-and-stretch + bounce on cells + pulsing LED bumper glow
    const glowPulse = 0.78 + Math.sin(nowMs * 0.0085) * 0.2;
    this.highlightGlowMat.opacity = glowPulse;
    this.conveyorLedMat.emissiveIntensity =
      0.78 + Math.sin(nowMs * 0.005) * 0.28 + this.feverPulse * 1.4;
    const nowSec = nowMs * 0.001;
    let cellSeedIdx = 0;
    this.cells.forEach((cv) => {
      cellSeedIdx += 1;
      if (this.obstacleLib && cv.obstacles) {
        this.obstacleLib.animate(cv.obstacles, nowSec, this.camera.quaternion, cellSeedIdx * 0.85);
      }
      if (Math.abs(cv.bounceOffset) > 0.0005 || Math.abs(cv.bounceVel) > 0.0005) {
        const k = 280;
        cv.bounceVel = (cv.bounceVel - cv.bounceOffset * k * dt) * Math.exp(-12 * dt);
        cv.bounceOffset += cv.bounceVel * dt;
        cv.socketGroup.position.y = BASE_SURFACE_Y + cv.bounceOffset;
      }
      if (Math.abs(cv.squashScale - 1) > 0.001 || Math.abs(cv.squashVel) > 0.002) {
        const ks = 310;
        cv.squashVel = (cv.squashVel + (1 - cv.squashScale) * ks * dt) * Math.exp(-11 * dt);
        cv.squashScale = Math.max(0.68, Math.min(1.28, cv.squashScale + cv.squashVel * dt));
        const invXZ = 1 / Math.sqrt(cv.squashScale);
        cv.socketGroup.scale.set(invXZ, cv.squashScale, invXZ);
      } else if (cv.socketGroup.scale.y !== 1) {
        cv.socketGroup.scale.set(1, 1, 1);
      }
      // Subtle highlight pulse in hammer mode on any smashable stack OR active obstacle
      if (
        this.hammerMode &&
        (cv.data.stack.length > 0 || this.hasActiveObstacle(cv)) &&
        cv.data.key !== this.hoveredCellKey
      ) {
        cv.highlightMesh.visible = true;
        cv.highlightGlowMesh.visible = true;
      } else if (this.hammerMode && cv.data.key !== this.hoveredCellKey) {
        cv.highlightMesh.visible = false;
        cv.highlightGlowMesh.visible = false;
      }
    });

    // 5. Flying parabolic arc tile transfers
    for (let i = this.flyingAnims.length - 1; i >= 0; i--) {
      const a = this.flyingAnims[i];
      a.elapsed += dt;
      if (a.elapsed < a.delay) continue;
      if (!a.started) {
        a.started = true;
        a.onStart?.();
      }
      const t = Math.min(1, (a.elapsed - a.delay) / a.duration);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      _v3a.lerpVectors(a.startPos, a.endPos, ease);
      _v3a.y += Math.sin(t * Math.PI) * a.arcHeight;
      a.mesh.position.copy(_v3a);

      // Flip mid-air around axis perpendicular to travel
      const dx = a.endPos.x - a.startPos.x;
      const dz = a.endPos.z - a.startPos.z;
      const len = Math.hypot(dx, dz) || 1;
      _v3b.set(-dz / len, 0, dx / len);
      a.mesh.setRotationFromAxisAngle(_v3b, t * Math.PI);

      // Crisp subtle scale pop mid-flight
      const sc = 1 + Math.sin(t * Math.PI) * 0.16;
      a.mesh.scale.set(sc, sc, sc);

      if (t >= 1) {
        a.onLand?.();
        this.flyingAnims.splice(i, 1);
      }
    }

    // 6. Domino-flip 10+ clear animations
    for (let i = this.dominoAnims.length - 1; i >= 0; i--) {
      const a = this.dominoAnims[i];
      a.elapsed += dt;
      if (a.elapsed < a.delay) continue;
      if (!a.started) {
        a.started = true;
        a.onPop?.();
      }
      const t = Math.min(1, (a.elapsed - a.delay) / a.duration);
      const easeOut = 1 - Math.pow(1 - t, 3);

      a.mesh.position.set(
        a.startPos.x + a.driftX * easeOut,
        a.startPos.y + easeOut * 1.95 - t * t * 0.45,
        a.startPos.z + a.driftZ * easeOut
      );
      a.mesh.rotation.set(t * Math.PI * 2.2 * a.spinAxis, t * Math.PI * 1.2, t * 0.8);
      const sc = t < 0.28 ? 1 + (t / 0.28) * 0.26 : Math.max(0.01, (1 - (t - 0.28) / 0.72) * 1.26);
      a.mesh.scale.set(sc, sc, sc);

      if (t >= 1) {
        this.flyingGroup.remove(a.mesh);
        this.dominoAnims.splice(i, 1);
      }
    }

    // 7. Instanced particle burst simulation
    let dirtyParticles = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirtyParticles = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _scale.set(0, 0, 0);
        _mat4.compose(_v3c.set(0, -10, 0), _quat.identity(), _scale);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vel.y -= 11.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.addScaledVector(p.rotVel, dt);
      const s = p.scale * (1 - p.life / p.maxLife);
      _euler.set(p.rot.x, p.rot.y, p.rot.z);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(p.pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirtyParticles) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 8. Smooth Home Framing + Cinematic Play Pan-In Swoop + Micro Shake
    const wantHomeWide = this.screen === 'home' && !this.mpActive;
    if (this.reducedMotion) {
      this.homeZoomBlend = wantHomeWide ? 1 : 0;
      this.playIntroT = 0;
    } else {
      this.homeZoomBlend = THREE.MathUtils.damp(this.homeZoomBlend, wantHomeWide ? 1 : 0, 5.5, dt);
      if (this.playIntroT > 0) {
        this.playIntroT = Math.max(0, this.playIntroT - dt * 1.25); // ~0.8s smooth pan-in
      }
    }

    // Gentle cubic-out arc offset during the Play pan-in swoop
    const introEase = this.playIntroT * this.playIntroT * (3 - 2 * this.playIntroT);
    const homePull = this.homeZoomBlend;

    // Pull camera cleanly back on Home so the full swirling hex island floats with airy margins!
    const distScale = 1 + homePull * 0.24 + introEase * 0.16;
    const baseDx = this.cameraBasePos.x - this.cameraBaseTarget.x;
    const baseDy = this.cameraBasePos.y - this.cameraBaseTarget.y;
    const baseDz = this.cameraBasePos.z - this.cameraBaseTarget.z;

    const targetZShift = homePull * -0.45;
    const swoopX = Math.sin(introEase * Math.PI * 0.85) * 1.35 * introEase;
    const swoopY = introEase * 2.15;

    this.cameraWorkTarget.set(
      this.cameraBaseTarget.x,
      this.cameraBaseTarget.y,
      this.cameraBaseTarget.z + targetZShift
    );
    this.cameraWorkPos.set(
      this.cameraWorkTarget.x + baseDx * distScale + swoopX,
      this.cameraWorkTarget.y + baseDy * distScale + swoopY,
      this.cameraWorkTarget.z + baseDz * distScale
    );

    if (this.shakeIntensity > 0.001 && !this.reducedMotion) {
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
      const ox = Math.sin(nowMs * 0.075) * this.shakeIntensity;
      const oy = Math.cos(nowMs * 0.091) * this.shakeIntensity * 0.7;
      this.camera.position.set(
        this.cameraWorkPos.x + ox,
        this.cameraWorkPos.y + oy,
        this.cameraWorkPos.z
      );
      this.camera.lookAt(this.cameraWorkTarget);
    } else {
      this.shakeIntensity = 0;
      this.camera.position.copy(this.cameraWorkPos);
      this.camera.lookAt(this.cameraWorkTarget);
    }

    // 8b. Combo Fever Rim Light + Glowing Conveyor Express Chevrons
    const baseBeltGlow = this.activeBeltFinish === 'cyber' ? 0.28 : 0;
    if (this.feverPulse > 0.002) {
      this.feverPulse = THREE.MathUtils.damp(this.feverPulse, 0, 2.2, dt);
      const baseTheme = THEMES[this.themeId];
      this.rimLight.intensity = baseTheme.rimIntensity + this.feverPulse * 1.45;
      _color.set(baseTheme.rimColor).lerp(_feverColor, this.feverPulse * 0.75);
      this.rimLight.color.copy(_color);
      // Express glowing chevron shimmer & gentle speed surge on conveyor belt
      this.conveyorBeltMat.emissiveIntensity = baseBeltGlow + this.feverPulse * 0.95;
      if (this.textures?.beltMap && !this.reducedMotion) {
        this.conveyorTargetOffset += dt * this.feverPulse * 1.65;
      }
    } else {
      const baseTheme = THEMES[this.themeId];
      this.feverPulse = 0;
      this.rimLight.intensity = baseTheme.rimIntensity;
      this.rimLight.color.set(baseTheme.rimColor);
      this.conveyorBeltMat.emissiveIntensity = baseBeltGlow;
    }

    // 8c. Lively idle pulse on Bomb cores & spinning/bobbing Wildcard crowns
    const spinT = nowMs * 0.0024;
    const pulseS = 0.94 + Math.sin(nowMs * 0.0085) * 0.16;
    const crownBob = Math.sin(nowMs * 0.0046) * 0.032;
    this.bays.forEach((bay) => {
      for (let i = 0; i < bay.tileMeshes.length; i++) {
        const tm = bay.tileMeshes[i];
        const crown = tm.getObjectByName('wildCrown');
        if (crown) {
          crown.rotation.y = spinT;
          crown.position.y = ACTUAL_TILE_TOP + 0.19 + crownBob;
        }
        const bomb = tm.getObjectByName('bombCore');
        if (bomb) bomb.scale.set(pulseS, pulseS, pulseS);
      }
    });
    this.cells.forEach((cv) => {
      for (let i = 0; i < cv.tileMeshes.length; i++) {
        const tm = cv.tileMeshes[i];
        const crown = tm.getObjectByName('wildCrown');
        if (crown) {
          crown.rotation.y = spinT;
          crown.position.y = ACTUAL_TILE_TOP + 0.19 + crownBob;
        }
        const bomb = tm.getObjectByName('bombCore');
        if (bomb) bomb.scale.set(pulseS, pulseS, pulseS);
      }
    });

    // 8d. Theme-specific ambient drifting particles (sakura / sun-motes / pollen / cyber sparks)
    if (this.ambientMesh && this.ambientData.length > 0) {
      const isKyoto = this.themeId === 'kyoto';
      const isCyber = this.themeId === 'cyber';
      for (let i = 0; i < this.ambientData.length; i++) {
        const a = this.ambientData[i];
        a.phase += dt * (isKyoto ? 1.5 : 0.9);
        a.rot += dt * a.rotSpd;
        a.x += (a.vx + Math.sin(a.phase) * (isKyoto ? 0.35 : 0.14)) * dt;
        a.y += (isKyoto ? -a.vy * 1.15 : a.vy * (isCyber ? 1.3 : 0.85)) * dt;
        a.z += (a.vz + Math.cos(a.phase * 0.8) * 0.12) * dt;
        if (a.y > 6.8) a.y = 0.4;
        if (a.y < 0.2) a.y = 6.5;
        if (a.x > 7.5) a.x = -7.5;
        if (a.x < -7.5) a.x = 7.5;

        _v3a.set(a.x, a.y, a.z);
        _euler.set(a.rot * 0.7, a.rot, a.rot * 0.4);
        _quat.setFromEuler(_euler);
        const sx = isKyoto ? a.scale * 1.35 : a.scale * 0.75;
        const sy = isKyoto ? a.scale * 0.22 : a.scale * 0.75;
        _scale.set(sx, sy, a.scale * 0.75);
        _mat4.compose(_v3a, _quat, _scale);
        this.ambientMesh.setMatrixAt(i, _mat4);
      }
      this.ambientMesh.instanceMatrix.needsUpdate = true;
    }

    // 8e. Pooled expanding 3D shockwave rings (Bomb blasts & 3x+ Fever clears)
    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (!s.active) continue;
      s.elapsed += dt;
      const t = Math.min(1, s.elapsed / s.duration);
      if (t >= 1) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      const scale = 0.5 + easeOut * s.maxScale;
      s.mesh.scale.set(scale, 1, scale);
      s.mat.opacity = (1 - t) * 0.82;
    }

    // Gentle HUD timer update
    if (this.screen === 'playing' && !this.beltPaused && this.phase === 'playing') {
      this.emitHud(false);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearScheduledTimeouts();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('webglcontextlost', this.onContextLost);
      dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown);
    this.ro?.disconnect();

    this.clearBoardVisuals();
    this.clearEnvProps();
    this.obstacleLib?.dispose();
    this.textures?.dispose();
    this.envRT?.dispose();
    this.tileGeo?.dispose();
    this.tileRimGeo?.dispose();
    this.socketGeo?.dispose();
    this.highlightGeo?.dispose();
    this.highlightGlowGeo?.dispose();
    this.highlightGlowMat?.dispose();
    this.iceCapGeo?.dispose();
    this.hitCylinderGeo?.dispose();
    this.particleGeo?.dispose();
    this.ambientGeo?.dispose();
    this.ambientMat?.dispose();
    this.shockwaveGeo?.dispose();
    this.shockwaves.forEach((s) => s.mat.dispose());
    this.emblemGeos.forEach((g) => g.dispose());
    this.wildCrownGeo?.dispose();
    this.bombCoreGeo?.dispose();
    this.bombRingGeo?.dispose();
    this.wildBodyMat?.dispose();
    this.wildCrownMat?.dispose();
    this.bombBodyMat?.dispose();
    this.bombCoreMat?.dispose();
    this.tileMats.forEach((m) => m.dispose());
    this.emblemMats.forEach((m) => m.dispose());
    this.rimMats.forEach((m) => m.dispose());
    this.renderer?.dispose();
    if (dom && dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
