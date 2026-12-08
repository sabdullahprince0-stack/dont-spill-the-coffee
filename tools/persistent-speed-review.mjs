// Real Chrome rendering/audio over file://, with uninterrupted matched event
// tapes. Graph data comes from painted panorama transforms, not scrollRate.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { checkpoint, output, scenarios, makeSequence } from './persistent-speed-scenarios.mjs';
const root = path.resolve('.'), out = path.resolve(output);
fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webm': 'video/webm', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let origin = null;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-persistent-speed-'));
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + profile, 'about:blank'
], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket, id = 0; const pending = new Map(), events = [];
const verifyExports = process.argv.includes('--verify-exports');
const report = verifyExports ? JSON.parse(fs.readFileSync(path.join(out, 'rendered-traces.json'))) :
    { sequences: [], natural: [], playback: [], captures: [], smoke: {} };
function send(method, params = {}) {
    const n = ++id, result = new Promise((resolve, reject) => pending.set(n, { resolve, reject }));
    socket.send(JSON.stringify({ id: n, method, params })); return result;
}
async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value;
}
async function load(file, game = true) {
    const url = origin ? origin + file.replaceAll('\\', '/') : pathToFileURL(path.resolve(file)).href;
    await send('Page.navigate', { url });
    for (let i = 0; i < 150; i++) {
        if (await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&(${!game}||!!window.CoffeeGame?.main)`)) return;
        await sleep(50);
    }
    throw Error('Game failed to load: ' + file);
}
async function click(selector) {
    const p = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...p });
}
async function key(value, down = true) {
    await send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', key: value,
        code: value === ' ' ? 'Space' : 'Key' + value.toUpperCase(), windowsVirtualKeyCode: value === ' ' ? 32 : value.toUpperCase().charCodeAt(0) });
}
async function waitSteps(n) {
    await evaluate(`new Promise((resolve,reject)=>{const end=CoffeeGame.state.t+${n}/120,deadline=Date.now()+30000;
        function next(){if(CoffeeGame.state.t>=end)return resolve();if(Date.now()>deadline||CoffeeGame.state.state!=='play')return reject(Error('Native simulation stopped: '+CoffeeGame.state.state));requestAnimationFrame(next)}next()})`);
}
async function capture(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64')); report.captures.push(name);
}
const helpers = `(()=>{
    const g=CoffeeGame,c=document.getElementById('c'),x=c.getContext('2d');
    window.makeSequence=${makeSequence.toString()};
    window.paintedPosition=()=>{
        const translate=x.translate,positions=[];
        x.translate=function(...v){positions.push(v);return translate.apply(this,v)};
        try{g.render.drawStreet()}finally{x.translate=translate;}
        const im=g.routes.imageFor('street');
        return {position:positions[0][0],period:(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight};
    };
    window.pixelCheck=(a,b,expected)=>{
        let best={error:Infinity,pixels:0};
        for(let d=Math.max(0,expected-1.2);d<=expected+1.2;d+=.025){let error=0,n=0;
            for(let y=150;y<285;y+=7)for(let px=40;px<855;px+=7){const src=px-d,i=Math.floor(src),f=src-i;
                if(i<0)continue;const at=(y*900+px)*4,left=(y*900+i)*4;
                for(let ch=0;ch<3;ch++){error+=(b[at+ch]-a[left+ch]*(1-f)-a[left+4+ch]*f)**2;n++;}}
            if(error/n<best.error)best={error:error/n,pixels:d};}
        return best;
    };
})()`;
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    assert.ok(fs.existsSync(portFile), 'Chrome starts');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    socket.addEventListener('message', e => {
        const m = JSON.parse(e.data); if (!m.id) { events.push(m); return; }
        const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
    socket.addEventListener('close', () => { for (const p of pending.values()) p.reject(Error('Chrome closed')); pending.clear(); });
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(method);
    if (!verifyExports) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await load('index.html'); await click('#menuStart'); await click('#menuActions button');
    await evaluate('CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    await key('a'); await waitSteps(18); await key('a', false); await waitSteps(12);
    const held = await evaluate('CoffeeGame.state.tiltZ'); await waitSteps(18);
    assert.ok(held > .05); assert.equal(await evaluate('CoffeeGame.state.tiltZ'), held, 'native Angle Retention');
    await key(' '); await key(' ', false); await waitSteps(300);
    assert.ok(await evaluate('Math.abs(CoffeeGame.state.tiltZ)<.001'), 'native center');
    await click('#cupStyle'); assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'), 'retro');
    await load('index.html'); assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'), 'retro', 'Retro preference persists');
    await click('#menuStart'); await click('#menuActions button'); await click('#cupStyle');
    await key('p'); const frozen = await evaluate('JSON.stringify(CoffeeGame.render.scenery)'); await sleep(150);
    assert.equal(await evaluate('JSON.stringify(CoffeeGame.render.scenery)'), frozen, 'native pause freezes velocity/phase');
    assert.equal(await evaluate('CoffeeGame.perspective.mode'), 'side');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    const points = await evaluate(`['left','forward'].map((id,i)=>{const e=document.getElementById(id);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points }); await waitSteps(18);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.ok(await evaluate('CoffeeGame.state.tiltX>.05&&CoffeeGame.state.tiltZ>.05'));
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth')); await capture('mobile-root');
    report.smoke = { offlineFile: true, keyboard: true, retainedAngle: true, center: true, bothCups: true, pause: true, mobileTouch: true };
    console.log('PASS: offline file://, native keyboard/retention/Space, both cups/persistence, pause and mobile touch.');
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    // Chrome permits local gameplay, but file:// image pixels are tainted for
    // readback/captureStream. Only the development capture uses localhost.
    origin = `http://127.0.0.1:${server.address().port}/`;
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.reviewSeed=123;Math.random=()=>{reviewSeed=(Math.imul(reviewSeed,1664525)+1013904223)>>>0;return reviewSeed/4294967296};
        performance.now=()=>0;requestAnimationFrame=fn=>window.reviewFrame=fn;
        const compressor=AudioContext.prototype.createDynamicsCompressor;AudioContext.prototype.createDynamicsCompressor=function(){const c=compressor.call(this);window.reviewCompressor=c;return c;};` });
    for (const version of ['before', 'after']) {
        await load(version === 'before' ? checkpoint + '/files/index.html' : 'index.html'); await evaluate(helpers);
        const cupLayers = await evaluate(`(()=>{const g=CoffeeGame;g.main.start(0);const x=document.getElementById('c').getContext('2d');
            return ['clean','retro'].map(style=>{g.cup3dBridge.setStyle(style);Object.assign(g.state,{tiltX:.22,tiltZ:-.15,sloshX:.1,sloshZ:-.14,amount:.72});g.cup3dBridge.drawCup(x);return g.cup3dBridge.renderer.canvas.toDataURL()});})()`);
        if (version === 'before') report.cupLayers = cupLayers;
        else { assert.deepEqual(cupLayers, report.cupLayers, 'both cup layer pixels unchanged'); delete report.cupLayers; }
        for (const spec of scenarios) {
            // One recording, one continuous simulation: no event-boundary reset,
            // texture realignment, cuts, time jumps, or hidden cruise segments.
            const film = await evaluate(`new Promise(async(resolve,reject)=>{
                const g=CoffeeGame,spec=${JSON.stringify(spec)},driver=makeSequence(g,spec),s=g.state;
                g.cup3dBridge.setStyle('clean');g.counterbalance.setMode('beginner');
                const canvas=document.getElementById('c'),x=canvas.getContext('2d'),screen=document.createElement('canvas');
                screen.width=900;screen.height=550;const p=screen.getContext('2d');
                await g.audio.context.resume();for(let i=0;i<100&&g.audio.status.ambience.state==='loading';i++)await new Promise(r=>setTimeout(r,20));
                const destination=g.audio.context.createMediaStreamDestination();reviewCompressor.connect(destination);
                const stream=screen.captureStream(20);destination.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
                const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'}),chunks=[],trace=[];
                let frames=0,timer,previous=paintedPosition(),oldPixels=null,opticalDistance=0,oldPhase=0;
                recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
                recorder.onerror=e=>reject(Error(e.error?.message||'Recording failed'));
                recorder.onstop=()=>{const blob=new Blob(chunks,{type:recorder.mimeType}),reader=new FileReader();
                    reader.onload=()=>resolve({data:reader.result.split('base64,')[1],bytes:blob.size,trace,ambience:g.audio.status.ambience});reader.readAsDataURL(blob);
                    stream.getTracks().forEach(t=>t.stop());reviewCompressor.disconnect(destination);};
                recorder.start();timer=setInterval(()=>{try{
                    for(let i=0;i<6;i++)driver.step();g.audio.update(.05);
                    x.clearRect(0,0,900,506);const painted=paintedPosition();
                    const displacement=((painted.position-previous.position)%painted.period+painted.period)%painted.period;
                    const row={t:s.t,phase:driver.phase(),vehicle:s.speed,az:s.az,coffee:s.amount,
                        paintedRate:displacement/.05,presentation:g.render.travelRate(),engine:g.audio.status.engine,moving:g.audio.status.ambience.moving};
                    opticalDistance+=displacement;
                    if(frames%4===0){const pixels=x.getImageData(0,0,900,506).data;
                        if(oldPixels){const delta=opticalDistance-oldPhase,fit=pixelCheck(oldPixels,pixels,delta);row.opticalPixels=fit.pixels;row.transformPixels=delta;row.opticalError=fit.error;}
                        oldPixels=pixels;oldPhase=opticalDistance;}
                    previous=painted;trace.push(row);g.render.draw();
                    p.drawImage(canvas,0,0);p.fillStyle='#211b17';p.fillRect(0,506,900,44);p.fillStyle='#ead7b8';p.font='18px Georgia';
                    p.fillText('${version.toUpperCase()} — '+spec.label+' | '+s.t.toFixed(2)+'s | '+driver.phase()+' | '+row.paintedRate.toFixed(1)+' px/s',14,534);
                    if(++frames>=spec.seconds*20){clearInterval(timer);recorder.stop();}
                }catch(e){clearInterval(timer);recorder.stop();reject(e)}},50);
            })`);
            const bytes = Buffer.from(film.data, 'base64');
            assert.equal(bytes.length, film.bytes); assert.equal(bytes.readUInt32BE(0), 0x1a45dfa3); delete film.data;
            const file = `${spec.id}-${version}.webm`; fs.writeFileSync(path.join(out, file), bytes);
            let opticalSamples = 0;
            for (const row of film.trace) {
                assert.ok(row.paintedRate >= 0, 'forward painted travel');
                if (row.opticalPixels !== undefined) { assert.ok(Math.abs(row.opticalPixels-row.transformPixels) < .35, 'independent painted-pixel verification'); opticalSamples++; }
            }
            report.sequences.push({ version, id: spec.id, file, ...film, opticalSamples });
            console.log('PASS:', version, spec.label, film.trace.length, 'continuous painted frames;', opticalSamples, 'RGB flow cross-checks; audio captured.');
        }
        // Full natural routes, without controlled event scheduling; graph every
        // 50 ms painted interval and verify identical physical outcome separately.
        for (let level = 0; level < 4; level++) {
            const natural = await evaluate(`(()=>{const g=CoffeeGame;window.reviewSeed=123;g.main.start(${level});let previous=paintedPosition(),tick=0,trace=[];
                while(g.state.state==='play'){
                    const s=g.state,target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);
                    s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);
                    if(++tick%6===0){const p=paintedPosition(),e=s.event,turn=s.turn;trace.push({t:s.t,vehicle:s.speed,coffee:s.amount,
                        phase:e&&s.t>=e.start&&s.t<e.start+e.dur?e.kind:'CRUISE',turn:!!(turn&&s.t>=turn.start&&s.t<turn.start+turn.dur),
                        paintedRate:((p.position-previous.position)%p.period+p.period)%p.period/.05});previous=p;}
                    if(tick>7000)throw Error('Route did not end');
                }return{route:${level+1},trace,amount:g.state.amount,seconds:g.state.t,save:g.state.save};})()`);
            report.natural.push({ version, ...natural });
        }
    }
    for (let route = 1; route <= 4; route++) {
        const a = report.natural.find(r => r.route === route && r.version === 'before');
        const b = report.natural.find(r => r.route === route && r.version === 'after');
        assert.equal(a.amount, b.amount); assert.equal(a.seconds, b.seconds);
        assert.deepEqual(a.trace.map(r => [r.t,r.vehicle,r.coffee,r.phase,r.turn]), b.trace.map(r => [r.t,r.vehicle,r.coffee,r.phase,r.turn]), 'natural rendered replays retain physical state');
    }
    // Actual decode/playback validates the exported clips and their audio tracks.
    for (const film of report.sequences) {
        const playback = await evaluate(`new Promise((resolve,reject)=>{const v=document.createElement('video');v.muted=true;v.src=${JSON.stringify(origin + output + '/' + film.file)};
            v.onerror=()=>reject(Error('Playback failed'));v.onloadeddata=async()=>{await v.play();setTimeout(()=>{const r={width:v.videoWidth,height:v.videoHeight,time:v.currentTime,audio:v.webkitAudioDecodedByteCount||0};v.pause();v.remove();resolve(r)},100)};document.body.append(v);})`);
        assert.equal(playback.width, 900); assert.equal(playback.height, 550); assert.ok(playback.time > 0);
        assert.ok(playback.audio > 0, 'Opus track actually decoded'); report.playback.push({ file: film.file, ...playback });
    }
    report.errors = events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' ||
        e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error' || e.method === 'Network.responseReceived' && e.params.response.status >= 400);
    assert.deepEqual(report.errors, [], 'no browser/resource errors');
    fs.writeFileSync(path.join(out, 'rendered-traces.json'), JSON.stringify(report, null, 2));

    // Standalone SVG plots retain every 50 ms rendered observation. Axes/units
    // distinguish presentation motion from the authoritative physical speed.
    function graph(name, label, before, after, seconds, spec) {
        const width=1000,height=390,left=65,right=45,top=35,bottom=62,w=width-left-right,h=height-top-bottom;
        const sx=t=>left+t/seconds*w,sy=(v,max)=>top+h-v/max*h;
        const lines=(rows,key,max)=>rows.map(r=>`${sx(r.t).toFixed(2)},${sy(r[key],max).toFixed(2)}`).join(' ');
        const bands=(spec?.events||[]).map(e=>`<rect x="${sx(e.start)}" y="${top}" width="${e.dur/seconds*w}" height="${h}" fill="${e.kind==='BRAKE!'?'#e58a72':'#77b994'}" opacity=".12"/><text x="${sx(e.start)+3}" y="${top+15}" fill="#aaada8" font-size="11">${e.kind.replace('FULL ','').replace('!','')}</text>`).join('');
        const grid=[0,60,120,180,240].map(v=>`<line x1="${left}" x2="${left+w}" y1="${sy(v,260)}" y2="${sy(v,260)}" stroke="#404842"/><text x="${left-8}" y="${sy(v,260)+4}" text-anchor="end">${v}</text>`).join('');
        const ticks=Array.from({length:Math.floor(seconds/2)+1},(_,i)=>i*2).map(t=>`<text x="${sx(t)}" y="${top+h+24}" text-anchor="middle">${t}</text>`).join('');
        const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}"><rect width="100%" height="100%" fill="#1f2724"/><g font-family="sans-serif" font-size="12" fill="#ece8dc"><text x="${left}" y="20" font-size="16">${label}</text>${grid}${bands}${ticks}<polyline fill="none" stroke="#e7a16f" stroke-width="2" points="${lines(before,'paintedRate',260)}"/><polyline fill="none" stroke="#8fdbb6" stroke-width="2.5" points="${lines(after,'paintedRate',260)}"/><polyline fill="none" stroke="#94b6eb" stroke-dasharray="4 3" stroke-width="1.5" points="${lines(after,'vehicle',26)}"/><text x="16" y="190" transform="rotate(-90 16 190)">Painted panorama (canvas px/s)</text><text x="${left+w+10}" y="${top+h}">0</text><text x="${left+w+10}" y="${sy(23,26)+4}">23</text><text x="${left+w+10}" y="${top-10}" text-anchor="end">m/s</text><text x="${width/2}" y="${height-24}" text-anchor="middle">Continuous simulation time (seconds)</text><text x="${left}" y="${height-5}" fill="#e7a16f">Before: temporary gain</text><text x="${left+220}" y="${height-5}" fill="#8fdbb6">After: retained velocity</text><text x="${left+460}" y="${height-5}" fill="#94b6eb">Vehicle m/s (right axis)</text></g></svg>`;
        fs.writeFileSync(path.join(out, name+'.svg'), svg);
        return `<figure><figcaption>${label}</figcaption><img src="${name}.svg" alt="${label}: continuous before/after painted-speed graph"></figure>`;
    }
    let figures='';
    for(const spec of scenarios){const before=report.sequences.find(r=>r.id===spec.id&&r.version==='before'),after=report.sequences.find(r=>r.id===spec.id&&r.version==='after');
        figures+=graph(spec.id,spec.label,before.trace,after.trace,spec.seconds,spec)+`<div class="videos"><figure><figcaption>Before — temporary event gain</figcaption><video controls muted preload="metadata" src="${before.file}"></video></figure><figure><figcaption>After — persistent travel speed</figcaption><video controls muted preload="metadata" src="${after.file}"></video></figure></div>`;}
    let naturalFigures='';for(let route=1;route<=4;route++){const a=report.natural.find(r=>r.route===route&&r.version==='before'),b=report.natural.find(r=>r.route===route&&r.version==='after');naturalFigures+=graph('route-'+route,`Natural route ${route} — entire drive`,a.trace,b.trace,b.seconds);}
    fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Persistent travel — continuous review</title><style>body{margin:24px auto;padding:0 20px;max-width:1200px;background:#211b17;color:#ead7b8;font:16px/1.5 Georgia}a{color:#c4e3d2}figure{margin:20px 0}img,video{width:100%}.videos{display:grid;grid-template-columns:1fr 1fr;gap:20px}button{padding:10px;font:inherit}@media(max-width:700px){.videos{grid-template-columns:1fr}}</style>
<h1>Persistent travel speed</h1><p><a href="../../index.html">Play root</a> · <a href="../../docs/persistent-travel-speed.md">Implementation and verification</a> · <a href="rendered-traces.json">Raw continuous rendered traces</a></p>
<p>Uninterrupted matched event tapes. Both versions run the same physical model and corrective controller; presentation and audio differ. Every graph observation is measured from the actual painted panorama transform at 20 Hz, with independent RGB tracking every 0.2 s. Vehicle speed uses the right axis. No event-boundary resets or cuts. Clips contain full gameplay, guidance and engine/ambience audio; unmute one at a time.</p>
<button onclick="document.querySelectorAll('video').forEach(v=>{v.currentTime=0;v.play()})">Play all comparisons from start</button>${figures}<h2>Full natural campaigns</h2><p>Seed 123; all four routes from start to finish. Same physical speeds, forces, coffee and outcomes before/after. These runs use the real speed-aware event scheduler.</p>${naturalFigures}<p><a href="validation.json">Physics, controls, motion and brake-gate regression results</a></p>`);
    }
    assert.equal(report.sequences.length, 10); assert.equal(report.playback.length, 10);
    assert.equal(report.natural.length, 8); assert.deepEqual(report.errors, []);
    origin = `http://127.0.0.1:${server.address().port}/`;
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    await load(output+'/index.html', false); await capture('continuous-review');
    assert.ok(await evaluate(`[...document.images].length===9&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)`), 'nine continuous graphs render');
    for (const film of report.sequences) assert.equal(fs.statSync(path.join(out, film.file)).size, film.bytes, 'export intact');
    // Chromium cancels metadata-only media preloads after reading the header;
    // these aren't failed resources. Keep every other failure fatal.
    const canceledMedia = e => e.method === 'Network.loadingFailed' && e.params.type === 'Media' &&
        e.params.canceled === true && e.params.errorText === 'net::ERR_ABORTED';
    report.galleryCanceledMediaRequests = events.filter(canceledMedia).length;
    const galleryErrors = events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' && !canceledMedia(e) ||
        e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error' || e.method === 'Network.responseReceived' && e.params.response.status >= 400);
    assert.deepEqual(galleryErrors, []);
    fs.writeFileSync(path.join(out, 'rendered-traces.json'), JSON.stringify(report, null, 2));
    console.log('PASS: 10 uninterrupted decoded gameplay/audio clips; all four full-route rendered traces; identical cup pixels and physical outcomes; no console/resource errors. Review:',path.join(out,'index.html'));
} finally {
    if (socket?.readyState === WebSocket.OPEN) { await send('Browser.close').catch(()=>{}); socket.close(); }
    browser.kill();
    await new Promise(resolve => server.close(resolve));
}
