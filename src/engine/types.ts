export type GameModeId =
  | 'classic'
  | 'accumulation'
  | 'multiply'
  | 'lines'
  | 'paint'
  | 'target'
  | 'grow'
  | 'shatter'
  | 'color'
  | 'portal'
  | 'math';

export type LookId =
  | 'ember'
  | 'rainbow'
  | 'ice'
  | 'contrast'
  | 'court'
  | 'lagoon'
  | 'arcade'
  | 'paper';

export type BackgroundStyleId = 'solid' | 'gradient' | 'radial' | 'grid' | 'pulse';

/** `ramp`: every ring has one colour, picked by its distance from the centre. `angle`: colours run around each ring. */
export type RingColorMode = 'ramp' | 'angle';

export type BreakEffectId = 'shards' | 'dust' | 'wave';

export type SceneObjectType =
  | 'ball_emitter'
  | 'wall'
  | 'platform'
  | 'spinner'
  | 'spike'
  | 'target'
  | 'portal'
  | 'math_gate'
  | 'shatter_block'
  | 'ring';

export type MathOperation = 'add' | 'sub' | 'mul' | 'div';

/** Object colours that follow the look instead of a fixed value. */
export const AUTO_COLOR = 'auto';

export interface RingSegment {
  id: string;
  startAngle: number; // relative to the ring rotation (radians)
  endAngle: number;
  color: string; // 'auto' follows the look
  hp: number;
  maxHp: number;
  orderNumber?: number; // Target mode (1, 2, 3...)
  colorIndex?: number; // Color Match mode
  broken: boolean;
  flash: number;
  isPortal?: boolean;
  portalPairId?: string;
  portalRole?: 'a' | 'b';
  usesLeft?: number;
  maxUses?: number;
}

export interface SceneObject {
  id: string;
  type: SceneObjectType;
  label: string;
  x: number; // world coordinates (0..1080)
  y: number; // world coordinates (0..1920)
  width: number;
  height: number;
  angle: number; // radians
  color: string; // 'auto' follows the look
  elasticity: number; // 0.1..1.4
  /** Objects built from the mode rules. They are rebuilt when a rule changes. */
  role?: 'arena';
  rotationSpeed?: number; // rad/s for a spinner or a ring
  // Ring
  radius?: number;
  gapAngle?: number; // radians, 0 = closed ring
  gapCenter?: number; // radians, relative to the ring rotation
  thickness?: number;
  breakable?: boolean; // falls apart when a ball escapes
  rail?: boolean; // stays solid after its segments are cleared (Target, Color Match)
  broken?: boolean;
  segments?: RingSegment[];
  // Free-standing portal
  portalPairId?: string;
  portalRole?: 'a' | 'b';
  // Math gate
  mathOp?: MathOperation;
  mathValue?: number;
  // Shatter block
  hp?: number;
  maxHp?: number;
  // Target
  points?: number;
  targetHitCount?: number;
  // Emitter
  emitterCount?: number;
  emitterSpeed?: number;
  emitterSpread?: number;
  /** Balls that touch this wall are counted and disappear (Math). */
  collects?: boolean;
  enabled?: boolean;
}

/** A bounce that still travels along a ring. */
export interface RingHit {
  angle: number; // relative to the ring rotation
  age: number; // seconds, negative = delayed
  strength: number; // 0..1
}

/** Runtime copy of a scene object. */
export interface LiveObject extends SceneObject {
  liveRadius: number;
  /** Radius one tick ago; a contracting ring can sweep over a ball. */
  lastRadius: number;
  restRadius: number;
  radiusVelocity: number;
  /** 0 = innermost ring, 1 = outermost ring; follows the ring while it contracts. */
  depth: number;
  /** A ball has already left this ring in the current round. */
  passed: boolean;
  flash: number;
  hits: RingHit[];
}

export interface TrailPoint {
  x: number;
  y: number;
  t: number;
  bounce?: boolean;
  cut?: boolean; // the trail starts again here (teleport)
}

export interface BallEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  energy: number; // kinetic energy at the height of the arena centre
  baseEnergy: number; // where the energy settles after a boost
  tint: number; // index in the look palette
  hue: number; // 0..1 along the look gradient (Paint)
  age: number;
  bounces: number;
  hold: number; // seconds before the ball starts moving
  portalCooldown: number;
  gateCooldown: number;
  hitFlash: number;
  squashX: number;
  squashY: number;
  squashAge: number;
  squashAmount: number;
  trail: TrailPoint[];
  alive: boolean;
  frozen: boolean;
  frozenAge: number;
  escaped: boolean; // left the arena, removed once it is out of the frame
  timeLeft?: number;
  maxTime?: number;
}

export type Tint =
  | { from: 'ball' }
  | { from: 'ring'; depth: number; turn: number }
  | { from: 'palette'; index: number }
  | { from: 'gradient'; at: number }
  | { from: 'frozen' }
  | { from: 'danger' }
  | { from: 'fixed'; color: string };

export interface Particle {
  kind: 'spark' | 'shard' | 'brick' | 'confetti' | 'wave' | 'dot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  /** Shard: ring radius. Wave: distance to travel. Confetti: second side. */
  reach: number;
  /** Shard: angular length in radians. */
  span: number;
  gravity: number;
  drag: number;
  life: number; // negative = delayed
  maxLife: number;
  tint: Tint;
}

export interface PaintStroke {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  r: number;
  hue: number; // 0..1 along the look gradient
  splat?: boolean;
}

/** Lines mode: a string tied to the ring at one end and to the ball at the other. */
export interface BounceLine {
  ringId: string;
  angle: number; // relative to the ring rotation
  x: number;
  y: number;
  hue: number;
  pitch: number;
  age: number;
  released: number; // seconds since the string let go, -1 while tied
}

/** Grow mode: outline left behind by every bounce. */
export interface GrowEcho {
  x: number;
  y: number;
  r: number;
  hue: number;
  age: number;
}

export interface PhysicsConfig {
  ballSize: number; // px (8..80)
  ballSpeed: number; // px/s at the height of the arena centre
  ballAcceleration: number; // share per second (0..0.5)
  gravity: number; // px/s^2, negative pulls up
  friction: number; // 0..0.3
  elasticity: number; // 1 keeps the energy, below 1 loses it
  numberOfBalls: number;
  spawnRate: number; // balls per second from the emitters
  simulationSpeed: number; // 0.25..2.5
  maxBalls: number;
  seed: number;
  growRate: number; // px per bounce in Grow
  multiplyFactor: number; // balls that replace an escaped one in Multiply
  maxBallRadius: number;
  portalBoost: number;
  freezeTimeSec: number; // Accumulation
  /** Small corrections at bounces so the finale lands right before the end of the clip. */
  directed: boolean;
  /** Rounds per clip, 0 = picked from the clip length. */
  rounds: number;
  /** Balls bounce off the edges of the frame instead of leaving it. */
  frameWalls: boolean;
  /** Balls bounce off each other instead of passing through. */
  ballCollisions: boolean;
}

/** Rules that build the arena of a mode. */
export interface ArenaConfig {
  ringCount: number;
  innerRadius: number;
  outerRadius: number;
  gapDeg: number;
  spinDeg: number; // degrees per second
  alternate: boolean; // every other ring turns the opposite way
  collapse: boolean; // remaining rings close in after a break
  segments: number;
  brickHp: number;
  portalPairs: number;
  portalUses: number;
}

export interface VisualConfig {
  style: LookId;
  backgroundStyle: BackgroundStyleId;
  backgroundColor: string;
  backgroundColor2: string;
  ballColor: string;
  ballPalette: string[]; // many balls, matched colours, confetti
  ringColors: string[]; // gradient from the centre outwards
  ringColorMode: RingColorMode;
  textColor: string;
  lineWidth: number; // 0.4..2
  glowIntensity: number; // 0..2
  motionBlur: number; // 0..1, share of the frame time
  trailLength: number; // 1/60 s units (0..60)
  particleIntensity: number; // 0..2
  screenShake: number; // 0..2
  collisionFlash: number; // 0..1
  colorTransitionSpeed: number; // 0..2
  breakEffect: BreakEffectId;
  showHookText: boolean;
  hookText: string;
  showCounterHud: boolean;
  showGrid: boolean;
}

export type AudioCategory =
  | 'ballCollision'
  | 'wallBounce'
  | 'spikeCollision'
  | 'ballDestruction'
  | 'ballMultiplication'
  | 'portalTeleportation'
  | 'targetHit'
  | 'levelCompletion'
  | 'combo';

export type ScaleId = 'pentatonic' | 'major' | 'minor' | 'chromatic';

export type InstrumentId = 'marimba' | 'kalimba' | 'glass' | 'pluck' | 'soft';

export interface AudioConfig {
  enabled: boolean;
  masterVolume: number; // 0..1
  scale: ScaleId;
  instrument: InstrumentId;
  reverb: number; // 0..1
  categories: Record<AudioCategory, { enabled: boolean; volume: number }>;
  bgmName: string | null;
  bgmVolume: number; // 0..1
  bgmEnabled: boolean;
}

export interface SoundEvent {
  frame: number;
  timeSec: number;
  category: AudioCategory;
  intensity: number; // 0..1
  pitchIndex: number; // step of the scale (0..20)
  pan: number; // -1..1
}

export interface ExportConfig {
  aspectRatio: '9:16' | '1:1' | '16:9';
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  durationSec: number;
  bitrateMbps: number; // 4..24
  includeAudio: boolean;
  quality: 'standard' | 'high' | 'ultra';
}

export interface ProjectScene {
  id: string;
  name: string;
  mode: GameModeId;
  arena: ArenaConfig;
  physics: PhysicsConfig;
  visual: VisualConfig;
  audio: AudioConfig;
  exportConfig: ExportConfig;
  objects: SceneObject[];
  updatedAt: number;
}

export interface SimulationStats {
  activeBalls: number;
  frozenBalls: number;
  totalSpawned: number;
  totalCollisions: number;
  totalDestroyed: number;
  ringsBroken: number;
  totalRings: number;
  targetsHit: number;
  totalTargets: number;
  nextTargetOrder: number;
  blocksRemaining: number;
  totalBlocks: number;
  paintCoveragePct: number;
  linesCount: number;
  portalsLeft: number;
  ballsCollected: number;
  comboCount: number;
  levelComplete: boolean;
}

/** Everything the camera and the counter need; never read by the physics. */
export interface StageEffects {
  kickX: number;
  kickY: number;
  kickVx: number;
  kickVy: number;
  zoom: number;
  zoomVelocity: number;
  /** Slow camera move that follows the arena when it shrinks (1 = whole frame). */
  focus: number;
  flash: number;
  pulse: number;
  counterPunch: number;
  /** Counter value of the previous frame, so a change can be shown with a punch. */
  counterKey: string;
}

export interface SimulationState {
  frame: number;
  tick: number;
  timeSec: number;
  rngState: number;
  fxRngState: number;
  /** False in headless runs (analysis): same physics, no visuals. */
  effects: boolean;
  timeScale: number;
  slowUntil: number;
  slowScale: number;
  round: number;
  roundStart: number;
  phase: 'play' | 'finale';
  phaseSince: number;
  /** Output times at which the steps of the round should happen. */
  schedule: number[];
  finaleAt: number;
  balls: BallEntity[];
  objects: LiveObject[];
  particles: Particle[];
  paintStrokes: PaintStroke[];
  paintEpoch: number;
  paintGrid: Uint8Array | null;
  paintGridSize: number;
  paintGridTotalCells: number;
  paintGridFilledCells: number;
  bounceLines: BounceLine[];
  echoes: GrowEcho[];
  soundEvents: SoundEvent[];
  pendingEvents: SoundEvent[];
  finales: number[];
  breaks: number[];
  nextBallId: number;
  spawnAccumulator: number;
  /** Output time at which the last ball left, -1 while there are balls. */
  emptySince: number;
  /** Finale steps that follow one another: strings letting go, frozen balls popping. */
  chainIndex: number;
  melody: number;
  melodyDirection: number;
  comboTimer: number;
  colorTime: number;
  stage: StageEffects;
  stats: SimulationStats;
}

export interface GameModeDefinition {
  id: GameModeId;
  name: string;
  shortDesc: string;
  look: LookId;
  hookText: string;
  defaultDuration: number;
  /** Comfortable length of one round, used to split longer clips. */
  roundSec: number;
  arena: Partial<ArenaConfig>;
  physics: Partial<PhysicsConfig>;
  visual?: Partial<VisualConfig>;
}

export const WORLD_WIDTH = 1080;
export const WORLD_HEIGHT = 1920;
export const ARENA_X = 540;
export const ARENA_Y = 960;

export function getExportDimensions(config: ExportConfig): { width: number; height: number } {
  const base = config.resolution === '1080p' ? 1080 : 720;
  if (config.aspectRatio === '9:16') {
    return { width: base, height: Math.round((base * 16) / 9) };
  }
  if (config.aspectRatio === '16:9') {
    return { width: Math.round((base * 16) / 9), height: base };
  }
  return { width: base, height: base };
}
