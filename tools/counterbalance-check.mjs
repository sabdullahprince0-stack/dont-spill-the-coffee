// Verify coaching with the real integrator, not just the forecast's signs.
// Optional: --baseline <directory containing js-*.js and hashes.json snapshots>.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame, root } from './refactor-check.mjs';
const routeCount = makeGame(false).context.CoffeeGame.routes.levels.length;

const arg = process.argv.indexOf('--baseline');
const baseline = arg < 0 ? null : process.argv[arg + 1];
function model(options = {}, previous = false) {
    const h = makeGame(false, options), g = h.context.CoffeeGame;
    if (previous && baseline) for (const file of ['counterbalance', 'render', 'ui', 'main']) {
        const source = path.join(baseline, `js-${file}.js`);
        if (fs.existsSync(source)) vm.runInContext(fs.readFileSync(source, 'utf8'), h.context);
    }
    g.main.start(0);
    return { h, g, s: g.state };
}
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-11, `${message}: ${a} / ${b}`);
const keysFor = d => ({ left: d.x < 0, right: d.x > 0, forward: d.z > 0, backward: d.z < 0 });
const staticForces = { scheduled: false };
// Freeze measured acceleration, apply a brief tap then release using real physics.
function actual(m, source, direction) {
    Object.assign(m.s, source, { drops: [] });
    let cost = 0, peak = 0;
    for (let i = 0; i < 54; i++) {
        m.s.keys = i < 18 ? keysFor(direction) : {};
        m.g.physics.updateCoffee(1 / 120);
        const energy = m.s.sloshX ** 2 + m.s.sloshZ ** 2 + (m.s.sloshVX ** 2 + m.s.sloshVZ ** 2) / 28;
        cost += energy / 54;
        peak = Math.max(peak, Math.hypot(m.s.sloshX, m.s.sloshZ));
    }
    cost += m.s.sloshX ** 2 + m.s.sloshZ ** 2 + (m.s.sloshVX ** 2 + m.s.sloshVZ ** 2) / 28;
    return { cost, peak, amount: m.s.amount };
}
const subject = model(), probe = model();
const samples = [];
for (const [ax, az, key] of [[0,3,'W'],[0,-3,'S'],[3,0,'D'],[-3,0,'A'],[3,3,'WD'],[-3,3,'WA'],[3,-3,'SD'],[-3,-3,'SA']]) {
    subject.g.main.start(0);
    Object.assign(subject.s, { ax, az });
    for (let i = 0; i < 90; i++) subject.g.physics.updateCoffee(1 / 120);
    const source = { ...subject.s }, result = subject.g.counterbalance.evaluate(subject.s, staticForces);
    assert.equal(result.best.keys, key, 'cardinal/diagonal correction from actual liquid response');
    const chosen = actual(probe, source, result.best);
    const neutral = actual(probe, source, { x: 0, z: 0 });
    const opposite = actual(probe, source, { x: -result.best.x, z: -result.best.z });
    assert.ok(chosen.cost < neutral.cost && chosen.cost < opposite.cost, 'recommended tap settles more than release/opposite');
    assert.ok(chosen.peak < neutral.peak && chosen.amount >= neutral.amount, 'less rim displacement without extra spill');
    samples.push(source);
}
console.log('PASS: W/S/A/D and four diagonals reduce real liquid oscillation and peak displacement versus neutral/opposite taps.');

// Include states with changing orientation, held input, velocity and deep slosh.
for (let level = 0; level < routeCount; level++) {
    subject.g.main.start(level);
    for (let i = 0; i < 1100 && subject.s.state === 'play'; i++) {
        subject.s.keys = { left: i % 151 < 20, forward: i % 233 < 35, backward: i % 317 > 260 };
        subject.g.physics.step(1 / 120);
        if (i % 55 === 0) samples.push({ ...subject.s });
    }
}
let checked = 0, velocityChanges = 0, orientationChanges = 0;
for (const source of samples) {
    const coach = subject.g.counterbalance;
    const result = coach.evaluate(source, staticForces);
    if (coach.evaluate({ ...source, sloshVX: -source.sloshVX, sloshVZ: -source.sloshVZ }, staticForces).best.keys !== result.best.keys) velocityChanges++;
    if (coach.evaluate({ ...source, tiltX: -source.tiltX, tiltZ: -source.tiltZ, tiltVX: -source.tiltVX, tiltVZ: -source.tiltVZ }, staticForces).best.keys !== result.best.keys) orientationChanges++;
    assert.equal(coach.evaluate({ ...source, event: { kind: 'BRAKE!' }, turn: null }, staticForces).best.keys, result.best.keys, 'isolated angular forecast ignores event labels');
    for (const direction of coach.directions) {
        const predicted = coach.predict(source, direction, staticForces), observed = actual(probe, source, direction);
        near(predicted.cost, observed.cost, 'forecast energy equals actual integrator');
        for (const [array, fields] of [['q',['sloshX','sloshZ']],['v',['sloshVX','sloshVZ']],['tilt',['tiltX','tiltZ']],['tv',['tiltVX','tiltVZ']]])
            fields.forEach((field, i) => near(predicted[array][i], probe.s[field], field));
        if (result.best.keys && predicted.loss <= result.neutralLoss + 1e-9)
            assert.ok(result.best.cost <= observed.cost + 1e-11, 'best safe tap beats other candidates');
        checked++;
    }
}
assert.ok(velocityChanges > 0 && orientationChanges > 0, 'both liquid velocity and cup orientation affect coaching');
console.log(`PASS: ${checked} independent 54-step forecasts match real cup/slosh integration, including holds and radial clamp; velocity/orientation influence advice.`);

{
    const { g, s, h } = model(), guide = g.counterbalance;
    assert.equal(guide.enabled, true, 'default on');
    s.sloshZ = .4; s.az = -3;
    s.event = { kind: 'BRAKE!', start: -1, dur: 10, force: -3 };
    guide.update(.05); assert.equal(guide.recommendation, '', 'confirmation delay');
    guide.update(.05); assert.equal(guide.recommendation, 'S');
    for (let i = 0; i < 20; i++) {
        s.sloshZ = i % 2 ? .005 : -.005; s.sloshVZ = i % 2 ? .02 : -.02;
        guide.update(.05); assert.equal(guide.recommendation, '', 'hidden near equilibrium despite residual force');
    }
    s.sloshZ = .4; s.sloshVZ = 0; guide.update(.05); guide.update(.05);
    assert.equal(guide.recommendation, 'S');
    s.sloshZ = -.4; s.az = 3; s.event.force = 3; guide.update(.05);
    assert.equal(guide.recommendation, '', 'old direction disappears immediately on reversal');
    guide.update(.05); assert.equal(guide.recommendation, 'W');
    guide.reset();
    for (let i = 0; i < 40; i++) {
        s.sloshZ = i % 2 ? .4 : -.4; s.az = i % 2 ? -3 : 3;
        s.event.force = s.az;
        guide.update(.05); assert.equal(guide.recommendation, '', 'no rapid alternating cue');
    }
    g.main.start(1); assert.equal(guide.recommendation, '', 'restart/route reset');
    const before = JSON.stringify(s), rng = h.randomCalls();
    guide.evaluate(); guide.update(.05); g.render.drawSloshGuide();
    assert.equal(JSON.stringify(s), before); assert.equal(h.randomCalls(), rng);
    h.nodes.get('sloshGuide').click();
    assert.equal(guide.mode, 'standard');
    h.nodes.get('sloshGuide').click();
    assert.equal(guide.enabled, false); assert.equal(h.nodes.get('sloshGuide').attrs['aria-pressed'], 'false');
    assert.equal(h.storage.get('coffee-counterbalance-v01'), 'off');
    assert.equal(model({ storage: Object.fromEntries(h.storage) }).g.counterbalance.enabled, false, 'off survives reload');
    h.nodes.get('menuSettings').click(); h.nodes.get('menuActions').children[2].click();
    assert.equal(guide.enabled, true, 'menu preference and gameplay toggle agree');
    assert.equal(model({ storageThrows: true }).g.counterbalance.enabled, true, 'safe storage failures');
}
console.log('PASS: deadband, confirmation, reversal, no rapid flicker, restart, default-on, persistent opt-out, menu setting and blocked storage.');

// Preserve the historical Original-control oracle: 150 ms taps followed by
// 150 ms release. Retention's adjust-and-hold policy is measured separately in
// angle-retention-check; the angular/forecast checks above use the active mode.
for (let level = 0; level < routeCount; level++) {
    const deliveries = [];
    for (const guided of [false, true]) {
        const { g, s } = model({ seed: 123, controlMode: 'original' });
        g.main.start(level);
        let remaining = 0, tap = '';
        while (s.state === 'play') {
            if (guided && !remaining && g.counterbalance.recommendation) {
                tap = g.counterbalance.recommendation; remaining = 36;
            }
            s.keys = remaining > 18 ? { left: tap.includes('A'), right: tap.includes('D'), forward: tap.includes('W'), backward: tap.includes('S') } : {};
            g.physics.step(1 / 120); g.counterbalance.update(1 / 120);
            if (remaining) remaining--;
        }
        deliveries.push(s.amount);
    }
    assert.ok(deliveries[1] > deliveries[0], 'guided taps preserve more coffee on changing route ' + (level + 1));
    assert.ok(deliveries[1] >= .4, 'simulated guided tap policy passes route ' + (level + 1));
}
console.log('PASS: Original-control brief taps following cues improve delivery on all four seeded routes; this is not a human playtest.');

if (baseline) {
    const hashes = JSON.parse(fs.readFileSync(path.join(baseline, 'hashes.json')));
    for (const file of ['js/physics.js','js/config.js','js/state.js','js/routes.js','js/audio.js','js/endings.js'])
        assert.equal(createHash('sha256').update(fs.readFileSync(root + file)).digest('hex'), hashes[file], file + ' byte-identical to task baseline');
}
let steps = 0;
for (let level = 0; level < routeCount; level++) for (const seed of [123, 731291]) {
    const a = model({ seed }, true), b = model({ seed });
    a.g.main.start(level); b.g.main.start(level);
    let i = 0;
    while (a.s.state === 'play') {
        // The same player inputs with/without coaching must yield identical physics.
        const s = a.s, gy = Math.max(2, 9.81 + s.ay);
        const dx = i % 48 < 18 ? Math.sign(Math.atan2(s.ax * 1.22, gy) - s.tiltX) : 0;
        const dz = i % 48 < 18 ? Math.sign(Math.atan2(s.az * 1.22, gy) - s.tiltZ) : 0;
        a.s.keys = keysFor({ x: dx, z: dz }); b.s.keys = keysFor({ x: dx, z: dz });
        a.g.physics.step(1 / 120); b.g.physics.step(1 / 120);
        b.g.counterbalance.update(1 / 120);
        if (i % 600 === 0) b.h.nodes.get('sloshGuide').click();
        if (i % 60 === 0) { b.g.render.drawSloshGuide(); b.h.canvasCalls.length = 0; }
        assert.equal(JSON.stringify(a.s), JSON.stringify(b.s), 'full simulation, spills, saves, completion and unlocking');
        assert.equal(a.h.randomCalls(), b.h.randomCalls(), 'RNG unchanged');
        assert.ok(++i < 7000); steps++;
    }
}
for (const match of fs.readFileSync(root + 'index.html','utf8').matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(fs.existsSync(root + match[1]), match[1]);
console.log(`PASS: ${steps} identical paired steps across ${routeCount * 2} full routes with coaching and toggles${baseline ? ' versus pre-task snapshot' : ''}; entry paths exist.`);
