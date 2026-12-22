import {
  aimLaunch,
  breaksThrough,
  buildSchedule,
  CELEBRATION_SEC,
  crackSpread,
  finaleAfter,
  paceOf,
  paintGoal,
  steer,
} from './director';
import {
  emitArcShards,
  emitBricks,
  emitConfetti,
  emitDots,
  emitSparks,
  emitWave,
  kick,
  punch,
  ringHit,
  updateEffects,
} from './effects';
import { clamp, probeRing, TAU, wrapAngle } from './rings';
import { hashSeed, nextRandom, randomRange } from './rng';
import {
  ARENA_X,
  ARENA_Y,
  AudioCategory,
  BallEntity,
  LiveObject,
  ProjectScene,
  RingSegment,
  SceneObject,
  SimulationState,
  SoundEvent,
  Tint,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

/** Physics runs at a fixed rate, so a 30 fps and a 60 fps export show the same bounces. */
export const TICK_RATE = 240;
const TICK = 1 / TICK_RATE;
const MAX_SPEED = 2400;
const DEG = Math.PI / 180;
/** Flatter exits make a ball crawl along the wall, so they are opened up. */
const FLATTEST_EXIT = 58 * DEG;
const EXIT_JITTER = 3 * DEG;
const PAINT_GRID = 96;

type Rng = { value: number };

/* ---------- Sound events ---------- */

function pushSound(
  state: SimulationState,
  category: AudioCategory,
  intensity: number,
  pitchIndex: number,
  x: number
): void {
  let same = 0;
  for (const ev of state.pendingEvents) if (ev.category === category) same++;
  if (same >= 3) return;
  const event: SoundEvent = {
    frame: state.frame,
    timeSec: state.timeSec,
    category,
    intensity: clamp(intensity, 0.05, 1),
    pitchIndex: Math.round(clamp(pitchIndex, 0, 20)),
    pan: clamp((x - ARENA_X) / ARENA_X, -1, 1),
  };
  state.pendingEvents.push(event);
  if (state.soundEvents.length < 8000) state.soundEvents.push(event);
}

/** Bounces climb the scale and come back down, and the whole line rises towards the finale. */
function nextNote(state: SimulationState, scene: ProjectScene): number {
  const note = state.melody;
  state.melody += state.melodyDirection;
  if (state.melody >= 9 || state.melody <= 0) {
    state.melody = clamp(state.melody, 0, 9);
    state.melodyDirection = state.melody === 0 ? 1 : -1;
  }
  return note + Math.round(roundProgress(state, scene) * 5);
}

/** 0 at the start of a round, 1 at its finale. */
export function roundProgress(state: SimulationState, scene: ProjectScene): number {
  const { stats } = state;
  switch (scene.mode) {
    case 'classic':
      return stats.totalRings > 0 ? stats.ringsBroken / stats.totalRings : 0;
    case 'target':
    case 'color':
    case 'portal':
      return stats.totalTargets > 0 ? stats.targetsHit / stats.totalTargets : 0;
    case 'shatter':
      return stats.totalRings > 0 ? stats.ringsBroken / stats.totalRings : 0;
    case 'paint':
      return stats.paintCoveragePct / 100;
    case 'grow': {
      const ball = state.balls[0];
      return ball ? clamp((ball.radius - scene.physics.ballSize) / Math.max(1, scene.physics.maxBallRadius), 0, 1) : 1;
    }
    default:
      return clamp((state.timeSec - state.roundStart) / Math.max(1, state.finaleAt - state.roundStart), 0, 1);
  }
}

/* ---------- Start of a run and of a round ---------- */

function toLive(o: SceneObject): LiveObject {
  const radius = o.radius ?? 0;
  return {
    ...o,
    broken: false,
    hp: o.maxHp ?? o.hp,
    targetHitCount: 0,
    ...(o.segments
      ? { segments: o.segments.map((s) => ({ ...s, broken: false, flash: 0, hp: s.maxHp, usesLeft: s.maxUses })) }
      : {}),
    liveRadius: radius,
    lastRadius: radius,
    restRadius: radius,
    radiusVelocity: 0,
    depth: 0.35,
    passed: false,
    flash: 0,
    hits: [],
  };
}

function setRingDepths(rings: LiveObject[], inner: number, outer: number): void {
  for (const ring of rings) {
    ring.depth = outer - inner > 1 ? clamp((ring.liveRadius - inner) / (outer - inner), 0, 1) : 0.35;
  }
}

const isRing = (o: SceneObject) => o.type === 'ring' && o.enabled !== false;
const isEmitter = (o: SceneObject) => o.type === 'ball_emitter' && o.enabled !== false;

function mainRing(state: SimulationState): LiveObject | undefined {
  return state.objects.find((o) => isRing(o) && !o.broken);
}

function spawnBall(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  x: number,
  y: number,
  vx: number,
  vy: number,
  hold = 0
): BallEntity | null {
  if (state.balls.length >= scene.physics.maxBalls) return null;
  const { gravity, ballSize, ballSpeed, freezeTimeSec } = scene.physics;
  const speed = Math.hypot(vx, vy);
  const energy = 0.5 * speed * speed - gravity * (y - ARENA_Y);
  const ball: BallEntity = {
    id: state.nextBallId++,
    x,
    y,
    vx,
    vy,
    radius: ballSize,
    energy,
    baseEnergy: scene.mode === 'math' ? energy : 0.5 * ballSpeed * ballSpeed,
    tint: 0,
    hue: 0,
    age: 0,
    bounces: 0,
    hold,
    portalCooldown: 0,
    gateCooldown: 0,
    hitFlash: 0,
    squashX: 0,
    squashY: 1,
    squashAge: 9,
    squashAmount: 0,
    trail: [],
    alive: true,
    frozen: false,
    frozenAge: 0,
    escaped: false,
    ...(scene.mode === 'accumulation' ? { timeLeft: freezeTimeSec, maxTime: freezeTimeSec } : {}),
  };
  if (scene.mode === 'multiply' || scene.mode === 'math' || scene.physics.numberOfBalls > 1) {
    ball.tint = Math.floor(nextRandom(rng) * 4);
  }
  state.balls.push(ball);
  state.stats.totalSpawned++;
  return ball;
}

function launchFrom(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  emitter: SceneObject | undefined,
  hold: number,
  at?: [number, number]
): BallEntity | null {
  const spread = emitter?.emitterSpread ?? TAU;
  const angle =
    spread >= TAU * 0.98 ? nextRandom(rng) * TAU : Math.PI / 2 + randomRange(rng, -spread / 2, spread / 2);
  // Emitters of the mode follow the speed control; added ones can have their own speed.
  const speed = emitter?.emitterSpeed ?? scene.physics.ballSpeed;
  const x = at?.[0] ?? emitter?.x ?? ARENA_X;
  const y = at?.[1] ?? emitter?.y ?? ARENA_Y;
  const ball = spawnBall(state, scene, rng, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, hold);
  if (!ball) return null;
  if (emitter && scene.mode !== 'math') ball.baseEnergy = 0.5 * speed * speed;
  if (scene.mode === 'color') ball.tint = pickColor(state, rng, ball.tint);
  if (spread >= TAU * 0.98) aimLaunch(state, scene, ball);
  return ball;
}

function initPaintGrid(state: SimulationState, scene: ProjectScene): void {
  state.paintStrokes = [];
  state.paintEpoch++;
  state.paintGridFilledCells = 0;
  state.stats.paintCoveragePct = 0;
  if (scene.mode !== 'paint') return;
  const size = PAINT_GRID;
  state.paintGrid = new Uint8Array(size * size);
  state.paintGridSize = size;
  let total = 0;
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      if (Math.hypot((gx + 0.5) / size - 0.5, (gy + 0.5) / size - 0.5) <= 0.5) total++;
    }
  }
  state.paintGridTotalCells = total;
}

function startRound(state: SimulationState, scene: ProjectScene, rng: Rng, round: number): void {
  state.round = round;
  state.phase = 'play';
  state.phaseSince = state.timeSec;
  state.roundStart = state.timeSec;
  state.finaleAt = finaleAfter(scene, state.timeSec);
  state.objects = scene.objects.map(toLive);
  state.balls = [];
  state.bounceLines = [];
  state.echoes = [];
  state.chainIndex = 0;
  state.emptySince = -1;
  state.melody = 0;
  state.melodyDirection = 1;
  state.spawnAccumulator = 0;

  const rings = state.objects.filter(isRing);
  const radii = rings.map((r) => r.radius ?? 0);
  setRingDepths(rings, Math.min(...radii), Math.max(...radii));

  // The numbers in Target are dealt out anew every round.
  if (scene.mode === 'target') {
    for (const ring of rings) {
      const numbered = ring.segments?.filter((s) => s.orderNumber !== undefined) ?? [];
      for (let i = numbered.length - 1; i > 0; i--) {
        const j = Math.floor(nextRandom(rng) * (i + 1));
        [numbered[i].orderNumber, numbered[j].orderNumber] = [numbered[j].orderNumber, numbered[i].orderNumber];
      }
    }
  }

  const segments = rings.flatMap((r) => r.segments ?? []);
  const blocks = state.objects.filter((o) => o.type === 'shatter_block' && o.enabled !== false).length;
  const bricks = scene.mode === 'shatter' ? segments.filter((s) => !s.isPortal).length : 0;
  const pairs = segments.filter((s) => s.portalRole === 'a');
  Object.assign(state.stats, {
    ringsBroken: 0,
    totalRings: rings.length,
    targetsHit: 0,
    totalTargets:
      scene.mode === 'portal'
        ? pairs.reduce((sum, s) => sum + (s.maxUses ?? 1), 0)
        : scene.mode === 'color'
          ? segments.length
          : segments.filter((s) => s.orderNumber !== undefined).length ||
            state.objects.filter((o) => o.type === 'target' && o.enabled !== false && o.points !== 0).length,
    nextTargetOrder: 1,
    blocksRemaining: blocks + bricks,
    totalBlocks: blocks + bricks,
    linesCount: 0,
    portalsLeft: pairs.length,
    ballsCollected: 0,
    frozenBalls: 0,
    comboCount: 0,
    levelComplete: false,
  });
  initPaintGrid(state, scene);
  state.schedule = buildSchedule(state, scene, rng);

  // A new round takes a short breath, the first frame of a clip moves at once.
  const hold = round > 0 ? 0.35 : 0;
  const emitters = state.objects.filter(isEmitter);
  const count = clamp(Math.round(scene.physics.numberOfBalls), 1, scene.physics.maxBalls);
  for (let i = 0; i < count; i++) {
    const emitter = emitters[i % Math.max(1, emitters.length)];
    const ball = launchFrom(state, scene, rng, emitter, hold);
    if (!ball) break;
    if (count > 1 && scene.mode !== 'math') {
      ball.x += randomRange(rng, -20, 20);
      ball.y += randomRange(rng, -20, 20);
    }
  }
}

export interface SimulationOptions {
  /** False skips trails and particles; the physics is the same. */
  effects?: boolean;
}

export function createInitialSimulation(scene: ProjectScene, options: SimulationOptions = {}): SimulationState {
  const seed = hashSeed(scene.physics.seed);
  const rng = { value: seed };
  const state: SimulationState = {
    frame: 0,
    tick: 0,
    timeSec: 0,
    rngState: seed,
    fxRngState: hashSeed(seed ^ 0x5bd1e995),
    effects: options.effects ?? true,
    timeScale: 1,
    slowUntil: -1,
    slowScale: 1,
    round: 0,
    roundStart: 0,
    phase: 'play',
    phaseSince: 0,
    schedule: [],
    finaleAt: 0,
    balls: [],
    objects: [],
    particles: [],
    paintStrokes: [],
    paintEpoch: 0,
    paintGrid: null,
    paintGridSize: 0,
    paintGridTotalCells: 0,
    paintGridFilledCells: 0,
    bounceLines: [],
    echoes: [],
    soundEvents: [],
    pendingEvents: [],
    finales: [],
    breaks: [],
    nextBallId: 1,
    spawnAccumulator: 0,
    emptySince: -1,
    chainIndex: 0,
    melody: 0,
    melodyDirection: 1,
    comboTimer: 0,
    colorTime: 0,
    stage: {
      kickX: 0,
      kickY: 0,
      kickVx: 0,
      kickVy: 0,
      zoom: 0,
      zoomVelocity: 0,
      focus: 1,
      flash: 0,
      pulse: 0,
      counterPunch: 0,
      counterKey: '',
    },
    stats: {
      activeBalls: 0,
      frozenBalls: 0,
      totalSpawned: 0,
      totalCollisions: 0,
      totalDestroyed: 0,
      ringsBroken: 0,
      totalRings: 0,
      targetsHit: 0,
      totalTargets: 0,
      nextTargetOrder: 1,
      blocksRemaining: 0,
      totalBlocks: 0,
      paintCoveragePct: 0,
      linesCount: 0,
      portalsLeft: 0,
      ballsCollected: 0,
      comboCount: 0,
      levelComplete: false,
    },
  };
  startRound(state, scene, rng, 0);
  state.rngState = rng.value;
  refreshStats(state);
  return state;
}

/* ---------- Moments ---------- */

const BALL: Tint = { from: 'ball' };

function ringTint(ring: LiveObject, worldAngle: number): Tint {
  return { from: 'ring', depth: ring.depth, turn: ((((worldAngle - ring.angle) / TAU) % 1) + 1) % 1 };
}

function ballTint(scene: ProjectScene, ball: BallEntity): Tint {
  if (scene.mode === 'multiply' || scene.mode === 'math' || scene.mode === 'color') {
    return { from: 'palette', index: ball.tint };
  }
  if (scene.mode === 'paint') return { from: 'gradient', at: ball.hue };
  return BALL;
}

function slowDown(state: SimulationState, seconds: number, scale: number): void {
  state.slowUntil = Math.max(state.slowUntil, state.timeSec + seconds);
  state.slowScale = scale;
}

/** A step of the round is done: a ring broke, a target was hit. Quick successions count as a combo. */
function scoreStep(state: SimulationState, x: number): void {
  state.stats.comboCount = state.comboTimer > 0 ? state.stats.comboCount + 1 : 1;
  state.comboTimer = 1;
  if (state.stats.comboCount >= 2) pushSound(state, 'combo', 0.7, 8 + state.stats.comboCount * 2, x);
}

function triggerFinale(state: SimulationState, scene: ProjectScene, x: number, y: number): void {
  if (state.phase !== 'play') return;
  state.phase = 'finale';
  state.phaseSince = state.timeSec;
  state.chainIndex = 0;
  state.finales.push(state.timeSec);
  state.stats.levelComplete = true;
  pushSound(state, 'levelCompletion', 1, 6, x);
  slowDown(state, 0.45, 0.2);
  emitConfetti(state, scene, x, y, 110, 1500);
  emitWave(state, x, y, 20, 620, 7, 0.8, BALL);
  emitWave(state, x, y, 10, 420, 4, 0.7, BALL, 0.08);
  punch(state, 1.1);
  if (state.effects) {
    state.stage.flash = 1;
    state.stage.pulse = 1;
    state.stage.counterPunch = 1;
  }
}

/** Splits what is left of a ring into shards. */
function shatterRing(state: SimulationState, scene: ProjectScene, ring: LiveObject, exitAngle: number, power = 1): void {
  if (ring.segments && ring.segments.length > 0) {
    for (const seg of ring.segments) {
      if (seg.broken && !ring.rail) continue;
      emitArcShards(state, scene, ring, ring.angle + seg.startAngle, ring.angle + seg.endAngle, exitAngle, {
        power,
        tint: seg.colorIndex !== undefined ? () => ({ from: 'palette', index: seg.colorIndex! }) : undefined,
      });
    }
    return;
  }
  const gap = ring.gapAngle ?? 0;
  const start = ring.angle + (ring.gapCenter ?? 0) + gap / 2;
  emitArcShards(state, scene, ring, start, start + TAU - gap, exitAngle, { power });
}

function breakRing(state: SimulationState, scene: ProjectScene, ring: LiveObject, ball: BallEntity): void {
  const angle = Math.atan2(ball.y - ring.y, ball.x - ring.x);
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);
  ring.broken = true;
  state.stats.ringsBroken++;
  state.breaks.push(state.timeSec);
  pushSound(state, 'ballDestruction', 0.9, state.stats.ringsBroken, ball.x);
  scoreStep(state, ball.x);
  shatterRing(state, scene, ring, angle);
  emitWave(state, ring.x, ring.y, ring.liveRadius, 170, 4, 0.5, ringTint(ring, angle));
  emitSparks(state, scene, ball.x, ball.y, nx, ny, 14, 1000, BALL, 0.8);
  kick(state, nx, ny, 420);
  punch(state, 0.45);
  slowDown(state, 0.05, 0.14);
  if (state.effects) state.stage.pulse = Math.min(1, state.stage.pulse + 0.5);

  const rest = state.objects.filter((o) => isRing(o) && !o.broken && o.breakable);
  rest.sort((a, b) => a.liveRadius - b.liveRadius);
  // The shock runs through the rings that are left.
  rest.forEach((other, i) => ringHit(other, angle, 0.45 / (1 + i * 0.35), 0.03 + i * 0.035));
  if (scene.arena.collapse) {
    const slots = scene.objects
      .filter((o) => isRing(o) && o.breakable)
      .map((o) => o.radius ?? 0)
      .sort((a, b) => a - b);
    rest.forEach((other, i) => {
      other.restRadius = slots[i];
    });
  }
  if (rest.length === 0) triggerFinale(state, scene, ball.x, ball.y);
}

function pickColor(state: SimulationState, rng: Rng, current: number): number {
  const left = [
    ...new Set(
      state.objects.flatMap((o) =>
        isRing(o) ? (o.segments ?? []).filter((s) => !s.broken && s.colorIndex !== undefined).map((s) => s.colorIndex!) : []
      )
    ),
  ];
  const fresh = left.filter((c) => c !== current);
  const pool = fresh.length > 0 ? fresh : left;
  return pool.length > 0 ? pool[Math.floor(nextRandom(rng) * pool.length)] : current;
}

/** A segment is hit for the last time and leaves the ring. */
function clearSegment(
  state: SimulationState,
  scene: ProjectScene,
  ring: LiveObject,
  seg: RingSegment,
  contactAngle: number,
  tint?: Tint
): void {
  seg.broken = true;
  emitArcShards(state, scene, ring, ring.angle + seg.startAngle, ring.angle + seg.endAngle, contactAngle, {
    unzip: 0.03,
    power: 1.1,
    tint: tint ? () => tint : undefined,
  });
}

/* ---------- Bounces ---------- */

function squash(ball: BallEntity, nx: number, ny: number, amount: number): void {
  ball.squashX = nx;
  ball.squashY = ny;
  ball.squashAge = 0;
  ball.squashAmount = clamp(amount, 0, 1);
}

function markTrail(state: SimulationState, ball: BallEntity, cut = false): void {
  if (!state.effects) return;
  ball.trail.push({ x: ball.x, y: ball.y, t: state.timeSec, ...(cut ? { cut: true } : { bounce: true }) });
}

/** Shared marks of every hard contact: flash, squash, sparks, sound. */
function feelImpact(
  state: SimulationState,
  scene: ProjectScene,
  ball: BallEntity,
  nx: number,
  ny: number,
  impact: number,
  source: LiveObject | null,
  loudness = 1
): number {
  const strength = clamp(impact / 1100, 0.12, 1);
  ball.bounces++;
  ball.hitFlash = 1;
  state.stats.totalCollisions++;
  squash(ball, nx, ny, strength);
  markTrail(state, ball);
  if (source) source.flash = 1;
  const note = nextNote(state, scene);
  pushSound(state, 'wallBounce', (0.3 + strength * 0.7) * loudness, note, ball.x);
  const x = ball.x - nx * ball.radius;
  const y = ball.y - ny * ball.radius;
  emitSparks(state, scene, x, y, nx, ny, 3 + strength * 7, 260 + impact * 0.55, ballTint(scene, ball));
  kick(state, -nx, -ny, 90 * strength * Math.min(1.6, ball.radius / 22));
  return note;
}

/** Speed a ball should have at its current height. */
function speedAt(scene: ProjectScene, ball: BallEntity): number {
  const floor = scene.physics.ballSpeed * 0.32;
  const kinetic = ball.energy + scene.physics.gravity * (ball.y - ARENA_Y);
  return clamp(Math.sqrt(Math.max(floor * floor, 2 * kinetic)), 0, MAX_SPEED);
}

function restitution(scene: ProjectScene, obj: SceneObject | null): number {
  return clamp(scene.physics.elasticity * (obj?.elasticity ?? 1), 0.1, 1.2);
}

/**
 * Reflects a ball off a surface that moves with (wallVx, wallVy). With full elasticity the ball
 * keeps its energy for good; below that it loses some at every bounce.
 */
function reflect(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  ball: BallEntity,
  nx: number,
  ny: number,
  wallVx: number,
  wallVy: number,
  e: number,
  lively: LiveObject | null
): number {
  const rvx = ball.vx - wallVx;
  const rvy = ball.vy - wallVy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  const vt = (rvy * nx - rvx * ny) * (1 - clamp(scene.physics.friction, 0, 0.35));
  const gravity = scene.physics.gravity;

  let speed: number;
  if (e >= 0.995) {
    ball.baseEnergy *= e * e;
    ball.energy += (ball.baseEnergy - ball.energy) * 0.35;
    speed = Math.min(MAX_SPEED, speedAt(scene, ball) * paceOf(state, scene));
  } else {
    const kinetic = 0.5 * (e * e * vn * vn + vt * vt);
    const floor = scene.physics.ballSpeed * 0.22;
    speed = Math.max(floor, Math.sqrt(2 * kinetic));
    ball.energy = 0.5 * speed * speed - gravity * (ball.y - ARENA_Y);
    ball.baseEnergy = ball.energy;
  }

  let angle = Math.atan2(vt, -vn * Math.min(1, e));
  if (lively) {
    angle = clamp(angle + randomRange(rng, -EXIT_JITTER, EXIT_JITTER), -FLATTEST_EXIT, FLATTEST_EXIT);
    angle = steer(state, scene, rng, ball, lively, nx, ny, angle, speed, FLATTEST_EXIT);
  }
  const n = Math.cos(angle) * speed;
  const t = Math.sin(angle) * speed;
  ball.vx = nx * n - ny * t;
  ball.vy = ny * n + nx * t;
  return -vn;
}

function onRingBounce(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  ball: BallEntity,
  ring: LiveObject,
  segment: RingSegment | null,
  angle: number,
  nx: number,
  ny: number,
  impact: number,
  note: number
): void {
  const strength = clamp(impact / 1100, 0.15, 1);
  ringHit(ring, angle, strength * Math.min(1.5, 0.7 + ball.radius / 60));
  if (segment) segment.flash = 1;
  if (state.phase !== 'play') return;

  switch (scene.mode) {
    case 'lines': {
      state.bounceLines.push({
        ringId: ring.id,
        angle: angle - ring.angle,
        x: ball.x - nx * ball.radius,
        y: ball.y - ny * ball.radius,
        hue: 0,
        pitch: note,
        age: 0,
        released: -1,
      });
      state.stats.linesCount = state.bounceLines.length;
      const enough = scene.physics.directed ? state.timeSec >= state.finaleAt : state.bounceLines.length >= 48;
      if (enough) triggerFinale(state, scene, ball.x, ball.y);
      break;
    }
    case 'paint': {
      state.paintStrokes.push({
        x1: ball.x - nx * ball.radius * 0.35,
        y1: ball.y - ny * ball.radius * 0.35,
        x2: ball.x,
        y2: ball.y,
        r: ball.radius * 1.18,
        hue: ball.hue,
        splat: true,
      });
      markPaint(state, ring, ball.x, ball.y, ball.radius * 1.18);
      ball.hue = (ball.hue + 0.137) % 1;
      break;
    }
    case 'grow':
      growBall(state, scene, ball, ring, nx, ny);
      break;
    case 'target':
      if (segment && segment.orderNumber === state.stats.nextTargetOrder && !segment.broken) {
        clearSegment(state, scene, ring, segment, angle);
        state.stats.targetsHit++;
        state.stats.nextTargetOrder++;
        state.breaks.push(state.timeSec);
        pushSound(state, 'targetHit', 0.95, 3 + state.stats.targetsHit, ball.x);
        scoreStep(state, ball.x);
        emitSparks(state, scene, ball.x, ball.y, nx, ny, 12, 900, ringTint(ring, angle), 1.4);
        kick(state, -nx, -ny, 260);
        slowDown(state, 0.03, 0.2);
        if (state.stats.targetsHit >= state.stats.totalTargets) openRing(state, scene, ring, ball, angle);
      }
      break;
    case 'color':
      if (segment && !segment.broken && segment.colorIndex === ball.tint) {
        const tint: Tint = { from: 'palette', index: ball.tint };
        clearSegment(state, scene, ring, segment, angle, tint);
        state.stats.targetsHit++;
        state.breaks.push(state.timeSec);
        pushSound(state, 'targetHit', 0.95, 3 + state.stats.targetsHit, ball.x);
        scoreStep(state, ball.x);
        emitSparks(state, scene, ball.x, ball.y, nx, ny, 14, 900, tint, 1.4);
        kick(state, -nx, -ny, 260);
        slowDown(state, 0.03, 0.2);
        ball.tint = pickColor(state, rng, ball.tint);
        if (state.stats.targetsHit >= state.stats.totalTargets) openRing(state, scene, ring, ball, angle);
      }
      break;
    case 'shatter':
      if (segment && !segment.isPortal) hitBrick(state, scene, rng, ball, ring, segment, angle, nx, ny, note);
      break;
    default:
      break;
  }
}

/** The brick takes the blow and the crack may run on to its neighbours. */
function hitBrick(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  ball: BallEntity,
  ring: LiveObject,
  segment: RingSegment,
  angle: number,
  nx: number,
  ny: number,
  note: number
): void {
  const segments = ring.segments!;
  const index = segments.indexOf(segment);
  const hit = [segment];
  const spread = crackSpread(state, scene);
  for (const side of [1, -1]) {
    for (let step = 1; step <= 3 && nextRandom(rng) < spread; step++) {
      const next = segments[(index + side * step + segments.length * 3) % segments.length];
      if (next.broken || hit.includes(next)) break;
      hit.push(next);
    }
  }
  let gone = 0;
  for (const brick of hit) {
    brick.hp -= 1;
    brick.flash = 1;
    if (brick.hp > 0) continue;
    clearSegment(state, scene, ring, brick, angle);
    gone++;
  }
  if (gone === 0) return;
  state.stats.blocksRemaining = Math.max(0, state.stats.blocksRemaining - gone);
  pushSound(state, 'ballDestruction', clamp(0.4 + gone * 0.12, 0, 0.9), note, ball.x);
  kick(state, -nx, -ny, 80 + gone * 40);
}

/** Every task on the ring is done, so it gives way and the ball flies out. */
function openRing(state: SimulationState, scene: ProjectScene, ring: LiveObject, ball: BallEntity, angle: number): void {
  ring.broken = true;
  shatterRing(state, scene, ring, angle, 1.2);
  ball.vx = -ball.vx;
  ball.vy = -ball.vy;
  triggerFinale(state, scene, ball.x, ball.y);
}

function growBall(
  state: SimulationState,
  scene: ProjectScene,
  ball: BallEntity,
  ring: LiveObject,
  nx: number,
  ny: number
): void {
  const { growRate, maxBallRadius, ballSize, directed } = scene.physics;
  const room = ring.liveRadius - (ring.thickness ?? 12) * 0.5;
  const full = Math.max(ballSize + 1, Math.min(maxBallRadius, room - 2));
  let gain = growRate;
  if (directed) {
    const at = clamp((state.timeSec - state.roundStart) / (state.finaleAt - state.roundStart), 0, 1);
    const wanted = ballSize + (full - 24 - ballSize) * at ** 1.25;
    gain *= clamp(1 + (wanted - ball.radius) / (growRate * 4), 0.04, 2.6);
  }
  ball.radius = Math.min(full, ball.radius + gain);
  const dist = Math.max(0, room - ball.radius);
  ball.x = ring.x - nx * dist;
  ball.y = ring.y - ny * dist;
  if (state.effects) {
    state.echoes.push({ x: ball.x, y: ball.y, r: ball.radius, hue: roundProgress(state, scene), age: 0 });
    if (state.echoes.length > 60) state.echoes.shift();
  }
  if (ball.radius >= full - 0.5) {
    ball.alive = false;
    ring.broken = true;
    shatterRing(state, scene, ring, Math.atan2(-ny, -nx), 1.4);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      emitConfetti(state, scene, ball.x + Math.cos(a) * ball.radius * 0.6, ball.y + Math.sin(a) * ball.radius * 0.6, 22, 900);
    }
    emitDots(state, scene, ball.x, ball.y, 90, 1500, 26, BALL);
    triggerFinale(state, scene, ring.x, ring.y);
  }
}

/* ---------- Rings ---------- */

function teleport(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  ball: BallEntity,
  ring: LiveObject,
  from: RingSegment
): boolean {
  const twin = ring.segments!.find(
    (s) => s.isPortal && !s.broken && s.portalPairId === from.portalPairId && s.portalRole !== from.portalRole
  );
  if (!twin) return false;
  const tint: Tint =
    from.colorIndex !== undefined ? { from: 'palette', index: from.colorIndex } : { from: 'fixed', color: from.color };
  const speed = Math.min(MAX_SPEED, Math.max(520, Math.hypot(ball.vx, ball.vy)) * scene.physics.portalBoost);
  const out = (twin.startAngle + twin.endAngle) / 2 + ring.angle;
  const distance = ring.liveRadius - (ring.thickness ?? 18) * 0.5 - ball.radius - 1;
  const cos = Math.cos(out);
  const sin = Math.sin(out);

  const inAngle = Math.atan2(ball.y - ring.y, ball.x - ring.x);
  emitSparks(state, scene, ball.x, ball.y, -Math.cos(inAngle), -Math.sin(inAngle), 10, 700, tint, 1.2);
  emitWave(state, ball.x, ball.y, ball.radius, 70, 5, 0.32, tint);
  ringHit(ring, inAngle, 0.8);
  markTrail(state, ball);
  ball.x = ring.x + cos * distance;
  ball.y = ring.y + sin * distance;
  markTrail(state, ball, true);
  ball.energy = 0.5 * speed * speed - scene.physics.gravity * (ball.y - ARENA_Y);
  state.stats.targetsHit++;
  state.breaks.push(state.timeSec);
  if (typeof from.usesLeft === 'number') {
    from.usesLeft = Math.max(0, from.usesLeft - 1);
    twin.usesLeft = from.usesLeft;
    if (from.usesLeft === 0) {
      clearSegment(state, scene, ring, from, inAngle, tint);
      clearSegment(state, scene, ring, twin, out, tint);
      state.stats.portalsLeft = Math.max(0, state.stats.portalsLeft - 1);
      pushSound(state, 'ballDestruction', 0.9, 6, ball.x);
      scoreStep(state, ball.x);
      slowDown(state, 0.05, 0.16);
    }
  }
  const angle = steer(state, scene, rng, ball, ring, -cos, -sin, randomRange(rng, -0.5, 0.5), speed, FLATTEST_EXIT);
  const n = Math.cos(angle) * speed;
  const t = Math.sin(angle) * speed;
  ball.vx = -cos * n + sin * t;
  ball.vy = -sin * n - cos * t;
  ball.portalCooldown = 0.12;
  ball.bounces++;
  squash(ball, -cos, -sin, 0.9);
  from.flash = 1;
  twin.flash = 1;
  ringHit(ring, out, 1);
  emitSparks(state, scene, ball.x, ball.y, -cos, -sin, 14, 900, tint, 0.9);
  emitWave(state, ball.x, ball.y, ball.radius, 90, 5, 0.36, tint);
  kick(state, -cos, -sin, 200);
  pushSound(state, 'portalTeleportation', 0.9, 3 + state.stats.targetsHit, ball.x);
  return true;
}

function onEscape(state: SimulationState, scene: ProjectScene, rng: Rng, ball: BallEntity, ring: LiveObject): void {
  const angle = Math.atan2(ball.y - ring.y, ball.x - ring.x);
  if (ring.breakable) {
    breakRing(state, scene, ring, ball);
    return;
  }
  if (scene.mode === 'multiply' && ring.role === 'arena' && state.phase === 'play') {
    const outer = !state.objects.some((o) => isRing(o) && !o.broken && o.liveRadius > ring.liveRadius);
    if (outer) ball.escaped = true;
    const extra = clamp(Math.round(scene.physics.multiplyFactor), 1, 8);
    const emitter = state.objects.find(isEmitter);
    const x = emitter?.x ?? ring.x;
    const y = emitter?.y ?? ring.y;
    const start = nextRandom(rng) * TAU;
    for (let k = 0; k < extra; k++) {
      const a = start + (k / extra) * TAU;
      const speed = scene.physics.ballSpeed * 0.8;
      const born = spawnBall(state, scene, rng, x + Math.cos(a) * 6, y + Math.sin(a) * 6, Math.cos(a) * speed, Math.sin(a) * speed);
      if (born) squash(born, Math.cos(a), Math.sin(a), 0.6);
    }
    emitWave(state, x, y, 8, 90, 5, 0.35, BALL);
    pushSound(state, 'ballMultiplication', 0.8, nextNote(state, scene) + 2, x);
    state.breaks.push(state.timeSec);
    ring.passed = true;
    refreshStats(state);
    if (state.stats.activeBalls >= scene.physics.maxBalls * 0.96 || state.balls.length >= scene.physics.maxBalls) {
      for (const other of state.objects) {
        if (isRing(other) && !other.broken) {
          other.broken = true;
          shatterRing(state, scene, other, angle, 1.5);
        }
      }
      for (const other of state.balls) {
        const dx = other.x - ring.x;
        const dy = other.y - ring.y;
        const d = Math.hypot(dx, dy) || 1;
        const push = 1100 + 500 * (d / ring.liveRadius);
        other.vx = other.vx * 0.3 + (dx / d) * push;
        other.vy = other.vy * 0.3 + (dy / d) * push;
      }
      triggerFinale(state, scene, ring.x, ring.y);
    }
    return;
  }
  if (ring.passed && scene.mode !== 'accumulation') return;
  ring.passed = true;

  if (scene.mode === 'shatter' && ring.role === 'arena') {
    state.stats.ringsBroken++;
    state.breaks.push(state.timeSec);
    scoreStep(state, ball.x);
    const outer = !state.objects.some((o) => isRing(o) && o.role === 'arena' && (o.radius ?? 0) > (ring.radius ?? 0));
    if (outer) {
      // Nothing holds the walls together any more.
      for (const wall of state.objects) {
        if (isRing(wall) && wall.role === 'arena') {
          shatterRing(state, scene, wall, angle, 0.8);
          wall.broken = true;
        }
      }
      triggerFinale(state, scene, ball.x, ball.y);
    }
    return;
  }
  if ((scene.mode === 'accumulation' || scene.mode === 'portal') && ring.role === 'arena') {
    ball.escaped = true;
    if (state.phase === 'play') {
      ring.broken = true;
      shatterRing(state, scene, ring, angle, 1.1);
      state.breaks.push(state.timeSec);
      triggerFinale(state, scene, ball.x, ball.y);
    }
    return;
  }
  pushSound(state, 'levelCompletion', 0.7, 6, ball.x);
  emitSparks(state, scene, ball.x, ball.y, Math.cos(angle), Math.sin(angle), 12, 900, ringTint(ring, angle), 0.9);
}

function collideRing(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  ball: BallEntity,
  ring: LiveObject,
  prevX: number,
  prevY: number
): void {
  const R = ring.liveRadius;
  const half = (ring.thickness ?? 12) * 0.5;
  const reach = half + ball.radius;
  const dx = ball.x - ring.x;
  const dy = ball.y - ring.y;
  const dist = Math.hypot(dx, dy);
  if (dist < R - reach || dist > R + reach || dist < 1e-6) return;

  const angle = Math.atan2(dy, dx);
  const spin = ring.rotationSpeed ?? 0;
  const probe = probeRing(ring, angle - ring.angle);
  const radialX = dx / dist;
  const radialY = dy / dist;

  if (probe.solid) {
    const inside = dist < R;
    const side = inside ? -1 : 1;
    const nx = radialX * side;
    const ny = radialY * side;
    if (probe.segment && !probe.segment.isPortal && scene.mode === 'shatter' && breaksThrough(state, scene)) {
      probe.segment.hp = 1;
      hitBrick(state, scene, rng, ball, ring, probe.segment, angle, nx, ny, nextNote(state, scene));
      return;
    }
    ball.x = ring.x + radialX * (R + side * reach);
    ball.y = ring.y + radialY * (R + side * reach);
    const segment = probe.segment;
    if (segment?.isPortal && inside && !segment.broken && ball.portalCooldown <= 0) {
      if (teleport(state, scene, rng, ball, ring, segment)) return;
    }
    const wallVx = radialX * ring.radiusVelocity;
    const wallVy = radialY * ring.radiusVelocity;
    const lively = inside || scene.mode === 'shatter' ? ring : null;
    const impact = reflect(state, scene, rng, ball, nx, ny, wallVx, wallVy, restitution(scene, ring), lively);
    if (impact > 0) {
      const note = feelImpact(state, scene, ball, nx, ny, impact, ring);
      onRingBounce(state, scene, rng, ball, ring, segment, angle, nx, ny, impact, note);
    }
    return;
  }

  // In an opening the rounded ends of the wall are still in the way.
  if (probe.edges) {
    for (const edge of probe.edges) {
      const world = edge + ring.angle;
      const ex = ring.x + Math.cos(world) * R;
      const ey = ring.y + Math.sin(world) * R;
      const gx = ball.x - ex;
      const gy = ball.y - ey;
      const d = Math.hypot(gx, gy);
      if (d >= reach || d < 1e-6) continue;
      const nx = gx / d;
      const ny = gy / d;
      ball.x = ex + nx * reach;
      ball.y = ey + ny * reach;
      const wallVx = -Math.sin(world) * R * spin + Math.cos(world) * ring.radiusVelocity;
      const wallVy = Math.cos(world) * R * spin + Math.sin(world) * ring.radiusVelocity;
      const impact = reflect(state, scene, rng, ball, nx, ny, wallVx, wallVy, restitution(scene, ring), null);
      if (impact > 40) {
        feelImpact(state, scene, ball, nx, ny, impact, ring, 0.7);
        ringHit(ring, world, 0.4);
      }
    }
  }

  const before = Math.hypot(prevX - ring.x, prevY - ring.y);
  const after = Math.hypot(ball.x - ring.x, ball.y - ring.y);
  if (before < ring.lastRadius && after >= R && !ball.escaped) onEscape(state, scene, rng, ball, ring);
}

/* ---------- Straight obstacles ---------- */

interface Contact {
  nx: number;
  ny: number;
  impact: number;
}

function collideBox(state: SimulationState, scene: ProjectScene, ball: BallEntity, obj: LiveObject): Contact | null {
  const cos = Math.cos(obj.angle);
  const sin = Math.sin(obj.angle);
  const dx = ball.x - obj.x;
  const dy = ball.y - obj.y;
  const localX = dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;
  const hw = obj.width * 0.5;
  const hh = obj.height * 0.5;
  const ox = localX - clamp(localX, -hw, hw);
  const oy = localY - clamp(localY, -hh, hh);
  const d2 = ox * ox + oy * oy;
  if (d2 >= ball.radius * ball.radius) return null;

  let lnx = 0;
  let lny = -1;
  let depth: number;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    lnx = ox / d;
    lny = oy / d;
    depth = ball.radius - d;
  } else if (hw - Math.abs(localX) < hh - Math.abs(localY)) {
    lnx = localX >= 0 ? 1 : -1;
    lny = 0;
    depth = hw - Math.abs(localX) + ball.radius;
  } else {
    lny = localY >= 0 ? 1 : -1;
    depth = hh - Math.abs(localY) + ball.radius;
  }
  const nx = lnx * cos - lny * sin;
  const ny = lnx * sin + lny * cos;
  ball.x += nx * depth;
  ball.y += ny * depth;

  const spin = obj.type === 'spinner' || obj.type === 'platform' ? (obj.rotationSpeed ?? 0) : 0;
  const wallVx = -spin * (ball.y - obj.y);
  const wallVy = spin * (ball.x - obj.x);
  const impact = bounceFreely(scene, ball, nx, ny, wallVx, wallVy, restitution(scene, obj));
  if (impact > 45) {
    feelImpact(state, scene, ball, nx, ny, impact, obj, scene.mode === 'math' ? 0.5 : 1);
  }
  return { nx, ny, impact };
}

/** Plain reflection for obstacles: speed in, speed out. */
function bounceFreely(
  scene: ProjectScene,
  ball: BallEntity,
  nx: number,
  ny: number,
  wallVx: number,
  wallVy: number,
  e: number
): number {
  const rvx = ball.vx - wallVx;
  const rvy = ball.vy - wallVy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  const vt = rvy * nx - rvx * ny;
  const rub = vt * clamp(scene.physics.friction, 0, 0.35);
  ball.vx += -(1 + e) * vn * nx + rub * ny;
  ball.vy += -(1 + e) * vn * ny - rub * nx;
  return -vn;
}

function collideCircle(scene: ProjectScene, ball: BallEntity, obj: LiveObject, radius: number): Contact | null {
  const dx = ball.x - obj.x;
  const dy = ball.y - obj.y;
  const d = Math.hypot(dx, dy);
  const reach = radius + ball.radius;
  if (d >= reach) return null;
  const nx = d > 1e-4 ? dx / d : 0;
  const ny = d > 1e-4 ? dy / d : -1;
  ball.x = obj.x + nx * reach;
  ball.y = obj.y + ny * reach;
  return { nx, ny, impact: bounceFreely(scene, ball, nx, ny, 0, 0, restitution(scene, obj)) };
}

function objectTint(obj: SceneObject): Tint {
  return obj.color === 'auto' ? { from: 'ring', depth: 0.5, turn: 0 } : { from: 'fixed', color: obj.color };
}

function collideObject(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  ball: BallEntity,
  obj: LiveObject,
  prevX: number,
  prevY: number
): void {
  switch (obj.type) {
    case 'ring':
      collideRing(state, scene, rng, ball, obj, prevX, prevY);
      break;
    case 'wall':
    case 'platform':
    case 'spinner':
      if (obj.collects) {
        if (Math.abs(ball.x - obj.x) < obj.width / 2 && ball.y + ball.radius > obj.y - obj.height / 2) {
          ball.alive = false;
          obj.flash = 1;
          state.stats.ballsCollected++;
          pushSound(state, 'targetHit', 0.45, nextNote(state, scene) + 3, ball.x);
          emitDots(state, scene, ball.x, obj.y - 8, 6, 420, 9, ballTint(scene, ball));
          emitWave(state, ball.x, obj.y - 6, 4, 46, 4, 0.3, ballTint(scene, ball));
        }
        break;
      }
      collideBox(state, scene, ball, obj);
      break;
    case 'shatter_block': {
      const contact = collideBox(state, scene, ball, obj);
      if (!contact || contact.impact <= 20) break;
      obj.hp = (obj.hp ?? 1) - 1;
      if (obj.hp <= 0) {
        obj.broken = true;
        state.stats.blocksRemaining = Math.max(0, state.stats.blocksRemaining - 1);
        state.breaks.push(state.timeSec);
        pushSound(state, 'ballDestruction', 0.9, 5, ball.x);
        scoreStep(state, ball.x);
        emitBricks(state, scene, obj, objectTint(obj));
        kick(state, -contact.nx, -contact.ny, 260);
        slowDown(state, 0.03, 0.2);
      }
      break;
    }
    case 'spike': {
      const contact = collideBox(state, scene, ball, obj);
      if (!contact || contact.impact <= 20) break;
      pushSound(state, 'spikeCollision', 0.9, 2, ball.x);
      emitSparks(state, scene, ball.x, ball.y, contact.nx, contact.ny, 12, 800, { from: 'danger' }, 1.5);
      kick(state, -contact.nx, -contact.ny, 220);
      if (state.stats.activeBalls > 1) {
        ball.alive = false;
        state.stats.totalDestroyed++;
        emitDots(state, scene, ball.x, ball.y, 16, 620, ball.radius * 0.7, ballTint(scene, ball));
      }
      break;
    }
    case 'target': {
      const contact = collideCircle(scene, ball, obj, obj.radius ?? 44);
      if (!contact || contact.impact <= 20) break;
      squash(ball, contact.nx, contact.ny, clamp(contact.impact / 1100, 0.1, 1));
      obj.flash = 1;
      if (obj.points === 0) {
        // Pegs only tick.
        pushSound(state, 'wallBounce', 0.22, 6 + Math.round((obj.y - 700) / 160), ball.x);
        break;
      }
      markTrail(state, ball);
      obj.targetHitCount = (obj.targetHitCount ?? 0) + 1;
      state.stats.targetsHit++;
      state.stats.totalCollisions++;
      pushSound(state, 'targetHit', 0.92, 4 + (state.stats.targetsHit % 8), ball.x);
      emitSparks(state, scene, ball.x, ball.y, contact.nx, contact.ny, 12, 820, objectTint(obj), 1.4);
      emitWave(state, obj.x, obj.y, obj.radius ?? 44, 60, 4, 0.35, objectTint(obj));
      kick(state, -contact.nx, -contact.ny, 200);
      break;
    }
    case 'portal': {
      if (ball.portalCooldown > 0 || !obj.portalPairId) break;
      const radius = obj.radius ?? 58;
      if (Math.hypot(ball.x - obj.x, ball.y - obj.y) >= radius * 0.85) break;
      const exit = state.objects.find(
        (o) =>
          o.type === 'portal' &&
          o.id !== obj.id &&
          o.enabled !== false &&
          o.portalPairId === obj.portalPairId &&
          o.portalRole !== obj.portalRole
      );
      if (!exit) break;
      const speed = clamp(Math.hypot(ball.vx, ball.vy) * scene.physics.portalBoost, 380, MAX_SPEED);
      const out = Math.atan2(ball.vy, ball.vx) + (exit.angle - obj.angle);
      emitSparks(state, scene, ball.x, ball.y, Math.cos(out), Math.sin(out), 10, 600, objectTint(obj), 2.6);
      markTrail(state, ball);
      ball.x = exit.x + Math.cos(out) * (exit.radius ?? 58) * 0.3;
      ball.y = exit.y + Math.sin(out) * (exit.radius ?? 58) * 0.3;
      markTrail(state, ball, true);
      ball.vx = Math.cos(out) * speed;
      ball.vy = Math.sin(out) * speed;
      ball.portalCooldown = 0.35;
      obj.flash = 1;
      exit.flash = 1;
      emitWave(state, exit.x, exit.y, exit.radius ?? 58, 60, 5, 0.35, objectTint(exit));
      pushSound(state, 'portalTeleportation', 0.88, 6, ball.x);
      break;
    }
    case 'math_gate':
      passGate(state, scene, rng, ball, obj);
      break;
    default:
      break;
  }
}

function passGate(state: SimulationState, scene: ProjectScene, rng: Rng, ball: BallEntity, gate: LiveObject): void {
  if (ball.gateCooldown > 0) return;
  if (Math.abs(ball.x - gate.x) >= gate.width / 2 || Math.abs(ball.y - gate.y) >= gate.height / 2) return;
  ball.gateCooldown = 0.5;
  gate.flash = 1;
  const op = gate.mathOp ?? 'add';
  const value = Math.max(1, Math.round(gate.mathValue ?? 2));
  const breed = (count: number) => {
    for (let k = 0; k < count; k++) {
      const born = spawnBall(
        state,
        scene,
        rng,
        ball.x + randomRange(rng, -10, 10),
        ball.y + randomRange(rng, -10, 4),
        ball.vx * 0.5 + randomRange(rng, -190, 190),
        ball.vy * randomRange(rng, 0.4, 0.9)
      );
      if (!born) break;
      born.gateCooldown = 0.5;
      squash(born, 0, 1, 0.5);
    }
  };
  if (op === 'add' || op === 'mul') {
    breed(Math.min(12, op === 'add' ? value : value - 1));
    pushSound(state, 'ballMultiplication', 0.6, 5 + value, ball.x);
    emitWave(state, ball.x, ball.y, 10, 60, 4, 0.3, ballTint(scene, ball));
    return;
  }
  const dies = op === 'sub' ? nextRandom(rng) < clamp(value / 4, 0.1, 1) : nextRandom(rng) < 1 - 1 / value;
  if (dies && state.balls.length > 1) {
    ball.alive = false;
    state.stats.totalDestroyed++;
    pushSound(state, 'spikeCollision', 0.35, 3, ball.x);
    emitDots(state, scene, ball.x, ball.y, 8, 380, 9, { from: 'frozen' });
  }
}

/* ---------- Balls against balls ---------- */

const cellHead = new Map<number, number>();
let cellNext = new Int32Array(256);

function collideBalls(state: SimulationState, scene: ProjectScene, rng: Rng): void {
  const balls = state.balls;
  const n = balls.length;
  if (n < 2) return;
  if (cellNext.length < n) cellNext = new Int32Array(n * 2);
  let largest = 0;
  for (const b of balls) if (b.radius > largest) largest = b.radius;
  const cell = Math.max(24, largest * 2 + 2);
  cellHead.clear();
  const e = clamp(scene.physics.elasticity, 0.3, 1);
  for (let i = 0; i < n; i++) {
    const a = balls[i];
    const cx = Math.floor(a.x / cell);
    const cy = Math.floor(a.y / cell);
    if (a.alive && a.hold <= 0) {
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          let j = cellHead.get((cx + ox + 512) * 4096 + cy + oy + 512) ?? -1;
          while (j >= 0) {
            touchBalls(state, scene, rng, a, balls[j], e);
            j = cellNext[j];
          }
        }
      }
    }
    const key = (cx + 512) * 4096 + cy + 512;
    cellNext[i] = cellHead.get(key) ?? -1;
    cellHead.set(key, i);
  }
}

function popFrozen(state: SimulationState, scene: ProjectScene, ball: BallEntity): void {
  ball.alive = false;
  state.chainIndex++;
  pushSound(state, 'targetHit', 0.6, 2 + state.chainIndex, ball.x);
  emitDots(state, scene, ball.x, ball.y, 14, 760, ball.radius * 0.5, { from: 'frozen' });
  emitWave(state, ball.x, ball.y, ball.radius, 60, 5, 0.3, { from: 'frozen' });
}

function touchBalls(
  state: SimulationState,
  scene: ProjectScene,
  rng: Rng,
  a: BallEntity,
  b: BallEntity,
  e: number
): void {
  if (!b.alive || b.hold > 0 || (a.frozen && b.frozen)) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= reach * reach || d2 < 1e-6) return;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;

  if (a.frozen || b.frozen) {
    // A resting ball works like a round wall.
    const live = a.frozen ? b : a;
    const wall = a.frozen ? a : b;
    if (breaksThrough(state, scene)) {
      popFrozen(state, scene, wall);
      return;
    }
    const wx = a.frozen ? nx : -nx;
    const wy = a.frozen ? ny : -ny;
    live.x = wall.x + wx * reach;
    live.y = wall.y + wy * reach;
    const ring = mainRing(state) ?? null;
    const impact = reflect(state, scene, rng, live, wx, wy, 0, 0, clamp(scene.physics.elasticity, 0.3, 1), ring);
    if (impact > 0) {
      wall.hitFlash = 1;
      squash(wall, -wx, -wy, 0.35);
      feelImpact(state, scene, live, wx, wy, impact, null, 0.8);
    }
    return;
  }

  const ma = a.radius * a.radius;
  const mb = b.radius * b.radius;
  const share = mb / (ma + mb);
  const overlap = reach - d;
  a.x -= nx * overlap * share;
  a.y -= ny * overlap * share;
  b.x += nx * overlap * (1 - share);
  b.y += ny * overlap * (1 - share);
  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (vn >= 0) return;
  const impulse = -(1 + e) * vn;
  a.vx -= impulse * share * nx;
  a.vy -= impulse * share * ny;
  b.vx += impulse * (1 - share) * nx;
  b.vy += impulse * (1 - share) * ny;
  const impact = -vn;
  if (impact < 160) return;
  const strength = clamp(impact / 1300, 0.08, 0.8);
  squash(a, -nx, -ny, strength * 0.8);
  squash(b, nx, ny, strength * 0.8);
  state.stats.totalCollisions++;
  pushSound(state, 'ballCollision', strength, (a.id + b.id) % 10, a.x);
}

/* ---------- Paint ---------- */

function markPaint(state: SimulationState, ring: LiveObject, x: number, y: number, radius: number): void {
  const grid = state.paintGrid;
  if (!grid) return;
  const size = state.paintGridSize;
  const R = ring.liveRadius;
  const cell = (R * 2) / size;
  const x0 = Math.max(0, Math.floor((x - radius - ring.x + R) / cell));
  const x1 = Math.min(size - 1, Math.floor((x + radius - ring.x + R) / cell));
  const y0 = Math.max(0, Math.floor((y - radius - ring.y + R) / cell));
  const y1 = Math.min(size - 1, Math.floor((y + radius - ring.y + R) / cell));
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const index = gy * size + gx;
      if (grid[index] === 1) continue;
      const cx = (gx + 0.5) * cell - R;
      const cy = (gy + 0.5) * cell - R;
      if (cx * cx + cy * cy > R * R) continue;
      const dx = cx + ring.x - x;
      const dy = cy + ring.y - y;
      if (dx * dx + dy * dy > radius * radius) continue;
      grid[index] = 1;
      state.paintGridFilledCells++;
    }
  }
}

function paintStep(state: SimulationState, scene: ProjectScene): void {
  const ring = mainRing(state);
  if (!ring || state.phase !== 'play') return;
  for (const ball of state.balls) {
    if (ball.hold <= 0) markPaint(state, ring, ball.x, ball.y, ball.radius);
  }
  const covered = state.paintGridFilledCells / Math.max(1, state.paintGridTotalCells);
  state.stats.paintCoveragePct = Math.min(99, Math.floor((covered / 0.972) * 100));
  if (covered >= paintGoal(state, scene)) {
    state.stats.paintCoveragePct = 100;
    const ball = state.balls[0];
    triggerFinale(state, scene, ball?.x ?? ring.x, ball?.y ?? ring.y);
  }
}

/* ---------- One tick ---------- */

function moveObjects(state: SimulationState, dt: number): void {
  let depthDirty = false;
  for (const obj of state.objects) {
    if (obj.enabled === false || obj.broken) continue;
    if (obj.rotationSpeed && (obj.type === 'ring' || obj.type === 'spinner' || obj.type === 'platform')) {
      obj.angle = wrapAngle(obj.angle + obj.rotationSpeed * dt);
    }
    obj.lastRadius = obj.liveRadius;
    if (obj.type === 'ring' && Math.abs(obj.restRadius - obj.liveRadius) > 0.01) {
      obj.liveRadius += (obj.restRadius - obj.liveRadius) * (1 - Math.exp(-7.5 * dt));
      obj.radiusVelocity = dt > 0 ? (obj.liveRadius - obj.lastRadius) / dt : 0;
      depthDirty = true;
    } else if (obj.radiusVelocity !== 0) {
      obj.radiusVelocity = 0;
    }
  }
  if (depthDirty) {
    const rings = state.objects.filter(isRing);
    const radii = rings.map((r) => r.radius ?? 0);
    setRingDepths(rings, Math.min(...radii), Math.max(...radii));
  }
}

function emitOverTime(state: SimulationState, scene: ProjectScene, rng: Rng, dt: number): void {
  const { spawnRate, maxBalls } = scene.physics;
  if (spawnRate <= 0 || state.phase !== 'play' || state.balls.length >= maxBalls) return;
  // Math ends with the last balls still on their way down.
  if (scene.mode === 'math' && scene.physics.directed && state.timeSec > state.finaleAt - 2.2) return;
  const emitters = state.objects.filter(isEmitter);
  if (emitters.length === 0) return;
  state.spawnAccumulator += dt * spawnRate;
  while (state.spawnAccumulator >= 1) {
    state.spawnAccumulator -= 1;
    const emitter = emitters[state.stats.totalSpawned % emitters.length];
    const ball = launchFrom(state, scene, rng, emitter, 0);
    if (!ball) break;
    ball.x += randomRange(rng, -14, 14);
  }
}

/** Finds a free spot for the next ball in Accumulation. */
function freeSpot(state: SimulationState, x: number, y: number, radius: number): [number, number] {
  const free = (px: number, py: number) =>
    state.balls.every((b) => !b.frozen || Math.hypot(b.x - px, b.y - py) > b.radius + radius + 6);
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i) * radius * 0.7;
    if (free(x + Math.cos(a) * d, y + Math.sin(a) * d)) return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  }
  return [x, y];
}

function freezeBall(state: SimulationState, scene: ProjectScene, rng: Rng, ball: BallEntity): void {
  ball.frozen = true;
  ball.frozenAge = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.timeLeft = 0;
  state.stats.frozenBalls++;
  pushSound(state, 'spikeCollision', 0.6, state.stats.frozenBalls, ball.x);
  emitWave(state, ball.x, ball.y, ball.radius, 50, 4, 0.35, { from: 'frozen' });
  emitDots(state, scene, ball.x, ball.y, 8, 380, 7, { from: 'frozen' });
  if (state.phase !== 'play') return;
  const emitter = state.objects.find(isEmitter);
  const spot = freeSpot(state, emitter?.x ?? ARENA_X, emitter?.y ?? ARENA_Y, scene.physics.ballSize);
  const next = launchFrom(state, scene, rng, emitter, 0.08, spot);
  if (next) squash(next, 0, 1, 0.6);
}

function advance(state: SimulationState, scene: ProjectScene, rng: Rng, dt: number): void {
  moveObjects(state, dt);
  emitOverTime(state, scene, rng, dt);
  const { gravity, ballAcceleration, elasticity, frameWalls } = scene.physics;
  const grow = (1 + ballAcceleration * dt) ** 2;

  for (let i = 0; i < state.balls.length; i++) {
    const ball = state.balls[i];
    if (!ball.alive) continue;
    ball.age += dt;
    ball.squashAge += dt;
    if (ball.hitFlash > 0) ball.hitFlash = Math.max(0, ball.hitFlash - dt * 6);
    if (ball.frozen) {
      ball.frozenAge += dt;
      continue;
    }
    if (ball.hold > 0) {
      ball.hold -= dt;
      continue;
    }
    if (ball.portalCooldown > 0) ball.portalCooldown -= dt;
    if (ball.gateCooldown > 0) ball.gateCooldown -= dt;
    if (ballAcceleration > 0) ball.baseEnergy = Math.min(0.5 * MAX_SPEED * MAX_SPEED, ball.baseEnergy * grow);
    if (ball.timeLeft !== undefined && !ball.escaped && state.phase === 'play') {
      ball.timeLeft -= dt;
      if (ball.timeLeft <= 0) {
        freezeBall(state, scene, rng, ball);
        continue;
      }
    }

    const prevX = ball.x;
    const prevY = ball.y;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt + 0.5 * gravity * dt * dt;
    ball.vy += gravity * dt;

    for (const obj of state.objects) {
      if (obj.enabled === false || obj.broken || obj.type === 'ball_emitter') continue;
      collideObject(state, scene, rng, ball, obj, prevX, prevY);
      if (!ball.alive) break;
    }

    if (frameWalls && ball.alive) {
      const r = ball.radius;
      let nx = 0;
      let ny = 0;
      if (ball.x < r) nx = 1;
      else if (ball.x > WORLD_WIDTH - r) nx = -1;
      if (ball.y < r) ny = 1;
      else if (ball.y > WORLD_HEIGHT - r) ny = -1;
      if (nx !== 0) {
        ball.x = clamp(ball.x, r, WORLD_WIDTH - r);
        const impact = bounceFreely(scene, ball, nx, 0, 0, 0, clamp(elasticity, 0.1, 1.1));
        if (impact > 45) feelImpact(state, scene, ball, nx, 0, impact, null);
      }
      if (ny !== 0) {
        ball.y = clamp(ball.y, r, WORLD_HEIGHT - r);
        const impact = bounceFreely(scene, ball, 0, ny, 0, 0, clamp(elasticity, 0.1, 1.1));
        if (impact > 45) feelImpact(state, scene, ball, 0, ny, impact, null);
      }
    } else if (
      ball.x < -260 ||
      ball.x > WORLD_WIDTH + 260 ||
      ball.y > WORLD_HEIGHT + 260 ||
      ball.y < -1200
    ) {
      ball.alive = false;
    }
  }

  if (scene.physics.ballCollisions || scene.mode === 'accumulation') collideBalls(state, scene, rng);

  let kept = 0;
  for (const ball of state.balls) if (ball.alive) state.balls[kept++] = ball;
  state.balls.length = kept;
}

/** Finale chains, the next round, and a new ball when the arena has been left empty. */
function updatePhase(state: SimulationState, scene: ProjectScene, rng: Rng): void {
  const now = state.timeSec;
  if (state.comboTimer > 0) {
    state.comboTimer -= TICK;
    if (state.comboTimer <= 0) state.stats.comboCount = 0;
  }
  for (const line of state.bounceLines) {
    line.age += TICK;
    if (line.released >= 0) line.released += TICK;
  }

  if (state.phase === 'finale') {
    const since = now - state.phaseSince;
    if (scene.mode === 'lines') {
      const pace = Math.min(0.045, 1.1 / Math.max(1, state.bounceLines.length));
      while (state.chainIndex < state.bounceLines.length && since > 0.12 + state.chainIndex * pace) {
        const line = state.bounceLines[state.chainIndex++];
        line.released = 0;
        pushSound(state, 'targetHit', 0.5, 2 + Math.round((state.chainIndex / state.bounceLines.length) * 14), line.x);
        emitDots(state, scene, line.x, line.y, 3, 300, 6, BALL);
      }
    }
    if (scene.mode === 'accumulation') {
      const pace = 0.07;
      while (since > 0.16 + state.chainIndex * pace) {
        const frozen = state.balls.find((b) => b.frozen);
        if (!frozen) break;
        popFrozen(state, scene, frozen);
        state.balls = state.balls.filter((b) => b.alive);
      }
    }
    const left = scene.exportConfig.durationSec - now;
    if (since >= CELEBRATION_SEC && (left > 4 || left < -0.5)) startRound(state, scene, rng, state.round + 1);
    return;
  }

  if (scene.mode === 'math' && scene.physics.directed && now >= state.finaleAt) {
    const airborne = state.balls.length;
    if (airborne === 0 || now >= state.finaleAt + 0.5) {
      for (const ball of state.balls) emitDots(state, scene, ball.x, ball.y, 6, 420, 9, ballTint(scene, ball));
      state.stats.ballsCollected += airborne;
      state.balls = [];
      const finish = state.objects.find((o) => o.collects);
      triggerFinale(state, scene, finish?.x ?? ARENA_X, (finish?.y ?? 1500) - 200);
      return;
    }
  }

  // Never leave the viewer with an empty arena.
  if (state.balls.some((b) => !b.frozen && !b.escaped)) {
    state.emptySince = -1;
  } else if (scene.mode !== 'math') {
    if (state.emptySince < 0) state.emptySince = now;
    if (now - state.emptySince > 0.6) {
      const emitter = state.objects.find(isEmitter);
      launchFrom(state, scene, rng, emitter, 0);
      state.emptySince = -1;
    }
  }
}

function updateTimeScale(state: SimulationState): void {
  const target = state.timeSec < state.slowUntil ? state.slowScale : 1;
  const rate = target < state.timeScale ? 0.4 : state.phase === 'finale' ? 0.025 : 0.055;
  state.timeScale += (target - state.timeScale) * rate;
  if (target === 1 && state.timeScale > 0.995) state.timeScale = 1;
}

function sampleTrails(state: SimulationState, scene: ProjectScene): void {
  const seconds = scene.visual.trailLength / 60;
  for (const ball of state.balls) {
    if (ball.frozen || ball.hold > 0 || seconds <= 0) {
      if (ball.trail.length > 0 && !ball.frozen) ball.trail = [];
      else if (ball.frozen) ball.trail.shift();
      continue;
    }
    ball.trail.push({ x: ball.x, y: ball.y, t: state.timeSec });
    let drop = 0;
    while (drop < ball.trail.length - 1 && state.timeSec - ball.trail[drop + 1].t > seconds) drop++;
    if (drop > 0) ball.trail.splice(0, drop);
  }
}

function refreshStats(state: SimulationState): void {
  let active = 0;
  for (const ball of state.balls) if (!ball.frozen && !ball.escaped) active++;
  state.stats.activeBalls = active;
}

/** Moves the run forward by one output frame. */
export function stepSimulation(state: SimulationState, scene: ProjectScene, fixedDt = 1 / 60): void {
  state.pendingEvents = [];
  state.frame++;
  const rng = { value: state.rngState };
  const ticks = Math.max(1, Math.round(fixedDt * TICK_RATE));
  const speed = clamp(scene.physics.simulationSpeed, 0.1, 3);
  const parts = Math.ceil(speed);
  let sceneDt = 0;
  for (let i = 0; i < ticks; i++) {
    state.tick++;
    state.timeSec = state.tick * TICK;
    updateTimeScale(state);
    const dt = TICK * speed * state.timeScale;
    const before = state.effects && scene.mode === 'paint' ? state.balls.map((b) => [b.x, b.y, b.bounces]) : null;
    for (let p = 0; p < parts; p++) advance(state, scene, rng, dt / parts);
    if (scene.mode === 'paint') {
      if (before) {
        state.balls.forEach((ball, k) => {
          const from = before[k];
          if (!from || ball.hold > 0 || state.phase !== 'play') return;
          state.paintStrokes.push({ x1: from[0], y1: from[1], x2: ball.x, y2: ball.y, r: ball.radius, hue: ball.hue });
        });
      }
      if (state.tick % 2 === 0) paintStep(state, scene);
    }
    if (state.effects && state.tick % 4 === 0) sampleTrails(state, scene);
    sceneDt += dt;
    updatePhase(state, scene, rng);
    refreshStats(state);
  }
  state.rngState = rng.value;
  updateEffects(state, scene, fixedDt, sceneDt);
}
