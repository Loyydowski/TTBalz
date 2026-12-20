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
  | 'math'
  | 'portal';

export type VisualStyleId = 'neon' | 'minimal' | 'glass' | 'retro' | 'sunset';

export type BackgroundStyleId = 'solid' | 'gradient' | 'radial' | 'grid' | 'pulse';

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

export interface SceneObject {
  id: string;
  type: SceneObjectType;
  label: string;
  x: number; // Logical canvas coordinates (0..1080)
  y: number; // Logical canvas coordinates (0..1920)
  width: number;
  height: number;
  angle: number; // radians
  color: string;
  elasticity: number; // 0.1..1.4
  rotationSpeed?: number; // rad/sec for spinner or ring
  // Ring specific
  radius?: number;
  gapAngle?: number; // radians opening size (0 = closed ring)
  gapCenter?: number; // radians center of opening
  thickness?: number;
  // Portal specific
  portalPairId?: string;
  portalRole?: 'a' | 'b';
  // Math gate specific
  mathOp?: MathOperation;
  mathValue?: number;
  // Shatter block specific
  hp?: number;
  maxHp?: number;
  // Target specific
  points?: number;
  targetHitCount?: number;
  // Emitter specific
  emitterCount?: number;
  emitterSpeed?: number;
  emitterSpread?: number;
  // Dynamic runtime flags (stored in scene template as defaults)
  enabled?: boolean;
}

export interface BallEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  color: string;
  hue: number;
  age: number;
  bounces: number;
  portalCooldown: number;
  gateCooldown: number;
  hitFlash: number;
  trail: Array<{ x: number; y: number; r: number }>;
  alive: boolean;
  value: number; // Used in Math mode
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'shard' | 'ring' | 'paint';
  angle: number;
  spin: number;
}

export interface PaintMark {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

export interface PhysicsConfig {
  ballSize: number; // px (8..60)
  ballSpeed: number; // px/s (100..1600)
  ballAcceleration: number; // multiplier per second (0..0.5)
  gravity: number; // px/s^2 (-1500..2500)
  bounceForce: number; // multiplier (0.5..1.35)
  friction: number; // 0..0.3
  elasticity: number; // 0.3..1.2
  numberOfBalls: number; // initial balls (1..120)
  ballMass: number; // 0.2..5
  collisionSensitivity: number; // 0.5..1.5
  spawnRate: number; // balls/sec (0..12)
  objectDensity: number; // multiplier (0.5..2.0)
  simulationSpeed: number; // 0.25..2.5
  maxBalls: number; // performance cap (50..800)
  seed: number;
  // Mode-specific tweaks
  growRate: number; // px per bounce in Grow mode
  multiplyFactor: number; // balls spawned per trigger in Multiply mode
  maxBallRadius: number;
  portalBoost: number; // exit speed multiplier
  deterministic: boolean;
}

export interface VisualConfig {
  style: VisualStyleId;
  backgroundStyle: BackgroundStyleId;
  backgroundColor: string;
  backgroundColor2: string;
  ballPalette: string[];
  obstacleColor: string;
  accentColor: string;
  borderWidth: number;
  glowIntensity: number; // 0..2
  motionBlur: number; // 0..0.85
  trailLength: number; // 0..32
  particleIntensity: number; // 0..2
  screenShake: number; // 0..2
  collisionFlash: number; // 0..1
  colorTransitionSpeed: number; // 0..2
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

export interface AudioConfig {
  enabled: boolean;
  masterVolume: number; // 0..1
  scale: 'pentatonic' | 'major' | 'minor' | 'chromatic' | 'marimba';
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
  pitchIndex: number; // 0..24
}

export interface ExportConfig {
  aspectRatio: '9:16' | '1:1' | '16:9';
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  durationSec: number; // 10, 15, 30, 45, 60 or custom
  bitrateMbps: number; // 4..24
  includeAudio: boolean;
  quality: 'standard' | 'high' | 'ultra';
}

export interface ProjectScene {
  id: string;
  name: string;
  mode: GameModeId;
  physics: PhysicsConfig;
  visual: VisualConfig;
  audio: AudioConfig;
  exportConfig: ExportConfig;
  objects: SceneObject[];
  updatedAt: number;
}

export interface SimulationStats {
  activeBalls: number;
  totalSpawned: number;
  totalCollisions: number;
  totalDestroyed: number;
  targetsHit: number;
  totalTargets: number;
  blocksRemaining: number;
  comboCount: number;
  score: number;
  levelComplete: boolean;
}

export interface SimulationState {
  frame: number;
  timeSec: number;
  rngState: number;
  balls: BallEntity[];
  objects: SceneObject[];
  particles: Particle[];
  paintMarks: PaintMark[];
  soundEvents: SoundEvent[];
  pendingEvents: SoundEvent[]; // Events from the most recent step
  nextBallId: number;
  spawnAccumulator: number;
  shakeAmount: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  bgPulse: number;
  hueShift: number;
  comboTimer: number;
  objectFlashes: Record<string, number>;
  stats: SimulationStats;
}

export interface GameModeDefinition {
  id: GameModeId;
  name: string;
  shortDesc: string;
  accent: string;
  defaultDuration: number;
  createScene: () => {
    physics: Partial<PhysicsConfig>;
    visual: Partial<VisualConfig>;
    objects: SceneObject[];
  };
}

export const WORLD_WIDTH = 1080;
export const WORLD_HEIGHT = 1920;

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
