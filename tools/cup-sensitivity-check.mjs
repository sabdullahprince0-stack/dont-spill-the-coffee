// Storage/control contract plus paired real-physics checks. No browser/packages.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { model, root, dt, deg } from './responsive-cup-study.mjs';
const out = path.join(root, '.local-review/cup-sensitivity');
const checkpoint = path.join(root, '.local-review/checkpoints/before-cup-sensitivity');
fs.mkdirSync(out, { recursive: true });
const report = { checks: [], values: [], migration: [], pairedSteps: 0, neutralSteps: 0 };
const check = (name, condition = true) => { assert.ok(condition, name); report.checks.push(name); };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + ' / ' + b);
const manifest = JSON.parse(fs.readFileSync(path.join(checkpoint, 'checkpoint.json')));
const allowed = new Set(['index.html', 'js/cup-controls.js', 'js/ui.js', 'js/presentation.js', 'js/panel-typography.js']);
for (const [file, hash] of Object.entries(manifest.hashes)) if (/^(assets|js|css)\//.test(file) && !allowed.has(file)) {
    assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), hash, file);
}
check('Existing art, physics, forces, scoring, saves, cinematic and unrelated polish are byte-identical to the checkpoint');
assert.equal(createHash('sha256').update(fs.readFileSync('dist/Dont-Spill-The-Coffee-v1.0.0-presentation.zip')).digest('hex'), 'e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9');
check('Stable presentation ZIP is unchanged');
function controls(saved, blocked = false) {
    const untouched = { 'coffee-sound-v04': 'off', 'coffee-motion-v03': 'minimal', 'coffee-delivery-v04': '{"unlocked":2,"best":[0.96,0.82]}', 'coffee-delivery-v03': '{"unlocked":5}', 'coffee-cup-style-v01': 'retro' };
    const storage = new Map(Object.entries(untouched)); if (saved !== undefined) storage.set('coffee-cup-sensitivity-v01', saved);
    const s = { state: 'play', t: 15, tiltX: 0, tiltZ: 0, keys: {} };
    const g = { state: s, ui: { updateSensitivity() {}, clearInputs() { s.keys = {}; delete s.centering; } } };
    const context = vm.createContext({ window: { CoffeeGame: g }, localStorage: {
        getItem(k) { if (blocked) throw Error('storage unavailable'); return storage.get(k) ?? null; },
        setItem(k, v) { if (blocked) throw Error('storage unavailable'); storage.set(k, v); }
    } });
    for (const file of ['perspective', 'cup-controls']) vm.runInContext(fs.readFileSync('js/' + file + '.js', 'utf8'), context);
    for (const [key, value] of Object.entries(untouched)) assert.equal(storage.get(key), value, 'existing preference/progress untouched');
    return { g, s, storage };
}
for (const raw of [undefined, '', 'bad', 'NaN', 'Infinity', 'null', '49', '260', '145', '{}', '50', '100', '150', '250']) {
    const { g, storage } = controls(raw), expected = ['50', '100', '150', '250'].includes(raw) ? Number(raw) : 150;
    assert.equal(g.cupControls.sensitivity, expected); assert.equal(storage.get('coffee-cup-sensitivity-v01'), String(expected));
    report.migration.push({ saved: raw ?? '(missing)', percent: expected });
}
check('Missing/malformed/out-of-range/off-grid values safely normalize to 150%; valid settings persist; existing keys stay intact');
const blocked = controls(undefined, true); blocked.g.cupControls.setSensitivity(250); near(blocked.g.cupControls.rate * deg, 192);
check('Blocked storage keeps the default and supports in-memory changes without throwing');
const centerPaths = [];
for (const percent of [50, 150, 250]) {
    const { g, s, storage } = controls(); const c = g.cupControls; c.setSensitivity(percent);
    near(c.rate * deg, 76.8 * percent / 100); assert.equal(storage.get('coffee-cup-sensitivity-v01'), String(percent));
    s.keys = { right: true }; c.update(s, dt); near(Math.hypot(s.tiltX, s.tiltZ), c.rate * dt);
    const first = { x: s.tiltX, z: s.tiltZ }; s.keys = {}; for (let n = 0; n < 120; n++) c.update(s, dt);
    assert.deepEqual({ x: s.tiltX, z: s.tiltZ }, first);
    s.tiltX = s.tiltZ = 0; s.keys = { right: true, forward: true }; c.update(s, dt); near(Math.hypot(s.tiltX, s.tiltZ), c.rate * dt);
    for (let n = 0; n < 600; n++) c.update(s, dt); near(Math.hypot(s.tiltX, s.tiltZ), 1.05);
    s.tiltX = .7; s.tiltZ = -.6; c.center(); const centers = [];
    for (let n = 0; n < 250; n++) { c.update(s, dt); centers.push([s.tiltX, s.tiltZ, s.tiltVX, s.tiltVZ]); }
    centerPaths.push(centers);
    report.values.push({ percent, degreesPerSecond: c.rate * deg, degreesPerStep: c.rate * dt * deg });
}
assert.deepEqual(centerPaths[0], centerPaths[1]); assert.deepEqual(centerPaths[1], centerPaths[2]);
check('Minimum/default/maximum have the correct rate, retained angle, normalized diagonals and unchanged radial cap');
check('Sensitivity does not change the approved explicit Center cup trajectory');
const live = controls(); live.s.keys = { right: true }; live.g.cupControls.setSensitivity(50); live.g.cupControls.update(live.s, dt);
const was = live.s.tiltZ; live.g.cupControls.setSensitivity(250); live.g.cupControls.update(live.s, dt);
near(Math.abs(live.s.tiltZ - was), 192 / deg * dt); assert.equal(live.s.t, 15); assert.equal(live.s.keys.right, true);
live.g.cupControls.resetSensitivity(); assert.equal(live.g.cupControls.sensitivity, 150);
check('Setting changes affect the next held-input step without restart; reset returns to 150%');
for (let level = 0; level < 4; level++) {
    for (const policy of ['neutral', 'tracking']) {
        const a = model(path.join(checkpoint, 'files'), 731291), b = model(root, 731291); a.start(level); b.start(level);
        while (a.s.state === 'play') {
            const target = a.g.counterbalance.equilibrium(), v = a.g.perspective.toView(target.x - a.s.tiltX, target.z - a.s.tiltZ);
            const input = policy === 'neutral' ? {} : { left: v.x < -.009, right: v.x > .009, forward: v.z > .009, backward: v.z < -.009 };
            a.s.keys = { ...input }; b.s.keys = { ...input }; a.g.physics.step(dt); b.g.physics.step(dt);
            assert.equal(JSON.stringify(b.s), JSON.stringify(a.s), '150% preserves default physics exactly'); report.pairedSteps++;
        }
    }
    const values = [50, 150, 250].map(percent => { const m = model(root, 123); m.start(level); m.g.cupControls.setSensitivity(percent); return m; });
    while (values[0].s.state === 'play') {
        for (const m of values) m.g.physics.step(dt);
        assert.equal(JSON.stringify(values[0].s), JSON.stringify(values[1].s)); assert.equal(JSON.stringify(values[1].s), JSON.stringify(values[2].s)); report.neutralSteps++;
    }
    console.log('PASS: exact default comparison and neutral physics at every sensitivity, route', level + 1);
}
check('Eight paired route/policy replays at 150% preserve the entire simulation and scoring on every fixed step');
check('Neutral physics and scoring are identical across 50%, 150% and 250% on all four routes');
fs.writeFileSync(path.join(out, 'controls.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
