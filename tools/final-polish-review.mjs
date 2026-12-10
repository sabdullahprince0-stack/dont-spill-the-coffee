// Phase 1: actual Chrome input, offline previews and paired fixed-step replays.
// No npm packages; generated evidence belongs in the ignored local review folder.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root = path.resolve('.'), out = path.join(root, '.local-review/final-polish-phase1');
const baseline = path.join(out, 'baseline');
fs.mkdirSync(out, { recursive: true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { checks: [], screenshots: [], clips: [], replays: [] };
function check(name, condition = true) { assert.ok(condition, name); report.checks.push(name); }
const manifest = JSON.parse(fs.readFileSync('docs/v1.0.0-manifest.json'));
const allowed = new Set(['index.html', 'js/ui.js', 'js/menu.js', 'js/story.js']);
for (const [file, spec] of Object.entries(manifest.files)) if (!allowed.has(file)) {
    const bytes = fs.readFileSync(file);
    assert.equal(hash(spec.encoding === 'text-lf' ? bytes.toString().replaceAll('\r\n', '\n') : bytes), spec.sha256, file);
}
// Check ALL tracked assets and source against the merged backup, not just the
// narrower release manifest. New polish files are intentionally outside it.
const tracked = execFileSync('git', ['ls-tree', '-r', '--name-only', 'stable/presentation-v1.0.0'], { encoding: 'utf8' }).trim().split('\n');
for (const file of tracked.filter(f => /^(assets|js|css)\//.test(f) && !allowed.has(f))) {
    const a = fs.readFileSync(file), b = fs.readFileSync(path.join(baseline, file));
    assert.equal(hash(/\.(js|css|json|md)$/.test(file) ? a.toString().replaceAll('\r\n', '\n') : a),
        hash(/\.(js|css|json|md)$/.test(file) ? b.toString().replaceAll('\r\n', '\n') : b), file);
}
check('All approved artwork/audio, physics, routes, saves, scenery, story data and existing styles match the merged backup');
const archive = 'dist/Dont-Spill-The-Coffee-v1.0.0-presentation.zip';
report.presentationZip = { file: archive, sha256: hash(fs.readFileSync(archive)) };
assert.equal(report.presentationZip.sha256, 'e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9');
check('Stable presentation ZIP is byte-for-byte unchanged');
for (const file of fs.readdirSync('js').filter(f => f.endsWith('.js'))) execFileSync(process.execPath, ['--check', 'js/' + file]);
const html = fs.readFileSync('index.html', 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(fs.existsSync(m[1]), m[1]);
check('All script syntax and entry paths pass; classic scripts retain main.js last', !html.includes('type="module"') && [...html.matchAll(/<script src="([^"]+)"/g)].at(-1)[1] === 'js/main.js');
if (process.argv.includes('--finalize-report')) {
    // Reclassify saved request diagnostics and render completed evidence without
    // rerunning successful input/replay checks. Production hashes are checked above.
    Object.assign(report, JSON.parse(fs.readFileSync(path.join(out, 'report.json'))));
    finalize(report.errors, [...(report.expectedMissing || []), ...(report.expectedBrowserRequests || []), ...report.networkFailures]);
    process.exit(0);
}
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-final-polish-'));
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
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
    for (let n = 0; n < 200; n++) { if (await evaluate(expression)) return; await sleep(25); }
    throw Error('Wait failed: ' + expression);
}
async function settled() { await until('!CoffeeGame.uiPolish?.busy&&!CoffeeGame.story.status.closing&&!CoffeeGame.story.status.transitioning'); }
async function load({ old = false, offline = false, storage = {} } = {}) {
    const init = await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear();for(const [k,v] of Object.entries(${JSON.stringify(storage)}))localStorage.setItem(k,v);` });
    const file = old ? path.join(baseline, 'index.html') : path.join(root, 'index.html');
    await send('Page.navigate', { url: offline ? pathToFileURL(file).href : origin + (old ? '.local-review/final-polish-phase1/baseline/' : '') + 'index.html' });
    await until('document.readyState==="complete"&&!!window.CoffeeGame?.main&&CoffeeGame.menuSkin.active&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)');
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: init.identifier });
    await settled(); await sleep(100);
}
async function view(width, height) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width < 700, maxTouchPoints: 5 });
}
async function position(selector) {
    return evaluate(`(()=>{CoffeeGame.panelTypography.refresh();const b=document.querySelector(${JSON.stringify(selector)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
}
async function click(selector) {
    // Normal navigation is deliberate. Rapid activation is tested separately;
    // do not accidentally trip the production double-click guard here.
    await settled(); await sleep(140);
    const p = await position(selector);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 });
}
async function tap(selector) {
    await settled(); await sleep(140);
    const p = await position(selector);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function key(key, code = key, num = 0, modifiers = 0) {
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: num, modifiers });
}
const action = async index => (await evaluate('CoffeeGame.menuSkin.status.compact')) ? `#canvaTouchActions button[data-menu-index="${index}"]` : `.canva-hit[data-menu-index="${index}"]`;
async function screenshot(name, gallery = true) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64'));
    if (gallery) report.screenshots.push(name + '.png');
}
async function layout(name) {
    const issues = await evaluate(`(()=>{const issues=[];if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page overflow');for(const el of document.querySelectorAll('#menuActions button,#menuTitle,#storyTitle,#storyNext')){if(!el.getClientRects().length)continue;if(el.scrollWidth>el.clientWidth+2)issues.push(el.id||el.textContent);}return issues})()`);
    check(name + ' has no horizontal overflow', issues.length === 0);
}
async function clip(name, run) {
    // Slow compositor animations for the sampled gallery only; the candidate's
    // real timing stays unchanged. Scene-clock exits are captured at normal speed.
    const playbackRate = name.includes('to-driving') ? 1 : .2;
    await send('Animation.setPlaybackRate', { playbackRate });
    await evaluate(`window.polishTimeline=[];window.polishRecording=true;(function sample(t){if(!polishRecording)return;const p=document.getElementById('cafe-dialog'),s=document.getElementById('storyScene');polishTimeline.push({t,busy:CoffeeGame.uiPolish.busy,panel:p.hidden?null:+getComputedStyle(p).opacity,story:s.hidden?null:+getComputedStyle(s).opacity,state:CoffeeGame.state.state});requestAnimationFrame(sample)})();`);
    const frames = [], began = Date.now();
    await run();
    for (let i = 0; i < 9; i++) { const file = `${name}-${i}`; await screenshot(file, false); frames.push({ file: file + '.png', at: Date.now() - began }); await sleep(30); }
    await settled();
    await send('Animation.setPlaybackRate', { playbackRate: 1 });
    const samples = await evaluate('polishRecording=false;polishTimeline');
    report.clips.push({ name, playbackRate, frames, samples });
}
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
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
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Animation.enable');
    if (process.argv.includes('--flow-probe')) {
        await view(1440, 900);
        const saved = JSON.stringify({ unlocked: 2, best: [.97, .83, null] });
        await load({ storage: { 'coffee-delivery-v04': saved } });
        await click(await action(1)); await settled(); await click('#menuActions button:first-child'); await settled();
        await click('#storySkip'); await settled();
        check('Continue resumes highest unlocked route without modifying records', await evaluate(`CoffeeGame.state.level===2&&localStorage.getItem('coffee-delivery-v04')===${JSON.stringify(saved)}`));
        await evaluate('CoffeeGame.ui.showCafe()'); await settled();
        await click(await action(0)); await settled(); await click('#menuActions button:first-child'); await settled();
        await click('#storySkip'); await settled();
        check('Start begins Route 1 without erasing progress', await evaluate(`CoffeeGame.state.level===0&&localStorage.getItem('coffee-delivery-v04')===${JSON.stringify(saved)}`));
        for (const [grade, amount] of [['S', .95], ['A', .8], ['B', .6], ['C', .4]]) {
            await evaluate(`CoffeeGame.story.cancel();CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${amount})};CoffeeGame.endings.showEnding()`);
            await settled();
            check('Grade ' + grade + ' ending retains its dialogue and reaches the summary', await evaluate(`CoffeeGame.story.status.scene==='ending-${grade}'&&document.getElementById('pd').textContent.includes(CoffeeGame.endings.percent(${amount}))`));
            await click('#storySkip'); await settled();
            check('Grade ' + grade + ' summary is visible after the transition', await evaluate('!CoffeeGame.story.active&&!document.getElementById("panel").hidden'));
        }
        await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.save={unlocked:0,best:[.8]};CoffeeGame.state.amount=.2;CoffeeGame.endings.finish()');
        check('Failed attempt retains previous best and unlock state without a campaign ending', await evaluate('CoffeeGame.state.save.best[0]===.8&&CoffeeGame.state.save.unlocked===0&&!CoffeeGame.story.active&&CoffeeGame.endings.campaignScore()===null'));
        fs.writeFileSync(path.join(out, 'flow-review.json'), JSON.stringify({ checks: report.checks, errors }, null, 2));
        assert.equal(errors.length, 0);
        console.log(JSON.stringify({ checks: report.checks, errors }, null, 2));
    } else if (process.argv.includes('--network-probe')) {
        await view(1440, 900); await load();
        await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
        await load({ offline: true }); await click(await action(1)); await settled();
        await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        await load({ old: true }); await load();
        console.log(JSON.stringify({ errors, failures }, null, 2));
        fs.writeFileSync(path.join(out, 'network-probe.json'), JSON.stringify({ errors, failures }, null, 2));
    } else {
    await view(1440, 900); await load();
    await screenshot('desktop-main');
    const settings = await action(2);
    await clip('desktop-settings-enter', () => click(settings));
    check('Panel entrance contains intermediate opacity samples', report.clips.at(-1).samples.some(s => s.panel > 0 && s.panel < 1));
    await screenshot('desktop-settings');
    const focusIndex = await evaluate(`(()=>{const b=document.querySelectorAll('#menuActions button')[2];b.focus();return b.textContent})()`);
    await click('#menuActions button:nth-child(3)');
    check('Settings refresh retains the activated control', await evaluate('document.activeElement===document.querySelectorAll("#menuActions button")[2]'));
    await click('#menuActions button:last-child'); await settled();
    const restored = await evaluate('({focus:document.activeElement.id,trigger:CoffeeGame.state.cafeTrigger?.id,hidden:document.getElementById("cafe-dialog").hidden})');
    console.log('Focus restoration:', restored);
    check('Back restores main-menu focus', restored.focus === 'canvaSettings' && restored.hidden);
    await clip('desktop-routes-enter', async () => {
        const selector = await action(1); await click(selector);
        // These events arrive while the incoming panel is visibly transitioning.
        await evaluate('document.querySelector("#menuActions button").click()');
        await key('r', 'KeyR', 82);
        check('Repeated activation and gameplay shortcuts are blocked during panel entrance', await evaluate('CoffeeGame.state.state==="menu"&&!CoffeeGame.story.active&&CoffeeGame.uiPolish.busy'));
    });
    await screenshot('desktop-routes');
    check('Locked routes remain disabled', await evaluate('[...document.querySelectorAll("#menuActions button")].filter(b=>b.disabled).length===3'));
    await key('Tab', 'Tab', 9, 8);
    check('Route dialog Shift+Tab skips disabled routes and reaches Back', await evaluate('document.activeElement.textContent==="Back"'));
    await clip('desktop-back', () => click('#menuActions button:last-child'));
    await click(await action(3)); await settled(); await screenshot('desktop-credits');
    await click('#menuActions button:last-child'); await settled();
    const button = await action(0), p = await position(button);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p }); await sleep(230); await screenshot('desktop-hover');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', clickCount: 1 }); await sleep(130); await screenshot('desktop-press');
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', clickCount: 1 }); await settled();
    await clip('desktop-story-enter', () => click('#menuActions button:first-child'));
    await screenshot('desktop-story');
    await clip('desktop-story-to-driving', () => click('#storySkip'));
    check('Story skip starts Route 1 with empty inputs', await evaluate('CoffeeGame.state.level===0&&CoffeeGame.state.state==="play"&&Object.values(CoffeeGame.state.keys).every(v=>!v)'));
    await key('p', 'KeyP', 80); check('Pause still works', await evaluate('CoffeeGame.state.state==="pause"'));
    await screenshot('desktop-gameplay-paused');
    await click('#pauseResume'); await key('a', 'KeyA', 65);
    await evaluate('window.dispatchEvent(new Event("blur"))');
    check('Blur pauses and clears held keys', await evaluate('CoffeeGame.state.state==="pause"&&Object.keys(CoffeeGame.state.keys).length===0'));
    await evaluate('window.dispatchEvent(new Event("focus"))');
    await click('#pauseSettingsOpen');
    const cues = await evaluate('CoffeeGame.uiPolish.soundStatus.cues');
    check('Native interface gestures generated synthesized feedback', cues > 0);
    await click('#mute');
    const mutedCues = await evaluate('CoffeeGame.uiPolish.soundStatus.cues');
    await click('#pauseSettingsBack');
    check('Sound off silences feedback and further buttons', await evaluate(`CoffeeGame.state.muted&&CoffeeGame.uiPolish.soundStatus.voices===0&&CoffeeGame.uiPolish.soundStatus.cues===${mutedCues}`));
    await click('#pauseSettingsOpen'); await click('#mute'); await sleep(120);
    check('Sound on re-enables interface feedback', await evaluate(`!CoffeeGame.state.muted&&CoffeeGame.uiPolish.soundStatus.cues>${cues}`));
    for (const [width, height, label] of [[390, 844, 'portrait'], [320, 640, 'small-phone'], [844, 390, 'landscape']]) {
        await view(width, height); await load(); await screenshot(label + '-main');
        for (const [index, name] of [[1, 'routes'], [2, 'settings'], [3, 'credits']]) {
            await tap(await action(index)); await settled(); await layout(label + '-' + name); await screenshot(label + '-' + name);
            await tap('#menuActions button:last-child'); await settled();
        }
        await tap(await action(1)); await settled(); await tap('#menuActions button:first-child'); await settled();
        await layout(label + '-story'); await screenshot(label + '-story');
        await tap('#storySkip'); await settled();
        await evaluate('CoffeeGame.presentation.pause()'); await screenshot(label + '-gameplay-paused');
        await click('#pauseSettingsOpen');
        if (!await evaluate('CoffeeGame.presentation.status.controls')) await click('#pauseControls');
        await sleep(200); await click('#pauseSettingsBack'); await click('#pauseResume'); await sleep(200);
        const at = await position('#left');
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
        const touchState = await evaluate('({state:CoffeeGame.state.state,keys:CoffeeGame.state.keys,controls:CoffeeGame.presentation.status.controls,busy:CoffeeGame.uiPolish.busy})');
        console.log(label, 'touch:', at, touchState);
        check(label + ' touch cup input remains responsive', touchState.keys.left === true);
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        check(label + ' touch release clears the cup input', await evaluate('!CoffeeGame.state.keys.left'));
    }
    console.log('PASS: native desktop/touch navigation, transitions, audio, focus and layouts');
    await view(1440, 900);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await load(); await click(await action(2)); await settled();
    check('OS reduced motion disables interface animation', await evaluate('CoffeeGame.uiPolish.reduced()&&document.getAnimations().length===0'));
    await screenshot('reduced-motion-settings');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    for (const mode of ['minimal', 'still']) {
        await load({ storage: { 'coffee-motion-v03': mode } }); await click(await action(2)); await settled();
        check(mode + ' disables interface animation', await evaluate('CoffeeGame.uiPolish.reduced()&&document.getAnimations().length===0'));
    }
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    const saved = JSON.stringify({ unlocked: 2, best: [.97, .83, null] });
    await load({ offline: true, storage: { 'coffee-delivery-v04': saved } });
    await click(await action(1)); await settled(); await screenshot('offline-routes');
    await click('#menuActions button:nth-child(2)'); await settled(); await click('#storySkip'); await settled();
    check('file:// runs with networking disabled and preserves existing progress', await evaluate(`CoffeeGame.state.state==="play"&&localStorage.getItem('coffee-delivery-v04')===${JSON.stringify(saved)}`));
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    for (const storage of [
        { 'coffee-delivery-v03': JSON.stringify({ unlocked: 5, best: [.95, .8, .5, .6, .65, .45] }) },
        { 'coffee-delivery-v1': JSON.stringify({ unlocked: 4 }) }
    ]) {
        const saves = [];
        for (const old of [true, false]) { await load({ old, storage }); saves.push(await evaluate('JSON.stringify({save:CoffeeGame.state.save,keys:Object.keys(localStorage).filter(k=>k.startsWith("coffee-delivery")).sort().map(k=>[k,localStorage[k]])})')); }
        assert.equal(saves[0], saves[1]);
    }
    check('v03 and v1 migration produce identical saves and leave legacy keys intact');
    // Same seed, initial state and fixed inputs, compared at EVERY fixed step.
    // Hash all dynamic physical state, events and droplets, including full precision.
    const replay = `(()=>{const g=CoffeeGame,s=g.state,results=[];s.muted=true;
      for(let level=0;level<4;level++)for(const input of ['none','hold','taps']){
       let seed=12345;const oldRandom=Math.random;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
       s.save={unlocked:3,best:[]};g.main.start(level);let hash=2166136261,steps=0;
       for(let n=0;n<9000&&s.state==='play';n++){
        s.keys=input==='hold'?{left:true}:input==='taps'?{left:n%150<12,right:n%150>=75&&n%150<87}:{};
        g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);steps++;
        const text=JSON.stringify([s.t,s.speed,s.dist,s.ax,s.ay,s.az,s.tiltX,s.tiltZ,s.tiltVX,s.tiltVZ,s.sloshX,s.sloshZ,s.sloshVX,s.sloshVZ,s.amount,s.event,s.bumpEvent,s.turn,s.drops,s.turnRandomState]);
        for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
       }Math.random=oldRandom;results.push({level,input,hash:hash>>>0,steps,amount:s.amount,t:s.t,save:s.save});
      }return results;})()`;
    await load({ old: true }); const reference = await evaluate(replay);
    await load(); const candidate = await evaluate(replay);
    assert.deepEqual(candidate, reference); report.replays = candidate;
    check('12 paired route/input replays have identical state at every fixed step, finish time, spill and progression');
    console.log('PASS:', candidate.reduce((sum, r) => sum + r.steps, 0), 'identical paired fixed steps');
    finalize(errors, failures);
    }
} finally { socket?.close(); browser.kill(); server.close(); }

function finalize(errors, failures) {
    // The approved menu already probes this optional, absent clean backing and
    // then uses menu-surface.png. Retain that approved fallback and report it.
    const fallback = 'Optional menu backing is absent in both builds; approved fallback retained';
    if (!report.checks.includes(fallback)) check(fallback,
        !fs.existsSync('assets/main-menu-background.png') && !fs.existsSync(path.join(baseline, 'assets/main-menu-background.png')));
    report.errors = errors;
    report.expectedMissing = failures.filter(f => f.url?.endsWith('/assets/main-menu-background.png'));
    report.expectedBrowserRequests = failures.filter(f => f.type === 'Other' && f.errorText === 'net::ERR_INTERNET_DISCONNECTED' && /^http:\/\/127\.0\.0\.1:\d+\/favicon\.ico$/.test(f.url));
    report.networkFailures = failures.filter(f => !report.expectedMissing.includes(f) && !report.expectedBrowserRequests.includes(f));
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    check('No browser runtime exceptions', errors.length === 0);
    check('No unexpected local asset failures', report.networkFailures.length === 0);
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    const cards = report.clips.map((c, i) => `<article><h2>${c.name.replaceAll('-', ' ')}</h2><small>${c.playbackRate === 1 ? 'Normal-speed capture' : 'Animation playback slowed to 20% for inspection; play the candidate for real timing.'}</small><img id="clip-${i}" src="${c.frames[0].file}" alt="Actual Chrome transition frames"><button onclick="play(${i})">Replay transition</button><input aria-label="Scrub transition" type="range" min="0" max="${c.frames.length - 1}" value="0" oninput="scrub(${i},this.value)"><p id="time-${i}"></p></article>`).join('');
    fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phase 1 final polish — manual review</title><style>body{margin:24px;background:#211b15;color:#f0dcb8;font:16px/1.6 system-ui}a{color:#e0c394}h1{font-size:28px}h2{font-size:18px}img{display:block;max-width:100%;max-height:75vh;margin:10px auto;object-fit:contain}article{padding:16px;border:1px solid #90613b;margin:20px 0}button{background:#3c2f24;color:#f0dcb8;border:1px solid #90613b;padding:10px;cursor:pointer}input{width:50%;margin:16px}small{color:#d4bfa0}</style><h1>Phase 1 final game polish</h1><p>Awaiting manual approval. Phase 2 has not started.</p><p><a href="../../index.html">Open the candidate game</a> · <a href="baseline/index.html">Open the stable merged build</a> · <a href="report.json">Measured checks and replay evidence</a></p><p>Review the fades, painted selection strip, hover/press feel and quiet ceramic taps. Check Settings → Sound off, Motion minimal/still, keyboard focus and phone touch navigation. Captures below are actual Chrome frames; playback is sampled, so use the candidate for a final timing/audio judgment. Mobile screenshots use emulation.</p><p>Timing: 120 ms button feedback, 160 ms exit, 220 ms entrance; shared easing. No artwork, fonts, story text or physical model changes.</p>${cards}<h2>Desktop, mobile and offline stills</h2>${report.screenshots.map(name => `<article><h2>${name.replace('.png', '').replaceAll('-', ' ')}</h2><a href="${name}"><img loading="lazy" src="${name}" alt="${name}"></a></article>`).join('')}<script>const clips=${JSON.stringify(report.clips.map(c => c.frames))},timers={};function scrub(i,n){clearTimeout(timers[i]);document.getElementById('clip-'+i).src=clips[i][n].file;document.getElementById('time-'+i).textContent=clips[i][n].at+' ms after activation';}function play(i,n=0){scrub(i,n);if(n+1<clips[i].length)timers[i]=setTimeout(()=>play(i,n+1),Math.max(30,clips[i][n+1].at-clips[i][n].at));}</script></html>`);
    console.log(JSON.stringify({ checks: report.checks.length, screenshots: report.screenshots.length, clips: report.clips.length, errors: errors.length, review: path.join(out, 'index.html') }));
}
