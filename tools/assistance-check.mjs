// Current assistance validation. --main-replay is for the physics-preserving pass.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame, root } from './refactor-check.mjs';
const dt = 1 / 120, snapshot = path.join(root, '.local-review/counterbalance-assistance/pre-assistance');
const hashes = JSON.parse(fs.readFileSync(path.join(snapshot, 'hashes.json')));
for (const file of ['js/audio.js', 'js/ambience.js', 'js/immersion.js', 'js/state.js', 'js/endings.js', 'js/main.js'])
    assert.equal(createHash('sha256').update(fs.readFileSync(root + file)).digest('hex'), hashes[file], file + ' unchanged');
function model(options) { const h = makeGame(false, options); h.start(0); h.sim.next = h.sim.nextTurn = Infinity; return h; }
const h = model(), g = h.context.CoffeeGame, s = h.sim, guide = g.counterbalance;
const timing = model(), coach = timing.context.CoffeeGame.counterbalance;
timing.sim.event = { kind: 'BRAKE!', start: 1, dur: 1.6, force: -3 };
let previewAt;
for (let i = 0; i < 60; i++) {
    timing.step(dt); coach.update(dt); timing.draw();
    if (coach.phase === 'anticipation' && coach.opacity > .025) previewAt ??= timing.sim.t;
}
assert.ok(1 - previewAt >= .60 && 1 - previewAt <= .67, 'visible upcoming guide retains approximately 650 ms notice');
assert.ok(timing.canvasCalls.some(c => c[0] === 'setLineDash' && c[1]?.length), 'upcoming outline uses dashes');
timing.sim.event = null; coach.update(.05); assert.equal(coach.preview, '', 'cancelled schedule cannot leave an upcoming instruction');
timing.sim.chain = 'BRAKE!'; coach.reset(); coach.update(.1); assert.equal(coach.preview, '', 'unrevealed chains are not guessed');
Object.assign(timing.sim, { ax: 3, az: 2 }); coach.update(.1); timing.draw();
assert.ok(!timing.nodes.get('balanceFeedback').textContent.includes('UPCOMING'), 'present correction takes priority over upcoming instructions');
for (const mode of guide.modes) for (const motion of [0, 1, 2]) {
    guide.setMode(mode); s.motion = motion; Object.assign(s, { ax: 3, az: -4, sloshX: -.1, sloshZ: .2, sloshVX: -.4, sloshVZ: .5 });
    const before = JSON.stringify(s), rng = h.randomCalls();
    for (let i = 0; i < 24; i++) guide.update(dt);
    h.draw(); assert.equal(JSON.stringify(s), before); assert.equal(h.randomCalls(), rng);
    assert.equal(h.nodes.get('balanceFeedback').hidden, mode === 'immersive');
    assert.equal(s.motion, motion);
}
guide.setMode('beginner');
Object.assign(s, { ax: 3, az: -2, ay: 0, sloshX: 0, sloshZ: 0, sloshVX: 0, sloshVZ: 0, tiltVX: 0, tiltVZ: 0 });
const desired = guide.angleTarget();
const conditions = [[0, 'under'], [.45, 'under'], [1, 'balanced'], [1.6, 'over'], [-.7, 'wrong']];
const observations = [];
for (const [factor, expected] of conditions) {
    const m = model(), state = m.sim, cg = m.context.CoffeeGame;
    Object.assign(state, { ax: 3, az: -2, tiltX: desired.x * factor, tiltZ: desired.z * factor });
    assert.equal(cg.counterbalance.feedback(state, desired).kind, expected);
    let energy = 0;
    for (let i = 0; i < 10; i++) { cg.physics.updateCoffee(dt); energy += Math.hypot(state.sloshX, state.sloshZ) ** 2; }
    observations.push({ factor, expected, energy });
}
const correct = observations.find(v => v.factor === 1).energy;
assert.ok(observations.filter(v => v.factor !== 1).every(v => v.energy > correct), 'matching angle produces least actual initial slosh');
for (const velocity of [-2, 2]) {
    Object.assign(s, { ax: 0, az: 0, sloshX: 0, sloshZ: 0, sloshVX: velocity, sloshVZ: 0 });
    assert.equal(Math.sign(guide.angleTarget().x), -Math.sign(velocity), 'residual wave momentum needs opposite damping');
}
Object.assign(s, { ax: 100, az: -100, sloshVX: 0, sloshVZ: 0 });
assert.ok(Math.hypot(...Object.values(guide.angleTarget())) <= 1.05 + 1e-12);
guide.reset(); for (let i = 0; i < 20; i++) guide.update(dt);
Object.assign(s, { ax: 0, az: 0, tiltX: 0, tiltZ: 0 });
for (let i = 0; i < 240; i++) guide.update(dt);
assert.ok(guide.opacity < .01, 'stable coffee fades gradually');
guide.setMode('standard'); const saved = Object.fromEntries(h.storage);
assert.equal(model({ storage: saved }).context.CoffeeGame.counterbalance.mode, 'standard');
assert.equal(model({ storage: { 'coffee-counterbalance-v01': 'off' } }).context.CoffeeGame.counterbalance.mode, 'immersive');
assert.equal(model({ storageThrows: true }).context.CoffeeGame.counterbalance.mode, 'beginner');
console.table(observations);
console.log('PASS: force/momentum target, achievable combined angle, all feedback cases with actual integration, fade, preferences, all assistance/motion combinations and no state/RNG/audio changes.');
if (process.argv.includes('--main-replay')) {
    let steps = 0;
    for (let level = 0; level < 4; level++) for (const seed of [123, 731291]) {
        const a = makeGame(false, { ref: '2c4cb68', seed }), b = makeGame(false, { seed, controlMode: 'original' });
        a.start(level); b.start(level); let i = 0;
        while (a.sim.state === 'play') {
            const state = a.sim, gy = Math.max(2, 9.81 + state.ay);
            const direction = axis => i % 48 < 18 && Math.abs(Math.atan2(state[axis === 'X' ? 'ax' : 'az'] * 1.22, gy) - state['tilt' + axis]) > .09 ? Math.sign(Math.atan2(state[axis === 'X' ? 'ax' : 'az'] * 1.22, gy) - state['tilt' + axis]) : 0;
            const x = direction('X'), z = direction('Z');
            for (const m of [a, b]) {
                m.sim.keys = { left: x < 0, right: x > 0, forward: z > 0, backward: z < 0 };
                m.step(dt); m.context.CoffeeGame.render.updateScenery(dt); m.context.CoffeeGame.counterbalance.update(dt); m.audio.update(dt);
                if (i % 60 === 0) m.draw();
            }
            assert.equal(JSON.stringify(b.sim), JSON.stringify(a.sim), 'all physics, particles, time, save and unlock state matches main');
            assert.equal(b.randomCalls(), a.randomCalls()); i++; steps++;
        }
    }
    console.log('PASS: 8 exact complete replay pairs against main 2c4cb68;', steps, 'identical fixed steps, with assistance/render/audio enabled.');
}
