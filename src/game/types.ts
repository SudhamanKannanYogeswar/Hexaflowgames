export type ThemeId = 'nordic' | 'kyoto' | 'glasshouse' | 'cyber';
export type TileSkinId = 'classic' | 'porcelain' | 'obsidian' | 'prism';
export type BeltFinishId = 'classic' | 'brass' | 'jade' | 'cyber';
export type HapticStrength = 'off' | 'light' | 'strong';
export type BoosterKind = 'hammer' | 'shuffle' | 'undo';

export interface BoosterInventory {
  hammer: number;
  shuffle: number;
  undo: number;
}

export interface SpinReward {
  kind: 'coins' | BoosterKind;
  amount: number;
  sliceIndex: number;
}

export type BoardShapeId = 'classic' | 'ring' | 'hourglass' | 'bridge' | 'twin' | 'star';

export const WILD_COLOR = -1;
export const BOMB_COLOR = -2;

export interface AxialCoord {
  q: number;
  r: number;
}

export interface ColorTarget {
  color: number;
  target: number;
  cleared: number;
}

export interface HexCellData {
  key: string;
  q: number;
  r: number;
  /** Stack of color indices from bottom (0) to top (length - 1). -1 = Wildcard, -2 = Bomb. */
  stack: number[];
  /** >0 means cell is encased in ice/stone lock and must be unlocked by adjacent clear or bomb. */
  iceHp: number;
  /** Multi-layer glossy candy Jelly Floor underneath socket (1–2). */
  frostingHp?: number;
  /** Spreading molten Chocolate Tar blocking cell (1–2). */
  tarHp?: number;
  /** Licorice Swirl Heavy Crate blocking cell (1–3). */
  crateHp?: number;
  /** Cross-linked Satin Ribbon locking a stack (1–2). */
  ribbonHp?: number;
  /** Disguised Mystery `?` crystal shell hiding stack color until revealed. */
  mysteryHidden?: boolean;
  /** Ticking Countdown Bomb move limit on this stack (>0). */
  countdownMoves?: number;
  /** Conveyor Portal vortex cell that teleports stacks periodically. */
  isPortal?: boolean;
  /** Rising Lava crust temporarily sealing cell. */
  lavaActive?: boolean;
  /** Moves remaining before active lava cools back down. */
  lavaCooldown?: number;
}

export interface LevelConfig {
  level: number;
  shape: BoardShapeId;
  radius: number;
  cellCoords: AxialCoord[];
  colorCount: number;
  targetQuota: number;
  colorTargets: Array<{ color: number; target: number }>;
  conveyorIntervalMs: number;
  starterStacks: Array<{ q: number; r: number; stack: number[] }>;
  iceCells: Array<{ q: number; r: number; hp: number }>;
  seed: number;
  /** Number of moves between Frost Pulse re-freezes (0 = disabled). */
  frostPulseEveryMoves?: number;
  /** Progress fraction (0..1) after which conveyor surges faster (0 = disabled). */
  beltSurgeAtPct?: number;
  /** Whether reinforced ice locks spawn right in ring 1 around center. */
  coreVaultLocks?: boolean;
  /** Taller 4–5 tile mixed sandwich stacks for late worlds. */
  tallStacks?: boolean;
  /** Candy Crush–style per-World 3D obstacle layouts */
  frostingCells?: Array<{ q: number; r: number; hp: number }>;
  tarCells?: Array<{ q: number; r: number; hp: number }>;
  tarSpreadEveryMoves?: number;
  crateCells?: Array<{ q: number; r: number; hp: number }>;
  ribbonCells?: Array<{ q: number; r: number; hp: number }>;
  mysteryCells?: Array<{ q: number; r: number }>;
  countdownCells?: Array<{ q: number; r: number; moves: number }>;
  portalCells?: Array<{ q: number; r: number }>;
  portalEveryMoves?: number;
  lavaCells?: Array<{ q: number; r: number }>;
  lavaEveryMoves?: number;
}

export interface MergeTransferStep {
  fromKey: string;
  toKey: string;
  color: number;
  tileIndexFrom: number;
  tileIndexTo: number;
  delayMs: number;
  waveIndex: number;
}

export interface WildTransformEvent {
  cellKey: string;
  toColor: number;
  count: number;
  delayMs: number;
}

export interface BombBlastEvent {
  centerKey: string;
  blastedKeys: Array<{ key: string; tiles: number[] }>;
  unlockedIceKeys: string[];
  delayMs: number;
  scoreGain: number;
  combo: number;
}

export interface DominoClearEvent {
  cellKey: string;
  color: number;
  count: number;
  remainingCount: number;
  unlockedIceKeys: string[];
  combo: number;
  delayMs: number;
  scoreGain: number;
}

export interface TurnSnapshot {
  cells: Array<{ key: string; stack: number[]; iceHp: number }>;
  bays: Array<number[] | null>;
  clearedTiles: number;
  colorCleared: Record<number, number>;
  score: number;
  bestCombo: number;
  moves: number;
  pauseUsedThisTurn: boolean;
}

export interface PersistentSave {
  version: number;
  level: number;
  coins: number;
  highScore: number;
  bestCombo: number;
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
  activeSkin?: TileSkinId;
  unlockedSkins?: TileSkinId[];
  activeBeltFinish?: BeltFinishId;
  unlockedBeltFinishes?: BeltFinishId[];
  boosterInventory?: BoosterInventory;
  lastSpinDate?: string;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  hapticStrength?: HapticStrength;
  emblemsEnabled?: boolean;
  leaderboard?: LeaderboardEntry[];
  totalClears?: number;
  dailyStreak?: number;
  winStreak?: number;
  lastClaimDate?: string;
  dailyCompletedDates?: string[];
  claimedAchievements?: AchievementId[];
  eventProgress?: {
    cycleKey: string;
    tilesCleared: number;
    claimedTiers: number[];
  };
  dailyQuests?: {
    dateKey: string;
    counts: Record<string, number>;
    claimedIds: string[];
    bonusClaimed: boolean;
  };
  activeBoard?: {
    level: number;
    cells: Array<{ key: string; stack: number[]; iceHp: number }>;
    bays: Array<number[] | null>;
    clearedTiles: number;
    colorCleared?: Record<number, number>;
    score: number;
    levelBestCombo: number;
    moves: number;
    pauseUsedThisTurn: boolean;
    conveyorProgress: number;
    nextSpawnSerial: number;
  };
}

export interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  accent: string;
  isComboBanner?: boolean;
}

export type GamePhase = 'playing' | 'won' | 'lost';
export type GameMode = 'classic' | 'daily' | 'challenge';
export type GameScreen = 'home' | 'playing';

export type AchievementId =
  | 'firstClear'
  | 'combo3'
  | 'combo5'
  | 'level5'
  | 'level12'
  | 'daily3';

export interface AchievementState {
  id: AchievementId;
  icon: 'layers' | 'flame' | 'zap' | 'trophy' | 'crown' | 'calendar';
  progress: number;
  target: number;
  rewardCoins: number;
  unlocked: boolean;
  claimed: boolean;
}

export interface HudSnapshot {
  level: number;
  screen: GameScreen;
  mode: GameMode;
  winStreak: number;
  challengeSeed: number | null;
  challengeTargetScore: number | null;
  dailyDateKey: string;
  dailyCompletedToday: boolean;
  dailyStreak: number;
  dailyClaimAvailable: boolean;
  dailyCompletedCount: number;
  achievements: AchievementState[];
  hasPendingReward: boolean;
  activeEvent: ActiveEventState;
  dailyQuests: DailyQuestsState;
  hasEventPendingReward: boolean;
  boardShape: BoardShapeId;
  clearedTiles: number;
  targetQuota: number;
  colorTargets: ColorTarget[];
  score: number;
  highScore: number;
  coins: number;
  bestCombo: number;
  levelBestCombo: number;
  lastRewardCoins: number;
  lastClearDurationSec: number;
  lastSpeedBonusCoins: number;
  lastLuckyBonusCoins: number;
  phase: GamePhase;
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
  activeSkin: TileSkinId;
  unlockedSkins: TileSkinId[];
  activeBeltFinish: BeltFinishId;
  unlockedBeltFinishes: BeltFinishId[];
  boosterInventory: BoosterInventory;
  dailySpinAvailable: boolean;
  hasShopBadge: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  hapticStrength: HapticStrength;
  emblemsEnabled: boolean;
  leaderboard: LeaderboardEntry[];
  hammerMode: boolean;
  canUndo: boolean;
  beltPaused: boolean;
  pauseAvailable: boolean;
  conveyorProgress: number; // 0..1
  isBusy: boolean;
  activeCombo: number;
  feverActive: boolean;
  feverCharge: number; // 0..1
  feverTimeLeftSec: number; // seconds left when FEVER x2 is ignited
  superHexaActive: boolean; // Tier 3 win-streak superpower (5+ wins)
  canSecondChance: boolean;
  onboardingHint: { fromX: number; fromY: number; toX: number; toY: number } | null;
  totalIceLeft: number;
  webglError: boolean;
}

export interface LeaderboardEntry {
  id: string;
  mode: GameMode;
  score: number;
  level: number;
  bestCombo: number;
  timestamp: number;
  dateKey?: string;
}

export interface EventTierState {
  tier: number;
  target: number;
  coins: number;
  unlocksSkin?: TileSkinId;
  claimed: boolean;
  claimable: boolean;
}

export interface ActiveEventState {
  id: 'sakura_rush' | 'golden_cascade' | 'frost_festival' | 'neon_surge';
  cycleKey: string;
  icon: 'flower' | 'sparkles' | 'snowflake' | 'zap';
  accent: string;
  accentSoft: string;
  endsAtMs: number;
  tilesCleared: number;
  maxTarget: number;
  bonusSkin: TileSkinId;
  tiers: EventTierState[];
}

export type DailyQuestKind =
  | 'clearTiles'
  | 'dominoClears'
  | 'comboHits'
  | 'breakIce'
  | 'useWildcard'
  | 'playBomb';

export interface DailyQuestItem {
  id: string;
  kind: DailyQuestKind;
  icon: 'layers' | 'flame' | 'zap' | 'snowflake' | 'sparkles' | 'bomb';
  progress: number;
  target: number;
  rewardCoins: number;
  unlocked: boolean;
  claimed: boolean;
}

export interface DailyQuestsState {
  dateKey: string;
  items: DailyQuestItem[];
  allClaimed: boolean;
  bonusReady: boolean;
  bonusClaimed: boolean;
  bonusCoins: number;
}

export const BOOSTER_COSTS = {
  hammer: 45,
  shuffle: 30,
  undo: 25,
  secondChance: 60,
} as const;

export const BOOSTER_PACKS = {
  hammer: { count: 3, cost: 110, fullCost: 135 },
  shuffle: { count: 3, cost: 75, fullCost: 90 },
  undo: { count: 3, cost: 60, fullCost: 75 },
} as const;

export const CLEAR_THRESHOLD = 10;
