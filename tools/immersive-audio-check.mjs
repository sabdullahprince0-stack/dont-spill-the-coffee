// Phase 1 isolation and exact replay oracle: fetched main at branch creation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { makeGame, root } from './refactor-check.mjs';
const baseline = '2c4cb68';
const approved = '.local-review/checkpoints/approved-retro3d-angle-retention-before-guidance/files';
// Guidance intentionally gained angle/feedback rendering in the next pass;
// keep forces/liquid exact and compare Original controls with main below.
for (const file of ['config', 'state', 'assets', 'routes', 'endings', 'main'])
    assert.equal(fs.readFileSync(root + `js/${file}.js`, 'utf8').replaceAll('\r\n', '\n'), execFileSync('git', ['show', `${baseline}:js/${file}.js`], { cwd: root, encoding: 'utf8' }), file + ' unchanged from main (Git checkout line endings normalized)');
const outsideTilt = source => source.replaceAll('\r\n','\n').replace(/function updateCoffee\(dt\) \{[\s\S]*?(?=        const gy =)/,'function updateCoffee(dt) {\n');
assert.equal(outsideTilt(fs.readFileSync(root+'js/physics.js','utf8')),outsideTilt(execFileSync('git',['show',baseline+':js/physics.js'],{cwd:root,encoding:'utf8'})),'all physics beyond intentional cup controls unchanged');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
for (const file of execFileSync('git', ['ls-tree', '-r', '--name-only', baseline, 'assets'], { cwd: root, encoding: 'utf8' }).trim().split('\n'))
    assert.equal(hash(fs.readFileSync(root + file)), hash(execFileSync('git', ['show', baseline + ':' + file], { cwd: root, maxBuffer: 32 * 1024 * 1024 })), file + ' unchanged artwork');
const manifest = JSON.parse(fs.readFileSync(root + 'assets/audio/jeepney/manifest.json'));
assert.equal(manifest.assets.length, 2);
for (const asset of manifest.assets) {
    const wrapper = fs.readFileSync(root + asset.file, 'utf8');
    const bytes = Buffer.from(wrapper.match(/= "([A-Za-z0-9+/=]+)";/)[1], 'base64');
    assert.equal(hash(bytes), asset.sha256, asset.id + ' exact prepared Ogg bytes');
    assert.equal(bytes.length, asset.bytes);
    assert.equal(bytes.toString('ascii', 0, 4), 'OggS');
}
console.log('PASS: protected non-control physics/source and main artwork unchanged; two licensed audio wrappers match source hashes.');

let runs = 0, steps = 0;
for (let level = 0; level < 4; level++) for (const motion of [0, 1, 2]) for (const seed of [123, 731291]) {
    const old = makeGame(false, { directory: approved, seed }), now = makeGame(false, { seed });
    old.start(level); now.start(level); old.sim.motion = now.sim.motion = motion;
    let i = 0;
    while (old.sim.state === 'play') {
        const s = old.sim, gy = Math.max(2, 9.81 + s.ay);
        const dx = seed === 123 && i % 48 < 18 && Math.abs(Math.atan2(s.ax * 1.22, gy) - s.tiltX) > .09 ? Math.sign(Math.atan2(s.ax * 1.22, gy) - s.tiltX) : 0;
        const dz = seed === 123 && i % 48 < 18 && Math.abs(Math.atan2(s.az * 1.22, gy) - s.tiltZ) > .09 ? Math.sign(Math.atan2(s.az * 1.22, gy) - s.tiltZ) : 0;
        for (const h of [old, now]) {
            h.sim.keys = { left: dx < 0, right: dx > 0, forward: dz > 0, backward: dz < 0 };
            h.step(1 / 120); h.context.CoffeeGame.render.updateScenery(1 / 120); h.audio.update(1 / 120);
            if (i % 120 === 0) { h.context.CoffeeGame.counterbalance.update(1); h.draw(); }
        }
        assert.equal(now.snapshot(), old.snapshot(), 'exact main physics, particles, RNG, saves, completion and unlocks');
        assert.equal(JSON.stringify(now.sim), JSON.stringify(old.sim), 'all simulation fields, including both slosh/tilt axes');
        assert.ok(++i < 7000); steps++;
    }
    runs++;
}
console.log(`PASS: ${runs} approved-retention replay pairs, ${steps} identical 120 Hz steps; all routes/motion modes, neutral and corrective input, audio and drawing enabled. Guidance intentionally stabilized.`);

{
    const h = makeGame(false), g = h.context.CoffeeGame, s = g.state;
    h.start(1); s.speed = 12;
    const event = kind => ({ kind, start: s.t, dur: 2, force: -4 });
    s.event = event('BRAKE!'); g.audio.update(.1);
    assert.equal(g.audio.status.horns, 1);
    h.pause(); g.audio.update(.1); h.pause(); g.audio.update(.1);
    assert.equal(g.audio.status.horns, 1, 'resume does not repeat an active event');
    s.event = event('BRAKE!'); g.audio.update(.1);
    assert.equal(g.audio.status.horns, 1, 'cooldown gates chained braking');
    for (const kind of ['FULL THROTTLE!', 'POTHOLE!', 'ROUGH ROAD!']) { s.event = event(kind); g.audio.update(8); }
    assert.equal(g.audio.status.horns, 1, 'no horns on throttle/road impacts');
    s.event = event('BRAKE!'); s.event.start = s.t + 1; g.audio.update(.1);
    assert.equal(g.audio.status.horns, 1, 'no horns during warning');
    s.t += 1; g.audio.update(.1); assert.equal(g.audio.status.horns, 2);
    s.az = 4; g.audio.update(.1); const high = g.audio.status.engine;
    s.speed = 3; s.az = -4; g.audio.update(.1); assert.ok(g.audio.status.engine < high);
    s.muted = true; g.audio.update(.1); assert.equal(g.audio.status.master, 0);
    s.muted = false; g.audio.reset(); assert.ok(h.audioCalls.some(a => a[0] === 'cancel'), 'retry cancels scheduled voices');
    assert.equal(g.audio.status.ambience.state, 'fallback', 'no decoder falls back safely');
    for (const motion of [0, 1, 2]) {
        s.motion = motion; g.immersion.reset();
        for (let i = 0; i < 1200; i++) {
            Object.assign(s, { state: 'play', t: i / 120, ax: Math.sin(i / 90) * 30, az: Math.cos(i / 80) * 30, ay: Math.sin(i / 5) * 30 });
            const before = JSON.stringify(s); g.immersion.update(1 / 120);
            assert.equal(JSON.stringify(s), before);
            const c = g.immersion.camera, scale = [1, .25, 0][motion];
            assert.ok(Math.abs(c.x) <= 1.1 * scale && Math.abs(c.y) <= 2.5 * scale && Math.abs(c.roll) <= .0015 * scale);
        }
        s.state = 'pause'; const frozen = JSON.stringify(g.immersion.camera); g.immersion.update(1 / 120);
        assert.equal(JSON.stringify(g.immersion.camera), frozen);
    }
    s.motion = 0; g.immersion.reset(); assert.equal(JSON.stringify(g.immersion.camera), '{"x":0,"y":0,"roll":0}');
}
console.log('PASS: horn onset/cooldown/pause deduplication, responsive engine, mute/retry/fallback and bounded read-only camera in all motion settings.');
