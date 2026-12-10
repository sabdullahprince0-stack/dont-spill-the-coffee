// Physics-only audit using the actual source files. Presentation is stubbed;
// no automatic controller from this development tool is shipped in the game.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
export const root = path.resolve('.');
export const before = path.join(root, '.local-review/checkpoints/before-responsive-cup-polish/files');
export const output = path.join(root, '.local-review/responsive-cup-polish');
export const dt = 1 / 120, deg = 180 / Math.PI;
const driving = ['t', 'speed', 'dist', 'ax', 'ay', 'az', 'curvature', 'yawRate', 'turnRadius', 'scroll', 'visualSpeed'];
export function model(directory = root, seed = 123) {
    let random = seed >>> 0;
    const math = Object.create(Math);
    math.random = () => ((random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 4294967296);
    const nodes = new Map(), storage = new Map();
    const document = { getElementById(id) { if (!nodes.has(id)) nodes.set(id, { hidden: false }); return nodes.get(id); } };
    const context = vm.createContext({ Math: math, console, document, Image: class {},
        localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
        matchMedia: () => ({ matches: false }), performance: { now: () => 0 }, requestAnimationFrame() {} });
    context.window = context;
    const load = file => vm.runInContext(fs.readFileSync(path.join(directory, 'js/' + file + '.js'), 'utf8'), context, { filename: file });
    load('config'); load('state');
    context.CoffeeGame.assets = { images: { interior: {}, street: {}, hand: {} }, ready: () => true };
    for (const file of ['routes', 'perspective', 'cup-controls', 'minimap-data', 'turn-programs', 'driving-events', 'physics', 'counterbalance']) load(file);
    const g = context.CoffeeGame, s = g.state;
    const noop = () => {};
    g.audio = { spill: noop, warning: noop, result: noop, reset: noop, unlock: noop, update: noop };
    g.render = { cupPoint: () => [0, 0], resetScenery: noop, updateScenery: noop, draw: noop };
    g.story = { cancel: noop, routeStarted: noop, update: noop };
    g.arrival = { cancel: noop, begin: () => false, update: noop };
    g.presentation = { enter: noop };
    g.ui = { clearInputs() { s.keys = {}; delete s.centering; }, routes: noop,
        panel(title, description) { g.lastResult = { title, description }; },
        bindControls: noop, updateMotion: noop, updateSound: noop, updatePhysics: noop, showCafe() { s.state = 'menu'; } };
    load('endings'); load('main');
    return { g, s, start(level) { g.main.start(level); s.muted = true; }, context };
}
function keys(g, error, dead = .009) {
    const v = g.perspective.toView(error.x, error.z);
    return { left: v.x < -dead, right: v.x > dead, forward: v.z > dead, backward: v.z < -dead };
}
function target(s) {
    const gy = Math.max(2, 9.81 + s.ay), x = Math.atan2(s.ax * 1.22, gy), z = Math.atan2(s.az * 1.22, gy);
    const length = Math.hypot(x, z), scale = length > 1.05 ? 1.05 / length : 1;
    return { x: x * scale, z: z * scale, raw: length, gy };
}
function tape(level, seed) {
    const { g, s, start } = model(before, seed); start(level);
    const frames = [], events = [], peaks = { throttle: null, brake: null, turn: null, combined: null };
    const generate = g.physics.newEvent;
    g.physics.newEvent = () => { generate(); events.push(structuredClone({ t: s.t, event: s.event, next: s.next, chain: s.chain, brakeRecoveryUntil: s.brakeRecoveryUntil })); };
    // Build a complete vehicle tape independently of spills and player control.
    // Replays use this same tape because droplets otherwise change later RNG.
    g.physics.updateCoffee = () => {};
    while (s.state === 'play') {
        g.physics.step(dt);
        const desired = target(s);
        frames.push({ drive: driving.map(k => s[k]), desired });
        for (const [kind, magnitude] of [['throttle', s.az], ['brake', -s.az], ['turn', Math.abs(s.ax)], ['combined', desired.raw]]) {
            if (magnitude <= 0 || (peaks[kind] && peaks[kind].magnitude >= magnitude)) continue;
            peaks[kind] = { magnitude, seed, time: s.t, ax: s.ax, ay: s.ay, az: s.az, speed: s.speed,
                kind: s.event?.kind, desired, turn: g.turns.sample(s).active?.type || null };
        }
        assert.ok(frames.length < 7000);
    }
    return { events, frames, peaks };
}
function run(level, seed, directory, policy, source) {
    const { g, s, start } = model(directory, seed); start(level);
    let index = 0, tick = 0, error = 0, maximum = 0;
    const history = [];
    g.physics.newEvent = () => {
        const e = source.events[index++]; assert.ok(e && Math.abs(e.t - s.t) < 1e-12, 'same driving-event time');
        Object.assign(s, structuredClone({ event: e.event, next: e.next, chain: e.chain, brakeRecoveryUntil: e.brakeRecoveryUntil }));
    };
    while (s.state === 'play') {
        history.push(target(s));
        const lag = policy === 'follow250' ? 30 : policy === 'follow150' ? 18 : 0;
        const desired = history[Math.max(0, tick - lag)];
        s.keys = policy === 'neutral' ? {} : policy === 'fixed' ? {
            right: tick % 240 < 35, left: tick % 240 >= 120 && tick % 240 < 155,
            forward: tick % 360 < 24, backward: tick % 360 >= 180 && tick % 360 < 204
        } : keys(g, { x: desired.x - s.tiltX, z: desired.z - s.tiltZ });
        g.physics.step(dt);
        for (let i = 0; i < driving.length; i++) assert.equal(s[driving[i]], source.frames[tick].drive[i], 'identical vehicle ' + driving[i]);
        const angleError = Math.hypot(desired.x - s.tiltX, desired.z - s.tiltZ);
        error += angleError; maximum = Math.max(maximum, angleError); tick++;
        assert.ok(tick < 7000);
    }
    return { route: level + 1, seed, policy, speed: g.cupControls.rate * deg, coffee: s.amount * 100,
        pass: s.amount >= .4, seconds: s.t, steps: tick, errorDegrees: error / tick * deg, maxErrorDegrees: maximum * deg };
}
function travel(directory, angle, reverse = false) {
    const { g, s, start } = model(directory); start(0);
    s.tiltZ = reverse ? -angle : 0;
    let steps = 0;
    while (s.tiltZ < angle - 1e-12) { g.cupControls.advance(s, dt, { x: 0, z: 1 }); assert.ok(++steps < 1000); }
    return steps * dt * 1000;
}
function vectorTravel(directory, desired, reverse = false) {
    const { g, s, start } = model(directory); start(0);
    s.tiltX = reverse ? -desired.x : 0; s.tiltZ = reverse ? -desired.z : 0;
    let steps = 0;
    while (Math.hypot(desired.x - s.tiltX, desired.z - s.tiltZ) > .014) {
        s.keys = keys(g, { x: desired.x - s.tiltX, z: desired.z - s.tiltZ });
        g.cupControls.update(s, dt); assert.ok(++steps < 1000, 'bounded eight-direction target reachable');
    }
    return steps * dt * 1000;
}
export function measureObservedPeaks(report) {
    for (const row of report.observedPeaks) for (const peak of Object.values(row.peaks)) {
        peak.reach = { toleranceRadians: .014, rawWithinLimit: peak.desired.raw <= 1.05,
            beforeMs: vectorTravel(before, peak.desired), afterMs: vectorTravel(root, peak.desired),
            beforeReversalMs: vectorTravel(before, peak.desired, true), afterReversalMs: vectorTravel(root, peak.desired, true) };
    }
    for (const row of report.bounds) {
        const peak = report.observedPeaks.find(r => r.route === row.route).peaks.turn;
        const angle = Math.atan2(Math.abs(peak.ax) * 1.22, peak.desired.gy);
        row.observedTurn = { ax: peak.ax, ay: peak.ay, az: peak.az, seed: peak.seed, time: peak.time,
            angleDegrees: angle * deg, beforeMs: travel(before, Math.min(angle, 1.05)), afterMs: travel(root, Math.min(angle, 1.05)),
            rawCombinedDegrees: peak.desired.raw * deg, combinedWithinLimit: peak.desired.raw <= 1.05 };
    }
    return report;
}
export function audit() {
    fs.mkdirSync(output, { recursive: true });
    const checkpoint = JSON.parse(fs.readFileSync(path.join(before, '../checkpoint.json')));
    let protectedFiles = 0;
    for (const [file, expected] of Object.entries(checkpoint.hashes)) if (/^(assets|js|css)\//.test(file) && !['js/cup-controls.js', 'js/ui.js'].includes(file)) {
        assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), expected, file); protectedFiles++;
    }
    const report = { protectedFiles, response: {}, bounds: [], observedPeaks: [], runs: [], summary: [], limitations: {} };
    for (const [name, directory] of [['before', before], ['after', root]]) {
        const { g, s, start } = model(directory); start(0);
        report.response[name] = { degreesPerSecond: g.cupControls.rate * deg,
            oneStepDegrees: g.cupControls.rate * deg * dt, limitRadians: g.cupControls.limit,
            to30ms: travel(directory, 30 / deg), reverse30ms: travel(directory, 30 / deg, true),
            fullReverseMs: travel(directory, 1.05, true), taps: [] };
        for (const ticks of [1, 2, 3, 6, 12]) {
            start(0);
            for (let i = 0; i < ticks; i++) g.cupControls.advance(s, dt, { x: 1, z: 0 });
            const angle = s.tiltX;
            for (let i = 0; i < 120; i++) g.cupControls.advance(s, dt, { x: 0, z: 0 });
            assert.equal(s.tiltX, angle, 'release retention');
            report.response[name].taps.push({ ms: ticks * dt * 1000, degrees: angle * deg });
        }
        start(0); g.cupControls.advance(s, dt, { x: 1, z: 1 });
        assert.ok(Math.abs(Math.hypot(s.tiltX, s.tiltZ) - g.cupControls.rate * dt) < 1e-12, 'normalized diagonals');
        for (let i = 0; i < 500; i++) g.cupControls.advance(s, dt, { x: 1, z: 1 });
        assert.ok(Math.abs(Math.hypot(s.tiltX, s.tiltZ) - 1.05) < 1e-12, 'radial tilt cap');
        start(0); s.tiltX = .7; s.tiltZ = -.6; g.cupControls.center(); let ticks = 0;
        while (Math.hypot(s.tiltX, s.tiltZ) > .01) { g.cupControls.update(s, dt); assert.ok(++ticks < 500); }
        report.response[name].centerWithin01ms = ticks * dt * 1000;
    }
    assert.ok(Math.abs(report.response.after.degreesPerSecond / report.response.before.degreesPerSecond - 1.5) < 1e-12);
    const baseline = model(before).g;
    for (let level = 0; level < 4; level++) {
        const forceBound = baseline.routes.levels[level][2] * 1.08 * 1.2;
        const turnBound = baseline.routes.turns[level].maxA;
        const a = Math.atan2(forceBound * 1.22, 9.81), turn = Math.atan2(turnBound * 1.22, 9.81);
        report.bounds.push({ route: level + 1, longitudinalForceBound: forceBound, longitudinalAngleDegrees: a * deg,
            turnBudget: turnBound, turnAngleDegrees: turn * deg,
            beforeMs: travel(before, a), afterMs: travel(root, a),
            beforeReversalMs: travel(before, a, true), afterReversalMs: travel(root, a, true),
            beforeTurnMs: travel(before, turn), afterTurnMs: travel(root, turn) });
        const peaks = { throttle: null, brake: null, turn: null, combined: null };
        for (const seed of [123, 731291, 42, 2026, 81, 904]) {
            const source = tape(level, seed);
            for (const kind of Object.keys(peaks)) if (source.peaks[kind] && (!peaks[kind] || source.peaks[kind].magnitude > peaks[kind].magnitude)) peaks[kind] = source.peaks[kind];
            for (const policy of ['neutral', 'fixed', 'follow0', 'follow150', 'follow250']) for (const directory of [before, root]) report.runs.push(run(level, seed, directory, policy, source));
        }
        report.observedPeaks.push({ route: level + 1, peaks });
        for (const policy of ['neutral', 'fixed', 'follow0', 'follow150', 'follow250']) {
            const row = { route: level + 1, policy };
            for (const [name, speed] of [['before', 76.8], ['after', 115.2]]) {
                const data = report.runs.filter(r => r.route === level + 1 && r.policy === policy && Math.abs(r.speed - speed) < 1e-9);
                row[name] = { meanCoffee: data.reduce((n, r) => n + r.coffee, 0) / data.length,
                    passes: data.filter(r => r.pass).length, count: data.length, meanErrorDegrees: data.reduce((n, r) => n + r.errorDegrees, 0) / data.length };
            }
            if (policy === 'neutral') assert.equal(row.before.meanCoffee, row.after.meanCoffee, 'neutral liquid outcome unchanged');
            report.summary.push(row);
        }
        console.log('PASS: identical vehicle traces for every rate/policy/seed, route', level + 1);
    }
    report.limitations = { preciseTapQuantumDegrees: report.response.after.oneStepDegrees,
        guidanceSmoothTimeMs: baseline.counterbalance.settings.smoothTime * 1000,
        combinedPeakBeyondCap: report.observedPeaks.map(r => ({ route: r.route,
            rawDegrees: r.peaks.combined.desired.raw * deg, cappedDegrees: Math.hypot(r.peaks.combined.desired.x, r.peaks.combined.desired.z) * deg,
            exceedsCap: r.peaks.combined.desired.raw > 1.05 })) };
    measureObservedPeaks(report);
    fs.writeFileSync(path.join(output, 'study.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ response: report.response, bounds: report.bounds, delayed250: report.summary.filter(r => r.policy === 'follow250'), limitations: report.limitations }, null, 2));
    return report;
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
    if (process.argv.includes('--holds')) {
        const results = [];
        for (let level = 0; level < 4; level++) for (const direction of ['left', 'right']) {
            const { g, s, start } = model(root, 123); start(level);
            while (s.state === 'play') { s.keys = { [direction]: true }; g.physics.step(dt); }
            results.push({ route: level + 1, direction, coffee: s.amount * 100, passed: s.amount >= .4 });
        }
        assert.ok(results.every(r => !r.passed), 'sustained maximum tilt remains risky on every route');
        fs.writeFileSync(path.join(output, 'hold-checks.json'), JSON.stringify(results, null, 2));
        console.log(JSON.stringify(results, null, 2));
    } else if (process.argv.includes('--peaks')) {
        const report = measureObservedPeaks(JSON.parse(fs.readFileSync(path.join(output, 'study.json'))));
        fs.writeFileSync(path.join(output, 'study.json'), JSON.stringify(report, null, 2));
        console.log(JSON.stringify(report.observedPeaks.map(row => ({ route: row.route, combined: row.peaks.combined })), null, 2));
    } else audit();
}
