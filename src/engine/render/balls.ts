import { css, mix, RGB } from '../color';
import { clamp, TAU } from '../rings';
import { BallEntity, ProjectScene, SimulationState, TrailPoint } from '../types';
import { Palette } from './palette';
import { Ctx } from './surface';

export function ballColor(ball: BallEntity, state: SimulationState, scene: ProjectScene, palette: Palette): RGB {
  if (ball.frozen) return palette.frozen;
  switch (scene.mode) {
    case 'multiply':
    case 'math':
    case 'color':
      return palette.crowd(ball.tint);
    case 'paint':
      return palette.gradient(ball.hue);
    case 'accumulation': {
      // The ball cools down while its time runs out.
      const left = ball.maxTime ? clamp((ball.timeLeft ?? 0) / ball.maxTime, 0, 1) : 1;
      return ball.escaped ? palette.ball : mix(palette.ball, palette.frozen, (1 - left) ** 1.6 * 0.75);
    }
    case 'grow': {
      const share = clamp(ball.radius / Math.max(1, scene.physics.maxBallRadius), 0, 1);
      return scene.visual.ringColorMode === 'angle'
        ? palette.gradient(share * 0.8 + state.timeSec * 0.05)
        : mix(palette.ball, palette.ring(share * 0.8), Math.min(1, share * 2.2));
    }
    default:
      return scene.physics.numberOfBalls > 1 ? palette.crowd(ball.tint) : palette.ball;
  }
}

/* ---------- Trails ---------- */

interface Knot {
  x: number;
  y: number;
  age: number; // 0 at the ball, 1 at the end of the trail
  t: number;
  corner: boolean;
}

/** Splits a trail at bounces and teleports into smooth pieces. */
function smoothPieces(trail: TrailPoint[], ball: BallEntity, now: number, seconds: number): Knot[][] {
  const pieces: Knot[][] = [];
  let piece: Knot[] = [];
  const add = (p: { x: number; y: number; t: number }, corner: boolean) => {
    const last = piece[piece.length - 1];
    if (last && Math.hypot(last.x - p.x, last.y - p.y) < 0.6) {
      last.corner = last.corner || corner;
      return;
    }
    piece.push({ x: p.x, y: p.y, t: p.t, age: clamp((now - p.t) / seconds, 0, 1), corner });
  };
  for (const point of trail) {
    if (point.cut) {
      if (piece.length > 1) pieces.push(piece);
      piece = [];
    }
    add(point, Boolean(point.bounce));
    if (point.bounce && piece.length > 0) {
      if (piece.length > 1) pieces.push(piece);
      piece = [{ ...piece[piece.length - 1] }];
    }
  }
  add({ x: ball.x, y: ball.y, t: now }, false);
  if (piece.length > 1) pieces.push(piece);
  return pieces;
}

export function drawTrails(ctx: Ctx, state: SimulationState, scene: ProjectScene, palette: Palette): void {
  const seconds = scene.visual.trailLength / 60;
  if (seconds <= 0) return;
  const fine = state.balls.length <= 14;
  const around = scene.visual.ringColorMode === 'angle';
  const crowd = scene.mode === 'multiply' || scene.mode === 'math' || scene.mode === 'color';

  ctx.save();
  // Every piece is opaque and faded towards the background; lighten and darken keep overlaps clean.
  ctx.globalCompositeOperation = palette.light ? 'darken' : 'lighten';
  for (const ball of state.balls) {
    if (ball.trail.length < 1 || ball.frozen) continue;
    const head = ballColor(ball, state, scene, palette);
    const width = (age: number) => ball.radius * 0.93 * (1 - age) ** 0.72;
    const color = (knot: Knot): string => {
      const tail = around && !crowd ? palette.gradient(knot.t * 0.45) : crowd ? head : palette.ring(0.25 + knot.age * 0.55);
      const tone = mix(head, tail, clamp(around ? 0.35 + knot.age * 2.2 : knot.age * 1.5, 0, 1));
      const strength = (palette.light ? 0.5 : 0.7) * (1 - knot.age) ** 1.5;
      return css(mix(palette.bg, tone, strength));
    };

    for (const piece of smoothPieces(ball.trail, ball, state.timeSec, seconds)) {
      const n = piece.length;
      const left: Array<[number, number]> = [];
      const right: Array<[number, number]> = [];
      for (let i = 0; i < n; i++) {
        const a = piece[Math.max(0, i - 1)];
        const b = piece[Math.min(n - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const w = width(piece[i].age);
        left.push([piece[i].x - (dy / d) * w, piece[i].y + (dx / d) * w]);
        right.push([piece[i].x + (dy / d) * w, piece[i].y - (dx / d) * w]);
      }
      for (let i = 0; i < n - 1; i++) {
        const a = piece[i];
        const b = piece[i + 1];
        if (fine) {
          const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
          gradient.addColorStop(0, color(a));
          gradient.addColorStop(1, color(b));
          ctx.fillStyle = gradient;
        } else {
          ctx.fillStyle = color(b);
        }
        // A hair of overlap hides the seams between neighbours.
        const ox = ((b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1)) * 0.6;
        const oy = ((b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1)) * 0.6;
        ctx.beginPath();
        ctx.moveTo(left[i][0], left[i][1]);
        ctx.lineTo(left[i + 1][0] + ox, left[i + 1][1] + oy);
        ctx.lineTo(right[i + 1][0] + ox, right[i + 1][1] + oy);
        ctx.lineTo(right[i][0], right[i][1]);
        ctx.fill();
      }
      const start = piece[0];
      if (start.corner) {
        ctx.fillStyle = color(start);
        ctx.beginPath();
        ctx.arc(start.x, start.y, width(start.age), 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/* ---------- Balls ---------- */

function drawBall(
  ctx: Ctx,
  ball: BallEntity,
  state: SimulationState,
  scene: ProjectScene,
  palette: Palette,
  rich: boolean
): void {
  const base = ballColor(ball, state, scene, palette);
  const r = ball.radius;
  const big = clamp((r - 50) / 90, 0, 1);
  const flash = ball.hitFlash * scene.visual.collisionFlash * (palette.light ? 0.35 : 0.85) * (1 - big * 0.85);
  const color = flash > 0 ? mix(base, palette.light ? palette.text : palette.spark, flash) : base;
  const speed = Math.hypot(ball.vx, ball.vy);

  // Smear over the part of the frame during which the shutter is open.
  const smear = (scene.visual.motionBlur * state.timeScale * speed) / 60;
  if (smear > 3 && !ball.frozen && ball.hold <= 0) {
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * smear, ball.y - (ball.vy / speed) * smear);
    ctx.lineTo(ball.x, ball.y);
    ctx.lineCap = 'round';
    ctx.lineWidth = r * 1.94;
    ctx.strokeStyle = css(color, 0.45);
    ctx.stroke();
  }

  // A hit flattens the ball against the wall, then it springs back past its shape.
  const ring = Math.exp(-ball.squashAge * 13) * Math.cos(ball.squashAge * 40);
  const press = ball.squashAmount * ring;
  const give = Math.min(0.36, 14 / r); // large balls give way by the same few pixels
  const flat = 1 - give * Math.max(-0.5, press);
  const wide = flat ** -0.72;
  const shift = Math.max(0, press) * r * give;
  const stretch = ball.frozen ? 0 : clamp(speed / 2600, 0, 1) * 0.13 * (1 - Math.min(1, Math.abs(press) * 3));

  ctx.save();
  ctx.translate(ball.x - ball.squashX * shift, ball.y - ball.squashY * shift);
  const normal = Math.atan2(ball.squashY, ball.squashX);
  ctx.rotate(normal);
  ctx.scale(flat, wide);
  ctx.rotate(-normal);
  if (stretch > 0.005) {
    const heading = Math.atan2(ball.vy, ball.vx);
    ctx.rotate(heading);
    ctx.scale(1 + stretch, 1 / (1 + stretch));
    ctx.rotate(-heading);
  }
  if (rich && !palette.light && !ball.frozen) {
    // Small balls glow like embers, large ones calm down to a plain disc with a lit rim.
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    core.addColorStop(0, css(mix(mix(color, palette.spark, 0.6 * (1 - big)), palette.bg, 0.2 * big)));
    core.addColorStop(0.55, css(mix(mix(color, palette.spark, 0.2 * (1 - big)), palette.bg, 0.12 * big)));
    core.addColorStop(1 - 6 / Math.max(12, r), css(color));
    core.addColorStop(1, css(mix(color, palette.spark, 0.4 * big)));
    ctx.fillStyle = core;
  } else {
    ctx.fillStyle = css(color);
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  if (ball.frozen) {
    const settle = Math.exp(-ball.frozenAge * 5);
    ctx.lineWidth = 3;
    ctx.strokeStyle = css(mix(palette.frozen, palette.spark, 0.35 + settle * 0.65), 0.9);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, r - 3), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();

  if (ball.timeLeft !== undefined && ball.maxTime && !ball.frozen && !ball.escaped) {
    const left = clamp(ball.timeLeft / ball.maxTime, 0, 1);
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r + 12, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = css(mix(palette.danger, palette.text, clamp(left * 2.4 - 0.3, 0, 1)), 0.95);
    ctx.stroke();
  }
}

export function drawBalls(ctx: Ctx, state: SimulationState, scene: ProjectScene, palette: Palette): void {
  const rich = state.balls.length <= 60;
  // Resting balls lie under the moving ones.
  for (const ball of state.balls) if (ball.frozen) drawBall(ctx, ball, state, scene, palette, rich);
  for (const ball of state.balls) if (!ball.frozen) drawBall(ctx, ball, state, scene, palette, rich);
}

/* ---------- Marks that belong to a mode ---------- */

/** Strings from the ring to the ball; a fresh one still trembles. */
export function drawStrings(ctx: Ctx, state: SimulationState, scene: ProjectScene, palette: Palette): void {
  if (state.bounceLines.length === 0) return;
  const ball = state.balls[0];
  ctx.lineCap = 'round';
  state.bounceLines.forEach((line, i) => {
    const ring = state.objects.find((o) => o.id === line.ringId);
    if (!ring) return;
    const world = ring.angle + line.angle;
    const R = ring.liveRadius - (ring.thickness ?? 10) / 2;
    const ax = ring.x + Math.cos(world) * R;
    const ay = ring.y + Math.sin(world) * R;
    const bx = ball?.x ?? ring.x;
    const by = ball?.y ?? ring.y;
    // A released string lets go of the wall and snaps back to the ball.
    const gone = line.released >= 0 ? clamp(line.released / 0.26, 0, 1) : 0;
    if (gone >= 1) return;
    const pull = gone * gone;
    const x = ax + (bx - ax) * pull;
    const y = ay + (by - ay) * pull;
    const length = Math.hypot(bx - x, by - y) || 1;
    const tremble = 26 * Math.exp(-line.age * 5.5) * Math.sin(line.age * 60) * Math.min(1, length / 300);
    const mx = (x + bx) / 2 - ((by - y) / length) * tremble;
    const my = (y + by) / 2 + ((bx - x) / length) * tremble;
    const at = state.bounceLines.length > 1 ? i / Math.max(14, state.bounceLines.length - 1) : 0;
    const base = scene.visual.ringColorMode === 'angle' ? palette.gradient(at) : palette.ring(at * 0.7);
    const fresh = Math.exp(-line.age * 4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx * 2 - (x + bx) / 2, my * 2 - (y + by) / 2, bx, by);
    ctx.strokeStyle = css(mix(base, palette.spark, fresh * 0.6), 0.55 + fresh * 0.45);
    ctx.lineWidth = (3.6 + fresh * 3) * scene.visual.lineWidth;
    ctx.stroke();
    if (gone > 0) return;
    ctx.beginPath();
    ctx.arc(ax, ay, 5 + fresh * 7, 0, TAU);
    ctx.fillStyle = css(mix(base, palette.spark, 0.4 + fresh * 0.6));
    ctx.fill();
  });
}

/** Outlines that a growing ball leaves behind. */
export function drawEchoes(ctx: Ctx, state: SimulationState, scene: ProjectScene, palette: Palette): void {
  for (const echo of state.echoes) {
    const fade = 1 - echo.age / 2.6;
    if (fade <= 0) continue;
    const tone = scene.visual.ringColorMode === 'angle' ? palette.gradient(echo.hue) : palette.ring(echo.hue);
    ctx.beginPath();
    ctx.arc(echo.x, echo.y, echo.r, 0, TAU);
    ctx.lineWidth = 2 + 3 * fade;
    ctx.strokeStyle = css(tone, 0.75 * fade ** 1.4);
    ctx.stroke();
  }
}
