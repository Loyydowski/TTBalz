import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistory, pushHistory, redoHistory, undoHistory } from './history';
import { createProjectForMode, GAME_MODES } from './presets';
import { hashSeed, nextRandom } from './rng';
import { createInitialSimulation, stepSimulation } from './simulation';
import { getExportDimensions } from './types';

test('seeded PRNG produces identical sequences for the same seed', () => {
  const a = { value: hashSeed(42079) };
  const b = { value: hashSeed(42079) };
  const seqA = Array.from({ length: 10 }, () => nextRandom(a));
  const seqB = Array.from({ length: 10 }, () => nextRandom(b));
  assert.deepEqual(seqA, seqB);
});

test('physics simulation is strictly deterministic for identical seed and config', () => {
  const scene = createProjectForMode('classic', 98765);
  const simA = createInitialSimulation(scene);
  const simB = createInitialSimulation(scene);

  for (let i = 0; i < 180; i++) {
    stepSimulation(simA, scene, 1 / 60);
    stepSimulation(simB, scene, 1 / 60);
  }

  assert.equal(simA.frame, 180);
  assert.equal(simA.balls.length, simB.balls.length);
  assert.equal(simA.soundEvents.length, simB.soundEvents.length);
  for (let i = 0; i < simA.balls.length; i++) {
    assert.equal(simA.balls[i].x, simB.balls[i].x);
    assert.equal(simA.balls[i].y, simB.balls[i].y);
    assert.equal(simA.balls[i].vx, simB.balls[i].vx);
    assert.equal(simA.balls[i].vy, simB.balls[i].vy);
  }
});

test('all 11 game modes initialize cleanly and stay finite after 120 frames', () => {
  assert.equal(GAME_MODES.length, 11);
  for (const modeDef of GAME_MODES) {
    const scene = createProjectForMode(modeDef.id, 12345);
    const sim = createInitialSimulation(scene);
    assert.ok(sim.balls.length >= 1, `mode ${modeDef.id} should spawn balls`);
    for (let f = 0; f < 120; f++) {
      stepSimulation(sim, scene, 1 / 60);
    }
    for (const ball of sim.balls) {
      assert.ok(Number.isFinite(ball.x), `mode ${modeDef.id} x finite`);
      assert.ok(Number.isFinite(ball.y), `mode ${modeDef.id} y finite`);
      assert.ok(Number.isFinite(ball.vx), `mode ${modeDef.id} vx finite`);
      assert.ok(Number.isFinite(ball.vy), `mode ${modeDef.id} vy finite`);
    }
  }
});

test('grow mode increases ball radius after bounces', () => {
  const scene = createProjectForMode('grow', 777);
  const sim = createInitialSimulation(scene);
  const initialR = sim.balls[0].radius;
  for (let f = 0; f < 180; f++) {
    stepSimulation(sim, scene, 1 / 60);
  }
  assert.ok(sim.balls[0].radius > initialR, 'ball radius should grow after bouncing');
});

test('paint mode accumulates persistent paint marks and live coverage percentage', () => {
  const scene = createProjectForMode('paint', 555);
  const sim = createInitialSimulation(scene);
  for (let f = 0; f < 120; f++) {
    stepSimulation(sim, scene, 1 / 60);
  }
  assert.ok(sim.paintStrokes.length > 0, 'paint marks should accumulate');
  assert.ok(sim.stats.paintCoveragePct > 0, 'paint coverage percentage should increase');
});

test('classic mode initializes 5 breakable concentric rings', () => {
  const scene = createProjectForMode('classic', 42079);
  const sim = createInitialSimulation(scene);
  const rings = sim.objects.filter((o) => o.type === 'ring' && o.breakable);
  assert.equal(rings.length, 5);
  assert.equal(sim.stats.totalRings, 5);
});

test('accumulation mode freezes ball into obstacle after freezeTimeSec and spawns next ball', () => {
  const scene = createProjectForMode('accumulation', 111);
  scene.physics.freezeTimeSec = 1.0;
  const sim = createInitialSimulation(scene);
  assert.equal(sim.balls.length, 1);
  for (let f = 0; f < 75; f++) {
    stepSimulation(sim, scene, 1 / 60);
  }
  assert.ok(sim.stats.frozenBalls >= 1, 'at least one ball should freeze');
  assert.ok(sim.balls.length >= 2, 'next ball should spawn after freeze');
});

test('lines mode connects bounce points with geometric lines', () => {
  const scene = createProjectForMode('lines', 222);
  const sim = createInitialSimulation(scene);
  for (let f = 0; f < 180; f++) {
    stepSimulation(sim, scene, 1 / 60);
  }
  assert.ok(sim.bounceLines.length >= 1, 'bounce lines should be recorded');
  assert.equal(sim.stats.linesCount, sim.bounceLines.length);
});

test('target mode creates ordered numbered ring segments', () => {
  const scene = createProjectForMode('target', 333);
  const sim = createInitialSimulation(scene);
  const ring = sim.objects.find((o) => o.type === 'ring' && o.segments?.length);
  assert.ok(ring && ring.segments && ring.segments.length >= 8, 'target ring should have ordered segments');
  assert.equal(sim.stats.nextTargetOrder, 1);
});

test('shatter mode creates segmented rings with hit points', () => {
  const scene = createProjectForMode('shatter', 444);
  const sim = createInitialSimulation(scene);
  const rings = sim.objects.filter((o) => o.type === 'ring' && o.segments?.length);
  assert.ok(rings.length >= 2, 'shatter mode should have multiple segmented rings');
  assert.ok(rings[0].segments!.every((seg) => seg.hp >= 1 && seg.maxHp >= 1));
});

test('color match mode is labeled Color Match and uses coloured ring segments', () => {
  const modeDef = GAME_MODES.find((m) => m.id === 'color');
  assert.equal(modeDef?.name, 'Color Match');
  const scene = createProjectForMode('color', 666);
  const sim = createInitialSimulation(scene);
  const ring = sim.objects.find((o) => o.type === 'ring' && o.segments?.length);
  assert.ok(ring && ring.segments && ring.segments.length >= 6);
});

test('portal mode places matched portal pairs with usesLeft on the wall', () => {
  const scene = createProjectForMode('portal', 888);
  const sim = createInitialSimulation(scene);
  const ring = sim.objects.find((o) => o.type === 'ring' && o.segments?.some((s) => s.isPortal));
  assert.ok(ring, 'portal mode should have a ring containing wall portal segments');
  const portals = ring!.segments!.filter((s) => s.isPortal);
  assert.ok(portals.length >= 2, 'portal wall should have at least one pair');
  assert.ok(portals.every((p) => (p.usesLeft ?? 0) > 0 && p.portalPairId));
});

test('multiply mode uses concentric rings with gaps and spawns extra balls on escape', () => {
  const scene = createProjectForMode('multiply', 999);
  const sim = createInitialSimulation(scene);
  const rings = sim.objects.filter((o) => o.type === 'ring' && (o.gapAngle ?? 0) > 0);
  assert.ok(rings.length >= 4, 'multiply mode should have concentric rings with gaps');
  for (let f = 0; f < 420; f++) {
    stepSimulation(sim, scene, 1 / 60);
  }
  assert.ok(sim.stats.totalSpawned >= 2, 'escaping a ring gap should multiply balls');
});

test('undo/redo history manager works cleanly', () => {
  let h = createHistory(1);
  h = pushHistory(h, 2);
  h = pushHistory(h, 3);
  assert.equal(h.present, 3);
  h = undoHistory(h);
  assert.equal(h.present, 2);
  h = undoHistory(h);
  assert.equal(h.present, 1);
  h = redoHistory(h);
  assert.equal(h.present, 2);
});

test('export dimensions compute exact 9:16, 1:1, and 16:9 targets', () => {
  assert.deepEqual(
    getExportDimensions({ aspectRatio: '9:16', resolution: '1080p', fps: 60, durationSec: 30, bitrateMbps: 12, includeAudio: true, quality: 'high' }),
    { width: 1080, height: 1920 }
  );
  assert.deepEqual(
    getExportDimensions({ aspectRatio: '1:1', resolution: '1080p', fps: 60, durationSec: 15, bitrateMbps: 12, includeAudio: true, quality: 'high' }),
    { width: 1080, height: 1080 }
  );
  assert.deepEqual(
    getExportDimensions({ aspectRatio: '16:9', resolution: '720p', fps: 30, durationSec: 10, bitrateMbps: 8, includeAudio: true, quality: 'standard' }),
    { width: 1280, height: 720 }
  );
});
