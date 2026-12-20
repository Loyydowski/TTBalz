import {
  ProjectScene,
  SceneObject,
  SimulationState,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

function formatMathLabel(obj: SceneObject): string {
  const op = obj.mathOp ?? 'add';
  const val = obj.mathValue ?? 2;
  if (op === 'add') return `+${val}`;
  if (op === 'sub') return `−${val}`;
  if (op === 'mul') return `×${val}`;
  return `÷${val}`;
}

export interface RenderOptions {
  selectedObjectId?: string | null;
  editMode?: boolean;
  showSafeGuides?: boolean;
}

export function renderSimulationFrame(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  scene: ProjectScene,
  options: RenderOptions = {}
): void {
  const w = WORLD_WIDTH;
  const h = WORLD_HEIGHT;
  const visual = scene.visual;

  ctx.save();

  // Motion blur or crisp clear
  if (visual.motionBlur > 0.02 && state.frame > 1 && scene.mode !== 'paint') {
    const alpha = Math.max(0.14, 1 - visual.motionBlur * 0.85);
    ctx.globalAlpha = alpha;
    drawBackground(ctx, w, h, state, scene);
    ctx.globalAlpha = 1;
  } else {
    drawBackground(ctx, w, h, state, scene);
  }

  // Optional editor grid
  if (visual.showGrid || options.editMode) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1.5;
    const step = 90;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Apply damped screen shake
  ctx.translate(state.shakeOffsetX, state.shakeOffsetY);

  // Outer sleek arena border
  ctx.save();
  ctx.strokeStyle =
    visual.glowIntensity > 0.5 ? `${visual.accentColor}44` : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = Math.max(2, visual.borderWidth);
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.restore();

  // Paint mode persistent strokes
  if (state.paintMarks.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < state.paintMarks.length; i++) {
      const m = state.paintMarks[i];
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw portal link guide lines in edit mode
  if (options.editMode) {
    drawPortalLinks(ctx, state.objects);
  }

  // Draw all scene objects
  for (let i = 0; i < state.objects.length; i++) {
    const obj = state.objects[i];
    if (obj.enabled === false) continue;
    const flash = state.objectFlashes[obj.id] ?? 0;
    drawSceneObject(ctx, obj, scene, state, flash, obj.id === options.selectedObjectId, !!options.editMode);
  }

  // Draw smooth tapered ribbon ball trails (no segmented beads)
  if (visual.trailLength > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (visual.glowIntensity > 0.5) {
      ctx.globalCompositeOperation = 'lighter';
    }
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      const len = b.trail.length;
      if (len < 2) continue;
      ctx.strokeStyle = b.color;
      for (let t = 1; t < len; t++) {
        const prev = b.trail[t - 1];
        const curr = b.trail[t];
        const frac = t / (len - 1);
        ctx.globalAlpha = frac * frac * (visual.style === 'minimal' ? 0.34 : 0.48);
        ctx.lineWidth = Math.max(2, curr.r * 1.48 * frac);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Draw balls
  for (let i = 0; i < state.balls.length; i++) {
    const b = state.balls[i];
    drawBall(ctx, b, visual.glowIntensity, visual.style, visual.borderWidth);
  }

  // Draw particles & shockwave rings
  ctx.save();
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    ctx.globalAlpha = Math.max(0, p.alpha);
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.5, 5 * p.alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'shard') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.8, p.size * 0.55);
      ctx.lineTo(-p.size * 0.7, p.size * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.restore();

  // Optional crisp viral hook text & subtle counter HUD (rendered on top, shake-free)
  if (visual.showHookText && visual.hookText.trim().length > 0) {
    ctx.save();
    ctx.font = '700 54px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = visual.hookText.trim();
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(7, 9, 15, 0.85)';
    ctx.strokeText(text, w * 0.5, 130, w - 120);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, w * 0.5, 130, w - 120);
    ctx.restore();
  }

  if (visual.showCounterHud) {
    ctx.save();
    ctx.font = '600 30px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    const label =
      scene.mode === 'target'
        ? `CELE ${state.stats.targetsHit}/${Math.max(1, state.stats.totalTargets)}`
        : scene.mode === 'shatter'
        ? `BLOKI ${state.stats.blocksRemaining}`
        : `KULKI ${state.stats.activeBalls}`;
    ctx.fillText(label, 52, 54);
    if (state.stats.comboCount >= 5) {
      ctx.textAlign = 'right';
      ctx.fillStyle = visual.accentColor;
      ctx.fillText(`×${state.stats.comboCount}`, w - 52, 54);
    }
    ctx.restore();
  }

  // TikTok safe zone preview guides (editor only, never baked into exported video)
  if (options.showSafeGuides) {
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(249,115,22,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 160, w - 170, h - 420);
    ctx.restore();
  }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: SimulationState,
  scene: ProjectScene
): void {
  const { backgroundStyle, backgroundColor, backgroundColor2, accentColor } = scene.visual;

  if (backgroundStyle === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, backgroundColor);
    g.addColorStop(1, backgroundColor2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (backgroundStyle === 'radial' || backgroundStyle === 'pulse') {
    const pulseBoost = backgroundStyle === 'pulse' ? state.bgPulse * 210 : state.bgPulse * 90;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, 1040 + pulseBoost);
    g.addColorStop(0, backgroundColor2);
    g.addColorStop(1, backgroundColor);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    if (backgroundStyle === 'pulse' && state.bgPulse > 0.04) {
      ctx.save();
      ctx.globalAlpha = state.bgPulse * 0.14;
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  } else if (backgroundStyle === 'grid') {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.strokeStyle = `${backgroundColor2}`;
    ctx.lineWidth = 2;
    const offset = (state.timeSec * 36) % 72;
    for (let x = 0; x <= w; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = offset; y <= h; y += 72) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  b: SimulationState['balls'][number],
  glowIntensity: number,
  style: ProjectScene['visual']['style'],
  borderWidth: number
): void {
  ctx.save();
  const displayColor = b.hitFlash > 0.35 ? '#FFFFFF' : b.color;

  // Fast radial bloom halo (15x faster than ctx.shadowBlur, smoother look)
  if (glowIntensity > 0.12) {
    const haloR = b.radius * (1.55 + glowIntensity * 0.55);
    const halo = ctx.createRadialGradient(b.x, b.y, b.radius * 0.3, b.x, b.y, haloR);
    halo.addColorStop(0, `${b.color}${glowIntensity > 1 ? '66' : '44'}`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(b.x, b.y, haloR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = displayColor;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
  ctx.fill();

  if (style !== 'minimal') {
    const grad = ctx.createRadialGradient(
      b.x - b.radius * 0.32,
      b.y - b.radius * 0.34,
      b.radius * 0.08,
      b.x,
      b.y,
      b.radius
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.48)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (borderWidth > 0 && style === 'minimal') {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = Math.max(2, borderWidth * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPortalLinks(ctx: CanvasRenderingContext2D, objects: SceneObject[]): void {
  const groups = new Map<string, SceneObject[]>();
  for (const obj of objects) {
    if (obj.type === 'portal' && obj.portalPairId) {
      const list = groups.get(obj.portalPairId) ?? [];
      list.push(obj);
      groups.set(obj.portalPairId, list);
    }
  }
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 2.5;
  groups.forEach((list) => {
    if (list.length >= 2) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
      ctx.beginPath();
      ctx.moveTo(list[0].x, list[0].y);
      ctx.lineTo(list[1].x, list[1].y);
      ctx.stroke();
    }
  });
  ctx.restore();
}

function drawSceneObject(
  ctx: CanvasRenderingContext2D,
  obj: SceneObject,
  scene: ProjectScene,
  state: SimulationState,
  flash: number,
  selected: boolean,
  editMode: boolean
): void {
  const glow = scene.visual.glowIntensity;
  const color = obj.type === 'ring' ? obj.color : flash > 0.35 ? '#FFFFFF' : obj.color;

  ctx.save();

  if (obj.type === 'ring') {
    const r = obj.radius ?? 360;
    const thick = obj.thickness ?? 14;
    const gap = obj.gapAngle ?? 0;
    const center = obj.gapCenter ?? 0;
    const ringGlow = glow + flash * 0.9;
    ctx.lineCap = 'round';
    const traceArc = () => {
      ctx.beginPath();
      if (gap > 0.005) {
        ctx.arc(obj.x, obj.y, r, center + gap * 0.5, center - gap * 0.5 + Math.PI * 2);
      } else {
        ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
      }
    };
    if (ringGlow > 0.15) {
      ctx.strokeStyle = obj.color;
      ctx.globalAlpha = Math.min(0.36, 0.12 * ringGlow);
      ctx.lineWidth = thick + 24 * ringGlow;
      traceArc();
      ctx.stroke();
      ctx.globalAlpha = Math.min(0.55, 0.2 * ringGlow);
      ctx.lineWidth = thick + 10 * ringGlow;
      traceArc();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = thick;
    ctx.strokeStyle = color;
    traceArc();
    ctx.stroke();
    if (flash > 0.15) {
      ctx.globalAlpha = flash * 0.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, thick * 0.38);
      traceArc();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else if (obj.type === 'wall' || obj.type === 'platform' || obj.type === 'spinner') {
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.angle);
    if (glow > 0.2) {
      ctx.fillStyle = obj.color;
      ctx.globalAlpha = Math.min(0.22, 0.1 * glow);
      roundRect(
        ctx,
        -obj.width * 0.5 - 8,
        -obj.height * 0.5 - 8,
        obj.width + 16,
        obj.height + 16,
        obj.height * 0.5 + 8
      );
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color;
    roundRect(ctx, -obj.width * 0.5, -obj.height * 0.5, obj.width, obj.height, obj.height * 0.45);
    ctx.fill();
    if (obj.type === 'spinner') {
      ctx.fillStyle = '#0D0F13';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(5, obj.height * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (obj.type === 'shatter_block') {
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.angle);
    const hp = obj.hp ?? 1;
    const maxHp = Math.max(1, obj.maxHp ?? hp);
    ctx.globalAlpha = 0.45 + 0.55 * (hp / maxHp);
    if (glow > 0.25) {
      ctx.fillStyle = obj.color;
      ctx.globalAlpha = 0.16;
      roundRect(ctx, -obj.width * 0.5 - 6, -obj.height * 0.5 - 6, obj.width + 12, obj.height + 12, 16);
      ctx.fill();
      ctx.globalAlpha = 0.45 + 0.55 * (hp / maxHp);
    }
    ctx.fillStyle = color;
    roundRect(ctx, -obj.width * 0.5, -obj.height * 0.5, obj.width, obj.height, 12);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#0D0F13';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(hp), 0, 2);
  } else if (obj.type === 'spike') {
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.angle);
    const teeth = Math.max(2, Math.floor(obj.width / 26));
    const tw = obj.width / teeth;
    const traceSpikes = () => {
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const sx = -obj.width * 0.5 + i * tw;
        ctx.moveTo(sx, obj.height * 0.5);
        ctx.lineTo(sx + tw * 0.5, -obj.height * 0.5);
        ctx.lineTo(sx + tw, obj.height * 0.5);
      }
      ctx.closePath();
    };
    if (glow > 0.2) {
      ctx.strokeStyle = '#EF4444';
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 10;
      traceSpikes();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = flash > 0.2 ? '#FFFFFF' : '#EF4444';
    traceSpikes();
    ctx.fill();
  } else if (obj.type === 'target') {
    const r = obj.radius ?? 50;
    if (glow > 0.2) {
      ctx.strokeStyle = obj.color;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    if ((obj.targetHitCount ?? 0) > 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(obj.targetHitCount), obj.x, obj.y + r + 24);
    }
  } else if (obj.type === 'portal') {
    const r = obj.radius ?? 68;
    const pulse = 1 + Math.sin(state.timeSec * 6) * 0.06;
    ctx.translate(obj.x, obj.y);
    ctx.rotate(state.timeSec * 1.8 * (obj.portalRole === 'b' ? -1 : 1));
    const g = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r * pulse * 1.35);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.24, obj.color);
    g.addColorStop(0.62, `${obj.color}55`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.setLineDash([20, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (obj.type === 'math_gate') {
    ctx.translate(obj.x, obj.y);
    if (glow > 0.2) {
      ctx.strokeStyle = obj.color;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 14;
      roundRect(ctx, -obj.width * 0.5, -obj.height * 0.5, obj.width, obj.height, 16);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = `${obj.color}26`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    roundRect(ctx, -obj.width * 0.5, -obj.height * 0.5, obj.width, obj.height, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 40px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatMathLabel(obj), 0, 2);
  } else if (obj.type === 'ball_emitter' && editMode) {
    ctx.strokeStyle = obj.color;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = obj.color;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Selection bounding highlight in edit mode
  if (selected && editMode) {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.type === 'ring' || obj.type === 'portal' || obj.type === 'target' ? 0 : obj.angle);
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    if (obj.type === 'ring' || obj.type === 'portal' || obj.type === 'target' || obj.type === 'ball_emitter') {
      const r = (obj.radius ?? 44) + 18;
      ctx.strokeRect(-r, -r, r * 2, r * 2);
    } else {
      ctx.strokeRect(-obj.width * 0.5 - 10, -obj.height * 0.5 - 10, obj.width + 20, obj.height + 20);
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
