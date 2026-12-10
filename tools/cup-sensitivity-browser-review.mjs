// Native range input, keyboard/touch gameplay and offline/persistence checks.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root = path.resolve('.'), out = path.join(root, '.local-review/cup-sensitivity');
fs.mkdirSync(out, { recursive: true });
const report = { checks: [], screenshots: [], keyboard: [], touch: [], layouts: [] };
const errors = [], failures = [], requests = new Map();
const check = (name, condition = true) => { assert.ok(condition, name); report.checks.push(name); };
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 1e-10, `${label}: ${a} / ${b}`);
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-sensitivity-'));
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
const savedSettings = { 'coffee-sound-v04': 'off', 'coffee-motion-v03': 'gentle', 'coffee-cup-style-v01': 'retro', 'coffee-assistance-v01': 'standard', 'coffee-delivery-v04': '{"unlocked":2,"best":[0.96,0.82]}' };
async function load({ offline = false, keep = false, percent, invalid, blocked = false } = {}) {
    const settings = { ...savedSettings }; if (percent !== undefined) settings['coffee-cup-sensitivity-v01'] = String(percent);
    if (invalid !== undefined) settings['coffee-cup-sensitivity-v01'] = invalid;
    const init = await send('Page.addScriptToEvaluateOnNewDocument', { source: `${keep ? '' : `localStorage.clear();for(const [k,v] of Object.entries(${JSON.stringify(settings)}))localStorage.setItem(k,v);`}${blocked ? 'Storage.prototype.getItem=Storage.prototype.setItem=function(){throw Error("storage blocked")};' : ''}` });
    await send('Page.navigate', { url: offline ? pathToFileURL(path.join(root, 'index.html')).href : origin + 'index.html' });
    await until('document.readyState==="complete"&&!!window.CoffeeGame?.main&&!!window.reviewLoop&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)&&CoffeeGame.menuSkin.active&&CoffeeGame.deliveryScenery.ready()');
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: init.identifier });
}
const settled = () => until('!CoffeeGame.uiPolish.busy');
async function view(width, height, touch) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
    await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
}
async function position(selector) {
    return evaluate(`(()=>{CoffeeGame.panelTypography.refresh();const b=document.querySelector(${JSON.stringify(selector)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
}
async function click(selector) {
    await settled(); await sleep(140); const p = await position(selector);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 });
}
async function key(value, down = true, repeat = false, modifiers = 0) {
    await send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', key: value, autoRepeat: repeat, modifiers,
        code: value.startsWith('Arrow') ? value : ['Home', 'End', 'Tab'].includes(value) ? value : 'Key' + value.toUpperCase(),
        windowsVirtualKeyCode: ({ ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, Tab: 9 })[value] || value.toUpperCase().charCodeAt(0) });
}
async function press(value, modifiers = 0) { await key(value, true, false, modifiers); await key(value, false, false, modifiers); }
async function menu() {
    await evaluate('CoffeeGame.ui.showCafe()'); await settled();
    const selector = await evaluate('CoffeeGame.menuSkin.status.compact') ? '#canvaTouchActions button[data-menu-index="2"]' : '#canvaSettings';
    await click(selector); await settled();
}
async function pauseSettings() {
    await evaluate('CoffeeGame.presentation.pause()'); await click('#pauseSettingsOpen');
}
const advance = n => evaluate(`for(let i=0;i<${n};i++)CoffeeGame.physics.updateCoffee(1/120)`);
const pose = () => evaluate('CoffeeGame.perspective.toView(CoffeeGame.state.tiltX,CoffeeGame.state.tiltZ)');
async function start() {
    await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity;CoffeeGame.presentation.fit();document.activeElement?.blur()');
}
async function capture(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64')); report.screenshots.push(name + '.png');
}
async function layout(name, prefix) {
    const r = await evaluate(`(()=>{CoffeeGame.panelTypography.refresh();const input=document.getElementById('${prefix}CupSensitivity'),label=document.querySelector('label[for="'+input.id+'"]'),rect=input.getBoundingClientRect(),group=input.closest('.sensitivity-setting'),sheet=group.closest('.sheet,.pause-sheet');return{name:${JSON.stringify(name)},width:innerWidth,height:innerHeight,slider:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},overflow:group.scrollWidth>group.clientWidth+1||sheet.scrollWidth>sheet.clientWidth+1,hogfish:!!label.querySelector('.panel-hogfish[data-ready=true]'),label:input.labels[0].textContent,percent:document.getElementById('${prefix}SensitivityValue').value}})()`);
    check(name + ': accessible range, Hogfish label, 44px hit area and no horizontal overflow', r.hogfish && r.label === 'Cup Sensitivity' && r.slider.height >= 44 && r.slider.x >= 0 && r.slider.x + r.slider.width <= r.width + 1 && !r.overflow);
    report.layouts.push(r);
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
            if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failures.push({ url: m.params.response.url, status: m.params.response.status }); return;
        }
        const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(method);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `const native=requestAnimationFrame.bind(window);requestAnimationFrame=fn=>native(t=>{if(fn.name==='loop'){window.reviewLoop=fn;return;}fn(t)})` });
    await view(1440, 900, false); await load();
    check('Old saved settings safely gain 150% while original preferences/progress remain intact', await evaluate(`CoffeeGame.cupControls.sensitivity===150&&localStorage.getItem('coffee-cup-sensitivity-v01')==='150'&&Object.entries(${JSON.stringify(savedSettings)}).every(([k,v])=>localStorage.getItem(k)===v)`));
    await menu(); await layout('desktop-menu', 'menu'); await capture('desktop-menu-default');
    check('Settings focuses its labeled native slider', await evaluate('document.activeElement.id==="menuCupSensitivity"'));
    await press('ArrowRight');
    check('Native arrow increments by 10%, updates both outputs and applies immediately', await evaluate('CoffeeGame.cupControls.sensitivity===160&&document.getElementById("menuSensitivityValue").value==="160%"&&document.getElementById("pauseSensitivityValue").value==="160%"&&localStorage.getItem("coffee-cup-sensitivity-v01")==="160"'));
    await press('Home'); check('Home selects 50%', await evaluate('CoffeeGame.cupControls.sensitivity===50'));
    await press('End'); check('End selects 250%', await evaluate('CoffeeGame.cupControls.sensitivity===250'));
    await click('#menuSensitivityReset'); check('Reset selects 150% and returns focus to the slider', await evaluate('CoffeeGame.cupControls.sensitivity===150&&document.activeElement.id==="menuCupSensitivity"&&document.getElementById("menuSensitivityReset").disabled'));
    await press('Tab', 8); check('Main menu focus wraps from slider to Back', await evaluate('document.activeElement.textContent==="Back"'));
    await press('Tab'); check('Main menu focus wraps Back to the range input', await evaluate('document.activeElement.id==="menuCupSensitivity"'));
    for (const percent of [50, 150, 250]) {
        if (percent === 50) await press('Home'); else if (percent === 150) await click('#menuSensitivityReset'); else await press('End');
        check(percent + '% selected and displayed', await evaluate(`CoffeeGame.cupControls.sensitivity===${percent}&&document.getElementById('menuSensitivityValue').value==='${percent}%'`));
        await start(); const step = percent * 76.8 / 100 * Math.PI / 180 / 120;
        await key('d'); await advance(1); near((await pose()).x, step, 'keyboard immediate step');
        await key('a'); await advance(1); near((await pose()).x, 0, 'newest opposite key wins');
        await key('d', true, true); await advance(1); near((await pose()).x, -step, 'repeat does not steal priority');
        await key('d', false); await key('a', false); const retained = await pose(); await advance(60); assert.deepEqual(await pose(), retained);
        await key('d'); await key('w'); await advance(1); const v = await pose(); near(Math.hypot(v.x - retained.x, v.z - retained.z), step, 'keyboard normalized diagonal'); await key('d', false); await key('w', false);
        report.keyboard.push({ percent, degreesPerSecond: step * 120 * 180 / Math.PI, degreesPerStep: step * 180 / Math.PI });
        await menu();
    }
    check('Keyboard at 50/150/250% preserves immediate normalized input, overlap reversals, repeat priority and retention');
    await load({ keep: true }); check('250% persists after a new document load', await evaluate('CoffeeGame.cupControls.sensitivity===250'));
    await start(); await pauseSettings(); await layout('desktop-pause', 'pause');
    const time = await evaluate('CoffeeGame.state.t'); await press('Home');
    check('Pause Settings updates the same preference without restarting', await evaluate(`CoffeeGame.state.t===${time}&&CoffeeGame.state.state==='pause'&&CoffeeGame.cupControls.sensitivity===50&&document.getElementById('menuSensitivityValue').value==='50%'`));
    await capture('desktop-pause-minimum');
    await evaluate('document.getElementById("pauseCupSensitivity").focus()'); await press('Tab', 8);
    check('Pause Settings focus includes the slider', await evaluate('document.activeElement.id==="pauseSettingsBack"'));
    await press('Tab'); check('Pause Settings wraps Back to the slider', await evaluate('document.activeElement.id==="pauseCupSensitivity"'));
    await press('End'); await click('#pauseSettingsBack'); await click('#pauseResume'); await key('d'); await advance(1); near((await pose()).x, 192 * Math.PI / 180 / 120, 'updated rate after resume'); await key('d', false);
    check('Changed paused sensitivity applies on the very next gameplay input step');
    for (const [width, height, name] of [[390, 844, 'portrait'], [320, 640, 'small-phone'], [844, 390, 'landscape']]) {
        await view(width, height, true); await load({ offline: true }); await menu(); await layout(name + '-menu', 'menu'); await capture(name + '-menu-default');
        // Actual native touch drag, with an input event before finger release.
        const r = await evaluate('(()=>{const r=document.getElementById("menuCupSensitivity").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}})()');
        const p = { x: r.x + r.w / 2, y: r.y + r.h / 2, id: 1 };
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
        await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...p, x: r.x + r.w - 12 }] });
        check(name + ': dragging changes sensitivity before release', await evaluate('CoffeeGame.cupControls.sensitivity===250&&document.getElementById("menuSensitivityValue").value==="250%"'));
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await start(); await pauseSettings(); await layout(name + '-pause', 'pause'); await capture(name + '-pause-maximum');
    }
    for (const percent of [50, 150, 250]) {
        await view(390, 844, true); await load({ offline: true, percent }); await start();
        await evaluate('if(!CoffeeGame.presentation.status.controls)CoffeeGame.presentation.toggleControls();CoffeeGame.presentation.resume();CoffeeGame.presentation.fit()');
        const p = await evaluate(`['right','left','forward'].map((id,i)=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
        const step = percent * 76.8 / 100 * Math.PI / 180 / 120;
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p[0]] }); await advance(1); near((await pose()).x, step, 'touch immediate step');
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p[0], p[1]] }); await advance(1); near((await pose()).x, 0, 'opposite finger reverses immediately');
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [p[1]] }); await advance(1); near((await pose()).x, step, 'older finger resumes');
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p[0], p[2]] }); const first = await pose(); await advance(1); const next = await pose(); near(Math.hypot(next.x - first.x, next.z - first.z), step, 'touch diagonal normalized');
        await send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); const retained = await pose(); await advance(60); assert.deepEqual(await pose(), retained);
        report.touch.push({ percent, degreesPerStep: step * 180 / Math.PI });
    }
    check('Native multitouch at 50/150/250% matches keyboard rates, reversals, diagonals and cancellation/retention');
    await view(1440, 900, false); await load({ invalid: '145' }); check('Off-grid browser storage migrates to 150%', await evaluate('CoffeeGame.cupControls.sensitivity===150&&localStorage.getItem("coffee-cup-sensitivity-v01")==="150"'));
    await load({ blocked: true }); await menu(); await press('End'); check('Blocked browser storage still supports the slider in memory', await evaluate('CoffeeGame.cupControls.sensitivity===250'));
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await load({ offline: true, percent: 50 }); await menu(); await press('End'); await load({ offline: true, keep: true });
    check('Slider persistence and launch work on file:// with browser networking disabled', await evaluate('CoffeeGame.cupControls.sensitivity===250'));
    await evaluate('CoffeeGame.main.start(3);CoffeeGame.state.t=55;CoffeeGame.state.amount=.85;CoffeeGame.state.save={unlocked:3,best:[.85,.85,.85,null]};CoffeeGame.endings.finish();CoffeeGame.arrival.update(2);CoffeeGame.render.draw()');
    const frozen = await evaluate('JSON.stringify([CoffeeGame.state.t,CoffeeGame.state.amount,CoffeeGame.state.save])'); await capture('approved-arrival-preserved');
    await evaluate('CoffeeGame.arrival.update(4)'); await settled();
    check('Approved cinematic and frozen results remain intact at maximum sensitivity', frozen === await evaluate('JSON.stringify([CoffeeGame.state.t,CoffeeGame.state.amount,CoffeeGame.state.save])') && await evaluate('CoffeeGame.arrival.status.phase==="results"&&!document.getElementById("panel").hidden'));
    report.errors = errors; report.expectedMissing = failures.filter(f => f.url?.endsWith('/assets/main-menu-background.png') || (f.url?.endsWith('/favicon.ico') && f.errorText === 'net::ERR_INTERNET_DISCONNECTED'));
    report.unexpectedFailures = failures.filter(f => !report.expectedMissing.includes(f));
    check('No browser runtime exceptions or unexpected resource failures', errors.length === 0 && report.unexpectedFailures.length === 0);
    fs.writeFileSync(path.join(out, 'browser.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cup Sensitivity — manual approval</title><style>body{background:#171310;color:#f0dcb8;font:16px/1.6 system-ui;margin:24px}a{color:#e0c394}img{display:block;max-width:100%;max-height:85vh;margin:12px auto}article{border:1px solid #90613b;padding:16px;margin:20px 0}h1{font-size:28px}h2{font-size:18px}</style><h1>Cup Sensitivity — awaiting manual approval</h1><p><a href="../../index.html">Open candidate game</a> · <a href="../checkpoints/before-cup-sensitivity/files/index.html">Preserved previous build</a> · <a href="controls.json">Control/storage checks</a> · <a href="browser.json">Browser measurements</a></p><p>50–250%, in steps of 10%. Default 150%; 100% is 76.8°/s. Both Settings panels share the persisted value. Changes affect directional manual tilt immediately; Center cup, physical parameters, progression and the approved cinematic remain unchanged.</p><p>Actual Chrome screenshots and native input checks. Mobile coverage uses emulation; human and physical-phone approval remain manual.</p>${report.screenshots.map(file => `<article><h2>${file.replace('.png', '').replaceAll('-', ' ')}</h2><a href="${file}"><img loading="lazy" src="${file}" alt="${file}"></a></article>`).join('')}</html>`);
    console.log(JSON.stringify({ checks: report.checks.length, screenshots: report.screenshots.length, review: path.join(out, 'index.html') }));
} finally {
    fs.writeFileSync(path.join(out, 'last-run.json'), JSON.stringify({ ...report, errors, failures }, null, 2)); socket?.close(); browser.kill(); server.close();
}
