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

test('paint mode accumulates persistent paint marks', () => {
  const scene = createProjectForMode('paint', 555);
  const sim = createInitialSimulation(scene);
  for (let f = 0; f < 40; f++) {
    stepSimulation(sim, scene, 1 / 60);
  }
  assert.ok(sim.paintMarks.length > 0, 'paint marks should accumulate');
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
