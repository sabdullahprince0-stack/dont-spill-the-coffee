// Real offline Chrome review, using an isolated profile rather than player saves.
// Usage: node tools/four-route-review.mjs [path-to-chrome-or-edge]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = process.argv[3] ? path.resolve(process.argv[3]) : fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.local-review/four-route-campaign');
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-four-route-'));
const executable = process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = spawn(executable, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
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
    }
    send(method, params = {}) {
        const id = ++this.id, promise = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
        this.socket.send(JSON.stringify({ id, method, params })); return promise;
    }
    async evaluate(expression) {
        const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
        if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
        return r.result.value;
    }
}
let c;
const report = { routes: [], endings: [] };
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    assert.ok(fs.existsSync(portFile), 'Chrome did not start');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    c = new CDP(socket);
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await c.send(method);
    await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    report.browser = (await c.send('Browser.getVersion')).product;
    async function load() {
        await c.send('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
        let ready = false;
        for (let i = 0; i < 100; i++) {
            ready = await c.evaluate("document.readyState==='complete' && typeof CoffeeGame!=='undefined' && !!CoffeeGame.main");
            if (ready) break; await sleep(50);
        }
        assert.ok(ready, 'offline game initializes');
    }
    async function click(selector) {
        await c.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`);
        const point = await c.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...point });
    }
    async function screenshot(name) {
        await c.evaluate('window.scrollTo(0,0)');
        const { cssContentSize } = await c.send('Page.getLayoutMetrics');
        const { data } = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 1 } });
        fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
    }
    async function key(key, type = 'keyDown') { await c.send('Input.dispatchKeyEvent', { type, key }); }
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    await load();
    await c.evaluate("localStorage.clear();localStorage.setItem('coffee-delivery-v03',JSON.stringify({unlocked:5,best:[.95,.8,1,1,.6,.4]}))");
    await load();
    assert.deepEqual(await c.evaluate('CoffeeGame.state.save'), { unlocked: 3, best: [.95, .8, .6, .4] });
    assert.equal(await c.evaluate("JSON.parse(localStorage.getItem('coffee-delivery-v03')).best.length"), 6);
    const migrated = await c.evaluate("localStorage.getItem('coffee-delivery-v04')");
    await load();
    assert.equal(await c.evaluate('JSON.stringify(CoffeeGame.state.save)'), migrated, 'migration persists through reload');
    await click('#menuStart'); assert.ok((await c.evaluate("document.getElementById('menuDesc').textContent")).includes('Four routes await'));
    await click('#menuActions button');
    assert.equal(await c.evaluate('JSON.stringify(CoffeeGame.state.save)'), migrated, 'native Start preserves save');
    assert.equal(await c.evaluate("document.querySelectorAll('#routes button').length"), 4);
    for (const mobile of [false, true]) {
        await c.send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 1280, height: mobile ? 844 : 1000, deviceScaleFactor: 1, mobile });
        await c.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
        for (let level = 0; level < 4; level++) {
            await click(`#routes button:nth-child(${level + 1})`);
            await c.evaluate('window.scrollTo(0,0)');
            await sleep(3200);
            const state = await c.evaluate(`(()=>{const g=CoffeeGame;return {level:g.state.level,t:g.state.t,amount:g.state.amount,state:g.state.state,route:document.getElementById('route').textContent,images:g.routes.art.flatMap(a=>[a.street,a.interior,a.cup,a.fallbackStreet].filter(Boolean)).every(im=>im.complete&&im.naturalWidth>0),responsive:document.documentElement.scrollWidth<=innerWidth}})()`);
            assert.equal(state.level, level); assert.equal(state.state, 'play'); assert.ok(state.t > 2);
            assert.ok(state.route.startsWith(`Route ${level + 1}/4`)); assert.ok(state.images && state.responsive);
            await screenshot((mobile ? 'mobile' : 'desktop') + '-route-' + (level + 1));
            report.routes.push({ mobile, ...state });
            if (mobile) {
                const points = await c.evaluate("(()=>{document.getElementById('forward').scrollIntoView({block:'center'});return ['forward','right'].map((id,i)=>{const r=document.getElementById(id).getBoundingClientRect();return {id:i+1,x:r.x+r.width/2,y:r.y+r.height/2,radiusX:2,radiusY:2,force:1}})})()");
                await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
                await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
                assert.ok(await c.evaluate('CoffeeGame.state.keys.forward&&CoffeeGame.state.keys.right'));
                await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                assert.ok(await c.evaluate('!CoffeeGame.state.keys.forward&&!CoffeeGame.state.keys.right'));
            } else {
                await key('w'); await key('a');
                assert.ok(await c.evaluate('CoffeeGame.state.keys.forward&&CoffeeGame.state.keys.left'));
                await key('w', 'keyUp'); await key('a', 'keyUp');
                await key('p'); assert.equal(await c.evaluate('CoffeeGame.state.state'), 'pause');
                const paused = await c.evaluate('CoffeeGame.state.t'); await sleep(100);
                assert.equal(await c.evaluate('CoffeeGame.state.t'), paused);
                await key('p'); await key('r'); assert.ok(await c.evaluate('CoffeeGame.state.t<.2&&CoffeeGame.state.amount===1'));
            }
        }
    }
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    // Fixed-score fixtures exercise the actual result buttons and all approved endings.
    for (const [score, title] of [[.95, 'THE PERFECT DELIVERY'], [.8, 'A LITTLE CLOSER'], [.6, 'IT’S THE THOUGHT THAT COUNTS'], [.4, 'THE FRIENDZONE']]) {
        await c.evaluate(`CoffeeGame.main.start(3);CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${score})};CoffeeGame.state.amount=${score};CoffeeGame.endings.finish()`);
        assert.equal(await c.evaluate("document.getElementById('pt').textContent"), 'YOU MADE IT!');
        assert.ok(!(await c.evaluate("document.getElementById('actions').textContent")).includes('Next route'));
        await click('#actions button:nth-child(2)');
        assert.equal(await c.evaluate("document.getElementById('pt').textContent"), title);
        assert.equal(await c.evaluate("document.getElementById('endingScores').children.length"), 4);
        report.endings.push({ score, title, dialogue: await c.evaluate("document.getElementById('pd').textContent") });
        await screenshot('ending-' + score);
    }
    await c.evaluate('CoffeeGame.main.start(3);CoffeeGame.state.save={unlocked:3,best:[]};CoffeeGame.state.amount=.399999999;CoffeeGame.endings.finish()');
    assert.equal(await c.evaluate("document.getElementById('pt').textContent"), 'DELIVERY FAILED');
    assert.ok(!(await c.evaluate("document.getElementById('actions').textContent")).includes('View ending'));
    await click('#actions button'); assert.equal(await c.evaluate('CoffeeGame.state.level'), 3);
    await click('#motion'); await click('#motion'); await click('#motion');
    await click('#mute'); await click('#mute'); await key('i');
    assert.ok(await c.evaluate("!document.getElementById('physicsMonitor').hidden&&Number.isFinite(Number(document.getElementById('pke').textContent))"));
    await key('i');
    const errors = c.events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' || e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    assert.deepEqual(errors, [], 'no offline console or resource errors');
    report.errors = errors;
    fs.writeFileSync(path.join(output, 'observations.json'), JSON.stringify(report, null, 2));
    const tiles = [false, true].flatMap(mobile => [1, 2, 3, 4].map(i => `<figure><figcaption>${mobile ? 'Mobile' : 'Desktop'} · Route ${i}</figcaption><img src="${mobile ? 'mobile' : 'desktop'}-route-${i}.png" alt="Route ${i} gameplay"></figure>`)).join('');
    fs.writeFileSync(path.join(output, 'gallery.html'), '<!doctype html><meta charset="utf-8"><title>Four-route campaign review</title><style>body{background:#19130e;color:#ebdab9;font:18px Georgia;margin:24px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}figure{margin:0}img{width:100%}figcaption{padding:8px}</style><h1>Four-route campaign</h1><p>Actual offline Chrome gameplay. Ending captures use fixed-score test fixtures.</p><div class="grid">' + tiles + '</div>');
    console.log('PASS: offline desktop/mobile gameplay on all four routes; native keyboard, multitouch, pause/retry, four ending dialogues, migration/reload, controls/settings/monitor; no resource or console errors.');
    console.log('Screenshots and observations:', output);
} finally {
    if (c) { await c.send('Browser.close').catch(() => {}); c.socket.close(); }
    browser.kill();
}
