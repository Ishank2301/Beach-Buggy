export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PowerUpType = 'nitro' | 'shield' | 'coconut' | 'crabtrap';

export type BuggyId = 'sandripper' | 'tikicrusher' | 'coraldart';

export type SurfaceType = 'sand' | 'bridge' | 'bluff';

export type AiPolicy = 'apex_chaser' | 'bruiser_flanker' | 'drift_opportunist';

export interface BuggySpec {
  id: BuggyId;
  name: string;
  tagline: string;
  bodyColor: number;
  accentColor: number;
  rollCageColor: number;
  helmetColor: number;
  hexPrimary: string;
  hexAccent: string;
  topSpeed: number; // world units / sec (m/s)
  accel: number;
  handling: number;
  boostBonus: number;
  mass: number;
  statSpeed: number; // 1-10 display
  statHandling: number;
  statBoost: number;
}

export const BUGGY_SPECS: Record<BuggyId, BuggySpec> = {
  sandripper: {
    id: 'sandripper',
    name: 'Sandripper',
    tagline: 'Balanced island racer',
    bodyColor: 0xff5a2c,
    accentColor: 0xffc83d,
    rollCageColor: 0xe8edf2,
    helmetColor: 0x16a394,
    hexPrimary: '#ff5a2c',
    hexAccent: '#ffc83d',
    topSpeed: 42,
    accel: 29,
    handling: 2.55,
    boostBonus: 18,
    mass: 1.0,
    statSpeed: 8,
    statHandling: 8,
    statBoost: 8,
  },
  tikicrusher: {
    id: 'tikicrusher',
    name: 'Tiki Crusher',
    tagline: 'Heavy turbo bruiser',
    bodyColor: 0x0ea5a4,
    accentColor: 0xff9f1c,
    rollCageColor: 0x2c221e,
    helmetColor: 0xff5a2c,
    hexPrimary: '#0ea5a4',
    hexAccent: '#ff9f1c',
    topSpeed: 44.5,
    accel: 25.5,
    handling: 2.25,
    boostBonus: 22,
    mass: 1.35,
    statSpeed: 9,
    statHandling: 6,
    statBoost: 10,
  },
  coraldart: {
    id: 'coraldart',
    name: 'Coral Dart',
    tagline: 'Razor drift specialist',
    bodyColor: 0xe63956,
    accentColor: 0x38bdf8,
    rollCageColor: 0xfff5e4,
    helmetColor: 0xffd166,
    hexPrimary: '#e63956',
    hexAccent: '#38bdf8',
    topSpeed: 40.5,
    accel: 33,
    handling: 2.95,
    boostBonus: 17,
    mass: 0.85,
    statSpeed: 7,
    statHandling: 10,
    statBoost: 8,
  },
};

export const BUGGY_LIST: BuggySpec[] = [
  BUGGY_SPECS.sandripper,
  BUGGY_SPECS.tikicrusher,
  BUGGY_SPECS.coraldart,
];

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  useItemJustPressed: boolean;
}

export interface TrackSample {
  t: number; // [0, 1)
  dist: number; // arc distance from start
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent (forward)
  ty: number;
  tz: number;
  rx: number; // unit right vector (horizontal)
  rz: number;
  curvature: number;
  surface: SurfaceType;
}

export interface BoostPad {
  id: number;
  t: number;
  lateral: number; // offset from centerline (-1..1 fraction of halfWidth)
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface JumpRamp {
  id: number;
  t: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  height: number;
}

export interface MysteryItemBox {
  id: number;
  t: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  respawnTimer: number; // 0 = active
}

export interface TrackCoin {
  id: number;
  t: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  respawnTimer: number; // 0 = active
}

export interface PatrolCrab {
  id: number;
  t: number;
  phase: number;
  speed: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ActiveProjectile {
  id: number;
  ownerId: string;
  trackDist: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  speed: number;
  life: number;
}

export interface ActiveHazard {
  id: number;
  ownerId: string;
  trackDist: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  life: number;
  armDelay: number;
}

export interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  buggyId: BuggyId;
  aiPolicy?: AiPolicy;
  bodyColor: number;
  accentColor: number;
  rollCageColor: number;
  helmetColor: number;

  // World position & orientation
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  grounded: boolean;

  // Drift & boost
  drifting: boolean;
  driftDir: number; // -1 left, 0 none, 1 right
  driftCharge: number; // 0..1
  boostTimer: number;
  boostPower: number;

  // Power-ups & combat states
  heldItem: PowerUpType | null;
  shieldTimer: number;
  spinoutTimer: number;
  hitFlashTimer: number;
  squashY: number;
  squashVel: number;

  // Track & lap progression
  sampleIdx: number;
  trackT: number; // 0..1
  lateralOffset: number;
  lap: number; // 1..totalLaps
  maxCheckpoint: number; // 0..3 anti-cheat gate
  totalProgress: number; // lap + trackT
  finished: boolean;
  finishTime: number;
  coins: number;
  wrongWay: boolean;

  // AI internal steering
  aiTargetLateral: number;
  aiDecisionTimer: number;
  aiItemCooldown: number;
  aiSpeedSkill: number;
}

export interface SimEvent {
  type:
    | 'coin'
    | 'item_pickup'
    | 'boost_pad'
    | 'nitro'
    | 'shield'
    | 'coconut_fire'
    | 'crabtrap_drop'
    | 'hit_impact'
    | 'shield_block'
    | 'jump'
    | 'land'
    | 'drift_boost'
    | 'lap'
    | 'finish'
    | 'countdown';
  x: number;
  y: number;
  z: number;
  isPlayer: boolean;
  value?: number;
  powerUp?: PowerUpType;
}

export interface MinimapDot {
  id: string;
  x: number; // normalized 0..100
  y: number; // normalized 0..100
  isPlayer: boolean;
  color: string;
}

export interface RaceHudSnapshot {
  phase: GamePhase;
  countdown: number; // 3, 2, 1, 0 (0 = GO briefly, < 0 = hidden)
  raceTime: number;
  lap: number;
  totalLaps: number;
  position: number; // 1..4
  totalRacers: number;
  speedKmh: number;
  driftCharge: number; // 0..1
  isBoosting: boolean;
  shieldActive: boolean;
  heldItem: PowerUpType | null;
  coins: number;
  wrongWay: boolean;
  lapBannerTimer: number;
  minimapDots: MinimapDot[];
  standings: Array<{
    id: string;
    name: string;
    isPlayer: boolean;
    position: number;
    finished: boolean;
    finishTime: number;
    buggyId: BuggyId;
    hexColor: string;
  }>;
  bestTime: number | null;
  totalBankCoins: number;
  isNewBest: boolean;
}

export interface SavedProgress {
  bestTime: number | null;
  totalCoins: number;
  wins: number;
  selectedBuggy: BuggyId;
}
