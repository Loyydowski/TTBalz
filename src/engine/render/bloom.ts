import { css, RGB } from '../color';
import { createSurface, Ctx, Surface } from './surface';

const LEVELS = 5;
/** How much every blur size adds: tight core, soft body, wide air. */
const WEIGHTS = [0, 0.34, 0.3, 0.26, 0.22];

/**
 * Light that spills from bright shapes. The picture minus its background is halved step by step and
 * added back up, which gives a wide smooth blur without canvas filters.
 */
export class Bloom {
  private levels: Surface[] = [];
  private key = '';

  apply(ctx: Ctx, background: RGB, strength: number): void {
    if (strength <= 0.01) return;
    const { width, height } = ctx.canvas;
    const key = `${width}x${height}`;
    if (key !== this.key) {
      this.key = key;
      this.levels = Array.from({ length: LEVELS }, (_, i) =>
        createSurface(Math.max(2, Math.ceil(width / 2 ** (i + 1))), Math.max(2, Math.ceil(height / 2 ** (i + 1))))
      );
    }

    this.levels.forEach((level, i) => {
      const source = i === 0 ? ctx.canvas : this.levels[i - 1].canvas;
      const { ctx: c, canvas } = level;
      c.globalCompositeOperation = 'copy';
      c.globalAlpha = 1;
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'medium';
      c.drawImage(source, 0, 0, canvas.width, canvas.height);
      if (i === 0) {
        c.globalCompositeOperation = 'difference';
        c.fillStyle = css(background);
        c.fillRect(0, 0, canvas.width, canvas.height);
      }
    });

    for (let i = LEVELS - 1; i > 1; i--) {
      const target = this.levels[i - 1];
      target.ctx.globalCompositeOperation = 'lighter';
      target.ctx.globalAlpha = WEIGHTS[i] / WEIGHTS[i - 1];
      target.ctx.drawImage(this.levels[i].canvas, 0, 0, target.canvas.width, target.canvas.height);
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = Math.min(1, WEIGHTS[1] * strength);
    ctx.drawImage(this.levels[1].canvas, 0, 0, width, height);
    ctx.restore();
  }
}
