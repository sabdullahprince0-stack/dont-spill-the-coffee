// Scheduled-force forecast, activation safety and measured anticipation checks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeGame } from './refactor-check.mjs';

const dt = 1 / 120;
const neutral = { x: 0, z: 0 };
const keysFor = d => ({ left: d.x < 0, right: d.x > 0, forward: d.z > 0, backward: d.z < 0 });
function model() {
    const h = makeGame(false), g = h.context.CoffeeGame;
    g.main.start(0); g.state.next = g.state.nextTurn = Infinity;
    return { h, g, s: g.state };
}
function fixture(kind, direction, start = 1, bump = false) {
    const m = model();
    if (kind) m.s.event = { kind, start, dur: 1.6, force: kind === 'BRAKE!' ? -3 : 3 };
    if (direction) m.s.turn = { kind: 'turn', direction, start, dur: 1.6, radius: 12, intensity: 1 };
    if (bump) m.s.bumpEvent = { start: start + .12, dur: .72 };
    return m;
}
function actual(m, source, direction) {
    Object.assign(m.s, source, { drops: [], next: Infinity, nextTurn: Infinity });
    let cost = 0;
    for (let i = 0; i < 54; i++) {
        m.s.keys = i < 18 ? keysFor(direction) : {};
        m.g.physics.step(dt);
        cost += (m.s.sloshX ** 2 + m.s.sloshZ ** 2 + (m.s.sloshVX ** 2 + m.s.sloshVZ ** 2) / 28) / 54;
    }
    cost += m.s.sloshX ** 2 + m.s.sloshZ ** 2 + (m.s.sloshVX ** 2 + m.s.sloshVZ ** 2) / 28;
    return { cost, loss: source.amount - m.s.amount };
}
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 1e-11, `${label}: ${a} / ${b}`);
const probe = model(), samples = [], leads = [];
let activeChecks = 0, diagonals = 0, forecasts = 0;
for (const [name, kind, turn, bump] of [
    ['throttle','FULL THROTTLE!',0], ['braking','BRAKE!',0], ['left',null,-1], ['right',null,1],
    ['throttle-left','FULL THROTTLE!',-1], ['throttle-right','FULL THROTTLE!',1],
    ['brake-left','BRAKE!',-1], ['brake-right','BRAKE!',1],
    ['all-three','FULL THROTTLE!',-1,true], ['pothole','POTHOLE!',0], ['rough-road','ROUGH ROAD!',1]
]) {
    const m = fixture(kind, turn, 1, bump), guide = m.g.counterbalance;
    let previewAt, activeAt, previewKeys;
    for (let i = 0; i < 480; i++) {
        m.g.physics.step(dt);
        const before = JSON.stringify(m.s), rng = m.h.randomCalls();
        guide.update(dt);
        assert.equal(JSON.stringify(m.s), before, 'coaching never writes simulation state');
        assert.equal(m.h.randomCalls(), rng, 'coaching never consumes RNG');
        if (guide.phase === 'anticipation') {
            previewAt ??= m.s.t; previewKeys ??= guide.keys;
            assert.equal(guide.recommendation, '', 'faded preparation never authorizes a tap');
        }
        if (m.s.t < 1) assert.equal(guide.recommendation, '', 'balanced cup never encouraged to lean before onset');
        if (guide.phase === 'active' && (i + 1) % 6 === 0) {
            activeAt ??= m.s.t;
            const source = { ...m.s }, d = guide.directions.find(d => d.keys === guide.recommendation);
            const chosen = actual(probe, source, d), release = actual(probe, source, neutral);
            assert.ok(chosen.cost < release.cost * .981, `${name}: active tap reduces actual scheduled oscillation`);
            assert.ok(chosen.loss <= release.loss + 1e-9, `${name}: active tap does not increase forecast spill`);
            activeChecks++; if (d.keys.length === 2) diagonals++;
        }
        if (i % 40 === 0) samples.push({ ...m.s });
        m.h.canvasCalls.length = 0;
    }
    assert.ok(previewAt && activeAt, name + ': faded warning transitions to beneficial active correction');
    const lead = 1 - previewAt;
    assert.ok(lead >= .5 && lead <= .7, `${name}: measured onset warning ${lead}`);
    leads.push({ name, previewKeys, previewAt, onset: 1, activeAt, onsetLeadMs: Math.round(lead * 1000), recognitionMs: Math.round((activeAt - previewAt) * 1000) });
}
assert.ok(diagonals > 0, 'combined scheduled disturbances produce beneficial diagonal corrections');

// Include deep slosh, orientation, existing held input and saturated speeds.
for (const speed of [3, 23]) {
    const m = fixture('BRAKE!', -1, .15, true);
    Object.assign(m.s, { speed, tiltX: .7, tiltZ: -.3, tiltVX: -.6, tiltVZ: .8,
        sloshX: 1.1, sloshZ: .5, sloshVX: 1.2, sloshVZ: .7, hold: .7, lastDirX: 1, lastDirZ: 1 });
    samples.push({ ...m.s });
}
for (const source of samples) for (const d of probe.g.counterbalance.directions) {
    const predicted = probe.g.counterbalance.predict(source, d), observed = actual(probe, source, d);
    near(predicted.cost, observed.cost, 'scheduled energy'); near(predicted.loss, observed.loss, 'scheduled spill');
    for (const field of ['t','ax','ay','az','speed','sloshX','sloshZ','sloshVX','sloshVZ','tiltX','tiltZ','tiltVX','tiltVZ','hold','lastDirX','lastDirZ','amount'])
        near(predicted.state[field], probe.s[field], 'scheduled ' + field);
    forecasts++;
}

const shortNotices = [];
for (const notice of [.2, .28, .4, .57, .72]) {
    const m = fixture('BRAKE!', 0, notice);
    let first;
    for (let i = 0; i < 180; i++) {
        m.g.physics.step(dt); m.g.counterbalance.update(dt);
        if (m.g.counterbalance.phase === 'anticipation') first ??= m.s.t;
    }
    assert.ok(first < notice, 'even late-created events show available notice');
    shortNotices.push({ scheduledNoticeMs: notice * 1000, displayedLeadMs: Math.round((notice - first) * 1000) });
}
{
    const m = model(), guide = m.g.counterbalance;
    m.s.chain = 'BRAKE!'; m.s.next = .2;
    const rng = m.h.randomCalls();
    guide.update(.05); guide.update(.05);
    assert.equal(guide.phase, 'hidden', 'unknown future random events are not invented');
    assert.equal(m.h.randomCalls(), rng);
    m.s.event = { kind: 'BRAKE!', start: .6, dur: 1.6, force: -3 };
    guide.update(.05); guide.update(.05); assert.equal(guide.phase, 'anticipation');
    m.s.event = null; guide.update(.05); assert.equal(guide.phase, 'hidden', 'cancelled schedule clears preview');
    for (let i = 0; i < 20; i++) {
        m.s.sloshZ = i % 2 ? .005 : -.005;
        guide.update(.05); assert.equal(guide.phase, 'hidden', 'equilibrium jitter remains hidden');
    }
    m.s.event = { kind: 'BRAKE!', start: .6, dur: 1.6, force: -3 };
    guide.update(.05); guide.update(.05);
    guide.setEnabled(false); assert.equal(guide.phase, 'hidden');
    guide.setEnabled(true); guide.update(.05); guide.update(.05);
    m.s.state = 'pause'; const phase = guide.phase;
    guide.update(1); assert.equal(guide.phase, phase, 'pause freezes anticipation timing');
    m.h.canvasCalls.length = 0; m.g.render.drawSloshGuide();
    assert.equal(m.h.canvasCalls.length, 0, 'pause hides the guide');
    m.g.main.start(1); assert.equal(guide.phase, 'hidden', 'route reset clears both phases');
}
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-predictive-measurements-'));
fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify({ leads, shortNotices, forecasts, activeChecks, diagonalChecks: diagonals }, null, 2));
console.table(leads.map(({ name, previewKeys, onsetLeadMs, recognitionMs }) => ({ name, previewKeys, onsetLeadMs, recognitionMs })));
console.table(shortNotices);
console.log(`PASS: ${forecasts} forecasts match real scheduled physics/spill integration; ${activeChecks} active recommendations improve actual oscillation without extra spill (${diagonals} diagonal checks).`);
console.log('PASS: measured 500–700 ms onset notice when scheduled in time, shorter available notice for late events, no premature inputs, no RNG use, cancellation, equilibrium, pause, restart and disable.');
console.log('Measurements:', path.join(out, 'measurements.json'));
