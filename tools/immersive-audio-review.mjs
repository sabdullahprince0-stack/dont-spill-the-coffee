// Real Chromium audio/transition review, without an autoplay-policy bypass.
// Uses an isolated profile and synthetic input gestures; never player saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.local-review/immersive-jeepney-audio');
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-immersive-'));
const browser = spawn(process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
class CDP {
    id = 0; pending = new Map(); events = [];
    constructor(socket) {
        this.socket = socket;
        socket.addEventListener('message', e => {
            const m = JSON.parse(e.data);
            if (!m.id) return this.events.push(m);
            const p = this.pending.get(m.id); this.pending.delete(m.id);
            m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result);
        });
        socket.addEventListener('close', () => {
            for (const p of this.pending.values()) p.reject(Error('Browser connection closed'));
            this.pending.clear();
        });
    }
    send(method, params = {}) {
        const id = ++this.id, promise = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
        this.socket.send(JSON.stringify({ id, method, params })); return promise;
    }
    async evaluate(expression, userGesture = false) {
        const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
        if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
        return r.result.value;
    }
}
let c;
const report = { modes: [] };
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    assert.ok(fs.existsSync(portFile), 'Chrome started');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    c = new CDP(socket);
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await c.send(method);
    await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    report.browser = (await c.send('Browser.getVersion')).product;
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.audioProbe={sources:[],decoded:[]};
        const create=AudioContext.prototype.createBufferSource;
        AudioContext.prototype.createBufferSource=function(){const s=create.call(this);audioProbe.sources.push(s);return s;};
        const decode=AudioContext.prototype.decodeAudioData;
        AudioContext.prototype.decodeAudioData=function(bytes,done,fail){if(location.search.includes('decode-failure'))bytes=new ArrayBuffer(4);return decode.call(this,bytes,b=>{
            let delta=0,peak=0;const a=b.getChannelData(0),r=b.getChannelData(1);
            for(let i=0;i<a.length;i++){delta+=Math.abs(a[i]-r[i]);peak=Math.max(peak,Math.abs(a[i]),Math.abs(r[i]));}
            audioProbe.decoded.push({channels:b.numberOfChannels,duration:b.duration,stereoDifference:delta,peak});done(b);
        },fail);};` });
    const status = () => c.evaluate('CoffeeGame.audio.status');
    async function click(selector, touch) {
        await c.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`);
        const point = await c.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        if (touch) {
            await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 1 }] });
            await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...point });
    }
    async function key(key) {
        for (const type of ['keyDown', 'keyUp']) await c.send('Input.dispatchKeyEvent', { type, key });
    }
    async function capture(name) {
        const { data } = await c.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
    }
    for (const mobile of [false, true]) {
        await c.send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 1280, height: mobile ? 844 : 800, deviceScaleFactor: 1, mobile });
        await c.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
        await c.send('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
        let ready;
        for (let i = 0; i < 100; i++) { ready = await c.evaluate("document.readyState==='complete'&&!!window.CoffeeGame?.main"); if (ready) break; await sleep(50); }
        assert.ok(ready);
        assert.equal(await status(), null, 'no audio before a gesture');
        await click('#menuStart', mobile); await click('#menuActions button', mobile);
        for (let i = 0; i < 100 && (await status())?.ambience.state !== 'ready'; i++) await sleep(50);
        await sleep(700);
        const playing = await status();
        assert.equal(playing.state, 'running', 'actual click/tap unlocks audio');
        assert.equal(playing.ambience.state, 'ready');
        assert.deepEqual(playing.ambience.channels, [2, 2]);
        const decoded = await c.evaluate('audioProbe.decoded');
        assert.ok(decoded.every(b => b.stereoDifference > 1 && b.peak < 1));
        const loops = await c.evaluate('audioProbe.sources.filter(s=>s.loop).length');
        assert.equal(loops, 4, 'two synth noise loops plus two recorded beds');
        // Presentation fixtures exercise zero speed and sustained travel without
        // changing any saved route scores. Native physics is paused for this probe.
        const blend = await c.evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.ui.pause();
            const speed=s.speed;s.state='play';s.speed=0;g.audio.update(0);s.speed=speed;s.state='pause';return g.audio.status.ambience})()`);
        assert.equal(blend.moving, 0);
        const probeLoops = await c.evaluate('audioProbe.sources.filter(s=>s.loop).length');
        await sleep(600); assert.ok((await status()).bed < .01, 'pause fades');
        assert.ok((await status()).ambience.gains[0] > 1.35 && (await status()).ambience.gains[1] < .05, 'stationary mix settles');
        await c.evaluate(`(()=>{const g=CoffeeGame,s=g.state;const speed=s.speed,velocity=g.render.scenery.velocity;
            s.state='play';s.speed=23;g.render.scenery.velocity=g.render.speedPresentation.maximumRate;g.audio.update(0);
            s.speed=speed;g.render.scenery.velocity=velocity;s.state='pause'})()`);
        await sleep(600);
        assert.ok((await status()).ambience.gains[0] < .12 && (await status()).ambience.gains[1] > .47, 'moving mix settles');
        await key('p'); await sleep(650); assert.ok((await status()).bed > .9, 'resume fades up');
        const transitions = [];
        for (let route = 0; route < 4; route++) {
            await c.evaluate(`CoffeeGame.main.start(${route})`, true); await sleep(350);
            const before = await status();
            await key('r'); await sleep(350);
            assert.equal(await c.evaluate('audioProbe.sources.filter(s=>s.loop).length'), probeLoops, 'retry/route change does not add loops');
            transitions.push({ route, before, after: await status() });
        }
        await c.evaluate(`CoffeeGame.state.muted=true;CoffeeGame.ui.updateSound()`); await sleep(300);
        assert.ok((await status()).master < .001);
        await click('#mute', mobile); await sleep(400); assert.ok((await status()).master > .65);
        // Drive the production mixer at fixed readings, without running physics.
        await c.evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.ui.pause();
            s.state='play';s.speed=3;s.az=-4;g.render.scenery.velocity=g.render.speedPresentation.minimumRate;g.audio.update(0);s.state='pause';return g.audio.status.engine})()`);
        await sleep(300); const engine = (await status()).engine;
        await c.evaluate(`(()=>{const g=CoffeeGame,s=g.state;s.state='play';s.speed=23;s.az=4;g.render.scenery.velocity=g.render.speedPresentation.maximumRate;g.audio.update(0);s.state='pause'})()`);
        await sleep(300); const highEngine = (await status()).engine;
        assert.ok(highEngine > engine, 'actual engine AudioParam responds');
        for (const motion of [0, 1, 2]) {
            await c.evaluate(`CoffeeGame.state.motion=${motion};CoffeeGame.ui.updateMotion();CoffeeGame.main.start(3)`); await sleep(250);
            if (motion === 2) assert.deepEqual(await c.evaluate('CoffeeGame.immersion.camera'), { x: 0, y: 0, roll: 0 });
        }
        // Final arrival and all campaign endings retain silence under dialogue.
        for (const score of [.4, .6, .8, .95]) {
            await c.evaluate(`(()=>{const g=CoffeeGame;g.main.start(3);g.state.amount=${score};g.endings.finish();g.state.save={unlocked:3,best:Array(4).fill(${score})};g.endings.showEnding()})()`);
            await sleep(650); assert.ok((await status()).bed < .01);
        }
        await c.evaluate('CoffeeGame.ui.showCafe()'); await click('#menuCredits', mobile);
        assert.ok(await c.evaluate("document.getElementById('menuDesc').textContent.includes('CC BY 4.0')"));
        assert.ok(await c.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'credits wrap on mobile');
        await capture(mobile ? 'mobile-credits' : 'desktop-credits');
        report.modes.push({ mobile, playing, decoded, loops, blend, engine, highEngine, transitions });
    }
    // Exercise an actual decode rejection, then missing wrapper data. Both must
    // keep procedural sound and gameplay available without unhandled rejections.
    report.fallbacks = [];
    for (const failure of ['decode-failure', 'missing-data']) {
        await c.send('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href + '?' + failure });
        for (let i = 0; i < 100; i++) { if (await c.evaluate("document.readyState==='complete'&&!!window.CoffeeGame?.main")) break; await sleep(50); }
        if (failure === 'missing-data') await c.evaluate('CoffeeGame.audioClips={}');
        await click('#menuStart', true); await click('#menuActions button', true); await sleep(500);
        const fallback = await status();
        assert.equal(fallback.state, 'running'); assert.equal(fallback.ambience.state, 'fallback');
        assert.equal(fallback.ambience.loops, 0); assert.ok(fallback.bed > .8);
        report.fallbacks.push({ failure, fallback });
    }
    report.errors = c.events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' || e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(output, 'observations.json'), JSON.stringify(report, null, 2));
    console.log('PASS: offline stereo decoding, real desktop/touch autoplay unlock, engine response, pause/resume/mute/retry/route/endings, stable loop counts, all motion modes and attribution; no console/resource errors.');
    console.log('Evidence:', output);
} finally {
    if (c) { await c.send('Browser.close').catch(() => {}); c.socket.close(); }
    browser.kill();
}
