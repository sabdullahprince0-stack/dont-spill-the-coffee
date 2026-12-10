// Final regression coverage for natural schedules, saves, endings and monitor.
// Outputs generated measurements only to the OS temporary directory.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { makeGame, root, currentHTML } from './refactor-check.mjs';
const routeCount = makeGame(false).context.CoffeeGame.routes.levels.length;

const hash = b => createHash('sha256').update(b).digest('hex');
const baselineArg = process.argv.indexOf('--baseline');
if (baselineArg >= 0) {
    const manifest = JSON.parse(fs.readFileSync(path.join(process.argv[baselineArg + 1], 'hashes.json')));
    for (const [file, expected] of Object.entries(manifest))
        assert.equal(hash(fs.readFileSync(root + file)), expected, file + ' unchanged since manual approval');
}
for (const match of currentHTML.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(fs.existsSync(root + match[1]), match[1]);
const assetFiles = execFileSync('git', ['ls-tree','-r','--name-only','HEAD','assets'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
for (const file of assetFiles) {
    // Git may check text assets out with CRLF on Windows. Compare their content
    // with normalized line endings; artwork/audio binary checks remain exact.
    const content = bytes => /\.(js|json|md)$/i.test(file) ? Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n')) : bytes;
    assert.equal(hash(content(fs.readFileSync(root + file))), hash(content(execFileSync('git', ['show','HEAD:' + file], { cwd: root, maxBuffer: 32 * 1024 * 1024 }))), file + ' artwork checksum');
}
assert.equal(/type="module"|\bimport\s|\bfetch\s*\(/.test(currentHTML), false);
console.log(`PASS: entry paths and ${assetFiles.length} original artwork/data checksums; approved runtime snapshot unchanged when supplied.`);

for (const score of [0,.399999999,.4,.599999999,.6,.799999999,.8,.949999999,.95,1]) {
    const old = makeGame(true), h = makeGame(false), g = h.context.CoffeeGame;
    assert.equal(g.endings.grade(score), old.grade(score));
    assert.equal(g.endings.percent(score), old.percent(score));
    g.main.start(0); old.start(0);
    g.state.amount = old.sim.amount = score;
    g.endings.finish(); old.finish();
    assert.equal(JSON.stringify(g.state.save), JSON.stringify(old.sim.save), 'same pass, unlock and persisted best boundary');
    assert.equal(h.nodes.get('pt').textContent, old.nodes.get('pt').textContent);
    assert.equal(h.nodes.get('pd').textContent, old.nodes.get('pd').textContent);
    if (score >= .4) {
        g.state.save = { unlocked: routeCount - 1, best: Array(routeCount).fill(score) };
        old.sim.save = { unlocked: 5, best: Array(6).fill(score) };
        g.endings.showEnding(); old.showEnding();
        assert.equal(h.nodes.get('pt').textContent, old.nodes.get('pt').textContent, 'approved ending title');
        assert.equal(h.nodes.get('pd').textContent, old.nodes.get('pd').textContent, 'approved ending dialogue');
        assert.equal(g.endings.campaignScore(), old.campaignScore());
    }
    g.main.start(2); g.state.save.best[2] = .99; g.state.amount = .2; g.endings.finish();
    assert.equal(g.state.save.best[2], .99, 'failed delivery preserves best');
}
for (const best of [[],[.9,.9,.9],[.9,.9,.9,NaN],[.9,.9,.9,1.01],[.4,.6,.8,.400000000001]]) {
    const h = makeGame(false), old = makeGame(true);
    const valid = best.length === routeCount && best.every(v => Number.isFinite(v) && v >= .4 && v <= 1);
    assert.equal(h.context.CoffeeGame.endings.campaignScore(best), valid ? Math.round(best.reduce((a,b) => a+b,0) / routeCount * 1e12) / 1e12 : null);
}
for (const options of [
    { storage: { 'coffee-delivery-v1': '{"unlocked":3}' } },
    { storage: { 'coffee-delivery-v03': '{"unlocked":4,"best":[0.95,0.8]}' } },
    { storage: { 'coffee-delivery-v03': '{"unlocked":5,"best":[0.95,0.95,0.95,0.95,0.95,0.95]}' } },
    { storageThrows: true }, { reduced: true }
]) {
    const h = makeGame(false, options), g = h.context.CoffeeGame, s = g.state;
    const saved = JSON.stringify(s.save);
    if (options.reduced) assert.equal(s.motion, 2);
    h.nodes.get('menuStart').click(); h.nodes.get('menuActions').children[0].click();
    if (g.story?.active) { g.story.skip(); g.story.update(.2); }
    assert.equal(JSON.stringify(s.save), saved, 'Start preserves progress');
    g.ui.showCafe();
    if (g.hasProgress()) {
        h.nodes.get('menuContinue').click();
        if (g.story?.active) { g.story.skip(); g.story.update(.2); }
        if (g.endings.campaignScore() === null) assert.equal(s.level, Math.min(routeCount - 1, s.save.unlocked));
        else assert.equal(h.nodes.get('menuTitle').textContent, 'Journey complete');
    }
}
{
    const h = makeGame(false), g = h.context.CoffeeGame, s = g.state;
    assert.equal(s.monitorOn, false);
    g.main.start(0); Object.assign(s, { speed: 12, ax: -2, az: 3, ay: .5, sloshX: .2, sloshZ: -.3, tiltX: .1, tiltZ: -.2, turnRadius: 40, yawRate: -.3 });
    g.ui.togglePhysics();
    assert.equal(h.nodes.get('paz').textContent, '3.00');
    assert.equal(h.nodes.get('pke').textContent, '72.00');
    assert.equal(h.nodes.get('pg').textContent, Math.hypot(2 * 1.22, 10.31, -3 * 1.22).toFixed(2));
    assert.equal(h.nodes.get('psloshZ').textContent, (-.3 * 180 / Math.PI).toFixed(1));
    let refreshes = 0; g.ui.updatePhysics = () => refreshes++;
    h.frame(50); assert.equal(refreshes, 0); h.frame(100); assert.equal(refreshes, 1);
    h.frame(150); assert.equal(refreshes, 1);
}
console.log('PASS: all grade/pass boundaries, four ending dialogues, precise campaign score, failed best preservation, saves/migration/Continue/Start, reduced motion and 0.1 s monitor.');

const report = [], kinds = new Set(), turnDirections = new Set();
let steps = 0, activeChecks = 0, previewSteps = 0, recoverySteps = 0, overlapSteps = 0, chains = 0;
for (let level = 0; level < routeCount; level++) for (const seed of [123,731291]) {
    const h = makeGame(false, { seed }), control = makeGame(false, { seed });
    const g = h.context.CoffeeGame, b = control.context.CoffeeGame, s = g.state;
    g.main.start(level); b.main.start(level);
    const events = [], turns = [];
    const newEvent = g.physics.newEvent, newTurn = g.physics.newTurn;
    g.physics.newEvent = () => { const chained = s.chain !== null; newEvent(); events.push({ ...s.event, createdAt: s.t, chained }); if (chained) chains++; kinds.add(s.event.kind); };
    g.physics.newTurn = () => { newTurn(); turns.push({ ...s.turn }); turnDirections.add(s.turn.direction); };
    let i = 0;
    while (s.state === 'play') {
        const gy = Math.max(2, 9.81 + s.ay), tx = Math.atan2(s.ax * 1.22, gy), tz = Math.atan2(s.az * 1.22, gy);
        const dx = i % 48 < 18 && Math.abs(tx - s.tiltX) > .09 ? Math.sign(tx - s.tiltX) : 0;
        const dz = i % 48 < 18 && Math.abs(tz - s.tiltZ) > .09 ? Math.sign(tz - s.tiltZ) : 0;
        const keys = { left: dx < 0, right: dx > 0, forward: dz > 0, backward: dz < 0 };
        s.keys = { ...keys }; b.state.keys = { ...keys };
        g.physics.step(1/120); b.physics.step(1/120);
        g.render.updateScenery(1/120); b.render.updateScenery(1/120);
        g.counterbalance.update(1/120);
        if (i % 120 === 0) g.audio.update(1);
        assert.equal(JSON.stringify(s), JSON.stringify(b.state), 'natural simulation/particles/scenery/progress unchanged by guide and audio');
        assert.equal(h.randomCalls(), control.randomCalls(), 'natural event RNG unchanged');
        const driving = s.event && s.t >= s.event.start && s.t < s.event.start + s.event.dur;
        const turning = s.turn && s.t >= s.turn.start && s.t < s.turn.start + s.turn.dur;
        if (driving && turning) overlapSteps++;
        if (g.counterbalance.phase === 'anticipation') previewSteps++;
        if (!driving && !turning && g.counterbalance.phase === 'active') recoverySteps++;
        if (g.counterbalance.recommendation && (i + 1) % 6 === 0 && s.state === 'play') {
            const choice = g.counterbalance.directions.find(d => d.keys === g.counterbalance.recommendation),target=g.counterbalance.target;
            if(choice.x)assert.ok(choice.x*(target.x-s.tiltX)>0,'natural lateral cue points at current target');
            if(choice.z)assert.ok(choice.z*(target.z-s.tiltZ)>0,'natural longitudinal cue points at current target');
            activeChecks++;
        }
        h.audioCalls.length = control.audioCalls.length = 0;
        assert.ok(++i < 7000); steps++;
    }
    report.push({ route: level + 1, seed, steps: i, delivered: s.amount, events, turns });
}
assert.equal(kinds.size, 4, 'all natural driving event types exercised');
assert.equal(turnDirections.size, 2, 'both natural turn directions exercised');
assert.ok(chains && previewSteps && recoverySteps && overlapSteps && activeChecks);
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-release-check-'));
fs.writeFileSync(path.join(output, 'natural-events.json'), JSON.stringify({ report, steps, activeChecks, previewSteps, recoverySteps, overlapSteps, chains }, null, 2));
console.log(`PASS: ${routeCount * 2} natural full-route pairs, ${steps} identical steps; all four event types, both turns, ${chains} chains, overlap/recovery and ${activeChecks} stable-target direction checks; audio/guide RNG isolated.`);
console.log('Natural event measurements:', path.join(output, 'natural-events.json'));
