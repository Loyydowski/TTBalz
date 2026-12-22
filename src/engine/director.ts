import { getModeDefinition } from './presets';
import { clamp, probeRing } from './rings';
import { nextRandom, randomRange } from './rng';
import { ARENA_Y, BallEntity, LiveObject, ProjectScene, RingSegment, SimulationState } from './types';

/**
 * The director keeps a clip in rhythm. It plans when each step of a round should happen and, at a
 * bounce, may turn the ball by a few degrees so that the plan holds. The physics stays the same:
 * between bounces nothing is ever moved.
 */

/** Time left after a finale for the pieces to fall before the next round or the end of the clip. */
export const CELEBRATION_SEC = 1.5;

const DEG = Math.PI / 180;

export function planRounds(scene: ProjectScene): { rounds: number; length: number } {
  const duration = scene.exportConfig.durationSec;
  const ideal = getModeDefinition(scene.mode).roundSec;
  const wanted = scene.physics.rounds > 0 ? scene.physics.rounds : Math.round(duration / ideal);
  const rounds = clamp(Math.round(wanted), 1, Math.max(1, Math.floor(duration / 5)));
  return { rounds, length: Math.max(3, duration / rounds - CELEBRATION_SEC) };
}

/** When a round that starts now should end: at the next planned finale that leaves room to play. */
export function finaleAfter(scene: ProjectScene, now: number): number {
  const { rounds, length } = planRounds(scene);
  for (let k = 0; k < rounds; k++) {
    const at = (k + 1) * length + k * CELEBRATION_SEC;
    if (at - now >= Math.min(4, length)) return at;
  }
  return now + length;
}

function activeRings(state: SimulationState): LiveObject[] {
  return state.objects.filter((o) => o.type === 'ring' && !o.broken && o.enabled !== false);
}

/** Number of steps in a round: rings to break, targets to hit and so on. */
function countSteps(state: SimulationState, scene: ProjectScene): number {
  const rings = activeRings(state);
  const segments = rings.flatMap((r) => r.segments ?? []);
  switch (scene.mode) {
    case 'classic':
      return Math.max(1, rings.filter((r) => r.breakable).length);
    case 'shatter':
      return Math.max(1, rings.length);
    case 'target':
      return Math.max(1, segments.filter((s) => s.orderNumber !== undefined).length);
    case 'color':
      return Math.max(1, segments.length);
    case 'portal':
      return segments.filter((s) => s.portalRole === 'a').reduce((sum, s) => sum + (s.maxUses ?? 1), 0) + 1;
    default:
      return 1;
  }
}

/** Last steps tend to run late, so some modes aim a little earlier. */
const HEAD_START: Partial<Record<ProjectScene['mode'], number>> = {
  accumulation: 1,
  target: 0.3,
  shatter: 0.8,
  paint: 0.2,
};

export function buildSchedule(state: SimulationState, scene: ProjectScene, rng: { value: number }): number[] {
  const steps = countSteps(state, scene);
  const weights = Array.from({ length: steps }, (_, i) => {
    const wobble = randomRange(rng, 0.68, 1.32);
    if (steps === 1) return 1;
    if (i === 0) return 0.6 * wobble;
    if (i === steps - 1) return 1.7;
    return wobble;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const span = state.finaleAt - (HEAD_START[scene.mode] ?? 0) - state.timeSec;
  let sum = 0;
  return weights.map((w) => {
    sum += w;
    return state.timeSec + (sum / total) * span;
  });
}

export interface Trace {
  kind: 'wall' | 'escape' | 'ball' | 'none';
  ring: LiveObject | null;
  segment: RingSegment | null;
  /** The ball clips the end of a wall, so it may still slip through the opening. */
  edge: boolean;
  /** Rings crossed from the inside through an opening. */
  passed: LiveObject[];
  /** Where and when the flight ends, and the normal of the surface it meets. */
  x: number;
  y: number;
  time: number;
  nx: number;
  ny: number;
}

interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** Seconds from now at which the flight starts. */
  delay: number;
}

/** Follows the flight of a ball until it touches something. */
export function trace(
  state: SimulationState,
  scene: ProjectScene,
  flight: Flight,
  rings: LiveObject[],
  stopAtEscape: boolean
): Trace {
  const g = scene.physics.gravity;
  const r = flight.radius;
  const h = 1 / 120;
  const frozen =
    scene.mode === 'accumulation' && !breaksThrough(state, scene) ? state.balls.filter((b) => b.frozen) : [];
  const passed: LiveObject[] = [];
  let px = flight.x;
  let py = flight.y;
  const end = (kind: Trace['kind'], i: number, extra: Partial<Trace> = {}): Trace => ({
    kind,
    ring: null,
    segment: null,
    edge: false,
    passed,
    x: px,
    y: py,
    time: flight.delay + i * h,
    nx: 0,
    ny: 0,
    ...extra,
  });
  for (let i = 1; i <= 220; i++) {
    const t = i * h;
    const x = flight.x + flight.vx * t;
    const y = flight.y + flight.vy * t + 0.5 * g * t * t;
    for (const other of frozen) {
      const reach = other.radius + r;
      const dx = x - other.x;
      const dy = y - other.y;
      const d2 = dx * dx + dy * dy;
      if (i > 2 && d2 < reach * reach) {
        const d = Math.sqrt(d2) || 1;
        return end('ball', i, { nx: dx / d, ny: dy / d });
      }
    }
    let enclosed = false;
    for (const ring of rings) {
      const dx = x - ring.x;
      const dy = y - ring.y;
      const d = Math.hypot(dx, dy);
      const R = ring.restRadius;
      if (d < R) enclosed = true;
      const reach = (ring.thickness ?? 12) * 0.5 + r;
      if (Math.abs(d - R) > reach) continue;
      const before = Math.hypot(px - ring.x, py - ring.y);
      const inside = before < R;
      const approaching = inside ? d > before : d < before;
      const spin = ring.angle + (ring.rotationSpeed ?? 0) * (flight.delay + t);
      const probe = probeRing(ring, Math.atan2(dy, dx) - spin);
      const side = inside ? -1 : 1;
      if (probe.solid) {
        if (!approaching) continue;
        return end('wall', i, { ring, segment: probe.segment, nx: (dx / d) * side, ny: (dy / d) * side });
      }
      if (probe.edges) {
        for (const edge of probe.edges) {
          const ex = Math.cos(edge + spin) * R;
          const ey = Math.sin(edge + spin) * R;
          if (Math.hypot(dx - ex, dy - ey) < reach + 2) return end('wall', i, { ring, edge: true });
        }
      }
      if (inside && d >= R) {
        passed.push(ring);
        if (stopAtEscape) return end('escape', i, { ring });
      }
    }
    if (!enclosed) return end('escape', i, { ring: passed[passed.length - 1] ?? null });
    px = x;
    py = y;
  }
  return end('none', 220);
}

/** The flight that follows a clean bounce, without any correction. */
function afterBounce(scene: ProjectScene, ball: BallEntity, from: Flight, hit: Trace): Flight | null {
  if (hit.edge || (hit.kind !== 'wall' && hit.kind !== 'ball')) return null;
  const t = hit.time - from.delay;
  const vx = from.vx;
  const vy = from.vy + scene.physics.gravity * t;
  const vn = vx * hit.nx + vy * hit.ny;
  if (vn >= 0) return null;
  const rx = vx - 2 * vn * hit.nx;
  const ry = vy - 2 * vn * hit.ny;
  const length = Math.hypot(rx, ry) || 1;
  const speed = Math.sqrt(Math.max(1, 2 * (ball.baseEnergy + scene.physics.gravity * (hit.y - ARENA_Y))));
  return {
    x: hit.x,
    y: hit.y,
    vx: (rx / length) * speed,
    vy: (ry / length) * speed,
    radius: from.radius,
    delay: hit.time,
  };
}

/** `late` grows from 0 to 1 while a step is overdue and allows larger corrections. */
type Intent = { kind: 'free' } | { kind: 'avoid' } | { kind: 'assist'; strength: number; late: number };
const FREE: Intent = { kind: 'free' };

function intentForStep(state: SimulationState, step: number): Intent {
  const due = state.schedule[step] ?? state.finaleAt;
  const previous = step > 0 ? state.schedule[step - 1] : state.roundStart;
  const interval = Math.max(0.5, due - previous);
  const now = state.timeSec;
  const open = due - Math.min(interval * 0.6, 0.9);
  const push = due - Math.min(interval * 0.3, 0.55);
  if (now < open) return { kind: 'avoid' };
  if (now < push) return FREE;
  return {
    kind: 'assist',
    strength: clamp(0.45 + (now - push) / Math.min(interval * 0.6, 0.9), 0, 1),
    late: clamp((now - due) / 1.4, 0, 1),
  };
}

interface Goal {
  intent: Intent;
  stopAtEscape: boolean;
  /** Largest correction in degrees while the round is on time. */
  reach: number;
  /** 1 = the goal is reached, above 0 = a step towards it. */
  score: (t: Trace) => number;
  /** Outcomes the round cannot afford yet. */
  forbidden?: (t: Trace) => boolean;
}

function goalOf(state: SimulationState, scene: ProjectScene, ball: BallEntity, rings: LiveObject[]): Goal | null {
  const escaped = (t: Trace) => (t.kind === 'escape' ? 1 : 0);
  const leaves = (t: Trace) => t.kind === 'escape' || t.edge;
  switch (scene.mode) {
    case 'classic': {
      const step = state.stats.ringsBroken;
      const next = state.schedule[step + 1];
      return {
        intent: intentForStep(state, step),
        stopAtEscape: false,
        reach: 26,
        score: (t) => (t.passed.length > 0 ? 1 : 0),
        // One bounce should not take two rings when the second one still has time.
        forbidden: next !== undefined && next - state.timeSec > 0.8 ? (t) => t.passed.length > 1 : undefined,
      };
    }
    case 'accumulation':
      return { intent: intentForStep(state, 0), stopAtEscape: true, reach: 34, score: escaped };
    case 'multiply': {
      const cap = Math.max(4, scene.physics.maxBalls);
      const at = clamp((state.timeSec - state.roundStart) / (state.finaleAt - state.roundStart), 0, 1.2);
      const wanted = cap ** (at ** 0.8);
      const now = Math.max(1, state.stats.activeBalls);
      const intent: Intent =
        now > wanted * 1.35
          ? { kind: 'avoid' }
          : now < wanted
            ? { kind: 'assist', strength: clamp((wanted / now - 1) * 0.6, 0.08, 1), late: 0 }
            : FREE;
      return { intent, stopAtEscape: true, reach: 24, score: escaped };
    }
    case 'target':
      return {
        intent: intentForStep(state, state.stats.targetsHit),
        stopAtEscape: false,
        reach: 34,
        score: (t) => (t.segment?.orderNumber === state.stats.nextTargetOrder ? 1 : 0),
      };
    case 'color':
      return {
        intent: intentForStep(state, state.stats.targetsHit),
        stopAtEscape: false,
        reach: 34,
        score: (t) => (t.segment && !t.segment.broken && t.segment.colorIndex === ball.tint ? 1 : 0),
      };
    case 'portal': {
      const last = state.schedule.length - 1;
      const step = Math.min(last, state.stats.targetsHit);
      if (step === last) return { intent: intentForStep(state, step), stopAtEscape: true, reach: 34, score: escaped };
      return {
        intent: intentForStep(state, step),
        stopAtEscape: true,
        reach: 28,
        score: (t) => (t.segment?.isPortal ? 1 : 0),
        forbidden: leaves,
      };
    }
    case 'shatter': {
      const order = [...rings].sort((a, b) => a.radius! - b.radius!);
      const step = state.stats.ringsBroken;
      const wall = order[Math.min(order.length - 1, step)];
      return {
        intent: intentForStep(state, step),
        stopAtEscape: false,
        reach: 30,
        // No way through yet? Then at least knock a brick out of the wall that is next.
        score: (t) => (t.passed.includes(wall) ? 1 : t.ring === wall && t.segment ? 0.6 : 0),
        forbidden: step < order.length - 1 ? leaves : undefined,
      };
    }
    default:
      return null;
  }
}

/**
 * The last ball of a round that runs late breaks through whatever is in its way: bricks in Shatter,
 * resting balls in Accumulation.
 */
export function breaksThrough(state: SimulationState, scene: ProjectScene): boolean {
  if (!scene.physics.directed || state.phase !== 'play') return false;
  const last = state.schedule.length - 1;
  const late = state.timeSec - state.schedule[last];
  if (scene.mode === 'shatter') return state.stats.ringsBroken >= last && late > 0.25;
  return scene.mode === 'accumulation' && late > 0.9;
}

/** How far a crack spreads to the neighbouring bricks in Shatter, 0..1. */
export function crackSpread(state: SimulationState, scene: ProjectScene): number {
  if (!scene.physics.directed) return 0.35;
  const step = state.stats.ringsBroken;
  const due = state.schedule[step] ?? state.finaleAt;
  const previous = step > 0 ? state.schedule[step - 1] : state.roundStart;
  const early = due - state.timeSec > (due - previous) * 0.7;
  return early ? 0.15 : clamp(0.4 + (state.timeSec - due) * 0.35, 0.3, 0.92);
}

/** Share of still empty canvas a straight stripe would cover. */
function stripeGain(state: SimulationState, ring: LiveObject, ball: BallEntity, vx: number, vy: number): number {
  const grid = state.paintGrid;
  if (!grid) return 0;
  const size = state.paintGridSize;
  const R = ring.liveRadius;
  const speed = Math.hypot(vx, vy) || 1;
  const ux = vx / speed;
  const uy = vy / speed;
  const cell = (R * 2) / size;
  let fresh = 0;
  for (let along = cell; along < R * 2; along += cell) {
    const cx = ball.x + ux * along;
    const cy = ball.y + uy * along;
    if (Math.hypot(cx - ring.x, cy - ring.y) > R - ball.radius) break;
    for (let side = -ball.radius + cell * 0.5; side < ball.radius; side += cell) {
      const gx = Math.floor((cx - uy * side - ring.x + R) / cell);
      const gy = Math.floor((cy + ux * side - ring.y + R) / cell);
      if (gx >= 0 && gy >= 0 && gx < size && gy < size && grid[gy * size + gx] === 0) fresh++;
    }
  }
  return fresh / Math.max(1, state.paintGridTotalCells);
}

/** Share of the canvas that should be covered by now. */
export function paintTarget(state: SimulationState): number {
  const end = state.schedule[0] ?? state.finaleAt;
  const at = clamp((state.timeSec - state.roundStart) / (end - state.roundStart), 0, 1);
  return 1 - (1 - at) ** 1.8;
}

/** Share of the canvas at which the circle counts as full; a late round is a little more forgiving. */
export function paintGoal(state: SimulationState, scene: ProjectScene): number {
  const due = state.schedule[0] ?? state.finaleAt;
  return scene.physics.directed ? 0.972 - 0.05 * clamp((state.timeSec - due) / 1.2, 0, 1) : 0.972;
}

/** A round that runs late moves a little faster, one that is early takes its time. */
export function paceOf(state: SimulationState, scene: ProjectScene): number {
  if (!scene.physics.directed || state.phase !== 'play') return 1;
  if (scene.mode === 'paint') {
    const covered = state.paintGridFilledCells / Math.max(1, state.paintGridTotalCells);
    return clamp(1 + (paintTarget(state) - covered) * 3, 0.85, 1.5);
  }
  if (scene.mode === 'target' || scene.mode === 'color' || scene.mode === 'shatter') {
    const step = scene.mode === 'shatter' ? state.stats.ringsBroken : state.stats.targetsHit;
    const due = state.schedule[step];
    return due === undefined ? 1 : 1 + 0.25 * clamp((state.timeSec - due) / 1.5, 0, 1);
  }
  return 1;
}

/**
 * Returns the angle (from the surface normal) at which the ball should leave the wall.
 * `angle` is what the physics gave; the result stays within a few degrees of it.
 */
export function steer(
  state: SimulationState,
  scene: ProjectScene,
  rng: { value: number },
  ball: BallEntity,
  wall: LiveObject,
  nx: number,
  ny: number,
  angle: number,
  speed: number,
  limit: number
): number {
  if (!scene.physics.directed || state.phase !== 'play') return angle;
  const direction = (a: number): [number, number] => {
    const n = Math.cos(a) * speed;
    const t = Math.sin(a) * speed;
    return [nx * n - ny * t, ny * n + nx * t];
  };

  if (scene.mode === 'paint') {
    const covered = state.paintGridFilledCells / Math.max(1, state.paintGridTotalCells);
    const lag = paintTarget(state) - covered;
    const strength = clamp(0.35 + lag * 7 + (covered > 0.86 ? 0.4 : 0), 0, 1);
    if (nextRandom(rng) > strength) return angle;
    const reach = (14 + 40 * strength) * DEG;
    let best = angle;
    let bestGain = -1;
    for (let i = -9; i <= 9; i++) {
      const a = clamp(angle + (i / 9) * reach, -limit, limit);
      const [vx, vy] = direction(a);
      // Large turns have to earn their place.
      const gain = stripeGain(state, wall, ball, vx, vy) * (1 - Math.abs(i) * 0.02);
      if (gain > bestGain) {
        best = a;
        bestGain = gain;
      }
    }
    return best;
  }

  const rings = activeRings(state);
  const goal = goalOf(state, scene, ball, rings);
  if (!goal) return angle;
  const { intent } = goal;
  const assist = intent.kind === 'assist' && nextRandom(rng) <= intent.strength;
  if (intent.kind !== 'avoid' && !assist && !goal.forbidden) return angle;

  const strength = intent.kind === 'assist' ? intent.strength : 0.5;
  const late = intent.kind === 'assist' ? intent.late : 0;
  // Closing the exit may take any angle: next to it even a large turn is the smaller surprise.
  const reach = assist ? (12 + (goal.reach - 12) * strength + 14 * late) * DEG : 56 * DEG;
  const side = nextRandom(rng) < 0.5 ? 1 : -1;
  const look = (a: number): [Trace, Flight] => {
    const [vx, vy] = direction(a);
    const flight = { x: ball.x, y: ball.y, vx, vy, radius: ball.radius, delay: 0 };
    return [trace(state, scene, flight, rings, goal.stopAtEscape), flight];
  };
  let best = angle;
  let bestScore = 0;
  // Holes of a single brick are narrow, so Shatter looks closer.
  const steps = scene.mode === 'shatter' || !assist ? 18 : 8;
  for (let i = 0; i <= steps * 2; i++) {
    const k = Math.ceil(i / 2);
    const a = clamp(angle + (i % 2 === 1 ? side : -side) * (k / steps) * reach, -limit, limit);
    const [result, flight] = look(a);
    if (goal.forbidden?.(result)) continue;
    let score = goal.score(result);
    if (!assist) {
      if (intent.kind !== 'avoid' || (score < 1 && !result.edge)) return a;
      continue;
    }
    if (score >= 1) return a;
    // Not in one go, but maybe after one more bounce.
    const next = afterBounce(scene, ball, flight, result);
    if (next && goal.score(trace(state, scene, next, rings, goal.stopAtEscape)) >= 1) score = Math.max(score, 0.8);
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  if (assist && bestScore === 0) {
    // Nothing leads to the goal: any other way out keeps the ball from repeating itself.
    for (let i = 0; i < 6; i++) {
      const a = clamp(angle + randomRange(rng, -reach, reach), -limit, limit);
      if (!goal.forbidden || !goal.forbidden(look(a)[0])) return a;
    }
  }
  return best;
}

/** Picks the direction of a new ball: away from the exit while it is too early, towards it once it is time. */
export function aimLaunch(state: SimulationState, scene: ProjectScene, ball: BallEntity): void {
  if (!scene.physics.directed || state.phase !== 'play') return;
  const rings = activeRings(state);
  const goal = goalOf(state, scene, ball, rings);
  if (!goal || (goal.intent.kind === 'free' && !goal.forbidden)) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  const start = Math.atan2(ball.vy, ball.vx);
  const tries = 36;
  let fallback: [number, number] | null = null;
  for (let i = 0; i < tries; i++) {
    // Golden angle steps look random and still cover the whole circle.
    const a = start + i * 2.39996;
    const vx = Math.cos(a) * speed;
    const vy = Math.sin(a) * speed;
    const flight = { x: ball.x, y: ball.y, vx, vy, radius: ball.radius, delay: Math.max(0, ball.hold) };
    const result = trace(state, scene, flight, rings, goal.stopAtEscape);
    if (goal.forbidden?.(result)) continue;
    const score = goal.score(result);
    if (goal.intent.kind === 'assist' ? score >= 1 : score < 1 && !result.edge) {
      ball.vx = vx;
      ball.vy = vy;
      return;
    }
    if (goal.intent.kind === 'assist' && !fallback) {
      const next = afterBounce(scene, ball, flight, result);
      if (next && goal.score(trace(state, scene, next, rings, goal.stopAtEscape)) >= 1) fallback = [vx, vy];
    }
  }
  if (fallback) [ball.vx, ball.vy] = fallback;
}
