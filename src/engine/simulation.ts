import { hashSeed, nextRandom, randomRange } from './rng';
import {
  AudioCategory,
  BallEntity,
  Particle,
  ProjectScene,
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
  // Deduplicate excessive simultaneous identical events in same frame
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
    if (state.particles.length > 650) {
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
        alpha: 0.9,
        life: 0,
        maxLife: 0.42,
        kind: 'ring',
        angle: 0,
        spin: 0,
      });
      continue;
    }
    const ang = nextRandom(rng) * Math.PI * 2;
    const spd = randomRange(rng, 80, kind === 'shard' ? 480 : 340) * speedScale;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: kind === 'shard' ? randomRange(rng, 7, 16) : randomRange(rng, 3, 7),
      color,
      alpha: 1,
      life: 0,
      maxLife: kind === 'shard' ? randomRange(rng, 0.45, 0.95) : randomRange(rng, 0.25, 0.6),
      kind,
      angle: nextRandom(rng) * Math.PI * 2,
      spin: randomRange(rng, -9, 9),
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
  const ball: BallEntity = {
    id: state.nextBallId++,
    x,
    y,
    vx: vx ?? Math.cos(angle) * speed * randomRange(rng, 0.75, 1.15),
    vy: vy ?? Math.sin(angle) * speed * randomRange(rng, 0.5, 1.05),
    radius,
    mass: Math.max(0.2, scene.physics.ballMass * (radius / 20) * (radius / 20)),
    color: colorOverride ?? palette[idx],
    hue: (idx * 57 + randomRange(rng, -15, 15) + 360) % 360,
    age: 0,
    bounces: 0,
    portalCooldown: 0,
    gateCooldown: 0,
    hitFlash: 0,
    trail: [],
    alive: true,
    value: 1,
  };
  state.balls.push(ball);
  state.stats.totalSpawned++;
  return ball;
}

export function createInitialSimulation(scene: ProjectScene): SimulationState {
  const rng = { value: hashSeed(scene.physics.seed) };
  const objects: SceneObject[] = scene.objects.map((o) => ({
    ...o,
    hp: o.type === 'shatter_block' ? o.maxHp ?? o.hp ?? 3 : o.hp,
    targetHitCount: 0,
  }));

  const state: SimulationState = {
    frame: 0,
    timeSec: 0,
    rngState: rng.value,
    balls: [],
    objects,
    particles: [],
    paintMarks: [],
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
      totalSpawned: 0,
      totalCollisions: 0,
      totalDestroyed: 0,
      targetsHit: 0,
      totalTargets: objects.filter((o) => o.type === 'target' && o.enabled !== false).length,
      blocksRemaining: objects.filter((o) => o.type === 'shatter_block' && o.enabled !== false).length,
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
            ? frac * Math.PI * 2 + randomRange(rng, -0.18, 0.18)
            : -Math.PI / 2 + (frac - 0.5) * spread + randomRange(rng, -0.1, 0.1);
        const jitterX = randomRange(rng, -18, 18);
        const jitterY = randomRange(rng, -18, 18);
        spawnBall(
          state,
          scene,
          rng,
          em.x + jitterX,
          em.y + jitterY,
          Math.cos(ang) * spd * randomRange(rng, 0.85, 1.15),
          Math.sin(ang) * spd * randomRange(rng, 0.85, 1.15)
        );
      }
    });
  } else {
    for (let i = 0; i < totalTargetInitial; i++) {
      spawnBall(
        state,
        scene,
        rng,
        WORLD_WIDTH * 0.5 + randomRange(rng, -120, 120),
        WORLD_HEIGHT * 0.35 + randomRange(rng, -80, 80)
      );
    }
  }

  state.rngState = rng.value;
  state.stats.activeBalls = state.balls.length;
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
  state.comboTimer = 0.85;
  state.stats.comboCount++;
  state.bgPulse = Math.min(1, state.bgPulse + 0.16);

  if (sourceObj) {
    state.objectFlashes[sourceObj.id] = 1;
  }

  const intensity = clamp(impactSpeed / 900, 0.12, 1);
  pushSound(state, 'wallBounce', intensity, ball.bounces + Math.floor(ball.id * 0.5));

  if (state.stats.comboCount > 0 && state.stats.comboCount % 12 === 0) {
    pushSound(state, 'combo', 0.65, state.stats.comboCount / 4);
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
    clamp(impactSpeed / 650, 0.5, 1.5)
  );

  // Mode: Grow — increase radius per bounce
  if (scene.mode === 'grow') {
    const nextR = Math.min(scene.physics.maxBallRadius, ball.radius + scene.physics.growRate);
    ball.radius = nextR;
    ball.mass = Math.max(0.2, scene.physics.ballMass * (nextR / 20) * (nextR / 20));
    addShake(state, 1.8, scene.visual.screenShake);
    spawnParticles(state, rng, contactX, contactY, ball.color, 1, 'ring', scene.visual.particleIntensity);
  }

  // Mode: Color — shift hue & emit expanding chromatic wave
  if (scene.mode === 'color') {
    ball.hue = (ball.hue + 38 + nextRandom(rng) * 24) % 360;
    ball.color = `hsl(${Math.round(ball.hue)}, 90%, 62%)`;
    spawnParticles(state, rng, contactX, contactY, ball.color, 1, 'ring', scene.visual.particleIntensity);
  }

  // Mode: Multiply — bounce on platforms occasionally multiplies in Multiply mode
  if (scene.mode === 'multiply' && sourceObj?.type === 'platform' && ball.gateCooldown <= 0) {
    ball.gateCooldown = 0.55;
    const toSpawn = Math.max(1, Math.min(3, Math.round(scene.physics.multiplyFactor) - 1));
    let spawnedAny = false;
    for (let k = 0; k < toSpawn; k++) {
      const ang = Math.atan2(ball.vy, ball.vx) + randomRange(rng, -0.6, 0.6);
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spawnBall(state, scene, rng, ball.x, ball.y, Math.cos(ang) * spd, Math.sin(ang) * spd)) {
        spawnedAny = true;
      }
    }
    if (spawnedAny) {
      pushSound(state, 'ballMultiplication', 0.75, state.balls.length);
      spawnParticles(state, rng, ball.x, ball.y, ball.color, 1, 'ring', scene.visual.particleIntensity);
    }
  }

  // Mode: Paint — deposit paint splash at contact point
  if (scene.mode === 'paint') {
    if (state.paintMarks.length > 2600) state.paintMarks.shift();
    state.paintMarks.push({
      x: contactX,
      y: contactY,
      r: ball.radius * 0.9,
      color: ball.color,
      alpha: 0.72,
    });
  }

  if (impactSpeed > 620) {
    addShake(state, 3.2, scene.visual.screenShake);
  }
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
    // Ball center inside box — push out nearest face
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

  // Rotate normal back to world space
  const wCos = Math.cos(obj.angle);
  const wSin = Math.sin(obj.angle);
  const nx = lnx * wCos - lny * wSin;
  const ny = lnx * wSin + lny * wCos;

  ball.x += nx * (overlap + 0.5);
  ball.y += ny * (overlap + 0.5);

  // Tangent velocity from spinning bar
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

    // Subtle friction along tangent
    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    const friction = clamp(scene.physics.friction, 0, 0.35);
    ball.vx -= vt * friction * tx;
    ball.vy -= vt * friction * ty;

    // Add gentle tangential impulse from spinner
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

  // Spatial hash grid for fast O(N) collisions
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

  const restitution = clamp(scene.physics.elasticity * scene.physics.bounceForce, 0.25, 1.12);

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

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = (a.radius + b.radius) * Math.min(1.15, scene.physics.collisionSensitivity);
          const distSq = dx * dx + dy * dy;

          if (distSq >= minDist * minDist || distSq < 1e-6) continue;

          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;

          const invMa = 1 / Math.max(0.15, a.mass);
          const invMb = 1 / Math.max(0.15, b.mass);
          const invSum = invMa + invMb;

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

          if (Math.abs(vn) > 130) {
            state.stats.totalCollisions++;
            const intensity = clamp(Math.abs(vn) / 1000, 0.08, 0.9);
            pushSound(state, 'ballCollision', intensity, a.id + b.id);
            a.hitFlash = Math.max(a.hitFlash, scene.visual.collisionFlash * 0.6);
            b.hitFlash = Math.max(b.hitFlash, scene.visual.collisionFlash * 0.6);
            if (scene.mode === 'color') {
              const avgHue = (a.hue + b.hue) * 0.5;
              a.hue = (avgHue + 28) % 360;
              b.hue = (avgHue + 188) % 360;
              a.color = `hsl(${Math.round(a.hue)}, 90%, 62%)`;
              b.color = `hsl(${Math.round(b.hue)}, 90%, 62%)`;
            }
            if (Math.abs(vn) > 360) {
              spawnParticles(
                state,
                rng,
                (a.x + b.x) * 0.5,
                (a.y + b.y) * 0.5,
                a.color,
                2,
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
  state.hueShift = (state.hueShift + dt * 28 * scene.visual.colorTransitionSpeed) % 360;

  // Decay screen shake & pulse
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

  // Emitter spawning over time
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

  // Substeps for stable, tunneling-free physics
  const substeps = 3;
  const subDt = dt / substeps;
  const portalMap = new Map<string, SceneObject>();
  for (const obj of state.objects) {
    if (obj.type === 'portal' && obj.portalPairId && obj.enabled !== false) {
      portalMap.set(`${obj.portalPairId}:${obj.portalRole ?? 'a'}`, obj);
    }
  }

  const maxSpeed = 2100;
  const accelFactor = 1 + scene.physics.ballAcceleration * subDt;

  for (let s = 0; s < substeps; s++) {
    // Rotate dynamic objects
    for (const obj of state.objects) {
      if (obj.enabled === false) continue;
      if (obj.rotationSpeed && (obj.type === 'spinner' || obj.type === 'platform')) {
        obj.angle = normalizeAngle(obj.angle + obj.rotationSpeed * subDt);
      } else if (obj.rotationSpeed && obj.type === 'ring') {
        obj.gapCenter = normalizeAngle((obj.gapCenter ?? 0) + obj.rotationSpeed * subDt);
      }
    }

    // Update balls
    for (let i = 0; i < state.balls.length; i++) {
      const ball = state.balls[i];
      if (!ball.alive) continue;

      ball.age += subDt;
      if (ball.portalCooldown > 0) ball.portalCooldown -= subDt;
      if (ball.gateCooldown > 0) ball.gateCooldown -= subDt;
      if (ball.hitFlash > 0) ball.hitFlash = Math.max(0, ball.hitFlash - subDt * 4.5);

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

      // World canvas walls (9:16 frame boundaries)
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
        // In Lines mode loop balls smoothly back to the top
        if (scene.mode === 'lines') {
          ball.y = 140;
          ball.x = 200 + nextRandom(rng) * 320;
          ball.vy = Math.max(200, Math.abs(ball.vy) * 0.6);
          ball.trail = [];
        } else {
          ball.y = WORLD_HEIGHT - 20 - ball.radius;
          if (ball.vy > 0) {
            ball.vy = -ball.vy * frameElasticity;
            onBallBounceEffect(state, scene, rng, ball, 0, -1, Math.abs(ball.vy));
          }
        }
      }

      // Scene objects interaction
      for (let oi = state.objects.length - 1; oi >= 0; oi--) {
        const obj = state.objects[oi];
        if (obj.enabled === false) continue;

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
          const inGap = angleInGap(ang, obj.gapCenter ?? 0, obj.gapAngle ?? 0);

          if (!inGap && curDist > 1e-4) {
            const innerBound = ringR - thick - ball.radius;
            const outerBound = ringR + thick + ball.radius;

            // Ball inside ring hitting inner wall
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
              // Ball outside ring hitting outer wall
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
          } else if (inGap && prevDist < ringR && curDist >= ringR && ball.gateCooldown <= 0) {
            // Escaped through the ring gap!
            ball.gateCooldown = 0.8;
            state.stats.score += 100;
            state.objectFlashes[obj.id] = 1;
            spawnParticles(state, rng, ball.x, ball.y, obj.color, 10, 'spark', scene.visual.particleIntensity, 1.3);
            if (scene.mode === 'multiply') {
              const count = Math.max(2, Math.min(4, Math.round(scene.physics.multiplyFactor)));
              for (let k = 0; k < count; k++) {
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
              ball.x = obj.x;
              ball.y = obj.y;
              pushSound(state, 'ballMultiplication', 0.9, state.balls.length);
            } else {
              pushSound(state, 'levelCompletion', 0.8, 12);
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
              state.stats.blocksRemaining = state.objects.filter(
                (o) => o.type === 'shatter_block' && o.enabled !== false
              ).length;
              addShake(state, 9.5, scene.visual.screenShake);
              pushSound(state, 'ballDestruction', 0.95, oi);
              spawnParticles(state, rng, obj.x, obj.y, obj.color, 20, 'shard', scene.visual.particleIntensity, 1.35);
              spawnParticles(state, rng, obj.x, obj.y, obj.color, 1, 'ring', scene.visual.particleIntensity);
              if (state.stats.blocksRemaining === 0 && !state.stats.levelComplete) {
                state.stats.levelComplete = true;
                pushSound(state, 'levelCompletion', 1, 16);
              }
            } else {
              addShake(state, 3.2, scene.visual.screenShake);
              spawnParticles(state, rng, obj.x, obj.y, obj.color, 6, 'shard', scene.visual.particleIntensity, 0.8);
            }
          }
        } else if (obj.type === 'spike') {
          const hit = resolveOBBCollision(state, scene, rng, ball, obj);
          if (hit) {
            pushSound(state, 'spikeCollision', 0.9, ball.id);
            addShake(state, 6.5, scene.visual.screenShake);
            spawnParticles(state, rng, ball.x, ball.y, '#EF4444', 14, 'shard', scene.visual.particleIntensity, 1.2);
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
            spawnParticles(state, rng, obj.x, obj.y, obj.color, 14, 'spark', scene.visual.particleIntensity, 1.3);
            spawnParticles(state, rng, obj.x, obj.y, obj.color, 1, 'ring', scene.visual.particleIntensity);
            if (
              state.stats.totalTargets > 0 &&
              state.stats.targetsHit > 0 &&
              state.stats.targetsHit % state.stats.totalTargets === 0
            ) {
              pushSound(state, 'levelCompletion', 1, 14);
            }
          }
        } else if (obj.type === 'portal' && ball.portalCooldown <= 0 && obj.portalPairId) {
          const pr = obj.radius ?? 68;
          const dist = Math.hypot(ball.x - obj.x, ball.y - obj.y);
          if (dist < pr * 0.85) {
            const otherRole = obj.portalRole === 'a' ? 'b' : 'a';
            const dest = portalMap.get(`${obj.portalPairId}:${otherRole}`);
            if (dest) {
              const spd = Math.hypot(ball.vx, ball.vy) * clamp(scene.physics.portalBoost, 0.7, 1.6);
              const inAng = Math.atan2(ball.vy, ball.vx);
              const outAng = inAng + (dest.angle - obj.angle);
              spawnParticles(state, rng, ball.x, ball.y, obj.color, 12, 'spark', scene.visual.particleIntensity);
              ball.x = dest.x + Math.cos(outAng) * (dest.radius ?? 68) * 0.35;
              ball.y = dest.y + Math.sin(outAng) * (dest.radius ?? 68) * 0.35;
              ball.vx = Math.cos(outAng) * Math.max(380, Math.min(maxSpeed, spd));
              ball.vy = Math.sin(outAng) * Math.max(380, Math.min(maxSpeed, spd));
              ball.trail = [];
              ball.portalCooldown = 0.38;
              state.objectFlashes[obj.id] = 1;
              state.objectFlashes[dest.id] = 1;
              spawnParticles(state, rng, ball.x, ball.y, dest.color, 14, 'spark', scene.visual.particleIntensity);
              spawnParticles(state, rng, ball.x, ball.y, dest.color, 1, 'ring', scene.visual.particleIntensity);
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

    // Remove dead balls
    if (state.balls.some((b) => !b.alive)) {
      state.balls = state.balls.filter((b) => b.alive);
    }

    // Ball-to-ball collisions
    resolveBallToBallCollisions(state, scene, rng);
  }

  // Record trails & paint strokes once per frame
  const maxTrail = Math.max(0, Math.round(scene.visual.trailLength));
  for (let i = 0; i < state.balls.length; i++) {
    const b = state.balls[i];
    if (maxTrail > 0) {
      b.trail.push({ x: b.x, y: b.y, r: b.radius });
      if (b.trail.length > maxTrail) {
        b.trail.splice(0, b.trail.length - maxTrail);
      }
    } else if (b.trail.length > 0) {
      b.trail = [];
    }
    if (scene.mode === 'paint') {
      if (state.paintMarks.length > 2600) state.paintMarks.shift();
      state.paintMarks.push({
        x: b.x,
        y: b.y,
        r: b.radius * 0.52,
        color: b.color,
        alpha: 0.34,
      });
    }
  }

  // Update particles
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

  state.stats.activeBalls = state.balls.length;
  state.rngState = rng.value;
}
