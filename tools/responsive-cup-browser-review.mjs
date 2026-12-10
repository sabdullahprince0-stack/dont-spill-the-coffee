// Native Chrome keyboard/touch input and fixed-state visual comparison.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root = path.resolve('.'), out = path.join(root, '.local-review/responsive-cup-polish');
fs.mkdirSync(out, { recursive: true });
const report = { checks: [], inputs: [], screenshots: [] }, errors = [], failures = [], requests = new Map();
const check = (name, condition = true) => { assert.ok(condition, name); report.checks.push(name); };
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} / ${expected}`);
const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
    if (name === 'favicon.ico') { res.writeHead(204); res.end(); return; }
    const file = path.resolve(root, name);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': ({ '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' })[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port + '/';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-responsive-'));
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let socket, serial = 0; const pending = new Map();
function send(method, params = {}) {
    return new Promise((resolve, reject) => {
        const id = ++serial, timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 30000);
        pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject });
        socket.send(JSON.stringify({ id, method, params }));
    });
}
async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value;
}
async function until(expression) {
    for (let n = 0; n < 250; n++) { if (await evaluate(expression)) return; await sleep(30); }
    throw Error('Wait failed: ' + expression);
}
async function load(old = false, offline = false) {
    const file = old ? '.local-review/checkpoints/before-responsive-cup-polish/files/index.html' : 'index.html';
    await send('Page.navigate', { url: offline ? pathToFileURL(path.join(root, file)).href : origin + file });
    await until('document.readyState==="complete"&&!!window.CoffeeGame?.main&&!!window.reviewLoop&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)&&CoffeeGame.deliveryScenery.ready()');
}
async function view(width, height, touch) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
    await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
}
async function key(value, down = true, repeat = false) {
    await send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', key: value, autoRepeat: repeat,
        code: value === ' ' ? 'Space' : value.startsWith('Arrow') ? value : 'Key' + value.toUpperCase(),
        windowsVirtualKeyCode: value === ' ' ? 32 : ({ ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 })[value] || value.toUpperCase().charCodeAt(0) });
}
async function start() {
    await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity;CoffeeGame.presentation.fit();document.activeElement?.blur()');
}
const advance = n => evaluate(`for(let i=0;i<${n};i++)CoffeeGame.physics.updateCoffee(1/120)`);
const pose = () => evaluate('CoffeeGame.perspective.toView(CoffeeGame.state.tiltX,CoffeeGame.state.tiltZ)');
async function capture(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64')); report.screenshots.push(name + '.png');
}
async function points(ids) {
    return evaluate(`${JSON.stringify(ids)}.map((id,i)=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
}
try {
    const portFile = path.join(profile, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0], tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
    socket.addEventListener('message', event => {
        const m = JSON.parse(event.data);
        if (!m.id) {
            if (m.method === 'Runtime.exceptionThrown') errors.push(m.params);
            if (m.method === 'Network.requestWillBeSent') requests.set(m.params.requestId, m.params.request.url);
            if (m.method === 'Network.loadingFailed' && !m.params.canceled) failures.push({ ...m.params, url: requests.get(m.params.requestId) });
            if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failures.push({ url: m.params.response.url, status: m.params.response.status });
            return;
        }
        const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(method);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear();const native=requestAnimationFrame.bind(window);requestAnimationFrame=fn=>native(t=>{if(fn.name==='loop'){window.reviewLoop=fn;return;}fn(t)})` });
    await view(1440, 900, false);
    const fixture = (level, style, lighting) => `(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${lighting});Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});g.counterbalance.update(1/120);g.render.draw();return document.getElementById('c').toDataURL()})()`;
    const scenes = [];
    for (const old of [true, false]) {
        await load(old); const pixels = [];
        for (let level = 0; level < 4; level++) for (const style of ['clean', 'retro']) for (const lighting of [true, false]) pixels.push(createHash('sha256').update(await evaluate(fixture(level, style, lighting))).digest('hex'));
        scenes.push(pixels);
        await start(); const step = await evaluate('CoffeeGame.cupControls.rate/120');
        await key('d'); await advance(1); near((await pose()).x, step, 'full rate on first keyboard step');
        await key('d', false); const held = await pose(); await advance(120); assert.deepEqual(await pose(), held, 'release retains angle');
        await key('a'); await advance(1); near((await pose()).x, 0, 'single-step reversal without overlap'); await key('a', false);
        await start(); await key('d'); await advance(12); const first = await pose();
        await key('a'); await advance(6); const reversed = await pose();
        near(first.x - reversed.x, old ? 0 : step * 6, 'rolling reversal removes overlap dead time');
        await key('d', true, true); await advance(1); const repeated = await pose();
        near(reversed.x - repeated.x, old ? 0 : step, 'old key repeat cannot steal reversal priority');
        await key('d', false); await advance(1); near(repeated.x - (await pose()).x, step, 'releasing older direction retains current direction');
        await key('a', false);
        report.inputs.push({ build: old ? 'before' : 'after', modality: 'keyboard', firstStepDegrees: step * 180 / Math.PI, overlap50msDegrees: (first.x - reversed.x) * 180 / Math.PI });
        check((old ? 'Before' : 'After') + ': native keyboard first step, retention, reversal, overlap, repeat and independent release');
    }
    assert.deepEqual(scenes[0], scenes[1]); check('16 fixed-state scenes remain pixel-identical: all routes, both cups, lighting on/off');
    // Mobile uses the same physics step and tests actual multi-pointer capture.
    await view(390, 844, true);
    for (const old of [true, false]) {
        await load(old, true); await start();
        await evaluate('if(!CoffeeGame.presentation.status.controls)CoffeeGame.presentation.toggleControls();CoffeeGame.presentation.resume();CoffeeGame.presentation.fit()');
        const step = await evaluate('CoffeeGame.cupControls.rate/120'), p = await points(['right', 'left']);
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p[0]] }); await advance(1);
        near((await pose()).x, step, 'full rate on first touch step');
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p }); const first = await pose(); await advance(6); const reversed = await pose();
        near(first.x - reversed.x, old ? 0 : step * 6, 'native opposite-finger reversal');
        // CDP's partial touchEnd identifies the finger being lifted here.
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [p[1]] }); await advance(1);
        near((await pose()).x - reversed.x, step, 'older held finger resumes when latest releases');
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); const held = await pose(); await advance(120); assert.deepEqual(await pose(), held);
        report.inputs.push({ build: old ? 'before' : 'after', modality: 'touch', firstStepDegrees: step * 180 / Math.PI, overlap50msDegrees: (first.x - reversed.x) * 180 / Math.PI });
        check((old ? 'Before' : 'After') + ': offline native touch has equal rate, overlap handling, independent release and retention');
    }
    await start(); await evaluate('CoffeeGame.presentation.fit()');
    const diagonal = await points(['right', 'forward']);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: diagonal }); await advance(1);
    const p = await pose(), step = await evaluate('CoffeeGame.cupControls.rate/120'); near(Math.hypot(p.x, p.z), step, 'normalized native diagonal');
    await send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); const held = await pose(); await advance(120); assert.deepEqual(await pose(), held);
    check('Native multitouch diagonals retain the combined rate; pointer cancellation clears input');
    await start(); await key('d'); const touch = (await points(['left']))[0];
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] }); await advance(1); near((await pose()).x, -step, 'new touch beats older key');
    await key('d', true, true); await advance(1); near((await pose()).x, -2 * step, 'repeat cannot override newer touch');
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await advance(1); near((await pose()).x, -step, 'older key resumes after touch release'); await key('d', false);
    check('Mixed keyboard/touch use one press order and ignore key-repeat priority changes');
    await evaluate('CoffeeGame.state.tiltX=.7;CoffeeGame.state.tiltZ=-.6;CoffeeGame.cupControls.center()'); await advance(1);
    check('Manual Center cup remains gradual', await evaluate('Math.hypot(CoffeeGame.state.tiltX,CoffeeGame.state.tiltZ)>0&&Math.hypot(CoffeeGame.state.tiltX,CoffeeGame.state.tiltZ)<Math.hypot(.7,.6)'));
    await key('d'); await advance(1); check('Directional input interrupts explicit centering immediately', await evaluate('!CoffeeGame.state.centering')); await key('d', false);
    await key('a'); await evaluate('window.dispatchEvent(new Event("blur"))');
    check('Blur pauses and clears all held sources', await evaluate('CoffeeGame.state.state==="pause"&&Object.keys(CoffeeGame.state.keys).length===0'));
    await evaluate('window.dispatchEvent(new Event("focus"));CoffeeGame.presentation.resume()');
    await evaluate('CoffeeGame.render.draw()'); await capture('mobile-responsive-controls');
    // Confirm the approved new cinematic is still the post-finish presentation.
    await view(1440, 900, false); await load();
    await evaluate('CoffeeGame.main.start(3);CoffeeGame.state.t=55;CoffeeGame.state.amount=.85;CoffeeGame.state.save={unlocked:3,best:[.85,.85,.85,null]};CoffeeGame.endings.finish();CoffeeGame.arrival.update(2);CoffeeGame.render.draw()');
    const frozen = await evaluate('JSON.stringify([CoffeeGame.state.amount,CoffeeGame.state.t,CoffeeGame.state.speed,CoffeeGame.state.dist,CoffeeGame.state.save])');
    check('Approved arrival reveal, title and frozen simulation remain present', await evaluate('CoffeeGame.arrival.status.phase==="hold"&&document.getElementById("arrivalTitle").textContent==="Destination Reached"'));
    await capture('approved-arrival-preserved');
    await evaluate('CoffeeGame.arrival.update(4)'); await until('!CoffeeGame.uiPolish.busy');
    check('Arrival still leads to original results without physical drift', frozen === await evaluate('JSON.stringify([CoffeeGame.state.amount,CoffeeGame.state.t,CoffeeGame.state.speed,CoffeeGame.state.dist,CoffeeGame.state.save])') && await evaluate('!document.getElementById("panel").hidden'));
    report.expectedMissing = failures.filter(f => f.url?.endsWith('/assets/main-menu-background.png'));
    report.unexpectedFailures = failures.filter(f => !report.expectedMissing.includes(f)); report.errors = errors;
    check('No browser runtime exceptions or unexpected asset failures', errors.length === 0 && report.unexpectedFailures.length === 0);
    fs.writeFileSync(path.join(out, 'browser.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
} finally {
    fs.writeFileSync(path.join(out, 'browser-last-run.json'), JSON.stringify({ ...report, errors, failures }, null, 2));
    socket?.close(); browser.kill(); server.close();
}
