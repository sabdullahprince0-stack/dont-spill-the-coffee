// Four-route migration/progression and exact replays against pre-change main.
// Node built-ins only. No player saves or working-tree files are written.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { makeGame, root } from './refactor-check.mjs';

const baseline = '3f03310';
const sources = [0, 1, 4, 5];
const key = 'coffee-delivery-v04';
const oldKey = 'coffee-delivery-v03';
const json = v => JSON.parse(JSON.stringify(v));
const load = storage => makeGame(false, { storage });
const oldSave = (unlocked, best) => ({ [oldKey]: JSON.stringify({ unlocked, best }) });
const expectedUnlocks = [0, 1, 2, 2, 2, 3];
for (let unlocked = 0; unlocked < 6; unlocked++) {
    const best = [.951234567891, .8, .99, .4, .6, .45];
    const storage = oldSave(unlocked, best), h = load(storage);
    assert.deepEqual(json(h.sim.save), { unlocked: expectedUnlocks[unlocked], best: sources.map(i => best[i]) });
    assert.equal(h.storage.get(oldKey), storage[oldKey], 'old save remains byte-for-byte intact');
    assert.equal(h.storage.get(key), JSON.stringify(h.sim.save), 'migration saved to distinct key');
    const migrated = load(Object.fromEntries(h.storage));
    assert.deepEqual(json(migrated.sim.save), json(h.sim.save), 'migration is idempotent');
    h.nodes.get('menuContinue').click();
    assert.equal(h.nodes.get('menuTitle').textContent, 'Journey complete');
}
for (let unlocked = 0; unlocked < 6; unlocked++) {
    const h = load(oldSave(unlocked, [.9, .8, .99, .99]));
    assert.equal(h.sim.save.unlocked, expectedUnlocks[unlocked]);
    assert.equal(h.campaignScore(), null, 'removed scores cannot complete retained routes');
    assert.deepEqual(json(h.sim.save.best), [.9, .8, null, null]);
    if (h.context.CoffeeGame.hasProgress()) {
        h.nodes.get('menuContinue').click();
        assert.equal(h.sim.level, expectedUnlocks[unlocked], 'Continue resumes mapped unlock');
    }
    const before = JSON.stringify(h.sim.save);
    h.showCafe(); h.nodes.get('menuStart').click(); h.nodes.get('menuActions').children[0].click();
    assert.equal(JSON.stringify(h.sim.save), before, 'Start never erases progress');
}
const complete = JSON.stringify({ unlocked: 3, best: [.4, .6, .8, .95] });
const precedence = load({ ...oldSave(5, Array(6).fill(1)), [key]: complete });
assert.equal(JSON.stringify(precedence.sim.save), complete, 'four-route save takes precedence');
for (const value of ['{broken', 'null', 'true', '42', '[]', '{}', '{"best":"bad","unlocked":"bad"}']) {
    const h = load({ ...oldSave(4, [.8]), [key]: value });
    assert.equal(h.sim.save.unlocked, 2, 'bad new save falls back to valid six-route save');
    const fresh = load({ [key]: value, [oldKey]: value, 'coffee-delivery-v1': value });
    fresh.start(0); fresh.sim.amount = .5; fresh.finish();
    assert.equal(fresh.sim.save.unlocked, 1, 'bad storage remains playable');
}
const malformed = load({ [key]: '{"unlocked":999,"best":[null,"0.9",-1,1.1,0.99]}' });
assert.deepEqual(json(malformed.sim.save), { unlocked: 3, best: [null, null, null, null] });
assert.equal(malformed.campaignScore(), null);
const legacy = load({ [oldKey]: '{broken', 'coffee-delivery-v1': '{"unlocked":3,"best":[1,1,1,1,1,1]}' });
assert.deepEqual(json(legacy.sim.save), { unlocked: 2, best: [null, null, null, null] });
const restricted = makeGame(false, { storageThrows: true });
restricted.start(0); restricted.sim.amount = .8; restricted.finish();
assert.equal(restricted.sim.save.unlocked, 1);
console.log('PASS: all six unlock migrations, exact retained scores, old-save backup, idempotence, precedence, malformed/blocked storage, legacy v1, Continue and Start.');

const h = makeGame(false), g = h.context.CoffeeGame;
assert.deepEqual(json(g.routes.levels), [
    ['The Neighborhood', 32, 2.8, .45], ['City Traffic', 38, 4.2, .7],
    ['Highway Madness', 48, 7, 1], ['The Final Delivery', 55, 8.2, 2.1]
]);
assert.equal(h.nodes.get('routes').children.length, 4);
for (let level = 0; level < 4; level++) {
    assert.equal(h.nodes.get('routes').children[level].disabled, false);
    h.nodes.get('routes').children[level].click();
    assert.equal(h.sim.level, level); assert.equal(h.sim.amount, 1);
    h.sim.amount = .399999999; h.finish();
    assert.equal(h.sim.save.unlocked, level, 'failure never unlocks the next route');
    assert.equal(h.nodes.get('pt').textContent, 'DELIVERY FAILED');
    assert.ok(!h.nodes.get('actions').children.some(n => /Next route|View ending/.test(n.textContent)));
    h.nodes.get('actions').children[0].click();
    assert.equal(h.sim.amount, 1, 'retry resets to a full cup');
    h.sim.amount = .8; h.finish();
    assert.equal(h.sim.save.unlocked, Math.min(level + 1, 3));
    const next = h.nodes.get('actions').children.find(n => /Next route/.test(n.textContent));
    assert.equal(!!next, level < 3);
    if (next) { next.click(); assert.equal(h.sim.level, level + 1); }
    assert.equal(h.campaignScore(), level === 3 ? .8 : null);
}
assert.equal(h.nodes.get('pt').textContent, 'YOU MADE IT!');
assert.ok(h.nodes.get('actions').children.some(n => n.textContent === 'View ending'));
h.showEnding(); assert.equal(h.nodes.get('endingScores').children.length, 4);
h.showCafe(); h.nodes.get('menuContinue').click();
h.nodes.get('menuActions').children[0].click(); assert.equal(h.sim.level, 3);
assert.equal(h.nodes.get('pt').textContent, 'A LITTLE CLOSER');
h.showCafe(); h.nodes.get('menuContinue').click();
h.nodes.get('menuActions').children[1].click(); assert.equal(h.sim.level, 3);
assert.equal(h.sim.state, 'play');
assert.equal(g.endings.campaignScore([.4, .6, .8, .95]), .6875);
assert.equal(g.endings.campaignScore([.9, .9, .9, .399999999]), null);
console.log('PASS: four selectable routes, sequential unlocks, failure/retry, full cups, four-score average, final arrival, endings and completed Continue actions.');

const sha = b => createHash('sha256').update(b).digest('hex');
for (const file of execFileSync('git', ['ls-tree', '-r', '--name-only', baseline, 'assets'], { cwd: root, encoding: 'utf8' }).trim().split('\n')) {
    assert.equal(sha(fs.readFileSync(root + file)), sha(execFileSync('git', ['show', baseline + ':' + file], { cwd: root, maxBuffer: 32 * 1024 * 1024 })), file + ' unchanged');
}
for (const file of ['js/main.js', 'js/assets.js', 'js/audio.js', 'js/counterbalance.js', 'css/styles.css', 'index.html']) {
    const before = execFileSync('git', ['show', baseline + ':' + file], { cwd: root, encoding: 'utf8' });
    assert.equal(fs.readFileSync(root + file, 'utf8').replaceAll('\r\n', '\n'), before.replaceAll('\r\n', '\n'), file + ' unchanged');
}
console.log('PASS: all approved art (including removed routes), controls markup, styles, main loop, assets, audio and guide source preserved.');

const physical = s => JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => !['level', 'save', 'cafeTrigger'].includes(k))));
const correction = (s, i) => {
    const gy = Math.max(2, 9.81 + s.ay), tx = Math.atan2(s.ax * 1.22, gy), tz = Math.atan2(s.az * 1.22, gy);
    const dx = i % 48 < 18 && Math.abs(tx - s.tiltX) > .09 ? Math.sign(tx - s.tiltX) : 0;
    const dz = i % 48 < 18 && Math.abs(tz - s.tiltZ) > .09 ? Math.sign(tz - s.tiltZ) : 0;
    return { left: dx < 0, right: dx > 0, forward: dz > 0, backward: dz < 0 };
};
let runs = 0, steps = 0;
const kinds = new Set(), directions = new Set();
for (let level = 0; level < 4; level++) for (const seed of [123, 731291]) for (const motion of [0, 1, 2]) for (const policy of ['neutral', 'corrections']) {
    const old = makeGame(false, { ref: baseline, seed }), now = makeGame(false, { seed });
    const a = old.context.CoffeeGame, b = now.context.CoffeeGame;
    assert.deepEqual(json(b.routes.turns[level]), json(a.routes.turns[sources[level]]), 'original turn parameters');
    const art = item => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, v.src || v]));
    assert.deepEqual(art(b.routes.art[level]), art(a.routes.art[sources[level]]), 'same art, panorama flags, fallback and tint');
    old.start(sources[level]); now.start(level); old.sim.motion = now.sim.motion = motion;
    let i = 0;
    while (old.sim.state === 'play') {
        const keys = policy === 'neutral' ? {} : correction(old.sim, i);
        for (const game of [a, b]) {
            game.state.keys = { ...keys }; game.physics.step(1 / 120); game.render.updateScenery(1 / 120);
            // Sample identical guide state without spending the entire test forecasting.
            if (i % 60 === 0) game.counterbalance.update(.5);
        }
        assert.equal(physical(now.sim), physical(old.sim), 'all physical values, events, particles, time and completion');
        assert.equal(JSON.stringify(b.render.scenery), JSON.stringify(a.render.scenery), 'scenery motion');
        assert.equal(now.randomCalls(), old.randomCalls(), 'identical gameplay RNG consumption');
        if (i % 60 === 0) for (const field of ['phase', 'keys', 'recommendation']) assert.equal(b.counterbalance[field], a.counterbalance[field], 'same guide ' + field);
        if (now.sim.event) kinds.add(now.sim.event.kind);
        if (now.sim.turn) directions.add(now.sim.turn.direction);
        assert.ok(++i < 7000); steps++;
    }
    assert.equal(now.sim.save.best[level], old.sim.save.best[sources[level]], 'same delivered score');
    if (seed === 123 && policy === 'corrections') assert.ok(now.sim.amount >= .4, 'reference tap policy passes each route');
    runs++;
}
assert.equal(kinds.size, 4, 'throttle, braking, potholes and rough road retained');
assert.equal(directions.size, 2);
console.log(`PASS: ${runs} complete baseline replay pairs, ${steps} identical 120 Hz steps across all retained routes, two seeds, three motion modes and neutral/corrective inputs.`);
