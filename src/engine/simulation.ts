import { hashSeed, nextRandom, randomRange } from './rng';
import {
  AudioCategory,
  BallEntity,
  Particle,
  ProjectScene,
  RingSegment,
  SceneObject,
  SimulationState,
  SoundEvent,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function normalizeAngle(a: number): number {
  let res = a % (Math.PI * 2);
  if (res <= -Math.PI) res += Math.PI * 2;
  if (res > Math.PI) res -= Math.PI * 2;
  return res;
}

function normalizeAnglePositive(a: number): number {
  const res = a % (Math.PI * 2);
  return res < 0 ? res + Math.PI * 2 : res;
}

function angleInGap(angle: number, gapCenter: number, gapAngle: number): boolean {
  if (gapAngle <= 0.001) return false;
  const diff = Math.abs(normalizeAngle(angle - gapCenter));
  return diff < gapAngle * 0.5;
}

function pushSound(
  state: SimulationState,
  category: AudioCategory,
  intensity: number,
  pitchIndex: number
): void {
  const clamped = clamp(intensity, 0.05, 1);
  let sameCount = 0;
  for (let i = state.pendingEvents.length - 1; i >= 0; i--) {
    if (state.pendingEvents[i].category === category) sameCount++;
  }
  if (sameCount >= 3) return;
  const ev: SoundEvent = {
    frame: state.frame,
    timeSec: state.timeSec,
    category,
    intensity: clamped,
    pitchIndex: Math.abs(Math.floor(pitchIndex)) % 24,
  };
  state.pendingEvents.push(ev);
  if (state.soundEvents.length < 6000) {
    state.soundEvents.push(ev);
  }
}

function spawnParticles(
  state: SimulationState,
  rng: { value: number },
  x: number,
  y: number,
  color: string,
  count: number,
  kind: Particle['kind'],
  intensity: number,
  speedScale = 1
): void {
  const scaledCount = Math.max(0, Math.round(count * intensity));
  if (scaledCount === 0) return;
  for (let i = 0; i < scaledCount; i++) {
    if (state.particles.length > 720) {
      state.particles.shift();
    }
    if (kind === 'ring') {
      state.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 16,
        color,
        alpha: 0.92,
        life: 0,
        maxLife: 0.45,
        kind: 'ring',
        angle: 0,
        spin: 0,
      });
      continue;
    }
    const ang = nextRandom(rng) * Math.PI * 2;
    const spd = randomRange(rng, 90, kind === 'shard' ? 500 : 360) * speedScale;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: kind === 'shard' ? randomRange(rng, 7, 17) : randomRange(rng, 3, 7),
      color,
      alpha: 1,
      life: 0,
      maxLife: kind === 'shard' ? randomRange(rng, 0.45, 0.95) : randomRange(rng, 0.28, 0.65),
      kind,
      angle: nextRandom(rng) * Math.PI * 2,
      spin: randomRange(rng, -9, 9),
    });
  }
}

function spawnRingBreakParticles(
  state: SimulationState,
  rng: { value: number },
  cx: number,
  cy: number,
  radius: number,
  color: string,
  intensity: number
): void {
  const steps = Math.max(12, Math.round(28 * intensity));
  for (let i = 0; i < steps; i++) {
    if (state.particles.length > 760) state.particles.shift();
    const ang = (i / steps) * Math.PI * 2 + randomRange(rng, -0.06, 0.06);
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;
    const spd = randomRange(rng, 160, 460);
    state.particles.push({
      x: px,
      y: py,
      vx: Math.cos(ang) * spd + randomRange(rng, -80, 80),
      vy: Math.sin(ang) * spd + randomRange(rng, -80, 80),
      size: randomRange(rng, 8, 16),
      color,
      alpha: 1,
      life: 0,
      maxLife: randomRange(rng, 0.48, 0.92),
      kind: 'shard',
      angle: ang,
      spin: randomRange(rng, -10, 10),
    });
  }
}

function spawnArcBreakParticles(
  state: SimulationState,
  rng: { value: number },
  cx: number,
  cy: number,
  radius: number,
  worldStart: number,
  worldEnd: number,
  color: string,
  intensity: number
): void {
  const count = Math.max(6, Math.round(14 * intensity));
  for (let i = 0; i < count; i++) {
    if (state.particles.length > 760) state.particles.shift();
    const frac = count <= 1 ? 0.5 : i / (count - 1);
    const ang = worldStart + (worldEnd - worldStart) * frac;
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;
    const spd = randomRange(rng, 140, 420);
    state.particles.push({
      x: px,
      y: py,
      vx: Math.cos(ang) * spd + randomRange(rng, -90, 90),
      vy: Math.sin(ang) * spd + randomRange(rng, -90, 90),
      size: randomRange(rng, 7, 15),
      color,
      alpha: 1,
      life: 0,
      maxLife: randomRange(rng, 0.42, 0.85),
      kind: 'shard',
      angle: ang,
      spin: randomRange(rng, -11, 11),
    });
  }
}

function spawnBall(
  state: SimulationState,
  scene: ProjectScene,
  rng: { value: number },
  x: number,
  y: number,
  vx?: number,
  vy?: number,
  colorOverride?: string,
  radiusOverride?: number
): BallEntity | null {
  if (state.balls.length >= scene.physics.maxBalls) return null;
  const palette = scene.visual.ballPalette.length > 0 ? scene.visual.ballPalette : ['#38BDF8'];
  const idx = state.nextBallId % palette.length;
  const speed = scene.physics.ballSpeed;
  const angle = nextRandom(rng) * Math.PI * 2;
  const radius = radiusOverride ?? scene.physics.ballSize;
  const isPaint = scene.mode === 'paint';
  const isAccum = scene.mode === 'accumulation';
  const initialHue = isPaint ? 0 : (idx * 57 + randomRange(rng, -15, 15) + 360) % 360;
  const color = colorOverride ?? (isPaint ? `hsl(${Math.round(initialHue)}, 95%, 62%)` : palette[idx]);

  const ball: BallEntity = {
    id: state.nextBallId++,
    x,
    y,
    vx: vx ?? Math.cos(angle) * speed * randomRange(rng, 0.8, 1.15),
    vy: vy ?? Math.sin(angle) * speed * randomRange(rng, 0.65, 1.05),
    radius,
    mass: Math.max(0.2, scene.physics.ballMass * (radius / 20) * (radius / 20)),
    color,
    hue: initialHue,
    age: 0,
    bounces: 0,
    portalCooldown: 0,
    gateCooldown: 0,
    hitFlash: 0,
    trail: [],
    alive: true,
    value: 1,
    frozen: false,
    ...(isAccum
      ? {
          timeLeft: scene.physics.freezeTimeSec,
          maxTime: scene.physics.freezeTimeSec,
        }
      : {}),
    escapedRingIds: [],
  };
  state.balls.push(ball);
  state.stats.totalSpawned++;
  return ball;
}

function initPaintGrid(scene: ProjectScene): {
  grid: Uint8Array | null;
  size: number;
  totalCells: number;
} {
  if (scene.mode !== 'paint') {
    return { grid: null, size: 0, totalCells: 0 };
  }
  const size = 80;
  const grid = new Uint8Array(size * size);
  let total = 0;
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      const nx = (gx + 0.5) / size - 0.5;
      const ny = (gy + 0.5) / size - 0.5;
      if (nx * nx + ny * ny <= 0.25) total++;
    }
  }
  return { grid, size, totalCells: total };
}

function markPaintCoverage(
  state: SimulationState,
  ring: SceneObject,
  x: number,
  y: number,
  radius: number
): void {
  if (!state.paintGrid || state.paintGridTotalCells <= 0) return;
  const r = ring.radius ?? 440;
  const size = state.paintGridSize;
  const minX = ring.x - r;
  const minY = ring.y - r;
  const span = r * 2;
  const cellSpan = span / size;

  const gx0 = Math.max(0, Math.floor((x - radius - minX) / cellSpan));
  const gx1 = Math.min(size - 1, Math.floor((x + radius - minX) / cellSpan));
  const gy0 = Math.max(0, Math.floor((y - radius - minY) / cellSpan));
  const gy1 = Math.min(size - 1, Math.floor((y + radius - minY) / cellSpan));
  const rSq = radius * radius;

  for (let gy = gy0; gy <= gy1; gy++) {
    const cy = minY + (gy + 0.5) * cellSpan;
    for (let gx = gx0; gx <= gx1; gx++) {
      const idx = gy * size + gx;
      if (state.paintGrid[idx] === 1) continue;
      const nx = (gx + 0.5) / size - 0.5;
      const ny = (gy + 0.5) / size - 0.5;
      if (nx * nx + ny * ny > 0.25) continue;
      const cx = minX + (gx + 0.5) * cellSpan;
      const dx = cx - x;
      const dy = cy - y;
      if (dx * dx + dy * dy <= rSq) {
        state.paintGrid[idx] = 1;
        state.paintGridFilledCells++;
      }
    }
  }

  state.stats.paintCoveragePct = clamp(
    (state.paintGridFilledCells / state.paintGridTotalCells) * 100,
    0,
    100
  );
}

export function createInitialSimulation(scene: ProjectScene): SimulationState {
  const rng = { value: hashSeed(scene.physics.seed) };
  const objects: SceneObject[] = scene.objects.map((o) => ({
    ...o,
    broken: false,
    hp: o.type === 'shatter_block' ? o.maxHp ?? o.hp ?? 3 : o.hp,
    targetHitCount: 0,
    ...(o.segments
      ? {
          segments: o.segments.map((s) => ({
            ...s,
            broken: false,
            flash: 0,
            hp: s.maxHp,
            usesLeft: s.maxUses,
          })),
        }
      : {}),
  }));

  const paintInit = initPaintGrid(scene);
  const totalRingCount = objects.filter((o) => o.type === 'ring' && o.enabled !== false).length;
  const totalSegTargets = objects.reduce(
    (acc, o) => acc + (o.segments ? o.segments.filter((s) => s.orderNumber !== undefined).length : 0),
    0
  );

  const state: SimulationState = {
    frame: 0,
    timeSec: 0,
    rngState: rng.value,
    balls: [],
    objects,
    particles: [],
    paintMarks: [],
    paintGrid: paintInit.grid,
    paintGridSize: paintInit.size,
    paintGridTotalCells: paintInit.totalCells,
    paintGridFilledCells: 0,
    bounceLines: [],
    lastBouncePoint: null,
    soundEvents: [],
    pendingEvents: [],
    nextBallId: 1,
    spawnAccumulator: 0,
    shakeAmount: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    bgPulse: 0,
    hueShift: 0,
    comboTimer: 0,
    objectFlashes: {},
    stats: {
      activeBalls: 0,
      frozenBalls: 0,
      totalSpawned: 0,
      totalCollisions: 0,
      totalDestroyed: 0,
      ringsBroken: 0,
      totalRings: totalRingCount,
      targetsHit: 0,
      totalTargets:
        totalSegTargets || objects.filter((o) => o.type === 'target' && o.enabled !== false).length,
      nextTargetOrder: 1,
      blocksRemaining: objects.reduce(
        (acc, o) =>
          acc +
          (o.type === 'shatter_block' && o.enabled !== false ? 1 : 0) +
          (o.segments ? o.segments.filter((s) => !s.isPortal && !s.broken).length : 0),
        0
      ),
      paintCoveragePct: 0,
      linesCount: 0,
      comboCount: 0,
      score: 0,
      levelComplete: false,
    },
  };

  const emitters = objects.filter((o) => o.type === 'ball_emitter' && o.enabled !== false);
  const totalTargetInitial = Math.max(1, Math.min(scene.physics.numberOfBalls, scene.physics.maxBalls));

  if (emitters.length > 0) {
    let remaining = totalTargetInitial;
    emitters.forEach((em, eIdx) => {
      const share =
        eIdx === emitters.length - 1
          ? remaining
          : Math.max(1, Math.round(totalTargetInitial / emitters.length));
      remaining = Math.max(0, remaining - share);
      const count = Math.max(0, share);
      const spread = em.emitterSpread ?? Math.PI * 2;
      const spd = em.emitterSpeed ?? scene.physics.ballSpeed;
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0.5 : i / Math.max(1, count);
        const ang =
          spread >= Math.PI * 1.95
            ? frac * Math.PI * 2 + randomRange(rng, 0.25, 0.95)
            : Math.PI * 0.5 + (frac - 0.5) * spread + randomRange(rng, -0.1, 0.1);
        const jitterX = count === 1 ? 0 : randomRange(rng, -16, 16);
        const jitterY = count === 1 ? 0 : randomRange(rng, -16, 16);
        spawnBall(
          state,
          scene,
          rng,
          em.x + jitterX,
          em.y + jitterY,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          scene.mode === 'color' ? scene.visual.ballPalette[0] : undefined
        );
      }
    });
  } else {
    for (let i = 0; i < totalTargetInitial; i++) {
      spawnBall(
        state,
        scene,
        rng,
        WORLD_WIDTH * 0.5 + randomRange(rng, -80, 80),
        WORLD_HEIGHT * 0.48 + randomRange(rng, -60, 60)
      );
    }
  }

  state.rngState = rng.value;
  state.stats.activeBalls = state.balls.filter((b) => !b.frozen).length;
  return state;
}

function addShake(state: SimulationState, amount: number, scale: number): void {
  state.shakeAmount = Math.min(28, state.shakeAmount + amount * scale);
}

function onBallBounceEffect(
  state: SimulationState,
  scene: ProjectScene,
  rng: { value: number },
  ball: BallEntity,
  nx: number,
  ny: number,
  impactSpeed: number,
  sourceObj?: SceneObject
): void {
  ball.bounces++;
  ball.hitFlash = scene.visual.collisionFlash;
  state.stats.totalCollisions++;
  state.comboTimer = 0.9;
  state.stats.comboCount++;
  state.bgPulse = Math.min(1, state.bgPulse + 0.16);

  if (sourceObj) {
    state.objectFlashes[sourceObj.id] = 1;
  }

  const intensity = clamp(impactSpeed / 900, 0.14, 1);
  pushSound(state, 'wallBounce', intensity, ball.bounces + Math.floor(ball.id * 0.5));

  if (state.stats.comboCount > 0 && state.stats.comboCount % 10 === 0) {
    pushSound(state, 'combo', 0.68, state.stats.comboCount / 4);
  }

  const contactX = ball.x - nx * ball.radius;
  const contactY = ball.y - ny * ball.radius;
  spawnParticles(
    state,
    rng,
    contactX,
    contactY,
    ball.color,
    impactSpeed > 260 ? 5 : 2,
    'spark',
    scene.visual.particleIntensity,
    clamp(impactSpeed / 650, 0.5, 1.45)
  );

  // Lines mode: connect every bounce point by a glowing line
  if (scene.mode === 'lines' && sourceObj?.type === 'ring') {
    if (state.lastBouncePoint) {
      const dist = Math.hypot(contactX - state.lastBouncePoint.x, contactY - state.lastBouncePoint.y);
      if (dist > 36) {
        if (state.bounceLines.length >= 260) {
          state.bounceLines.shift();
        }
        const hue = (ball.bounces * 16 + state.hueShift) % 360;
        state.bounceLines.push({
          x1: state.lastBouncePoint.x,
          y1: state.lastBouncePoint.y,
          x2: contactX,
          y2: contactY,
          color: `hsl(${Math.round(hue)}, 92%, 65%)`,
        });
        state.stats.linesCount = state.bounceLines.length;
      }
    }
    state.lastBouncePoint = { x: contactX, y: contactY };
  }

  // Grow mode: increase radius per bounce smoothly up to ring interior limit
  if (scene.mode === 'grow') {
    const ring = state.objects.find((o) => o.type === 'ring' && !o.broken && o.enabled !== false);
    const maxAllowed = ring
      ? Math.min(scene.physics.maxBallRadius, (ring.radius ?? 430) - (ring.thickness ?? 14) * 0.5 - 6)
      : scene.physics.maxBallRadius;
    const nextR = Math.min(maxAllowed, ball.radius + scene.physics.growRate);
    ball.radius = nextR;
    ball.mass = Math.max(0.2, scene.physics.ballMass * (nextR / 20) * (nextR / 20));
    addShake(state, 1.9, scene.visual.screenShake);
    spawnParticles(state, rng, contactX, contactY, ball.color, 1, 'ring', scene.visual.particleIntensity);
  }

  // Paint mode: extra paint splash on impact
  if (scene.mode === 'paint' && sourceObj?.type === 'ring') {
    if (state.paintMarks.length > 3400) state.paintMarks.shift();
    state.paintMarks.push({
      x: contactX,
      y: contactY,
      r: ball.radius * 0.95,
      color: ball.color,
      alpha: 0.78,
    });
    markPaintCoverage(state, sourceObj, ball.x, ball.y, ball.radius * 1.15);
  }

  if (impactSpeed > 620) {
    addShake(state, 3.0, scene.visual.screenShake);
  }
}

function findSegmentAtAngle(segments: RingSegment[], relAngle: number): RingSegment | null {
  const a = normalizeAnglePositive(relAngle);
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.broken) continue;
    const start = normalizeAnglePositive(s.startAngle);
    const end = normalizeAnglePositive(s.endAngle);
    if (start <= end) {
      if (a >= start && a <= end) return s;
    } else {
      if (a >= start || a <= end) return s;
    }
  }
  return null;
}

function resolveOBBCollision(
  state: SimulationState,
  scene: ProjectScene,
  rng: { value: number },
  ball: BallEntity,
  obj: SceneObject
): boolean {
  const cos = Math.cos(-obj.angle);
  const sin = Math.sin(-obj.angle);
  const dx = ball.x - obj.x;
  const dy = ball.y - obj.y;
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  const hw = obj.width * 0.5;
  const hh = obj.height * 0.5;
  const closestX = clamp(localX, -hw, hw);
  const closestY = clamp(localY, -hh, hh);

  const distX = localX - closestX;
  const distY = localY - closestY;
  const distSq = distX * distX + distY * distY;
  const hitRadius = ball.radius * scene.physics.collisionSensitivity;

  if (distSq >= hitRadius * hitRadius) return false;

  let lnx = 0;
  let lny = -1;
  let overlap = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    lnx = distX / dist;
    lny = distY / dist;
    overlap = hitRadius - dist;
  } else {
    const ox = hw - Math.abs(localX);
    const oy = hh - Math.abs(localY);
    if (ox < oy) {
      lnx = localX >= 0 ? 1 : -1;
      lny = 0;
      overlap = ox + hitRadius;
    } else {
      lnx = 0;
      lny = localY >= 0 ? 1 : -1;
      overlap = oy + hitRadius;
    }
  }

  const wCos = Math.cos(obj.angle);
  const wSin = Math.sin(obj.angle);
  const nx = lnx * wCos - lny * wSin;
  const ny = lnx * wSin + lny * wCos;

  ball.x += nx * (overlap + 0.5);
  ball.y += ny * (overlap + 0.5);

  let surfVx = 0;
  let surfVy = 0;
  if (obj.rotationSpeed && Math.abs(obj.rotationSpeed) > 0.001) {
    const rx = ball.x - obj.x;
    const ry = ball.y - obj.y;
    surfVx = -obj.rotationSpeed * ry;
    surfVy = obj.rotationSpeed * rx;
  }

  const rvx = ball.vx - surfVx;
  const rvy = ball.vy - surfVy;
  const vn = rvx * nx + rvy * ny;

  if (vn < 0) {
    const restitution = clamp(
      scene.physics.elasticity * (obj.elasticity ?? 1) * scene.physics.bounceForce,
      0.2,
      1.35
    );
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;

    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    const friction = clamp(scene.physics.friction, 0, 0.35);
    ball.vx -= vt * friction * tx;
    ball.vy -= vt * friction * ty;

    if (obj.rotationSpeed) {
      ball.vx += surfVx * 0.14;
      ball.vy += surfVy * 0.14;
    }

    onBallBounceEffect(state, scene, rng, ball, nx, ny, Math.abs(vn), obj);
  }
  return true;
}

function resolveBallToBallCollisions(
  state: SimulationState,
  scene: ProjectScene,
  rng: { value: number }
): void {
  const balls = state.balls;
  const count = balls.length;
  if (count < 2) return;

  const cellSize = Math.max(40, scene.physics.ballSize * 2.5);
  const grid = new Map<number, number[]>();

  for (let i = 0; i < count; i++) {
    const b = balls[i];
    if (!b.alive) continue;
    const cx = Math.floor(b.x / cellSize);
    const cy = Math.floor(b.y / cellSize);
    const key = ((cx + 512) << 12) | (cy + 512);
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(i);
  }

  const restitution = clamp(scene.physics.elasticity * scene.physics.bounceForce, 0.35, 1.12);

  for (let i = 0; i < count; i++) {
    const a = balls[i];
    if (!a.alive) continue;
    const cx = Math.floor(a.x / cellSize);
    const cy = Math.floor(a.y / cellSize);

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const key = ((cx + ox + 512) << 12) | (cy + oy + 512);
        const bucket = grid.get(key);
        if (!bucket) continue;

        for (let bi = 0; bi < bucket.length; bi++) {
          const j = bucket[bi];
          if (j <= i) continue;
          const b = balls[j];
          if (!b.alive) continue;
          if (a.frozen && b.frozen) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = (a.radius + b.radius) * Math.min(1.12, scene.physics.collisionSensitivity);
          const distSq = dx * dx + dy * dy;

          if (distSq >= minDist * minDist || distSq < 1e-6) continue;

          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;

          const invMa = a.frozen ? 0 : 1 / Math.max(0.15, a.mass);
          const invMb = b.frozen ? 0 : 1 / Math.max(0.15, b.mass);
          const invSum = invMa + invMb;
          if (invSum <= 0) continue;

          a.x -= nx * overlap * (invMa / invSum);
          a.y -= ny * overlap * (invMa / invSum);
          b.x += nx * overlap * (invMb / invSum);
          b.y += ny * overlap * (invMb / invSum);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn > 0) continue;

          const jImp = (-(1 + restitution) * vn) / invSum;
          a.vx -= jImp * nx * invMa;
          a.vy -= jImp * ny * invMa;
          b.vx += jImp * nx * invMb;
          b.vy += jImp * ny * invMb;

          if (Math.abs(vn) > 120) {
            state.stats.totalCollisions++;
            const intensity = clamp(Math.abs(vn) / 950, 0.08, 0.9);
            pushSound(state, 'ballCollision', intensity, a.id + b.id);
            a.hitFlash = Math.max(a.hitFlash, scene.visual.collisionFlash * 0.65);
            b.hitFlash = Math.max(b.hitFlash, scene.visual.collisionFlash * 0.65);
            if (Math.abs(vn) > 340) {
              spawnParticles(
                state,
                rng,
                (a.x + b.x) * 0.5,
                (a.y + b.y) * 0.5,
                a.frozen ? b.color : a.color,
                3,
                'spark',
                scene.visual.particleIntensity * 0.7
              );
            }
          }
        }
      }
    }
  }
}

function handleSegmentedRingCollision(
  state: SimulationState,
  scene: ProjectScene,
  rng: { value: number },
  ball: BallEntity,
  obj: SceneObject,
  curDist: number,
  prevDist: number,
  curDx: number,
  curDy: number,
  worldAngle: number
): boolean {
  const segments = obj.segments;
  if (!segments || segments.length === 0) return false;

  const ringR = obj.radius ?? 420;
  const thick = (obj.thickness ?? 24) * 0.5;
  const innerBound = ringR - thick - ball.radius;
  const outerBound = ringR + thick + ball.radius;

  const isInsideHit = prevDist < ringR && curDist > innerBound;
  const isOutsideHit = prevDist >= ringR && curDist < outerBound;
  if (!isInsideHit && !isOutsideHit) return false;

  const relAngle = worldAngle - obj.angle;
  const seg = findSegmentAtAngle(segments, relAngle);
  if (!seg) {
    // Open gap where segment was broken
    return false;
  }

  // Handle Portal segment on ring wall
  if (seg.isPortal && seg.portalPairId && ball.portalCooldown <= 0) {
    const otherRole = seg.portalRole === 'a' ? 'b' : 'a';
    const twin = segments.find(
      (s) => s.isPortal && s.portalPairId === seg.portalPairId && s.portalRole === otherRole && !s.broken
    );
    if (twin) {
      const exitMidRel = (twin.startAngle + twin.endAngle) * 0.5;
      const exitWorld = exitMidRel + obj.angle;
      const spawnDist = ringR - thick - ball.radius - 10;
      const prevSpeed = Math.hypot(ball.vx, ball.vy);
      const exitSpeed = clamp(prevSpeed * scene.physics.portalBoost, 520, 1450);

      // Launch cleanly inward with slight deterministic variance
      const inwardAngle = exitWorld + Math.PI + randomRange(rng, -0.35, 0.35);

      spawnParticles(state, rng, ball.x, ball.y, seg.color, 12, 'spark', scene.visual.particleIntensity, 1.2);
      ball.x = obj.x + Math.cos(exitWorld) * spawnDist;
      ball.y = obj.y + Math.sin(exitWorld) * spawnDist;
      ball.vx = Math.cos(inwardAngle) * exitSpeed;
      ball.vy = Math.sin(inwardAngle) * exitSpeed;
      ball.trail = [];
      ball.portalCooldown = 0.28;
      seg.flash = 1;
      twin.flash = 1;

      spawnParticles(state, rng, ball.x, ball.y, twin.color, 14, 'spark', scene.visual.particleIntensity, 1.2);
      spawnParticles(state, rng, ball.x, ball.y, twin.color, 1, 'ring', scene.visual.particleIntensity);
      pushSound(state, 'portalTeleportation', 0.9, 10);
      addShake(state, 4.0, scene.visual.screenShake);

      if (typeof seg.usesLeft === 'number') {
        seg.usesLeft = Math.max(0, seg.usesLeft - 1);
        twin.usesLeft = seg.usesLeft;
        if (seg.usesLeft <= 0) {
          seg.broken = true;
          twin.broken = true;
          spawnArcBreakParticles(
            state,
            rng,
            obj.x,
            obj.y,
            ringR,
            seg.startAngle + obj.angle,
            seg.endAngle + obj.angle,
            seg.color,
            scene.visual.particleIntensity
          );
          spawnArcBreakParticles(
            state,
            rng,
            obj.x,
            obj.y,
            ringR,
            twin.startAngle + obj.angle,
            twin.endAngle + obj.angle,
            twin.color,
            scene.visual.particleIntensity
          );
          pushSound(state, 'levelCompletion', 0.95, 14);
          addShake(state, 8.5, scene.visual.screenShake);
        }
      }
      return true;
    }
  }

  // Standard physical reflection against the arc segment
  const nx = isInsideHit ? -curDx / curDist : curDx / curDist;
  const ny = isInsideHit ? -curDy / curDist : curDy / curDist;
  ball.x = obj.x + (curDx / curDist) * (isInsideHit ? innerBound : outerBound);
  ball.y = obj.y + (curDy / curDist) * (isInsideHit ? innerBound : outerBound);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const rest = clamp(
      scene.physics.elasticity * (obj.elasticity ?? 1) * scene.physics.bounceForce,
      0.35,
      1.2
    );
    ball.vx -= (1 + rest) * vn * nx;
    ball.vy -= (1 + rest) * vn * ny;
  }

  seg.flash = 1;
  onBallBounceEffect(state, scene, rng, ball, nx, ny, Math.abs(vn), obj);

  // Mode: Target (numbered segments must break in strict ascending order)
  if (scene.mode === 'target' && seg.orderNumber !== undefined) {
    if (seg.orderNumber === state.stats.nextTargetOrder) {
      seg.broken = true;
      state.stats.targetsHit++;
      state.stats.nextTargetOrder++;
      state.stats.score += 100;
      addShake(state, 7.0, scene.visual.screenShake);
      pushSound(state, 'targetHit', 0.95, state.stats.targetsHit + 3);
      spawnArcBreakParticles(
        state,
        rng,
        obj.x,
        obj.y,
        ringR,
        seg.startAngle + obj.angle,
        seg.endAngle + obj.angle,
        seg.color,
        scene.visual.particleIntensity
      );
      if (state.stats.targetsHit >= state.stats.totalTargets && !state.stats.levelComplete) {
        state.stats.levelComplete = true;
        pushSound(state, 'levelCompletion', 1, 16);
      }
    }
    return true;
  }

  // Mode: Shatter (HP segments crack and shatter)
  if (scene.mode === 'shatter' && !seg.isPortal) {
    seg.hp = Math.max(0, seg.hp - 1);
    if (seg.hp <= 0) {
      seg.broken = true;
      state.stats.score += 150;
      state.stats.blocksRemaining = Math.max(0, state.stats.blocksRemaining - 1);
      addShake(state, 7.5, scene.visual.screenShake);
      pushSound(state, 'ballDestruction', 0.92, seg.maxHp + 4);
      spawnArcBreakParticles(
        state,
        rng,
        obj.x,
        obj.y,
        ringR,
        seg.startAngle + obj.angle,
        seg.endAngle + obj.angle,
        seg.color,
        scene.visual.particleIntensity
      );
      if (state.stats.blocksRemaining === 0 && !state.stats.levelComplete) {
        state.stats.levelComplete = true;
        pushSound(state, 'levelCompletion', 1, 16);
      }
    } else {
      spawnParticles(state, rng, ball.x, ball.y, seg.color, 6, 'shard', scene.visual.particleIntensity, 0.8);
    }
    return true;
  }

  // Mode: Color Match (break segment if colour matches, then change ball colour on every bounce)
  if (scene.mode === 'color') {
    if (ball.color.toLowerCase() === seg.color.toLowerCase()) {
      seg.broken = true;
      state.stats.score += 200;
      addShake(state, 7.5, scene.visual.screenShake);
      pushSound(state, 'targetHit', 0.95, 11);
      spawnArcBreakParticles(
        state,
        rng,
        obj.x,
        obj.y,
        ringR,
        seg.startAngle + obj.angle,
        seg.endAngle + obj.angle,
        seg.color,
        scene.visual.particleIntensity
      );
      const remainingSegs = segments.filter((s) => !s.broken);
      if (remainingSegs.length === 0 && !state.stats.levelComplete) {
        state.stats.levelComplete = true;
        pushSound(state, 'levelCompletion', 1, 16);
      }
    }
    // Change ball colour on every bounce to one of the remaining segment colours
    const activeColors = Array.from(new Set(segments.filter((s) => !s.broken).map((s) => s.color)));
    if (activeColors.length > 0) {
      const nextColor = activeColors[Math.floor(nextRandom(rng) * activeColors.length)];
      ball.color = nextColor;
    }
    return true;
  }

  return true;
}

export function stepSimulation(
  state: SimulationState,
  scene: ProjectScene,
  fixedDt = 1 / 60
): void {
  state.pendingEvents = [];
  const dt = fixedDt * clamp(scene.physics.simulationSpeed, 0.1, 3.0);
  const rng = { value: state.rngState };

  state.frame++;
  state.timeSec += fixedDt;
  state.hueShift = (state.hueShift + dt * 62 * Math.max(0.4, scene.visual.colorTransitionSpeed)) % 360;

  state.shakeAmount *= Math.pow(0.015, fixedDt);
  if (state.shakeAmount < 0.05) state.shakeAmount = 0;
  state.shakeOffsetX = state.shakeAmount > 0 ? randomRange(rng, -state.shakeAmount, state.shakeAmount) : 0;
  state.shakeOffsetY = state.shakeAmount > 0 ? randomRange(rng, -state.shakeAmount, state.shakeAmount) : 0;
  state.bgPulse *= Math.pow(0.08, fixedDt);

  if (state.comboTimer > 0) {
    state.comboTimer -= fixedDt;
    if (state.comboTimer <= 0) state.stats.comboCount = 0;
  }

  for (const key of Object.keys(state.objectFlashes)) {
    state.objectFlashes[key] -= fixedDt * 5;
    if (state.objectFlashes[key] <= 0) delete state.objectFlashes[key];
  }

  for (const obj of state.objects) {
    if (obj.segments) {
      for (const s of obj.segments) {
        if (s.flash > 0) s.flash = Math.max(0, s.flash - fixedDt * 5);
      }
    }
  }

  // Emitter spawning over time (e.g. Math mode)
  if (scene.physics.spawnRate > 0 && state.balls.length < scene.physics.maxBalls) {
    const emitters = scene.objects.filter((o) => o.type === 'ball_emitter' && o.enabled !== false);
    if (emitters.length > 0) {
      state.spawnAccumulator += dt * scene.physics.spawnRate;
      while (state.spawnAccumulator >= 1 && state.balls.length < scene.physics.maxBalls) {
        state.spawnAccumulator -= 1;
        const em = emitters[state.stats.totalSpawned % emitters.length];
        const spread = em.emitterSpread ?? 1.2;
        const ang = Math.PI * 0.5 + randomRange(rng, -spread * 0.5, spread * 0.5);
        const spd = em.emitterSpeed ?? scene.physics.ballSpeed * 0.7;
        spawnBall(
          state,
          scene,
          rng,
          em.x + randomRange(rng, -16, 16),
          em.y + randomRange(rng, -10, 10),
          Math.cos(ang) * spd,
          Math.sin(ang) * spd
        );
      }
    }
  }

  const substeps = 3;
  const subDt = dt / substeps;
  const maxSpeed = 2000;
  const accelFactor = 1 + scene.physics.ballAcceleration * subDt;

  for (let s = 0; s < substeps; s++) {
    // Rotate dynamic objects and ring segments
    for (const obj of state.objects) {
      if (obj.enabled === false || obj.broken) continue;
      if (obj.rotationSpeed && (obj.type === 'spinner' || obj.type === 'platform')) {
        obj.angle = normalizeAngle(obj.angle + obj.rotationSpeed * subDt);
      } else if (obj.rotationSpeed && obj.type === 'ring') {
        obj.angle = normalizeAngle(obj.angle + obj.rotationSpeed * subDt);
        obj.gapCenter = normalizeAngle((obj.gapCenter ?? 0) + obj.rotationSpeed * subDt);
      }
    }

    const portalMap = new Map<string, SceneObject>();
    for (const obj of state.objects) {
      if (obj.type === 'portal' && obj.portalPairId && obj.enabled !== false) {
        portalMap.set(`${obj.portalPairId}:${obj.portalRole ?? 'a'}`, obj);
      }
    }

    for (let i = 0; i < state.balls.length; i++) {
      const ball = state.balls[i];
      if (!ball.alive || ball.frozen) continue;

      ball.age += subDt;
      if (ball.portalCooldown > 0) ball.portalCooldown -= subDt;
      if (ball.gateCooldown > 0) ball.gateCooldown -= subDt;
      if (ball.hitFlash > 0) ball.hitFlash = Math.max(0, ball.hitFlash - subDt * 4.5);

      // Paint mode continuous rainbow hue cycling
      if (scene.mode === 'paint') {
        ball.hue = (ball.hue + subDt * 135) % 360;
        ball.color = `hsl(${Math.round(ball.hue)}, 95%, 60%)`;
      }

      // Accumulation mode countdown timer
      if (scene.mode === 'accumulation' && typeof ball.timeLeft === 'number') {
        ball.timeLeft -= subDt;
        if (ball.timeLeft <= 0) {
          ball.frozen = true;
          ball.vx = 0;
          ball.vy = 0;
          ball.timeLeft = 0;
          state.stats.frozenBalls++;
          pushSound(state, 'spikeCollision', 0.65, state.stats.frozenBalls);
          spawnParticles(state, rng, ball.x, ball.y, '#94A3B8', 8, 'spark', scene.visual.particleIntensity, 0.7);
          const emitter = state.objects.find((o) => o.type === 'ball_emitter');
          const sx = emitter ? emitter.x : WORLD_WIDTH * 0.5;
          const sy = emitter ? emitter.y : WORLD_HEIGHT * 0.46;
          if (state.balls.length < scene.physics.maxBalls) {
            spawnBall(state, scene, rng, sx + randomRange(rng, -24, 24), sy + randomRange(rng, -24, 24));
          }
          continue;
        }
      }

      ball.vy += scene.physics.gravity * subDt;
      ball.vx *= accelFactor;
      ball.vy *= accelFactor;

      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > maxSpeed) {
        const k = maxSpeed / spd;
        ball.vx *= k;
        ball.vy *= k;
      }

      const prevX = ball.x;
      const prevY = ball.y;
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;

      // World canvas walls
      const frameElasticity = clamp(scene.physics.elasticity * scene.physics.bounceForce, 0.35, 1.15);
      if (ball.x - ball.radius < 20) {
        ball.x = 20 + ball.radius;
        if (ball.vx < 0) {
          ball.vx = -ball.vx * frameElasticity;
          onBallBounceEffect(state, scene, rng, ball, 1, 0, Math.abs(ball.vx));
        }
      } else if (ball.x + ball.radius > WORLD_WIDTH - 20) {
        ball.x = WORLD_WIDTH - 20 - ball.radius;
        if (ball.vx > 0) {
          ball.vx = -ball.vx * frameElasticity;
          onBallBounceEffect(state, scene, rng, ball, -1, 0, Math.abs(ball.vx));
        }
      }

      if (ball.y - ball.radius < 20) {
        ball.y = 20 + ball.radius;
        if (ball.vy < 0) {
          ball.vy = -ball.vy * frameElasticity;
          onBallBounceEffect(state, scene, rng, ball, 0, 1, Math.abs(ball.vy));
        }
      } else if (ball.y + ball.radius > WORLD_HEIGHT - 20) {
        ball.y = WORLD_HEIGHT - 20 - ball.radius;
        if (ball.vy > 0) {
          ball.vy = -ball.vy * frameElasticity;
          onBallBounceEffect(state, scene, rng, ball, 0, -1, Math.abs(ball.vy));
        }
      }

      // Scene objects interaction
      for (let oi = state.objects.length - 1; oi >= 0; oi--) {
        const obj = state.objects[oi];
        if (obj.enabled === false || obj.broken) continue;

        if (obj.type === 'wall' || obj.type === 'platform' || obj.type === 'spinner') {
          resolveOBBCollision(state, scene, rng, ball, obj);
        } else if (obj.type === 'ring') {
          const ringR = obj.radius ?? 360;
          const thick = (obj.thickness ?? 14) * 0.5;
          const prevDx = prevX - obj.x;
          const prevDy = prevY - obj.y;
          const curDx = ball.x - obj.x;
          const curDy = ball.y - obj.y;
          const prevDist = Math.hypot(prevDx, prevDy);
          const curDist = Math.hypot(curDx, curDy);
          const ang = Math.atan2(curDy, curDx);

          if (obj.segments && obj.segments.length > 0 && curDist > 1e-4) {
            handleSegmentedRingCollision(
              state,
              scene,
              rng,
              ball,
              obj,
              curDist,
              prevDist,
              curDx,
              curDy,
              ang
            );
            continue;
          }

          const inGap = angleInGap(ang, obj.gapCenter ?? 0, obj.gapAngle ?? 0);

          if (!inGap && curDist > 1e-4) {
            const innerBound = ringR - thick - ball.radius;
            const outerBound = ringR + thick + ball.radius;

            if (prevDist < ringR && curDist > innerBound) {
              const nx = -curDx / curDist;
              const ny = -curDy / curDist;
              ball.x = obj.x + (curDx / curDist) * innerBound;
              ball.y = obj.y + (curDy / curDist) * innerBound;
              const vn = ball.vx * nx + ball.vy * ny;
              if (vn < 0) {
                const rest = clamp(
                  scene.physics.elasticity * (obj.elasticity ?? 1) * scene.physics.bounceForce,
                  0.3,
                  1.22
                );
                ball.vx -= (1 + rest) * vn * nx;
                ball.vy -= (1 + rest) * vn * ny;
                onBallBounceEffect(state, scene, rng, ball, nx, ny, Math.abs(vn), obj);
              }
            } else if (prevDist >= ringR && curDist < outerBound) {
              const nx = curDx / curDist;
              const ny = curDy / curDist;
              ball.x = obj.x + nx * outerBound;
              ball.y = obj.y + ny * outerBound;
              const vn = ball.vx * nx + ball.vy * ny;
              if (vn < 0) {
                const rest = clamp(
                  scene.physics.elasticity * (obj.elasticity ?? 1) * scene.physics.bounceForce,
                  0.3,
                  1.22
                );
                ball.vx -= (1 + rest) * vn * nx;
                ball.vy -= (1 + rest) * vn * ny;
                onBallBounceEffect(state, scene, rng, ball, nx, ny, Math.abs(vn), obj);
              }
            }
          } else if (inGap && prevDist < ringR && curDist >= ringR) {
            const already = ball.escapedRingIds?.includes(obj.id);
            if (!already) {
              ball.escapedRingIds = [...(ball.escapedRingIds ?? []), obj.id];
              state.stats.score += 100;
              state.objectFlashes[obj.id] = 1;

              if (obj.breakable) {
                obj.broken = true;
                state.stats.ringsBroken++;
                addShake(state, 8.5, scene.visual.screenShake);
                spawnRingBreakParticles(state, rng, obj.x, obj.y, ringR, obj.color, scene.visual.particleIntensity);
                spawnParticles(state, rng, ball.x, ball.y, obj.color, 1, 'ring', scene.visual.particleIntensity);
                pushSound(state, 'ballDestruction', 0.9, state.stats.ringsBroken * 2);
                if (state.stats.ringsBroken >= state.stats.totalRings && !state.stats.levelComplete) {
                  state.stats.levelComplete = true;
                  pushSound(state, 'levelCompletion', 1, 16);
                }
              } else if (scene.mode === 'multiply') {
                const extra = Math.max(1, Math.min(4, Math.round(scene.physics.multiplyFactor)));
                for (let k = 0; k < extra; k++) {
                  const rAng = nextRandom(rng) * Math.PI * 2;
                  spawnBall(
                    state,
                    scene,
                    rng,
                    obj.x + randomRange(rng, -24, 24),
                    obj.y + randomRange(rng, -24, 24),
                    Math.cos(rAng) * scene.physics.ballSpeed,
                    Math.sin(rAng) * scene.physics.ballSpeed
                  );
                }
                pushSound(state, 'ballMultiplication', 0.9, state.balls.length);
                spawnParticles(state, rng, ball.x, ball.y, obj.color, 10, 'spark', scene.visual.particleIntensity, 1.3);
              } else {
                pushSound(state, 'levelCompletion', 0.85, 12);
                spawnParticles(state, rng, ball.x, ball.y, obj.color, 10, 'spark', scene.visual.particleIntensity, 1.2);
              }
            }
          }
        } else if (obj.type === 'shatter_block') {
          const hit = resolveOBBCollision(state, scene, rng, ball, obj);
          if (hit) {
            obj.hp = (obj.hp ?? 1) - 1;
            state.objectFlashes[obj.id] = 1;
            if (obj.hp <= 0) {
              state.objects.splice(oi, 1);
              state.stats.score += 250;
              state.stats.blocksRemaining = Math.max(0, state.stats.blocksRemaining - 1);
              addShake(state, 9.0, scene.visual.screenShake);
              pushSound(state, 'ballDestruction', 0.95, oi);
              spawnParticles(state, rng, obj.x, obj.y, obj.color, 18, 'shard', scene.visual.particleIntensity, 1.3);
              spawnParticles(state, rng, obj.x, obj.y, obj.color, 1, 'ring', scene.visual.particleIntensity);
            }
          }
        } else if (obj.type === 'spike') {
          const hit = resolveOBBCollision(state, scene, rng, ball, obj);
          if (hit) {
            pushSound(state, 'spikeCollision', 0.9, ball.id);
            addShake(state, 6.5, scene.visual.screenShake);
            spawnParticles(state, rng, ball.x, ball.y, '#EF4444', 12, 'shard', scene.visual.particleIntensity, 1.2);
            if (state.balls.length > 1) {
              ball.alive = false;
              state.stats.totalDestroyed++;
              break;
            }
          }
        } else if (obj.type === 'target') {
          const tr = obj.radius ?? 50;
          const dist = Math.hypot(ball.x - obj.x, ball.y - obj.y);
          if (dist < tr + ball.radius) {
            const nx = dist > 1e-4 ? (ball.x - obj.x) / dist : 0;
            const ny = dist > 1e-4 ? (ball.y - obj.y) / dist : -1;
            ball.x = obj.x + nx * (tr + ball.radius + 1);
            ball.y = obj.y + ny * (tr + ball.radius + 1);
            const vn = ball.vx * nx + ball.vy * ny;
            if (vn < 0) {
              ball.vx -= 2.05 * vn * nx;
              ball.vy -= 2.05 * vn * ny;
            }
            obj.targetHitCount = (obj.targetHitCount ?? 0) + 1;
            state.objectFlashes[obj.id] = 1;
            state.stats.score += obj.points ?? 100;
            state.stats.targetsHit++;
            pushSound(state, 'targetHit', 0.92, state.stats.targetsHit + 4);
            addShake(state, 5.5, scene.visual.screenShake);
            spawnParticles(state, rng, obj.x, obj.y, obj.color, 12, 'spark', scene.visual.particleIntensity, 1.25);
          }
        } else if (obj.type === 'portal' && ball.portalCooldown <= 0 && obj.portalPairId) {
          const pr = obj.radius ?? 68;
          const dist = Math.hypot(ball.x - obj.x, ball.y - obj.y);
          if (dist < pr * 0.85) {
            const otherRole = obj.portalRole === 'a' ? 'b' : 'a';
            const dest = portalMap.get(`${obj.portalPairId}:${otherRole}`);
            if (dest) {
              const spdNow = Math.hypot(ball.vx, ball.vy) * clamp(scene.physics.portalBoost, 0.7, 1.6);
              const inAng = Math.atan2(ball.vy, ball.vx);
              const outAng = inAng + (dest.angle - obj.angle);
              spawnParticles(state, rng, ball.x, ball.y, obj.color, 12, 'spark', scene.visual.particleIntensity);
              ball.x = dest.x + Math.cos(outAng) * (dest.radius ?? 68) * 0.35;
              ball.y = dest.y + Math.sin(outAng) * (dest.radius ?? 68) * 0.35;
              ball.vx = Math.cos(outAng) * Math.max(380, Math.min(maxSpeed, spdNow));
              ball.vy = Math.sin(outAng) * Math.max(380, Math.min(maxSpeed, spdNow));
              ball.trail = [];
              ball.portalCooldown = 0.38;
              state.objectFlashes[obj.id] = 1;
              state.objectFlashes[dest.id] = 1;
              spawnParticles(state, rng, ball.x, ball.y, dest.color, 14, 'spark', scene.visual.particleIntensity);
              pushSound(state, 'portalTeleportation', 0.88, 10);
            }
          }
        } else if (obj.type === 'math_gate' && ball.gateCooldown <= 0) {
          const dx = Math.abs(ball.x - obj.x);
          const dy = Math.abs(ball.y - obj.y);
          if (dx < obj.width * 0.5 && dy < obj.height * 0.5) {
            ball.gateCooldown = 1.0;
            state.objectFlashes[obj.id] = 1;
            const op = obj.mathOp ?? 'add';
            const val = Math.max(1, obj.mathValue ?? 2);
            if (op === 'add') {
              for (let k = 0; k < Math.min(val, 12); k++) {
                spawnBall(
                  state,
                  scene,
                  rng,
                  obj.x + randomRange(rng, -obj.width * 0.3, obj.width * 0.3),
                  obj.y + obj.height * 0.5 + 16,
                  ball.vx + randomRange(rng, -180, 180),
                  Math.max(160, Math.abs(ball.vy))
                );
              }
              pushSound(state, 'ballMultiplication', 0.8, val + 6);
            } else if (op === 'mul') {
              const extra = Math.min(10, Math.max(1, val - 1));
              for (let k = 0; k < extra; k++) {
                spawnBall(
                  state,
                  scene,
                  rng,
                  ball.x + randomRange(rng, -24, 24),
                  ball.y + 18,
                  ball.vx + randomRange(rng, -200, 200),
                  Math.max(180, Math.abs(ball.vy))
                );
              }
              pushSound(state, 'ballMultiplication', 0.9, val * 3);
            } else if (op === 'sub' || op === 'div') {
              if (state.balls.length > 1 && (op === 'sub' || nextRandom(rng) < 0.5)) {
                ball.alive = false;
                state.stats.totalDestroyed++;
                pushSound(state, 'spikeCollision', 0.7, 4);
              }
            }
            spawnParticles(state, rng, ball.x, ball.y, obj.color, 8, 'spark', scene.visual.particleIntensity);
          }
        }
      }
    }

    if (state.balls.some((b) => !b.alive)) {
      state.balls = state.balls.filter((b) => b.alive);
    }

    resolveBallToBallCollisions(state, scene, rng);
  }

  // Record smooth trails & Paint mode coverage once per frame
  const maxTrail = Math.max(0, Math.round(scene.visual.trailLength));
  const paintRing = scene.mode === 'paint' ? state.objects.find((o) => o.type === 'ring' && !o.broken) : undefined;
  for (let i = 0; i < state.balls.length; i++) {
    const b = state.balls[i];
    if (b.frozen) continue;
    const prevPt = b.trail.length > 0 ? b.trail[b.trail.length - 1] : null;
    if (maxTrail > 0) {
      b.trail.push({ x: b.x, y: b.y, r: b.radius, color: b.color });
      if (b.trail.length > maxTrail) {
        b.trail.splice(0, b.trail.length - maxTrail);
      }
    } else if (b.trail.length > 0) {
      b.trail = [];
    }
    if (scene.mode === 'paint' && paintRing) {
      if (state.paintMarks.length > 3400) state.paintMarks.shift();
      state.paintMarks.push({
        x: b.x,
        y: b.y,
        prevX: prevPt ? prevPt.x : b.x,
        prevY: prevPt ? prevPt.y : b.y,
        r: b.radius * 0.92,
        color: b.color,
        alpha: 0.92,
      });
      markPaintCoverage(state, paintRing, b.x, b.y, b.radius * 0.92);
    }
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      state.particles.splice(i, 1);
      continue;
    }
    const progress = p.life / p.maxLife;
    p.alpha = 1 - progress;
    if (p.kind === 'ring') {
      p.size += dt * 360;
    } else {
      p.vy += (p.kind === 'shard' ? 760 : 280) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
    }
  }

  state.stats.activeBalls = state.balls.filter((b) => !b.frozen).length;
  state.rngState = rng.value;
}
