import { css, mix, RGB } from '../color';
import { clamp, TAU, wrapAngle } from '../rings';
import { LiveObject, ProjectScene, RingSegment, SimulationState } from '../types';
import { Palette } from './palette';
import { Ctx } from './surface';

const STEP = (2.2 * Math.PI) / 180;

function isRinging(ring: LiveObject): boolean {
  return ring.hits.some((h) => h.age >= 0 && h.age < 0.7);
}

/** How far the wall gives way at an angle: a knock that rings out and spreads along the ring. */
function bulge(ring: LiveObject, angle: number): number {
  let px = 0;
  for (const hit of ring.hits) {
    if (hit.age < 0 || hit.age > 0.7) continue;
    const swing = 13 * hit.strength * Math.exp(-hit.age / 0.15) * Math.sin(hit.age * TAU * 8.5);
    if (Math.abs(swing) < 0.12) continue;
    const width = (85 + 640 * hit.age) / ring.liveRadius;
    const q = wrapAngle(angle - ring.angle - hit.angle) / width;
    px += swing * Math.exp(-q * q);
  }
  return px;
}

function arcPath(ctx: Ctx, ring: LiveObject, from: number, to: number, ringing: boolean): void {
  if (!ringing) {
    ctx.arc(ring.x, ring.y, Math.max(0.1, ring.liveRadius), from, to);
    return;
  }
  const n = Math.max(2, Math.ceil((to - from) / STEP));
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    const r = ring.liveRadius + bulge(ring, a);
    const x = ring.x + Math.cos(a) * r;
    const y = ring.y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

/** Two bright fronts that run away from every hit. */
function pulseLevel(ring: LiveObject, relative: number): number {
  let level = 0;
  for (const hit of ring.hits) {
    if (hit.age < 0 || hit.age > 0.8) continue;
    const front = (hit.age * 1500) / ring.liveRadius;
    const width = 60 / ring.liveRadius + 0.05;
    const q = (Math.abs(wrapAngle(relative - hit.angle)) - front) / width;
    level += hit.strength * Math.exp(-hit.age / 0.22) * Math.exp(-q * q);
  }
  return Math.min(1, level);
}

function pulseGradient(ctx: Ctx, ring: LiveObject, color: RGB): CanvasGradient {
  const gradient = ctx.createConicGradient(ring.angle, ring.x, ring.y);
  const stops = 90;
  for (let i = 0; i <= stops; i++) {
    gradient.addColorStop(i / stops, css(color, pulseLevel(ring, (i / stops) * TAU) * 0.9));
  }
  return gradient;
}

function ringPaint(ctx: Ctx, ring: LiveObject, scene: ProjectScene, palette: Palette): string | CanvasGradient {
  if (scene.visual.ringColorMode === 'angle' && ring.color === 'auto') {
    const gradient = ctx.createConicGradient(ring.angle, ring.x, ring.y);
    for (let i = 0; i <= 24; i++) gradient.addColorStop(i / 24, css(palette.ring(ring.depth, (i % 24) / 24)));
    return gradient;
  }
  return css(palette.object(ring, ring.depth));
}

function segmentColor(ring: LiveObject, segment: RingSegment, palette: Palette): RGB {
  if (segment.colorIndex !== undefined) return palette.crowd(segment.colorIndex);
  if (segment.color !== 'auto') return palette.of({ from: 'fixed', color: segment.color });
  const middle = (segment.startAngle + segment.endAngle) / 2;
  return ring.color === 'auto' ? palette.ring(ring.depth, middle / TAU) : palette.object(ring);
}

/** Piece of a ring with softly rounded corners. */
export function sectorPath(
  ctx: Ctx,
  x: number,
  y: number,
  inner: number,
  outer: number,
  from: number,
  to: number
): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, outer), from, to);
  ctx.arc(x, y, Math.max(0.1, inner), to, from, true);
  ctx.closePath();
}

function fillSector(
  ctx: Ctx,
  ring: LiveObject,
  from: number,
  to: number,
  thickness: number,
  lift: number,
  color: string,
  corner: number
): void {
  const R = ring.liveRadius + lift;
  const inset = corner / R;
  if (to - from < inset * 2.2) return;
  sectorPath(ctx, ring.x, ring.y, R - thickness / 2 + corner, R + thickness / 2 - corner, from + inset, to - inset);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = corner * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawSegments(
  ctx: Ctx,
  ring: LiveObject,
  state: SimulationState,
  scene: ProjectScene,
  palette: Palette,
  font: string
): void {
  const thickness = (ring.thickness ?? 12) * Math.min(1.25, 0.35 + scene.visual.lineWidth * 0.65);
  const corner = Math.min(thickness * 0.28, 7);
  const next = state.stats.nextTargetOrder;
  const beat = 0.5 + 0.5 * Math.sin(state.timeSec * 7);

  if (ring.rail) {
    // What stays behind cleared fields still holds the ball, so it stays visible.
    ctx.beginPath();
    arcPath(ctx, ring, ring.angle, ring.angle + TAU, isRinging(ring));
    ctx.strokeStyle = css(mix(palette.bg, palette.text, palette.light ? 0.28 : 0.2));
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  for (const segment of ring.segments!) {
    if (segment.broken) continue;
    const from = ring.angle + segment.startAngle;
    const to = ring.angle + segment.endAngle;
    const middle = (from + to) / 2;
    const lift = bulge(ring, middle);
    let color = segmentColor(ring, segment, palette);

    if (segment.isPortal) {
      const pulse = 0.5 + 0.5 * Math.sin(state.timeSec * 4 + (segment.colorIndex ?? 0) * 2);
      const glow = mix(color, palette.spark, 0.12 + 0.18 * pulse + segment.flash * 0.6);
      fillSector(ctx, ring, from, to, thickness * 1.5, lift, css(glow), Math.min(9, thickness * 0.5));
      // One pip for every jump that is left.
      const uses = segment.usesLeft ?? 0;
      for (let i = 0; i < uses; i++) {
        const a = middle + ((i - (uses - 1) / 2) * 22) / ring.liveRadius;
        ctx.beginPath();
        ctx.arc(ring.x + Math.cos(a) * (ring.liveRadius + lift), ring.y + Math.sin(a) * (ring.liveRadius + lift), 5, 0, TAU);
        ctx.fillStyle = css(palette.inkOn(color), 0.85);
        ctx.fill();
      }
      continue;
    }
    if (scene.mode === 'portal') {
      color = mix(palette.bg, palette.text, palette.light ? 0.6 : 0.42);
    } else if (segment.maxHp > 1) {
      color = mix(color, palette.bg, 0.5 * (1 - (segment.hp - 1) / Math.max(1, segment.maxHp - 1)));
    }
    const numbered = segment.orderNumber !== undefined;
    const isNext = numbered && segment.orderNumber === next && state.phase === 'play';
    if (numbered) {
      color = isNext ? mix(palette.ball, palette.spark, beat * 0.22) : mix(color, palette.bg, palette.light ? 0.35 : 0.5);
    }
    if (segment.flash > 0) color = mix(color, palette.spark, segment.flash * 0.75 * scene.visual.collisionFlash);
    fillSector(ctx, ring, from, to, thickness * (isNext ? 1.1 : 1), lift, css(color), corner);

    if (numbered) {
      const r = ring.liveRadius + lift;
      ctx.font = `700 ${Math.round(Math.min(46, thickness * 0.76))}px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = css(isNext ? palette.inkOn(palette.ball) : palette.inkOn(color), isNext ? 1 : 0.88);
      ctx.fillText(String(segment.orderNumber), ring.x + Math.cos(middle) * r, ring.y + Math.sin(middle) * r + 3);
    }
  }
}

/** Rings near a ball catch its light. */
function drawBallLight(ctx: Ctx, ring: LiveObject, state: SimulationState, palette: Palette, width: number, trace: () => void): void {
  if (palette.light) return;
  let lit = 0;
  for (const ball of state.balls) {
    if (ball.frozen || lit >= 3) continue;
    const d = Math.abs(Math.hypot(ball.x - ring.x, ball.y - ring.y) - ring.liveRadius);
    const reach = 130 + ball.radius * 2;
    if (d > reach) continue;
    lit++;
    const light = ctx.createRadialGradient(ball.x, ball.y, 0, ball.x, ball.y, reach);
    light.addColorStop(0, css(mix(palette.ball, palette.spark, 0.5), 0.85));
    light.addColorStop(1, css(palette.ball, 0));
    ctx.beginPath();
    trace();
    ctx.strokeStyle = light;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

export function drawRings(
  ctx: Ctx,
  state: SimulationState,
  scene: ProjectScene,
  palette: Palette,
  font: string
): void {
  const rings = state.objects.filter((o) => o.type === 'ring' && !o.broken && o.enabled !== false);
  const stack = rings.filter((r) => r.breakable).sort((a, b) => a.liveRadius - b.liveRadius);
  const weight = scene.visual.lineWidth;

  for (const ring of rings) {
    if (ring.segments && ring.segments.length > 0) {
      drawSegments(ctx, ring, state, scene, palette, font);
      if (scene.mode === 'portal' || ring.rail) {
        ctx.lineCap = 'butt';
        drawBallLight(ctx, ring, state, palette, 3, () =>
          ctx.arc(ring.x, ring.y, Math.max(1, ring.liveRadius - (ring.thickness ?? 12) / 2 - 1), 0, TAU)
        );
      }
      continue;
    }
    const gap = ring.gapAngle ?? 0;
    const from = ring.angle + (ring.gapCenter ?? 0) + gap / 2;
    const to = from + TAU - gap;
    const ringing = isRinging(ring);
    // The ring to beat next is the strongest line of the stack.
    const rank = stack.indexOf(ring);
    const share = rank < 0 ? 1 : rank === 0 ? 1.1 : clamp(0.82 - rank * 0.02, 0.62, 0.82);
    const width = Math.max(2, (ring.thickness ?? 12) * weight * share);
    const trace = () => arcPath(ctx, ring, from, to, ringing);

    ctx.lineCap = gap > 0.001 ? 'round' : 'butt';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    trace();
    if (gap <= 0.001) ctx.closePath();
    ctx.strokeStyle = ringPaint(ctx, ring, scene, palette);
    ctx.lineWidth = width;
    ctx.stroke();

    drawBallLight(ctx, ring, state, palette, width, trace);

    if (ringing && scene.visual.collisionFlash > 0) {
      ctx.globalAlpha = scene.visual.collisionFlash;
      ctx.beginPath();
      trace();
      ctx.strokeStyle = pulseGradient(ctx, ring, palette.spark);
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
