// Actual Chrome review of Route 04's post-delivery presentation. No packages.
// Deterministic stage captures are separate from the real requestAnimationFrame run.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root = path.resolve('.'), out = path.join(root, '.local-review/arrival-cinematic');
const checkpoint = path.join(root, '.local-review/checkpoints/before-route04-cinematic');
const baseline = path.join(checkpoint, 'files');
fs.mkdirSync(out, { recursive: true });
const report = { checks: [], screenshots: [], replays: [], geometry: [] };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function check(name, condition = true) { assert.ok(condition, name); report.checks.push(name); }
const changed = new Set(['index.html', 'js/delivery-scenery.js', 'js/endings.js', 'js/main.js', 'js/render.js', 'js/ui.js', 'js/ui-polish.js']);
const manifest = JSON.parse(fs.readFileSync(path.join(checkpoint, 'checkpoint.json')));
for (const file of Object.keys(manifest.hashes).filter(f => /^(assets|css|js)\//.test(f) && !changed.has(f))) {
    assert.equal(hash(fs.readFileSync(file)), manifest.hashes[file], 'Protected phase 1 file: ' + file);
}
check('Every existing painting, audio asset, physics/config/route/save/story source and unrelated phase 1 style/script is byte-identical to the checkpoint');
report.presentationZip = hash(fs.readFileSync('dist/Dont-Spill-The-Coffee-v1.0.0-presentation.zip'));
assert.equal(report.presentationZip, 'e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9');
check('Stable presentation ZIP is unchanged');
for (const file of fs.readdirSync('js').filter(f => f.endsWith('.js'))) execFileSync(process.execPath, ['--check', 'js/' + file]);
const html = fs.readFileSync('index.html', 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(fs.existsSync(m[1]), m[1]);
check('Production JavaScript syntax, local entry paths and classic offline script ordering pass', !html.includes('type="module"') && [...html.matchAll(/<script src="([^"]+)"/g)].at(-1)[1] === 'js/main.js');
const mime = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
    if (name === 'favicon.ico') { res.writeHead(204); res.end(); return; }
    const file = path.resolve(root, name);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port + '/';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-arrival-'));
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let socket, serial = 0; const pending = new Map(), errors = [], failures = [], requests = new Map();
function send(method, params = {}) {
    return new Promise((resolve, reject) => {
        const id = ++serial, timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 30000);
        pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject });
        socket.send(JSON.stringify({ id, method, params }));
    });
}
async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
}
async function until(expression) {
    for (let n = 0; n < 500; n++) { if (await evaluate(expression)) return; await sleep(30); }
    throw Error('Wait failed: ' + expression);
}
async function load(old = false, offline = false) {
    const file = old ? path.join(baseline, 'index.html') : path.join(root, 'index.html');
    await send('Page.navigate', { url: offline ? pathToFileURL(file).href : origin + (old ? '.local-review/checkpoints/before-route04-cinematic/files/' : '') + 'index.html' });
    await until('document.readyState==="complete"&&!!window.CoffeeGame?.main&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)&&CoffeeGame.deliveryScenery.ready()&&!!window.reviewLoop');
}
async function view(width, height) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width < 700, maxTouchPoints: 5 });
}
async function capture(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64')); report.screenshots.push(name + '.png');
}
async function click(text) {
    await until('!CoffeeGame.uiPolish.busy'); await sleep(140);
    const p = await evaluate(`(()=>{CoffeeGame.panelTypography.refresh();const b=[...document.querySelectorAll('#actions button')].find(b=>b.textContent===${JSON.stringify(text)});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 });
}
const physical = `JSON.stringify(Object.fromEntries('t amount tiltX tiltZ tiltVX tiltVZ sloshX sloshZ sloshVX sloshVZ ax ay az speed dist event bumpEvent turn drops next nextTurn turnRandomState curvature yawRate save'.split(' ').map(k=>[k,CoffeeGame.state[k]])))`;
const terminal = (amount = .85, motion = 0, best = amount) => `(()=>{const g=CoffeeGame,s=g.state;g.main.start(3);s.muted=true;s.motion=${motion};g.uiPolish.syncMotion();s.save={unlocked:3,best:[${best},${best},${best},null]};Object.assign(s,{t:55-1/240,amount:${amount},speed:12,dist:650,tiltX:.12,tiltZ:-.1,sloshX:.02,sloshZ:-.03,ax:1.2,ay:.6,az:.4,next:999,nextTurn:999,event:{kind:'ROUGH ROAD!',start:54.7,dur:1,force:2},turn:null,bumpEvent:null});Object.assign(g.render.scenery,{distance:s.dist,scroll:4200,velocity:110,bump:.7,sway:.003});g.physics.step(1/120);g.render.updateScenery(1/120);g.render.draw();return g.arrival?.status})()`;
async function advance(time) { await evaluate(`CoffeeGame.arrival.update(Math.max(0,${time}-CoffeeGame.arrival.status.elapsed));CoffeeGame.render.draw()`); }
async function geometry(name) {
    const r = await evaluate(`(()=>{const i=document.getElementById('arrivalPainting'),r=i.getBoundingClientRect(),t=document.getElementById('arrivalTitleBitmap').getBoundingClientRect(),s=r.width/1827;return{name:${JSON.stringify(name)},width:innerWidth,height:innerHeight,image:{x:r.x,y:r.y,width:r.width,height:r.height},sign:{left:r.x+522*s,right:r.x+1136*s,top:r.y+566*s,bottom:r.y+640*s},titleBottom:t.bottom,zoom:document.getElementById('arrivalFrame').style.transform}})()`);
    assert.ok(Math.abs(r.image.width / r.image.height - 1827 / 1024) < .001, name + ' original aspect ratio');
    assert.ok(r.image.x >= -1 && r.image.y >= -1 && r.image.x + r.image.width <= r.width + 1 && r.image.y + r.image.height <= r.height + 1, name + ' full painting fits');
    assert.ok(r.titleBottom < r.sign.top && r.sign.left >= 0 && r.sign.right <= r.width, name + ' sign unobstructed');
    report.geometry.push(r); check(name + ': whole original painting and university sign fit; title stays in the sky');
}
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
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
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear();window.reviewManual=true;const originalRaf=requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>originalRaf(t=>{if(fn.name==='loop'&&reviewManual){window.reviewLoop=fn;return;}fn(t);});` });
    await view(1440, 900);
    const replay = `(()=>{const g=CoffeeGame,s=g.state,results=[];s.muted=true;for(let level=0;level<4;level++)for(const input of ['none','hold','taps','coach']){let seed=12345;const previous=Math.random;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);g.main.start(level);s.save={unlocked:3,best:[.98,.98,.98,.98]};let hash=2166136261,steps=0;while(s.state==='play'&&steps<9000){const n=steps;if(input==='coach'){const target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};}else s.keys=input==='hold'?{left:true}:input==='taps'?{left:n%150<12,right:n%150>=75&&n%150<87}:{};g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);steps++;const text=${physical};for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);}Math.random=previous;results.push({level,input,hash:hash>>>0,steps,t:s.t,amount:s.amount,save:s.save});}return results})()`;
    await load(true); const original = await evaluate(replay);
    await load(); const candidate = await evaluate(replay);
    assert.deepEqual(candidate, original); report.replays = candidate;
    const completed = candidate.find(r => r.level === 3 && r.input === 'coach');
    check('16 paired seeded route/input replays match every fixed step, final time, coffee and saved results');
    check('A full unmodified Route 04 simulation reaches 55 seconds successfully', completed.t >= 55 && completed.amount >= .4);
    console.log('PASS:', candidate.reduce((sum, r) => sum + r.steps, 0), 'identical paired fixed steps; full Route 04:', completed.amount);
    // Six pixel fixtures prove Routes 01–03 keep their exact canvas appearance.
    const fixture = (level, style) => `(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});g.counterbalance.update(1/120);g.render.draw();return document.getElementById('c').toDataURL()})()`;
    const pictures = [];
    for (const old of [true, false]) { await load(old); const set = []; for (let level = 0; level < 3; level++) for (const style of ['clean', 'retro']) set.push(hash(await evaluate(fixture(level, style)))); pictures.push(set); }
    assert.deepEqual(pictures[0], pictures[1]); check('Routes 01–03 are pixel-identical in both cup styles across six fixtures');
    await evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(3);const visits=[];for(const t of [0,42.999,43,49,54.99]){s.t=t;g.deliveryScenery.draw(null,g.render.scenery,im=>visits.push(im.src));}return visits.every(src=>src===g.routes.art[3].delivery.loop.src)})()`).then(result => check('Route 04 uses one continuous loop through the full gameplay window; no panorama splice at 43 seconds', result));
    await evaluate(terminal());
    const frozen = await evaluate(physical), final = await evaluate('CoffeeGame.arrival.status.final');
    check('Finish finalizes score and saves before entering the cinematic', final.grade === 'A' && final.time >= 55 && final.save === await evaluate('JSON.stringify(CoffeeGame.state.save)'));
    check('No delivery panel appears before the campus reveal', await evaluate('CoffeeGame.arrival.active&&document.getElementById("panel").hidden'));
    await capture('01-clean-settle-start');
    const clear = await evaluate(`(()=>{const texts=[],original=CoffeeGame.render.text;CoffeeGame.render.text=(...args)=>{texts.push(args[0]);return original(...args)};CoffeeGame.render.draw();CoffeeGame.render.text=original;return{texts,hidden:[...document.querySelectorAll('#gameHud,#guidanceDeck,#minimap,#touchDeck,#physicsMonitor')].every(n=>getComputedStyle(n).visibility==='hidden')}})()`);
    check('HUD, rough-road/turn warnings, ghosts, minimap and monitor are absent during the clean settling shot', clear.texts.length === 0 && clear.hidden);
    await evaluate('window.arrivalWrites=0;window.originalPersist=CoffeeGame.persistProgress;CoffeeGame.persistProgress=()=>{arrivalWrites++;originalPersist()};CoffeeGame.endings.finish();CoffeeGame.endings.finish()');
    for (const key of ['r', 'p', 'i', 'ArrowLeft', ' ', 'Escape']) await send('Input.dispatchKeyEvent', { type: 'keyDown', key });
    await evaluate('document.getElementById("gamePause").click()');
    check('Repeated finish calls and input cannot restart, pause or rescore the active cinematic', await evaluate('CoffeeGame.arrival.active&&arrivalWrites===0') && frozen === await evaluate(physical));
    await advance(.45); await capture('02-jeepney-settling');
    await advance(.9); check('Presentation reaches rest without changing physical speed/distance', await evaluate('CoffeeGame.arrival.settleScale===0') && frozen === await evaluate(physical));
    await advance(1.05); await capture('03-warm-transition');
    await advance(1.9); await geometry('desktop'); await capture('04-campus-reveal');
    const beforeBlur = await evaluate('CoffeeGame.arrival.status.elapsed');
    await evaluate('window.dispatchEvent(new Event("blur"));CoffeeGame.arrival.update(2)');
    check('Blur freezes the cinematic clock', beforeBlur === await evaluate('CoffeeGame.arrival.status.elapsed'));
    await evaluate('window.dispatchEvent(new Event("focus"))');
    await advance(4.8); await capture('05-campus-hold');
    check('Full-opacity campus reveal has a 3.5 second hold', await evaluate('CoffeeGame.arrival.timing.hold===3.5&&CoffeeGame.arrival.status.phase==="hold"'));
    for (let i = 0; i < 20; i++) await evaluate('CoffeeGame.physics.step(1/120)');
    check('All physical values/events/droplets/score remain frozen throughout settle and hold', frozen === await evaluate(physical));
    await advance(5.5); await until('!CoffeeGame.uiPolish.busy'); await capture('06-delivery-results');
    check('Results use the original finalized values and do not save again', await evaluate('CoffeeGame.state.state==="end"&&!document.getElementById("panel").hidden&&arrivalWrites===0&&document.getElementById("pt").textContent==="YOU MADE IT!"') && frozen === await evaluate(physical));
    await click('View ending'); await until('!CoffeeGame.uiPolish.busy'); await evaluate('CoffeeGame.story.advance()'); await capture('07-corresponding-story-ending');
    check('Results retain the corresponding A story branch and original campus backdrop', await evaluate('CoffeeGame.story.status.scene==="ending-A"&&document.getElementById("storyBackground").src===CoffeeGame.routes.art[3].delivery.arrival.src'));
    console.log('PASS: frozen scoring, clean settling shot, campus hold, results and ending');
    for (const [width, height, name] of [[390, 844, 'portrait'], [320, 640, 'small-phone'], [844, 390, 'landscape']]) {
        await view(width, height); await evaluate(terminal()); await advance(2); await geometry(name); await capture(name + '-campus');
        await advance(5.5); await until('!CoffeeGame.uiPolish.busy'); await capture(name + '-results');
    }
    await view(1440, 900);
    for (const [mode, name] of [[1, 'minimal'], [2, 'still']]) {
        await evaluate(terminal(.85, mode)); await advance(2); const first = await evaluate('document.getElementById("arrivalFrame").style.transform');
        await advance(4.5); check(name + ' has static campus framing and no road/camera motion', first === await evaluate('document.getElementById("arrivalFrame").style.transform') && await evaluate('CoffeeGame.arrival.roadTravel===0&&CoffeeGame.arrival.settleScale===0'));
    }
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await evaluate(terminal()); await advance(2); await geometry('os-reduced-motion'); await capture('reduced-motion-campus');
    check('OS reduced motion disables zoom and settling motion', await evaluate('CoffeeGame.arrival.roadTravel===0&&CoffeeGame.arrival.settleScale===0&&document.getElementById("arrivalFrame").style.transform.endsWith("scale(1)")'));
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    for (const [grade, amount] of [['S', .98], ['A', .85], ['B', .65], ['C', .45]]) {
        await evaluate(terminal(amount)); await advance(5.5); await until('!CoffeeGame.uiPolish.busy'); await click('View ending'); await until('!CoffeeGame.uiPolish.busy');
        check(grade + ' score still opens its original ending', await evaluate(`CoffeeGame.story.status.scene==='ending-${grade}'`));
    }
    await evaluate(terminal(.2)); await advance(5.5); await until('!CoffeeGame.uiPolish.busy'); await capture('failed-delivery-results');
    check('An F delivery at campus remains a failure, with no completed-campaign ending', await evaluate('document.getElementById("pt").textContent==="DELIVERY FAILED"&&!CoffeeGame.story.active&&!document.getElementById("actions").textContent.includes("View ending")'));
    await evaluate('CoffeeGame.main.start(3);CoffeeGame.state.t=20;CoffeeGame.state.amount=.0005;CoffeeGame.physics.step(1/120)');
    check('Empty-cup early failure bypasses the arrival cinematic', await evaluate('!CoffeeGame.arrival.active&&document.getElementById("arrivalScene").hidden&&document.getElementById("pt").textContent==="DELIVERY FAILED"'));
    // Actual main loop, at normal animation speed, including its 120 Hz guard.
    await evaluate(`${terminal()};window.nativeArrival=[];window.nativeFreeze=${physical};window.recordArrival=true;(function watch(t){if(!recordArrival)return;nativeArrival.push({t,...CoffeeGame.arrival.status,frozen:${physical}===nativeFreeze});requestAnimationFrame(watch)})();CoffeeGame.main.resetFrameClock();reviewManual=false;requestAnimationFrame(reviewLoop)`);
    await until('!CoffeeGame.arrival.active');
    await until('nativeArrival.some(frame=>frame.phase==="results")');
    await evaluate('reviewManual=true;recordArrival=false'); await until('!CoffeeGame.uiPolish.busy');
    report.nativeTimeline = await evaluate('nativeArrival');
    check('Normal requestAnimationFrame run traverses settle/dip/reveal/hold/results with no physical drift', ['settle', 'dip', 'reveal', 'hold', 'results'].every(p => report.nativeTimeline.some(f => f.phase === p)) && report.nativeTimeline.every(f => f.frozen));
    await capture('native-loop-results');
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await load(false, true); await evaluate(terminal()); await advance(2); await capture('offline-campus'); await advance(5.5); await until('!CoffeeGame.uiPolish.busy');
    check('Entire arrival and results run through file:// with browser networking disabled', await evaluate('CoffeeGame.arrival.status.phase==="results"&&!document.getElementById("panel").hidden'));
    report.errors = errors;
    report.expectedMissing = failures.filter(f => f.url?.endsWith('/assets/main-menu-background.png') || (f.url?.endsWith('/favicon.ico') && f.errorText === 'net::ERR_INTERNET_DISCONNECTED'));
    report.unexpectedFailures = failures.filter(f => !report.expectedMissing.includes(f));
    check('No browser runtime exceptions or unexpected resource failures', errors.length === 0 && report.unexpectedFailures.length === 0);
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Route 04 arrival — manual approval</title><style>body{background:#171310;color:#f0dcb8;font:16px/1.6 system-ui;margin:24px}a{color:#e0c394}img{display:block;max-width:100%;max-height:88vh;margin:12px auto;object-fit:contain}h1{font-size:28px}h2{font-size:18px}article{border:1px solid #90613b;padding:16px;margin:24px 0}</style><h1>Route 04 arrival — awaiting manual approval</h1><p><a href="../../index.html">Open candidate</a> · <a href="../checkpoints/before-route04-cinematic/files/index.html">Preserved Phase 1 build</a> · <a href="report.json">Validation and native timing data</a></p><p>The continuous road now remains through the unchanged 55-second route. Scoring finalizes once; a clean cabin settles for 0.9 s, dips through warm darkness, and reveals the full original campus painting. The 3.5 s hold has a 1.5% approach entirely within the viewport. Reduced motion keeps static framing. The original result actions and story branches follow.</p><p>These are actual Chrome screenshots at deterministic stages. A separate normal requestAnimationFrame run validates the sequence clock and frozen physics. Mobile coverage is emulation; human timing/audio/phone approval remains manual. No source paintings were edited.</p>${report.screenshots.map(file => `<article><h2>${file.replace('.png', '').replaceAll('-', ' ')}</h2><a href="${file}"><img loading="lazy" src="${file}" alt="${file}"></a></article>`).join('')}</html>`);
    console.log(JSON.stringify({ checks: report.checks.length, screenshots: report.screenshots.length, steps: candidate.reduce((sum, r) => sum + r.steps, 0), review: path.join(out, 'index.html') }));
} finally {
    fs.writeFileSync(path.join(out, 'last-run.json'), JSON.stringify({ ...report, errors, failures }, null, 2));
    socket?.close(); browser.kill(); server.close();
}
