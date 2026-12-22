import { counterOf } from './counter';
import { nextRandom, randomRange } from './rng';
import { LiveObject, Particle, ProjectScene, SimulationState, Tint } from './types';

/**
 * Everything in this file is decoration. It draws from its own random sequence and never touches
 * balls or objects in a way the physics reads, so a headless run gives exactly the same bounces.
 */

const TAU = Math.PI * 2;
const MAX_PARTICLES = 1100;

function withFx(state: SimulationState, run: (rng: { value: number }) => void): void {
  if (!state.effects) return;
  const rng = { value: state.fxRngState };
  run(rng);
  state.fxRngState = rng.value;
}

function push(state: SimulationState, particle: Particle): void {
  if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
  state.particles.push(particle);
}

/** Streaks thrown off a surface, in a fan around its normal. */
export function emitSparks(
  state: SimulationState,
  scene: ProjectScene,
  x: number,
  y: number,
  nx: number,
  ny: number,
  count: number,
  speed: number,
  tint: Tint,
  spread = 1.25
): void {
  withFx(state, (rng) => {
    const base = Math.atan2(ny, nx);
    const n = Math.round(count * scene.visual.particleIntensity);
    for (let i = 0; i < n; i++) {
      const a = base + randomRange(rng, -spread, spread);
      const v = speed * randomRange(rng, 0.25, 1);
      push(state, {
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        angle: a,
        spin: 0,
        size: randomRange(rng, 2.5, 5),
        reach: 0,
        span: 0,
        gravity: 700,
        drag: 3.2,
        life: 0,
        maxLife: randomRange(rng, 0.22, 0.5),
        tint,
      });
    }
  });
}

export function emitDots(
  state: SimulationState,
  scene: ProjectScene,
  x: number,
  y: number,
  count: number,
  speed: number,
  size: number,
  tint: Tint
): void {
  withFx(state, (rng) => {
    const n = Math.round(count * scene.visual.particleIntensity);
    for (let i = 0; i < n; i++) {
      const a = nextRandom(rng) * TAU;
      const v = speed * Math.sqrt(nextRandom(rng));
      push(state, {
        kind: 'dot',
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        angle: 0,
        spin: 0,
        size: size * randomRange(rng, 0.35, 1),
        reach: 0,
        span: 0,
        gravity: 500,
        drag: 2.4,
        life: 0,
        maxLife: randomRange(rng, 0.35, 0.8),
        tint,
      });
    }
  });
}

/** Thin circle that runs outwards from a point or from a whole ring. */
export function emitWave(
  state: SimulationState,
  x: number,
  y: number,
  radius: number,
  reach: number,
  width: number,
  duration: number,
  tint: Tint,
  delay = 0
): void {
  withFx(state, () => {
    push(state, {
      kind: 'wave',
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      spin: 0,
      size: width,
      reach,
      span: radius,
      gravity: 0,
      drag: 0,
      life: -delay,
      maxLife: duration,
      tint,
    });
  });
}

/**
 * Breaks an arc of a ring into curved pieces. They let go one after another, starting where the
 * ball went through.
 */
export function emitArcShards(
  state: SimulationState,
  scene: ProjectScene,
  ring: LiveObject,
  from: number, // world angles
  to: number,
  exitAngle: number,
  options: { unzip?: number; power?: number; tint?: (angle: number) => Tint } = {}
): void {
  withFx(state, (rng) => {
    const effect = scene.visual.breakEffect;
    const R = ring.liveRadius;
    const arc = to - from;
    const thickness = ring.thickness ?? 12;
    const unzip = options.unzip ?? 0.16;
    const power = options.power ?? 1;
    const turn = (angle: number) => (((angle - ring.angle) / TAU) % 1 + 1) % 1;
    const tintAt = options.tint ?? ((angle: number): Tint => ({ from: 'ring', depth: ring.depth, turn: turn(angle) }));
    const awayFrom = (angle: number) => {
      const d = Math.abs(((angle - exitAngle + Math.PI * 3) % TAU) - Math.PI);
      return d / Math.PI;
    };
    if (effect === 'wave') return;

    if (effect === 'dust') {
      const n = Math.round((R * arc) / 9 * Math.min(1.4, scene.visual.particleIntensity));
      for (let i = 0; i < n; i++) {
        const a = from + arc * nextRandom(rng);
        const v = randomRange(rng, 40, 420) * power;
        push(state, {
          kind: 'dot',
          x: ring.x + Math.cos(a) * R,
          y: ring.y + Math.sin(a) * R,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          angle: 0,
          spin: 0,
          size: randomRange(rng, 2, 5.5),
          reach: 0,
          span: 0,
          gravity: 420,
          drag: 2,
          life: -awayFrom(a) * unzip,
          maxLife: randomRange(rng, 0.5, 1.1),
          tint: tintAt(a),
        });
      }
      return;
    }

    const pieces = Math.max(2, Math.min(56, Math.round((R * arc) / 38)));
    const step = arc / pieces;
    for (let i = 0; i < pieces; i++) {
      const a = from + step * (i + 0.5);
      const away = awayFrom(a);
      const out = randomRange(rng, 90, 460) * power;
      const along = randomRange(rng, -170, 170) + (ring.rotationSpeed ?? 0) * R * 0.5;
      push(state, {
        kind: 'shard',
        x: ring.x + Math.cos(a) * R,
        y: ring.y + Math.sin(a) * R,
        vx: Math.cos(a) * out - Math.sin(a) * along,
        vy: Math.sin(a) * out + Math.cos(a) * along,
        angle: a,
        spin: randomRange(rng, -7, 7),
        size: thickness,
        reach: R,
        span: step * randomRange(rng, 0.62, 0.9),
        gravity: 1500,
        drag: 0.6,
        life: -away * unzip,
        maxLife: randomRange(rng, 0.75, 1.25),
        tint: tintAt(a),
      });
    }
    const sparks = Math.round(10 * scene.visual.particleIntensity);
    for (let i = 0; i < sparks; i++) {
      const a = from + arc * nextRandom(rng);
      const v = randomRange(rng, 200, 700) * power;
      push(state, {
        kind: 'spark',
        x: ring.x + Math.cos(a) * R,
        y: ring.y + Math.sin(a) * R,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        angle: a,
        spin: 0,
        size: randomRange(rng, 2, 4.5),
        reach: 0,
        span: 0,
        gravity: 600,
        drag: 3,
        life: -awayFrom(a) * unzip,
        maxLife: randomRange(rng, 0.25, 0.55),
        tint: tintAt(a),
      });
    }
  });
}

/** Rectangular pieces for blocks that are not part of a ring. */
export function emitBricks(state: SimulationState, scene: ProjectScene, obj: LiveObject, tint: Tint): void {
  withFx(state, (rng) => {
    const cols = Math.max(2, Math.round(obj.width / 34));
    const rows = Math.max(1, Math.round(obj.height / 26));
    const cos = Math.cos(obj.angle);
    const sin = Math.sin(obj.angle);
    if (scene.visual.breakEffect === 'wave') return;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const lx = ((c + 0.5) / cols - 0.5) * obj.width;
        const ly = ((r + 0.5) / rows - 0.5) * obj.height;
        push(state, {
          kind: 'brick',
          x: obj.x + lx * cos - ly * sin,
          y: obj.y + lx * sin + ly * cos,
          vx: lx * randomRange(rng, 2, 5) + randomRange(rng, -120, 120),
          vy: ly * randomRange(rng, 2, 5) + randomRange(rng, -320, 60),
          angle: obj.angle,
          spin: randomRange(rng, -8, 8),
          size: obj.width / cols - 4,
          reach: obj.height / rows - 4,
          span: 0,
          gravity: 1500,
          drag: 0.6,
          life: 0,
          maxLife: randomRange(rng, 0.7, 1.15),
          tint,
        });
      }
    }
  });
}

export function emitConfetti(
  state: SimulationState,
  scene: ProjectScene,
  x: number,
  y: number,
  count: number,
  power: number
): void {
  withFx(state, (rng) => {
    const n = Math.round(count * Math.min(1.6, scene.visual.particleIntensity));
    for (let i = 0; i < n; i++) {
      const a = nextRandom(rng) * TAU;
      const v = power * Math.sqrt(randomRange(rng, 0.04, 1));
      push(state, {
        kind: 'confetti',
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - power * 0.35,
        angle: nextRandom(rng) * TAU,
        spin: randomRange(rng, -9, 9),
        size: randomRange(rng, 9, 17),
        reach: randomRange(rng, 6, 11),
        span: nextRandom(rng) * TAU,
        gravity: 900,
        drag: 2.1,
        life: -nextRandom(rng) * 0.08,
        maxLife: randomRange(rng, 1.3, 2.4),
        tint: { from: 'palette', index: Math.floor(nextRandom(rng) * 5) },
      });
    }
  });
}

/** Pushes the camera in a direction; a spring brings it back. */
export function kick(state: SimulationState, dx: number, dy: number, power: number): void {
  if (!state.effects) return;
  state.stage.kickVx += dx * power;
  state.stage.kickVy += dy * power;
}

export function punch(state: SimulationState, power: number): void {
  if (!state.effects) return;
  state.stage.zoomVelocity += power;
}

export function ringHit(ring: LiveObject, worldAngle: number, strength: number, delay = 0): void {
  ring.hits.push({ angle: worldAngle - ring.angle, age: -delay, strength });
  if (ring.hits.length > 7) ring.hits.shift();
}

export function updateEffects(state: SimulationState, scene: ProjectScene, dt: number, sceneDt: number): void {
  for (const obj of state.objects) {
    if (obj.flash > 0) obj.flash = Math.max(0, obj.flash - sceneDt * 4.5);
    if (obj.hits.length > 0) {
      for (const hit of obj.hits) hit.age += sceneDt;
      if (obj.hits[0].age > 0.9) obj.hits.shift();
    }
    if (obj.segments) {
      for (const seg of obj.segments) {
        if (seg.flash > 0) seg.flash = Math.max(0, seg.flash - sceneDt * 4.5);
      }
    }
  }
  if (!state.effects) return;

  const list = state.particles;
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.life += sceneDt;
    if (p.life >= p.maxLife) continue;
    if (p.life > 0) {
      const keep = Math.exp(-p.drag * sceneDt);
      p.vx *= keep;
      p.vy = p.vy * keep + p.gravity * sceneDt;
      p.x += p.vx * sceneDt;
      p.y += p.vy * sceneDt;
      p.angle += p.spin * sceneDt;
    }
    list[kept++] = p;
  }
  list.length = kept;

  let echoes = 0;
  for (const echo of state.echoes) {
    echo.age += sceneDt;
    if (echo.age < 2.6) state.echoes[echoes++] = echo;
  }
  state.echoes.length = echoes;

  // Camera springs run in small steps, so 30 and 60 fps look alike.
  const stage = state.stage;
  const steps = Math.max(1, Math.round(dt * 240));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    stage.kickVx += (-420 * stage.kickX - 26 * stage.kickVx) * h;
    stage.kickVy += (-420 * stage.kickY - 26 * stage.kickVy) * h;
    stage.kickX += stage.kickVx * h;
    stage.kickY += stage.kickVy * h;
    stage.zoomVelocity += (-190 * stage.zoom - 17 * stage.zoomVelocity) * h;
    stage.zoom += stage.zoomVelocity * h;
  }
  // While rings fall away the camera moves closer; after the finale it lets go again.
  let outer = 0;
  for (const obj of state.objects) {
    if (obj.type === 'ring' && obj.role === 'arena' && !obj.broken && obj.enabled !== false) {
      outer = Math.max(outer, obj.liveRadius);
    }
  }
  const wanted = scene.arena.collapse && outer > 0 ? Math.max(1, Math.min(1.65, scene.arena.outerRadius / (outer + 14))) : 1;
  const holding = outer === 0 && state.timeSec - state.phaseSince < 0.5;
  if (!holding) stage.focus += (wanted - stage.focus) * (1 - Math.exp(-2.4 * dt));
  stage.flash = Math.max(0, stage.flash - dt * 3.2);
  stage.pulse *= Math.exp(-3.4 * dt);
  stage.counterPunch *= Math.exp(-9 * dt);
  const counter = counterOf(state, scene).value;
  if (counter !== stage.counterKey) {
    // Percentages and crowds change all the time and only nod; single steps get the full punch.
    const lively = scene.mode === 'paint' || scene.mode === 'grow' || scene.mode === 'multiply' || scene.mode === 'math';
    if (stage.counterKey !== '') stage.counterPunch = Math.max(stage.counterPunch, lively ? 0.3 : 1);
    stage.counterKey = counter;
  }
  state.colorTime += sceneDt * scene.visual.colorTransitionSpeed;
}
