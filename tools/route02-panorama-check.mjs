// Route 02 artwork review in real, offline Chrome with an isolated save/profile.
// Usage: node tools/route02-panorama-check.mjs [path-to-chrome-or-edge]
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { root, makeGame } from './refactor-check.mjs';

// Freeze pre-integration main so committing this change does not move the oracle.
const baseline = 'd5bd6792c1e24626eb4bc59be0865a79711f3675';
const previousRoutes = execFileSync('git', ['show', baseline + ':js/routes.js'], { cwd: root, encoding: 'utf8' });
const hash = data => createHash('sha256').update(data).digest('hex');
const tracked = execFileSync('git', ['ls-tree', '-r', '--name-only', baseline, 'assets', 'js', 'css', 'index.html'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
for (const file of tracked.filter(f => f !== 'js/routes.js')) {
    // Git may check text out as CRLF on Windows; binary art must match byte for byte.
    const canonical = data => file.startsWith('assets/') ? data : data.toString('utf8').replaceAll('\r\n', '\n');
    assert.equal(hash(canonical(fs.readFileSync(path.join(root, file)))), hash(canonical(execFileSync('git', ['show', baseline + ':' + file], { cwd: root, maxBuffer: 32 * 1024 * 1024 }))), file + ' unchanged');
}
const artworkHash = hash(fs.readFileSync(path.join(root, 'assets/route02-custom.png')));
assert.equal(artworkHash, 'c1342e345cfcfc08769ba59cf2baae8bfcd72923d2a2a7345919a557e56cd244', 'supplied artwork unchanged');
let runs = 0, steps = 0;
for (const seed of [123, 731291]) for (let level = 0; level < 6; level++) for (let motion = 0; motion < 3; motion++) {
    const games = [makeGame(false, { seed }), makeGame(false, { seed })];
    vm.runInContext(previousRoutes, games[0].context);
    for (const h of games) { h.context.CoffeeGame.main.start(level); h.sim.motion = motion; }
    for (let i = 0; games[0].sim.state === 'play'; i++) {
        assert.ok(i < 7000);
        const s = games[0].sim, gy = Math.max(2, 9.81 + s.ay);
        const tx = Math.atan2(s.ax * 1.22, gy), tz = Math.atan2(s.az * 1.22, gy);
        const dx = i % 48 < 18 && Math.abs(tx - s.tiltX) > .09 ? Math.sign(tx - s.tiltX) : 0;
        const dz = i % 48 < 18 && Math.abs(tz - s.tiltZ) > .09 ? Math.sign(tz - s.tiltZ) : 0;
        for (const h of games) {
            h.sim.keys = { left: dx < 0, right: dx > 0, forward: dz > 0, backward: dz < 0 };
            h.context.CoffeeGame.physics.step(1 / 120);
            h.context.CoffeeGame.render.updateScenery(1 / 120);
        }
        assert.equal(JSON.stringify(games[1].sim), JSON.stringify(games[0].sim), 'all physical state, particles, progress and completion');
        assert.equal(games[1].randomCalls(), games[0].randomCalls(), 'game random stream');
        steps++;
    }
    assert.equal(JSON.stringify([...games[1].storage]), JSON.stringify([...games[0].storage]));
    runs++;
}
console.log(`PASS: source/art checksums; ${runs} full-route baseline replays, ${steps} identical paired steps.`);

// DevTools screenshots permit pixel checks even when file:// taints canvas readback.
function pixels(base64) {
    const png = Buffer.from(base64, 'base64'), parts = [], width = png.readUInt32BE(16), height = png.readUInt32BE(20), channels = png[25] === 6 ? 4 : 3;
    for (let p = 8; p < png.length;) { const n = png.readUInt32BE(p); if (png.toString('ascii', p + 4, p + 8) === 'IDAT') parts.push(png.subarray(p + 8, p + 8 + n)); p += n + 12; }
    const raw = inflateSync(Buffer.concat(parts)), stride = width * channels, out = Buffer.alloc(stride * height);
    for (let y = 0, p = 0; y < height; y++) {
        const filter = raw[p++];
        for (let col = 0; col < stride; col++) {
            const at = y * stride + col, a = col >= channels ? out[at - channels] : 0, b = y ? out[at - stride] : 0, d = y && col >= channels ? out[at - stride - channels] : 0;
            const v = a + b - d, pa = Math.abs(v - a), pb = Math.abs(v - b), pc = Math.abs(v - d);
            out[at] = raw[p++] + [0, a, b, Math.floor((a + b) / 2), pa <= pb && pa <= pc ? a : pb <= pc ? b : d][filter];
        }
    }
    return channels === 3 ? out : Buffer.from(out.filter((_, i) => i % 4 !== 3));
}
function difference(a, b) { assert.equal(a.length, b.length); let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); return sum / a.length; }
function samePixels(a, b, label) {
    let max = 0;
    for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]));
    const mean = difference(a, b);
    // Chrome can round resampled canvas colors by one channel level between draws.
    assert.ok(max <= 1 && mean < .02, `${label}: maximum ${max}, mean ${mean}`);
    return { max, mean };
}
class CDP {
    id = 0; pending = new Map(); events = [];
    constructor(socket) {
        this.socket = socket;
        socket.addEventListener('message', e => { const m = JSON.parse(e.data); if (!m.id) return this.events.push(m); const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result); });
        socket.addEventListener('close', () => { for (const p of this.pending.values()) p.reject(Error('Browser connection closed')); this.pending.clear(); });
    }
    send(method, params = {}) { const id = ++this.id, promise = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); this.socket.send(JSON.stringify({ id, method, params })); return promise; }
    async evaluate(expression) { const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
}
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-route02-review-'));
console.log('Review artifacts:', output);
const profile = path.join(output, 'profile'), executable = process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = spawn(executable, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const report = { baseline, artworkHash, runs, steps, loops: [], unchangedRoutes: [], captures: [], nativeEvents: [] };
let c;
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    assert.ok(fs.existsSync(portFile), 'Chrome could not start; check sandbox permissions.');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0], targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    c = new CDP(socket);
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await c.send(method);
    await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    report.browser = (await c.send('Browser.getVersion')).product;
    const viewport = (width, height, mobile = false) => c.send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
    // A legitimate existing Route 01 pass unlocks Route 02 in this test profile only.
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear();localStorage.setItem('coffee-delivery-v03','{"unlocked":1,"best":[0.8]}');localStorage.setItem('coffee-motion-v03','gentle');` });
    const hook = await c.send('Page.addScriptToEvaluateOnNewDocument', { source: 'requestAnimationFrame=()=>{};' });
    const url = pathToFileURL(path.join(root, 'index.html')).href;
    async function load() {
        await c.send('Page.navigate', { url });
        let loaded = false;
        for (let i = 0; i < 200; i++) {
            loaded = await c.evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&typeof CoffeeGame==='object'`);
            if (loaded) break;
            await sleep(50);
        }
        assert.ok(loaded);
        const assets = await c.evaluate(`Object.values(CoffeeGame.assets.images).concat(CoffeeGame.routes.art.flatMap(a=>[a.street,a.interior,a.cup,a.fallbackStreet].filter(Boolean))).map(i=>({src:i.src,ok:CoffeeGame.assets.ready(i)}))`);
        assert.ok(assets.every(a => a.ok), JSON.stringify(assets.filter(a => !a.ok)));
    }
    async function capture(name, clip = false) {
        await sleep(80); // Let Chrome present the canvas and settle image decoding.
        let box;
        if (clip) box = await c.evaluate(`(()=>{const r=document.getElementById('c').getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()`);
        const { data } = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(box ? { clip: box } : {}) });
        if (name) fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
        return pixels(data);
    }
    async function click(selector) {
        const pos = await c.evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...pos });
    }
    await viewport(1280, 800); await load();
    await c.evaluate('window.newRoutes=CoffeeGame.routes');
    await c.evaluate(previousRoutes);
    await c.evaluate(`Promise.all(CoffeeGame.routes.art.flatMap(a=>[a.street,a.interior,a.cup]).map(im=>im.decode()))`);
    await c.evaluate('window.oldRoutes=CoffeeGame.routes;CoffeeGame.routes=newRoutes');
    for (const level of [0, 2, 3, 4, 5]) for (const key of ['street', 'interior', 'cup']) {
        assert.ok(await c.evaluate(`oldRoutes.art[${level}].${key}.src===newRoutes.art[${level}].${key}.src`), 'unchanged asset mapping');
    }
    // Frozen matched state checks for all five untouched routes.
    for (const level of [0, 2, 3, 4, 5]) {
        await c.evaluate(`CoffeeGame.main.start(${level});CoffeeGame.state.t=3;CoffeeGame.render.scenery.scroll=200;CoffeeGame.render.scenery.pan=9;CoffeeGame.render.draw()`);
        const current = await capture('unchanged-route-' + (level + 1) + '-current', true);
        await c.evaluate('CoffeeGame.routes=oldRoutes;CoffeeGame.render.draw()');
        const old = await capture('unchanged-route-' + (level + 1) + '-baseline', true);
        const comparison = samePixels(current, old, 'unchanged route ' + (level + 1));
        report.unchangedRoutes.push({ route: level + 1, ...comparison });
        await c.evaluate('CoffeeGame.routes=newRoutes');
    }
    await c.evaluate(`CoffeeGame.main.start(1);window.custom=CoffeeGame.routes.art[1].street;CoffeeGame.routes.art[1].street=new Image();CoffeeGame.render.draw()`);
    assert.ok(await c.evaluate(`CoffeeGame.routes.imageFor('street')===CoffeeGame.routes.art[1].fallbackStreet&&CoffeeGame.routes.art[1].fallbackStreet.src.endsWith('/street-2.jpg')`));
    const fallback = await capture('route02-fallback', true);
    await c.evaluate('CoffeeGame.routes=oldRoutes;CoffeeGame.render.draw()');
    report.fallback = samePixels(fallback, await capture(null, true), 'original Route 02 fallback pixels and tint');
    await c.evaluate('CoffeeGame.routes=newRoutes;CoffeeGame.routes.art[1].street=custom;CoffeeGame.render.draw()');
    // Changing only the old route tint must have no effect on the custom panorama.
    const untinted = await capture(null, true);
    await c.evaluate(`window.oldTint=CoffeeGame.routes.art[1].tint;CoffeeGame.routes.art[1].tint='rgba(0,0,0,1)';CoffeeGame.render.draw()`);
    assert.equal(difference(untinted, await capture(null, true)), 0, 'custom art bypasses route lighting tint');
    await c.evaluate('CoffeeGame.routes.art[1].tint=oldTint');
    const width = await c.evaluate(`(()=>{const im=CoffeeGame.routes.art[1].street;return(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight})()`);
    report.geometry = await c.evaluate(`(()=>{const im=CoffeeGame.routes.art[1].street;return{sourceWidth:im.naturalWidth,sourceHeight:im.naturalHeight,scale:294/im.naturalHeight,y:40,overlap:Math.round(im.naturalHeight*.16)}})()`);
    // Check both modulo boundaries with turn pan, on desktop and mobile sizes.
    for (const [w, h, mobile] of [[1280, 800, false], [390, 844, true], [844, 390, true]]) {
        await viewport(w, h, mobile);
        await c.evaluate(`document.getElementById('c').scrollIntoView({block:'center'});CoffeeGame.render.scenery.pan=9`);
        const sample = async scroll => { await c.evaluate(`CoffeeGame.render.scenery.scroll=${scroll};CoffeeGame.render.draw()`); return capture(null, true); };
        for (const at of [(width * .15 + 9) / .58, (width * .57 - 9) / .58]) {
            const before = await sample(at - .001), after = await sample(at + .001), a = await sample(at), b = await sample(at + width / .58);
            const boundary = difference(before, after), period = difference(a, b);
            assert.ok(boundary < .05 && period < .001, 'continuous wrap and repeat');
            report.loops.push({ viewport: [w, h], at, boundary, period });
        }
        assert.ok(await c.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'responsive width');
    }
    console.log('PASS: offline assets, original Route 02 fallback, tint bypass, five untouched routes within one channel level, desktop/mobile wrap continuity.');
    // Real menu entry and native requestAnimationFrame/physics for manual screenshots.
    await c.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: hook.identifier });
    await viewport(1280, 800); await load();
    await click('#menuContinue'); await sleep(1800);
    assert.equal(await c.evaluate('CoffeeGame.state.level'), 1);
    async function gameplay(name) {
        assert.equal(await c.evaluate('CoffeeGame.state.state'), 'play');
        await c.evaluate(`document.getElementById('c').scrollIntoView({block:'center'})`);
        await capture(name);
        report.captures.push({ name: name + '.png', state: await c.evaluate(`(()=>{const s=CoffeeGame.state;return{level:s.level,t:s.t,speed:s.speed,ax:s.ax,az:s.az,ay:s.ay,amount:s.amount,scroll:CoffeeGame.render.scenery.scroll}})()`) });
    }
    await gameplay('route02-desktop-gameplay');
    // Observe naturally scheduled events, with no injected forces or auto-input.
    const seen = new Set();
    for (let i = 0; i < 120; i++) {
        const e = await c.evaluate(`(()=>{const s=CoffeeGame.state;return{t:s.t,state:s.state,event:s.event&&s.t>=s.event.start?s.event.kind:null,turn:Math.abs(s.ax)>.1,bump:Math.abs(s.ay)>.1}})()`);
        if (e.state !== 'play') break;
        const labels = [e.event, e.turn ? 'turn' : null, e.bump ? 'pothole' : null].filter(Boolean);
        for (const label of labels) if (!seen.has(label)) { seen.add(label); report.nativeEvents.push(e); await gameplay('route02-natural-' + label.replace(/[^a-z]/gi, '').toLowerCase()); }
        if (seen.has('turn') && (seen.has('FULL THROTTLE!') || seen.has('BRAKE!'))) break;
        await sleep(100);
    }
    await viewport(390, 844, true); await gameplay('route02-mobile-portrait');
    await viewport(844, 390, true); await gameplay('route02-mobile-landscape');
    await viewport(1280, 800);
    // Shift only presentation near a wrap; native animation/physics crosses it.
    await c.evaluate(`CoffeeGame.main.start(1);CoffeeGame.render.scenery.scroll=${width * .15 / .58 - 60}`);
    const frames = [];
    for (let i = 0; i < 14; i++) { const name = 'route02-live-wrap-' + String(i).padStart(2, '0'); await gameplay(name); frames.push(name + '.png'); await sleep(75); }
    assert.ok(report.captures.find(f => f.name === frames[0]).state.scroll < width * .15 / .58);
    assert.ok(report.captures.find(f => f.name === frames.at(-1)).state.scroll > width * .15 / .58);
    report.liveWrap = { boundary: width * .15 / .58, frames };
    const errors = c.events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' || e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    assert.deepEqual(errors, [], 'no console or resource errors');
    fs.writeFileSync(path.join(output, 'observations.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(output, 'review.html'), `<!doctype html><meta charset="utf-8"><title>Route 02 gameplay review</title><style>body{background:#19130e;color:#ebdab9;font:18px Georgia;margin:24px}img{display:block;max-width:100%;max-height:85vh}figure{margin:24px 0}button{font:inherit;padding:8px}</style><h1>Route 02 — City Traffic (Buhangin)</h1><p>Actual offline Chrome gameplay. Normal physics and animation, no injected forces. The wrap sequence starts with only the scenery offset moved near its boundary.</p><button id="toggle">Pause / play wrap</button><img id="wrap">${report.captures.filter(f => !f.name.includes('live-wrap')).map(f => `<figure><figcaption>${f.name} · t=${f.state.t.toFixed(2)} s</figcaption><img src="${f.name}"></figure>`).join('')}<script>const frames=${JSON.stringify(frames)};let i=0,playing=true;const image=document.getElementById('wrap');image.src=frames[0];document.getElementById('toggle').onclick=()=>playing=!playing;setInterval(()=>{if(playing)image.src=frames[(++i)%frames.length]},160);</script>`);
    console.log('PASS: native offline desktop/mobile gameplay screenshots, natural events, live scrolling wrap; no console/resource errors.');
    console.log('Review artifacts:', output);
} finally {
    if (c) { await c.send('Browser.close').catch(() => {}); c.socket.close(); }
    browser.kill();
}
