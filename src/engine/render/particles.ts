import { css, mix } from '../color';
import { TAU } from '../rings';
import { ProjectScene, SimulationState } from '../types';
import { Palette } from './palette';
import { Ctx } from './surface';

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function drawParticles(ctx: Ctx, state: SimulationState, scene: ProjectScene, palette: Palette): void {
  const weight = scene.visual.lineWidth;
  for (const p of state.particles) {
    const t = Math.max(0, p.life / p.maxLife);
    const waiting = p.life < 0;
    const color = palette.of(p.tint);
    switch (p.kind) {
      case 'spark': {
        if (waiting) break;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.lineCap = 'round';
        ctx.lineWidth = p.size * (1 - t * 0.7);
        ctx.strokeStyle = css(mix(palette.spark, color, 0.35 + t * 0.65), 1 - t * t);
        ctx.stroke();
        break;
      }
      case 'dot': {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.2, p.size * (1 - t) ** 0.7), 0, TAU);
        ctx.fillStyle = css(color, 1 - t * t * 0.6);
        ctx.fill();
        break;
      }
      case 'shard': {
        // Until its turn comes a shard looks like the ring it was cut from.
        const shrink = 1 - t ** 3 * 0.5;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(shrink, shrink);
        ctx.beginPath();
        const span = waiting ? p.span * 1.12 : p.span;
        ctx.arc(-p.reach, 0, p.reach, -span / 2, span / 2);
        ctx.lineWidth = Math.max(2, p.size * Math.min(1.2, weight) * 0.86);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = css(waiting ? mix(color, palette.spark, 0.35) : color, t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'brick':
      case 'confetti': {
        if (waiting) break;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        if (p.kind === 'confetti') ctx.scale(1, Math.cos(p.angle * 1.4 + p.span));
        ctx.fillStyle = css(color, t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1);
        ctx.fillRect(-p.size / 2, -p.reach / 2, p.size, p.reach);
        ctx.restore();
        break;
      }
      case 'wave': {
        if (waiting) break;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.span + p.reach * easeOut(t), 0, TAU);
        ctx.lineWidth = Math.max(0.4, p.size * (1 - t));
        ctx.strokeStyle = css(mix(color, palette.spark, 0.3), (1 - t) ** 1.4 * 0.9);
        ctx.stroke();
        break;
      }
    }
  }
}
