import { createProjectForMode } from '../src/engine/presets';
import { createInitialSimulation, stepSimulation } from '../src/engine/simulation';
import { trace } from '../src/engine/director';
const scene = createProjectForMode('classic', 1000);
const sim = createInitialSimulation(scene, { effects: false });
let last = 0;
for (let f = 0; f < 240 * 12; f++) {
  stepSimulation(sim, scene, 1 / 240);
  const b = sim.balls[0];
  if (b && b.bounces !== last) {
    last = b.bounces;
    const rings = sim.objects.filter((o) => o.type === 'ring' && !o.broken);
    const t = trace(sim, scene, b, b.vx, b.vy, rings, true);
    const r = rings.sort((a, c) => a.liveRadius - c.liveRadius)[0];
    console.log(sim.timeSec.toFixed(3), 'b', b.bounces, 'pos', b.x.toFixed(0), b.y.toFixed(0), 'v', b.vx.toFixed(0), b.vy.toFixed(0), t.kind, 'ringR', r.liveRadius.toFixed(1), r.restRadius.toFixed(1), 'gap', r.gapAngle?.toFixed(2), 'broken', sim.stats.ringsBroken);
  }
}
