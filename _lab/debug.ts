import { createProjectForMode } from '../src/engine/presets';
import { createInitialSimulation, stepSimulation } from '../src/engine/simulation';
import { GameModeId } from '../src/engine/types';
const mode = process.argv[2] as GameModeId;
const seed = Number(process.argv[3] ?? 1000);
const scene = createProjectForMode(mode, seed);
const sim = createInitialSimulation(scene, { effects: false });
console.log('schedule', sim.schedule.map((s) => s.toFixed(1)).join(' '), 'finaleAt', sim.finaleAt);
const frames = scene.exportConfig.durationSec * 60;
let line = '';
for (let f = 0; f < frames; f++) {
  stepSimulation(sim, scene, 1 / 60);
  if (f % 60 === 59) {
    const s = sim.stats;
    line += `${((f + 1) / 60).toFixed(0)}s r${s.ringsBroken} t${s.targetsHit} n${s.activeBalls}/${sim.balls.length} fr${s.frozenBalls} P${s.paintCoveragePct} S${s.blocksRemaining} bounces${s.totalCollisions} ${sim.balls[0] ? `(${sim.balls[0].x.toFixed(0)},${sim.balls[0].y.toFixed(0)} v${Math.hypot(sim.balls[0].vx, sim.balls[0].vy).toFixed(0)} r${sim.balls[0].radius.toFixed(0)})` : ''}\n`;
  }
}
console.log(line, 'breaks', sim.breaks.map((b) => b.toFixed(2)).join(' '), 'fin', sim.finales);
