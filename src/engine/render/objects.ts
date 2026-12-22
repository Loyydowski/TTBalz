import { css, mix, RGB } from '../color';
import { clamp, TAU } from '../rings';
import { LiveObject, MathOperation, ProjectScene, SimulationState } from '../types';
import { Palette } from './palette';
import { Ctx } from './surface';

const SIGNS: Record<MathOperation, string> = { add: '+', sub: '−', mul: '×', div: '÷' };

export function gateLabel(op: MathOperation | undefined, value: number | undefined): string {
  return `${SIGNS[op ?? 'add']}${Math.max(1, Math.round(value ?? 1))}`;
}

function bar(ctx: Ctx, width: number, height: number): void {
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, Math.min(height, width) / 2);
}

function drawObject(ctx: Ctx, obj: LiveObject, state: SimulationState, scene: ProjectScene, palette: Palette, font: string): void {
  const flash = obj.flash * scene.visual.collisionFlash;
  const lit = (color: RGB, share = 0.6) => css(mix(color, palette.spark, flash * share));
  const base = palette.object(obj, 0.35);

  ctx.save();
  ctx.translate(obj.x, obj.y);
  ctx.rotate(obj.type === 'target' || obj.type === 'portal' ? 0 : obj.angle);

  switch (obj.type) {
    case 'wall':
    case 'platform':
    case 'spinner': {
      const quiet = obj.role === 'arena' && obj.color === 'auto';
      const color = quiet ? mix(palette.bg, palette.text, obj.collects ? 0.85 : 0.3) : base;
      ctx.fillStyle = lit(color);
      bar(ctx, obj.width, obj.height);
      ctx.fill();
      if (obj.type === 'spinner') {
        ctx.beginPath();
        ctx.arc(0, 0, obj.height * 0.95, 0, TAU);
        ctx.fill();
        ctx.fillStyle = css(palette.bg);
        ctx.beginPath();
        ctx.arc(0, 0, obj.height * 0.4, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'spike': {
      const color = obj.color === 'auto' ? palette.danger : base;
      const teeth = Math.max(2, Math.round(obj.width / 34));
      const step = obj.width / teeth;
      ctx.fillStyle = lit(color);
      ctx.strokeStyle = lit(color);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-obj.width / 2, obj.height / 2);
      for (let i = 0; i < teeth; i++) {
        ctx.lineTo(-obj.width / 2 + step * (i + 0.5), -obj.height / 2);
        ctx.lineTo(-obj.width / 2 + step * (i + 1), obj.height / 2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'target': {
      const r = obj.radius ?? 44;
      if (obj.points === 0) {
        ctx.fillStyle = lit(mix(palette.bg, palette.text, 0.42), 0.9);
        ctx.beginPath();
        ctx.arc(0, 0, r * (1 + flash * 0.22), 0, TAU);
        ctx.fill();
        break;
      }
      const grow = 1 + flash * 0.1;
      ctx.lineWidth = r * 0.2;
      ctx.strokeStyle = lit(base);
      ctx.beginPath();
      ctx.arc(0, 0, (r - ctx.lineWidth / 2) * grow, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = lit(base);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38 * grow, 0, TAU);
      ctx.fill();
      break;
    }
    case 'portal': {
      const r = obj.radius ?? 58;
      const pair = Number.parseInt((obj.portalPairId ?? '1').replace(/\D/g, ''), 10) || 1;
      const color = obj.color === 'auto' ? palette.crowd(pair) : base;
      const turn = state.timeSec * (obj.portalRole === 'b' ? -2.2 : 2.2);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const radius = r * (1 - i * 0.27);
        const start = turn * (1 + i * 0.35) + i * 1.9;
        ctx.strokeStyle = css(mix(color, palette.spark, flash * 0.7), 1 - i * 0.22);
        ctx.lineWidth = 9 - i * 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius, start, start + TAU * (i === 0 ? 1 : 0.62));
        ctx.stroke();
      }
      break;
    }
    case 'math_gate': {
      const op = obj.mathOp ?? 'add';
      const good = op === 'add' || op === 'mul';
      const color = obj.color === 'auto' ? (good ? palette.good : palette.danger) : base;
      ctx.beginPath();
      ctx.roundRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height, 16);
      ctx.fillStyle = css(mix(palette.bg, color, 0.2 + flash * 0.35));
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = css(mix(color, palette.spark, flash * 0.4));
      ctx.stroke();
      ctx.fillStyle = css(mix(color, palette.text, palette.light ? 0.2 : 0.35));
      ctx.font = `700 ${Math.round(obj.height * 0.6)}px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gateLabel(op, obj.mathValue), 0, obj.height * 0.04);
      break;
    }
    case 'shatter_block': {
      const hp = clamp((obj.hp ?? 1) / Math.max(1, obj.maxHp ?? 1), 0, 1);
      ctx.beginPath();
      ctx.roundRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height, 10);
      ctx.fillStyle = lit(mix(palette.bg, base, 0.35 + 0.65 * hp));
      ctx.fill();
      // Cracks appear with every hit.
      const cracks = Math.round((1 - hp) * 4);
      ctx.strokeStyle = css(palette.bg);
      ctx.lineWidth = 4;
      for (let i = 0; i < cracks; i++) {
        const x = (((i * 0.37 + 0.21) % 1) - 0.5) * obj.width * 0.9;
        ctx.beginPath();
        ctx.moveTo(x, -obj.height / 2);
        ctx.lineTo(x + obj.width * 0.06, -obj.height * 0.05);
        ctx.lineTo(x - obj.width * 0.04, obj.height / 2);
        ctx.stroke();
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export function drawObjects(ctx: Ctx, state: SimulationState, scene: ProjectScene, palette: Palette, font: string): void {
  for (const obj of state.objects) {
    if (obj.enabled === false || obj.broken || obj.type === 'ring' || obj.type === 'ball_emitter') continue;
    drawObject(ctx, obj, state, scene, palette, font);
  }
}
