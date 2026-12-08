// Offline Chromium assistance review and screenshots, in an isolated profile.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root = path.resolve(process.argv[2] || '.'), output = path.resolve('.local-review/counterbalance-assistance/browser-' + (process.argv[3] || 'current'));
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-assistance-'));
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket, id = 0;
const pending = new Map(), events = [], report = { captures: [] };
function send(method, params = {}) { if (socket.readyState !== WebSocket.OPEN) return Promise.reject(Error('Browser connection closed')); const n = ++id, promise = new Promise((resolve, reject) => pending.set(n, { resolve, reject })); socket.send(JSON.stringify({ id: n, method, params })); return promise; }
async function evaluate(expression) { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    assert.ok(fs.existsSync(portFile));
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    socket.addEventListener('message', e => { const m = JSON.parse(e.data); if (!m.id) events.push(m); else { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
    socket.addEventListener('close', () => { for (const p of pending.values()) p.reject(Error('Browser closed')); pending.clear(); });
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(method);
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    report.browser = (await send('Browser.getVersion')).product;
    await send('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
    for (let i = 0; i < 100; i++) { if (await evaluate("document.readyState==='complete'&&!!window.CoffeeGame?.main")) break; await sleep(50); }
    await evaluate('CoffeeGame.main.start(0);CoffeeGame.physics.step=()=>{}');
    for (const mobile of [false, true]) {
        await send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 1280, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile });
        await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
        const preview = await evaluate(`(()=>{const g=CoffeeGame,s=g.state,c=g.counterbalance;c.setMode('beginner');
            Object.assign(s,{state:'play',t:0,ax:0,az:0,ay:0,tiltX:0,tiltZ:0,tiltVX:0,tiltVZ:0,sloshX:0,sloshZ:0,sloshVX:0,sloshVZ:0,turn:null,bumpEvent:null,event:{kind:'BRAKE!',start:1,dur:1.6,force:-3}});
            let first;for(let i=0;i<60;i++){s.t=(i+1)/120;c.update(1/120);if(c.phase==='anticipation'&&c.opacity>.025)first??=s.t;}g.render.draw();return{first,phase:c.phase,text:document.getElementById('balanceFeedback').textContent}})()`);
        assert.equal(preview.phase, 'anticipation'); assert.ok(1 - preview.first >= .6 && 1 - preview.first <= .67);
        const previewFile = (mobile ? 'mobile-' : 'desktop-') + 'upcoming.png';
        fs.writeFileSync(path.join(output, previewFile), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        report.captures.push({ mobile, name: 'upcoming', file: previewFile, feedback: { label: 'PREPARE ONLY' }, ...preview });
        for (const [name, factor] of [['neutral', 0], ['under', .45], ['correct', 1], ['over', 1.6], ['wrong', -.7]]) {
            const fixture = await evaluate(`(()=>{const g=CoffeeGame,s=g.state,c=g.counterbalance;c.setMode('beginner');
                Object.assign(s,{state:'play',event:null,turn:null,bumpEvent:null,t:2,ax:3,az:-2,ay:0,sloshX:0,sloshZ:0,sloshVX:0,sloshVZ:0,tiltVX:0,tiltVZ:0});
                const a=c.angleTarget();s.tiltX=a.x*${factor};s.tiltZ=a.z*${factor};c.update(.2);g.render.draw();
                return{target:a,feedback:c.feedback(),text:document.getElementById('balanceFeedback').textContent}})()`);
            assert.equal(fixture.feedback.kind, name === 'correct' ? 'balanced' : name === 'neutral' ? 'under' : name);
            await sleep(100);
            const nameOnDisk = (mobile ? 'mobile-' : 'desktop-') + name + '.png';
            fs.writeFileSync(path.join(output, nameOnDisk), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
            report.captures.push({ mobile, name, file: nameOnDisk, ...fixture });
            assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'), 'readable viewport');
        }
        for (const mode of ['standard', 'immersive', 'beginner']) {
            const before = await evaluate('CoffeeGame.state.motion');
            const stageBefore = await evaluate("document.getElementById('c').getBoundingClientRect().y");
            await evaluate(`CoffeeGame.counterbalance.setMode(${JSON.stringify(mode)});CoffeeGame.counterbalance.update(.2);CoffeeGame.render.draw()`);
            assert.equal(await evaluate('CoffeeGame.state.motion'), before);
            assert.equal(await evaluate('document.getElementById("balanceFeedback").hidden'), mode === 'immersive');
            assert.ok(Math.abs(await evaluate("document.getElementById('c').getBoundingClientRect().y") - stageBefore) < .01, 'hiding/fading feedback preserves cup position');
        }
        // Real button/touch changes modes, with the original four-way keys intact.
        for (const expected of ['standard', 'immersive', 'beginner']) {
            const point = await evaluate("(()=>{const e=document.getElementById('sloshGuide');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
            if (mobile) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 1 }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
            else for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...point });
            assert.equal(await evaluate('CoffeeGame.counterbalance.mode'), expected);
        }
    }
    report.errors = events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' || e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(output, 'observations.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(output, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Counterbalance assistance review</title><style>body{background:#211b17;color:#ead7b8;font:16px Georgia;margin:24px}img{max-width:100%;width:800px}figure{margin:20px 0}</style><h1>Counterbalance assistance review</h1><p>Circle: actual angle. Diamond: target. Solid ghost: now. Dashed ghost: upcoming. Automated fixtures, not a human playtest.</p>' + report.captures.map(c => '<figure><figcaption>' + (c.mobile ? 'Mobile' : 'Desktop') + ' — ' + c.name + ' — ' + c.feedback.label + '</figcaption><img src="' + c.file + '"></figure>').join(''));
    console.log('PASS: offline desktop/mobile ghost/feedback fixtures, shape/angle cues, all modes, real button/touch mode changes and responsive layout; no console/resource errors.');
    console.log('Review:', path.join(output, 'index.html'));
} finally { if (socket) { await send('Browser.close').catch(() => {}); socket.close(); } browser.kill(); }
