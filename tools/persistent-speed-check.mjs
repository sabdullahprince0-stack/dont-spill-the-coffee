import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { makeGame } from './refactor-check.mjs';
import { checkpoint, output, scenarios, makeSequence } from './persistent-speed-scenarios.mjs';
const previous = path.resolve(checkpoint, 'files');
const manifest = JSON.parse(fs.readFileSync(checkpoint + '/checkpoint.json'));
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const allowed = new Set(['js/render.js', 'js/audio.js', 'README.md', 'docs/speed-aware-driving.md', 'tools/immersive-audio-review.mjs', 'tools/release-check.mjs']);
for (const [file, value] of Object.entries(manifest.hashes)) {
    assert.equal(hash(path.join(previous, file)), value, 'checkpoint intact: ' + file);
    if (!allowed.has(file)) assert.equal(hash(file), value, 'protected source/asset: ' + file);
}
// The pre-change oracle remains an ancestor after the approved checkpoint is
// committed; pinning HEAD itself would make this regression fail after commit.
execFileSync('git', ['merge-base', '--is-ancestor', manifest.head, 'HEAD']);
assert.equal(execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim(), 'feat/side-facing-passenger');
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const art = s => s.slice(s.indexOf('    const spriteW'));
assert.equal(art(read('js/render.js')), art(read(previous + '/js/render.js')), 'entire cup/art/HUD/drawing path unchanged');
const audioBody = s => s.slice(0, s.indexOf('            // Share')) + s.slice(s.indexOf('            const recorded'));
assert.equal(audioBody(read('js/audio.js')), audioBody(read(previous + '/js/audio.js')), 'audio load, event cues, lifecycle, RNG unchanged');
console.log('PASS: checkpoint, branch/HEAD, all artwork, physics, scheduler, controls, guidance, cabin, cups, saves and drawing paths protected.');
fs.mkdirSync(output, { recursive: true });
const dt = 1 / 120, near = (a, b, label, eps = 1e-8) => assert.ok(Math.abs(a-b) < eps, `${label}: ${a} / ${b}`);
const json = value => JSON.stringify(value);
const model = options => { const h = makeGame(false, options), g = h.context.CoffeeGame; h.start(0); return { h, g, s: h.sim }; };

const sequences = [];
for (const version of ['before', 'after']) for (const spec of scenarios) {
    const { h, g, s } = model(version === 'before' ? { directory: previous } : {});
    const driver = makeSequence(g, spec), trace = [];
    for (let tick = 0; tick < spec.seconds * 120; tick++) {
        driver.step();
        if (tick % 6 === 5) trace.push({ t: s.t, phase: driver.phase(), speed: s.speed, az: s.az,
            rate: g.render.travelRate(), scroll: g.render.scenery.scroll * .58, amount: s.amount });
        h.canvasCalls.length = h.audioCalls.length = 0;
    }
    if (version === 'after') {
        const at = t => trace.find(r => r.t >= t - 1e-6);
        for (const row of trace) assert.ok(row.rate >= 16.8 && row.rate <= 240, 'readable speed bounds');
        if (spec.id.startsWith('throttle')) {
            assert.ok(at(1.45).rate >= 150, 'approved fast throttle sensation at 450 ms');
            near(at(3.8).rate, at(4.4).rate, 'cruise retains throttle momentum', 1e-4);
            assert.ok(at(4.4).rate > at(.9).rate * 3, 'no return to baseline');
        }
        if (spec.id === 'throttle-cruise-brake') {
            assert.ok(at(5.3).rate > at(5.9).rate && at(5.9).rate > at(6.4).rate, 'progressive braking');
            near(at(7.8).rate, at(8.8).rate, 'cruise retains brake reduction', 1e-4);
        }
        if (spec.id === 'throttle-cruise-throttle') assert.ok(at(6.5).rate > at(4.4).rate, 'second throttle builds speed');
        if (spec.id === 'brake-cruise-throttle') {
            assert.ok(at(3.5).rate < at(.9).rate, 'braking reduces speed');
            near(at(3.5).rate, at(4.4).rate, 'low cruise retained', 1e-4);
            assert.ok(at(6.5).rate > at(4.4).rate * 3, 'throttle recovers');
        }
        if (spec.id === 'throttle-turn-cruise') near(at(3.8).rate, at(7).rate, 'turn does not reset speed', 1e-4);
        if (spec.id === 'repeated-throttle') {
            for (const t of [4, 6, 8, 10]) assert.ok(at(t).rate > at(t-2).rate, 'repeated throttle builds towards maximum');
            assert.ok(at(12.5).rate >= at(10.5).rate, 'pothole cannot reset speed');
        }
    }
    sequences.push({ version, id: spec.id, trace });
}
console.log('PASS: five continuous sequences; strong throttle at 450 ms, retained high/low cruise, progressive braking, repeats, turns and potholes.');

for (const motion of [0, 1, 2]) {
    const { g, s, h } = model(); s.next = s.nextTurn = Infinity; s.motion = motion;
    const rng = h.randomCalls();
    for (const kind of ['FULL THROTTLE!', 'BRAKE!', 'POTHOLE!', 'ROUGH ROAD!']) {
        s.event = { kind, start: 0, dur: 10, force: kind === 'BRAKE!' ? -4 : 4 };
        const rate = g.render.travelRate();
        for (let i = 0; i < 30; i++) { s.dist += s.speed * dt; g.render.updateScenery(dt); }
        near(g.render.travelRate(), rate, 'event metadata alone cannot reset or change velocity');
    }
    const state = json(s); g.render.updateScenery(0); g.audio.update(.1);
    assert.equal(json(s), state, 'render/audio are read-only to vehicle/liquid state');
    near(g.audio.status.engine, 29 + g.render.travelRate() / (4.2 * .58) * 1.25, 'shared engine pitch');
    near(g.audio.status.ambience.moving, g.render.travelRate() / 240, 'ambience spans full speed range');
    if (motion === 2) near(g.render.scenery.scroll, 0, 'Still consumes travel without painting movement');
    else near(g.render.scenery.scroll * .58, 60 * [1, 1.5 / 4.2][motion], 'comfort scale');
    s.state = 'pause'; const frozen = json(g.render.scenery); g.render.updateScenery(1); assert.equal(json(g.render.scenery), frozen, 'pause freeze');
    s.state = 'play'; s.speed = 0; s.dist += 0; g.render.updateScenery(dt); near(g.render.travelRate(), 0, 'zero-speed guard');
    s.speed = -2; g.render.updateScenery(dt); near(g.render.travelRate(), 0, 'negative-speed guard');
    s.speed = 8; s.motion = 0; const phase = g.render.scenery.scroll; s.dist += 8*dt; g.render.updateScenery(dt);
    near((g.render.scenery.scroll - phase) * .58, 60*dt, 'no comfort catch-up');
    h.start(0); near(g.render.travelRate(), 60, 'retry resets runtime velocity');
    assert.equal(h.randomCalls(), rng + 1, 'presentation/audio consume no gameplay RNG');
}
// The gate must use SI state even when presentation speed strongly disagrees.
for (const speed of [3, 5, 8, 23]) for (const velocity of [16.8, 60, 240]) {
    const { g, s } = model(); s.speed = speed; g.render.scenery.velocity = velocity;
    const decision = g.drivingEvents.select(s, { kind: 'BRAKE!', start: 1, dur: 1, force: -2 });
    assert.equal(decision.kind, speed < 7 ? 'FULL THROTTLE!' : 'BRAKE!', 'brake eligibility reads vehicle state only');
}
// A real forecast includes the pending physical tick and residual acceleration.
let projections = 0;
for (const speed of [3, 5, 7, 8, 12, 23]) for (const az of [-8, 0, 5]) for (const force of [-3, -10]) {
    const { g, s, h } = model(); const candidate = { kind: 'BRAKE!', start: .715, dur: 1.45, force };
    const source = { ...s, t: .37, speed, az }, rng = h.randomCalls();
    const forecast = g.drivingEvents.project(source, candidate);
    Object.assign(s, source, { t: source.t-dt, event: candidate, next: Infinity, nextTurn: Infinity });
    g.endings.finish = () => {};
    let minimum = s.speed;
    for (let i = 0, n = Math.round((forecast.t-s.t)/dt); i < n; i++) { g.physics.step(dt); minimum = Math.min(minimum, s.speed); }
    near(s.speed, forecast.speed, 'forecast/live velocity'); near(s.az, forecast.az, 'forecast/live acceleration'); near(minimum, forecast.minimum, 'forecast minimum');
    assert.ok(h.randomCalls() >= rng); projections++;
}
console.log('PASS: motion/pause/retry/zero speed, shared engine + ambience, metadata neutrality, and', projections, 'physical braking projections.');

let pairs = 0, steps = 0;
for (let level = 0; level < 4; level++) for (const motion of [0, 1, 2]) for (const style of ['clean', 'retro']) {
    const seed = style === 'clean' ? 123 : 731291;
    const a = makeGame(false, { directory: previous, seed }), b = makeGame(false, { seed });
    for (const h of [a, b]) { h.start(level); h.sim.motion = motion; h.context.CoffeeGame.cup3dBridge.setStyle(style); }
    let tick = 0;
    while (a.sim.state === 'play') {
        for (const h of [a, b]) {
            const g = h.context.CoffeeGame, s = h.sim, target = g.counterbalance.equilibrium();
            const v = g.perspective.toView(target.x-s.tiltX, target.z-s.tiltZ);
            s.keys = { left: v.x < -.009, right: v.x > .009, forward: v.z > .009, backward: v.z < -.009 };
            g.physics.step(dt); g.render.updateScenery(dt); g.counterbalance.update(dt);
            if (tick % 120 === 0) { g.audio.update(1); g.render.draw(); }
            h.canvasCalls.length = h.audioCalls.length = 0;
        }
        assert.equal(json(a.sim), json(b.sim), 'complete natural physical state/particles/saves unchanged');
        assert.equal(a.randomCalls(), b.randomCalls(), 'gameplay RNG identical');
        for (const key of ['target', 'preparation', 'balance']) assert.equal(json(a.context.CoffeeGame.counterbalance[key]), json(b.context.CoffeeGame.counterbalance[key]), 'guidance ' + key);
        assert.equal(json(a.context.CoffeeGame.immersion.camera), json(b.context.CoffeeGame.immersion.camera), 'cabin unchanged');
        assert.equal(json(a.context.CoffeeGame.drivingEvents.lastDecision), json(b.context.CoffeeGame.drivingEvents.lastDecision), 'speed gate decisions identical');
        assert.ok(++tick < 7000); steps++;
    }
    assert.deepEqual([...a.storage], [...b.storage]); pairs++;
}
for (const motion of [0, 1, 2]) {
    let reference;
    for (const fps of [20, 30, 60, 120, 144, 'jitter']) {
        const { g, s, h } = model(); h.start(3); s.motion = motion; g.render.draw = () => {};
        let now = 0, i = 0;
        while (now < 15000) { now = Math.min(15000, now + (fps === 'jitter' ? [1000/27, 1000/144, 1000/73][i++%3] : 1000/fps)); h.frame(now); }
        h.frame(15000.0001);
        const value = JSON.stringify({ state: s, scenery: g.render.scenery }, (k,v) => k === 'monitorClock' ? undefined : v);
        if (reference) assert.equal(value, reference, 'frame-rate independent physics and continuous travel'); else reference = value;
    }
}
fs.writeFileSync(output + '/validation.json', JSON.stringify({ pairs, steps, projections, sequences }, null, 2));
console.log('PASS:', pairs, 'natural before/after replay pairs;', steps, 'identical steps incl. cups, guidance, cabin, saves, gate and RNG; 20–144 FPS/jitter.');
