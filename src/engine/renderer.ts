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
  if (op === 'sub') return `-${val}`;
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

  // Motion blur or crisp clear (avoid ghosting rotating text/numbers on segmented rings)
  const allowFrameBlur =
    scene.mode !== 'paint' &&
    scene.mode !== 'lines' &&
    scene.mode !== 'target' &&
    scene.mode !== 'shatter' &&
    scene.mode !== 'color' &&
    scene.mode !== 'portal';
  if (visual.motionBlur > 0.02 && state.frame > 1 && allowFrameBlur) {
    const alpha = Math.max(0.16, 1 - visual.motionBlur * 0.85);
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

  ctx.translate(state.shakeOffsetX, state.shakeOffsetY);

  // Outer sleek arena border
  ctx.save();
  ctx.strokeStyle =
    visual.glowIntensity > 0.5 ? `${visual.accentColor}40` : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = Math.max(2, visual.borderWidth);
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.restore();

  // Paint mode: continuous rainbow brush strokes clipped cleanly to the ring interior
  if (state.paintMarks.length > 0) {
    const paintRing = state.objects.find((o) => o.type === 'ring' && o.enabled !== false);
    ctx.save();
    if (paintRing) {
      ctx.beginPath();
      ctx.arc(paintRing.x, paintRing.y, Math.max(10, (paintRing.radius ?? 440) - 6), 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < state.paintMarks.length; i++) {
      const m = state.paintMarks[i];
      ctx.globalAlpha = m.alpha;
      if (m.prevX !== undefined && m.prevY !== undefined && Math.hypot(m.x - m.prevX, m.y - m.prevY) > 1) {
        ctx.strokeStyle = m.color;
        ctx.lineWidth = m.r * 2;
        ctx.beginPath();
        ctx.moveTo(m.prevX, m.prevY);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Lines mode: intricate geometric web connecting every bounce point
  if (state.bounceLines.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < state.bounceLines.length; i++) {
      const line = state.bounceLines[i];
      const ageFrac = (i + 1) / state.bounceLines.length;
      ctx.globalAlpha = 0.28 + ageFrac * 0.62;
      ctx.strokeStyle = line.color;
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
    }
    // Live elastic guide line from last bounce point to active ball
    const activeBall = state.balls.find((b) => !b.frozen);
    if (state.lastBouncePoint && activeBall) {
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(state.lastBouncePoint.x, state.lastBouncePoint.y);
      ctx.lineTo(activeBall.x, activeBall.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Portal pair connection lines in edit mode
  if (options.editMode) {
    drawPortalLinks(ctx, state.objects);
  }

  // Scene objects
  for (let i = 0; i < state.objects.length; i++) {
    const obj = state.objects[i];
    if (obj.enabled === false || obj.broken) continue;
    const flash = state.objectFlashes[obj.id] ?? 0;
    drawSceneObject(ctx, obj, scene, state, flash, obj.id === options.selectedObjectId, !!options.editMode);
  }

  // Smooth tapered ribbon ball trails
  if (visual.trailLength > 0 && scene.mode !== 'paint') {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (visual.glowIntensity > 0.5) {
      ctx.globalCompositeOperation = 'lighter';
    }
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.frozen) continue;
      const len = b.trail.length;
      if (len < 2) continue;
      for (let t = 1; t < len; t++) {
        const prev = b.trail[t - 1];
        const curr = b.trail[t];
        const frac = t / (len - 1);
        ctx.strokeStyle = curr.color || b.color;
        ctx.globalAlpha = frac * frac * (visual.style === 'minimal' ? 0.34 : 0.46);
        ctx.lineWidth = Math.max(2, curr.r * 1.44 * frac);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Draw balls (frozen ones first, active ones on top)
  for (let pass = 0; pass < 2; pass++) {
    const drawFrozen = pass === 0;
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (Boolean(b.frozen) !== drawFrozen) continue;
      drawBall(ctx, b, visual.glowIntensity, visual.style, visual.borderWidth, scene.mode);
    }
  }

  // Particles & shockwave rings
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
      ctx.lineTo(p.size * 0.85, p.size * 0.55);
      ctx.lineTo(-p.size * 0.72, p.size * 0.72);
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

  // Optional hook text overlay
  if (visual.showHookText && visual.hookText.trim().length > 0) {
    ctx.save();
    ctx.font = '700 52px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = visual.hookText.trim();
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(7, 9, 15, 0.88)';
    ctx.strokeText(text, w * 0.5, 165, w - 120);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, w * 0.5, 165, w - 120);
    ctx.restore();
  }

  // Crisp live HUD matching each mode's core mechanic
  if (visual.showCounterHud) {
    ctx.save();
    ctx.font = '600 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';

    let leftLabel = `KULKI ${state.stats.activeBalls}`;
    if (scene.mode === 'classic') {
      leftLabel = `KRĘGI ${state.stats.ringsBroken}/${Math.max(1, state.stats.totalRings)}`;
    } else if (scene.mode === 'accumulation') {
      leftLabel = `ZAMROŻONE ${state.stats.frozenBalls}`;
    } else if (scene.mode === 'lines') {
      leftLabel = `LINIE ${state.stats.linesCount}`;
    } else if (scene.mode === 'paint') {
      leftLabel = `${state.stats.paintCoveragePct.toFixed(1)}%`;
    } else if (scene.mode === 'target') {
      leftLabel = `CEL ${Math.min(state.stats.nextTargetOrder, state.stats.totalTargets)}/${Math.max(1, state.stats.totalTargets)}`;
    } else if (scene.mode === 'shatter') {
      leftLabel = `SEGMENTY ${state.stats.blocksRemaining}`;
    } else if (scene.mode === 'color') {
      const rem = state.objects.reduce(
        (acc, o) => acc + (o.segments ? o.segments.filter((s) => !s.broken).length : 0),
        0
      );
      leftLabel = `POZOSTAŁO ${rem}`;
    }

    if (scene.mode !== 'paint') {
      ctx.fillText(leftLabel, 54, 58);
    }

    // Big centered percentage callout for Paint mode below the ring
    if (scene.mode === 'paint') {
      ctx.font = '700 84px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${state.stats.paintCoveragePct.toFixed(1)}%`, w * 0.5, 1560);
    }

    // Active countdown readout for Accumulation mode
    if (scene.mode === 'accumulation') {
      const active = state.balls.find((b) => !b.frozen);
      if (active && typeof active.timeLeft === 'number') {
        ctx.textAlign = 'right';
        ctx.fillStyle = active.timeLeft < 1.1 ? '#F87171' : '#34D399';
        ctx.fillText(`${Math.max(0, active.timeLeft).toFixed(1)}s`, w - 54, 58);
      }
    } else if (state.stats.comboCount >= 5) {
      ctx.textAlign = 'right';
      ctx.fillStyle = visual.accentColor;
      ctx.fillText(`×${state.stats.comboCount}`, w - 54, 58);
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
  borderWidth: number,
  mode: ProjectScene['mode']
): void {
  ctx.save();

  if (b.frozen) {
    // Frozen obstacle ball in Accumulation mode
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const displayColor = b.hitFlash > 0.35 && mode !== 'color' ? '#FFFFFF' : b.color;

  if (glowIntensity > 0.12) {
    const haloR = b.radius * (1.55 + glowIntensity * 0.55);
    const halo = ctx.createRadialGradient(b.x, b.y, b.radius * 0.25, b.x, b.y, haloR);
    halo.addColorStop(0, `${b.color.startsWith('#') ? b.color : '#FFFFFF'}${glowIntensity > 1 ? '55' : '38'}`);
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
    grad.addColorStop(0, 'rgba(255,255,255,0.45)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (mode === 'color') {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.stroke();
  } else if (borderWidth > 0 && style === 'minimal') {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = Math.max(2, borderWidth * 0.5);
    ctx.stroke();
  }

  // Countdown ring right around active ball in Accumulation mode
  if (mode === 'accumulation' && typeof b.timeLeft === 'number' && typeof b.maxTime === 'number' && b.maxTime > 0) {
    const frac = Math.max(0, Math.min(1, b.timeLeft / b.maxTime));
    ctx.strokeStyle = frac < 0.32 ? '#EF4444' : '#34D399';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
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

function drawSegmentedRing(
  ctx: CanvasRenderingContext2D,
  obj: SceneObject,
  scene: ProjectScene,
  state: SimulationState
): void {
  const segments = obj.segments;
  if (!segments) return;
  const r = obj.radius ?? 420;
  const thick = obj.thickness ?? 24;
  const glow = scene.visual.glowIntensity;
  const isTarget = scene.mode === 'target';
  const isShatter = scene.mode === 'shatter';

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.broken) continue;

    const ws = s.startAngle + obj.angle;
    const we = s.endAngle + obj.angle;
    const mid = (ws + we) * 0.5;
    const isNextTarget = isTarget && s.orderNumber === state.stats.nextTargetOrder;
    const segGlow = glow + s.flash * 0.9 + (isNextTarget ? 0.65 + Math.sin(state.timeSec * 8) * 0.25 : 0);

    ctx.save();
    ctx.lineCap = 'butt';

    if (s.isPortal) {
      // Glowing portal arc on the ring wall
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = thick + 24;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, r, ws, we);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.lineWidth = thick + 4;
      ctx.setLineDash([22, 12]);
      ctx.lineDashOffset = -state.timeSec * 65 * (s.portalRole === 'b' ? -1 : 1);
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, r, ws, we);
      ctx.stroke();
      ctx.setLineDash([]);

      // White inner rim
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = 0.65 + s.flash * 0.35;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, r, ws, we);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Remaining uses label
      if (typeof s.usesLeft === 'number') {
        const lx = obj.x + Math.cos(mid) * (r - thick - 28);
        const ly = obj.y + Math.sin(mid) * (r - thick - 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 28px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(s.usesLeft), lx, ly);
      }
    } else {
      // Regular / Target / Shatter / Color Match arc segment
      if (segGlow > 0.2) {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = Math.min(0.45, 0.14 * segGlow);
        ctx.lineWidth = thick + (isNextTarget ? 28 : 16);
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, r, ws, we);
        ctx.stroke();
      }

      ctx.globalAlpha = isTarget && !isNextTarget ? 0.58 : isShatter ? 0.55 + 0.45 * (s.hp / Math.max(1, s.maxHp)) : 1;
      ctx.strokeStyle = s.flash > 0.3 ? '#FFFFFF' : s.color;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, r, ws, we);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Crack notches for damaged Shatter segments
      if (isShatter && s.hp < s.maxHp) {
        ctx.strokeStyle = '#07090F';
        ctx.lineWidth = 3.5;
        const cracks = s.maxHp - s.hp;
        for (let c = 1; c <= cracks; c++) {
          const ca = ws + ((we - ws) * c) / (cracks + 1);
          const x1 = obj.x + Math.cos(ca) * (r - thick * 0.55);
          const y1 = obj.y + Math.sin(ca) * (r - thick * 0.55);
          const x2 = obj.x + Math.cos(ca + 0.03) * (r + thick * 0.55);
          const y2 = obj.y + Math.sin(ca + 0.03) * (r + thick * 0.55);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      // Labels inside/near segments
      if (isTarget && s.orderNumber !== undefined) {
        const lx = obj.x + Math.cos(mid) * (r + thick + 24);
        const ly = obj.y + Math.sin(mid) * (r + thick + 24);
        ctx.fillStyle = isNextTarget ? '#FFFFFF' : 'rgba(255,255,255,0.65)';
        ctx.font = `${isNextTarget ? '700 32px' : '600 24px'} "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(s.orderNumber), lx, ly);
      } else if (isShatter && s.maxHp > 1) {
        const lx = obj.x + Math.cos(mid) * r;
        const ly = obj.y + Math.sin(mid) * r;
        ctx.fillStyle = '#0A0D14';
        ctx.font = '700 20px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(s.hp), lx, ly);
      }
    }

    ctx.restore();
  }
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
    if (obj.segments && obj.segments.length > 0) {
      drawSegmentedRing(ctx, obj, scene, state);
    } else {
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
