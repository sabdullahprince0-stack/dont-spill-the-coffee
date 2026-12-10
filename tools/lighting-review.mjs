// Actual Chrome pixels, matched root/checkpoint gameplay and software fallback.
// Captures are local review artifacts; nothing here is loaded by the game.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { scenarios, makeSequence } from './persistent-speed-scenarios.mjs';
const root=path.resolve('.'),output='.local-review/environmental-lighting',out=path.resolve(output),stillsOnly=process.argv.includes('--stills');
const performanceOnly=process.argv.includes('--performance');
const nativeOnly=process.argv.includes('--native-only');
const baseline='.local-review/checkpoints/before-dynamic-environmental-lighting/files/index.html';
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webm':'video/webm'};
const server=http.createServer((req,res)=>{
    if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}/`,profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-lighting-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let socket,id=0;const pending=new Map(),events=[],report={stills:[],clips:[],performance:[],checks:{}};
function send(method,params={}){const n=++id,result=new Promise((resolve,reject)=>pending.set(n,{resolve,reject}));socket.send(JSON.stringify({id:n,method,params}));return result;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(url,game=true){await send('Page.navigate',{url});for(let i=0;i<150;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&(${!game}||!!window.CoffeeGame?.main)`))return;await sleep(50);}throw Error('Load failed '+url);}
async function click(selector){const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});}
async function key(value,down=true){await send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:value,code:value===' '?'Space':'Key'+value.toUpperCase(),windowsVirtualKeyCode:value===' '?32:value.toUpperCase().charCodeAt(0)});}
async function waitSteps(n){await evaluate(`new Promise((resolve,reject)=>{const end=CoffeeGame.state.t+${n}/120,deadline=Date.now()+30000;function tick(){if(CoffeeGame.state.t>=end)return resolve();if(Date.now()>deadline||CoffeeGame.state.state!=='play')return reject(Error('Native play stopped'));requestAnimationFrame(tick)}tick()})`);}
async function screenshot(file){const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,file),Buffer.from(r.data,'base64'));}
const helper=`window.makeSequence=${makeSequence.toString()};
window.fixture=(g,level,style)=>{g.main.start(level);g.cup3dBridge.setStyle(style);g.counterbalance.setMode('beginner');
    Object.assign(g.state,{t:1.2,amount:.86,tiltX:.12,tiltZ:.22,sloshX:.05,sloshZ:-.12,az:2.4,ax:.3,next:Infinity,nextTurn:Infinity,event:null,turn:null});
    Object.assign(g.render.scenery,{scroll:320/.58,velocity:180});for(let i=0;i<90;i++)g.counterbalance.update(1/120);};`;
function saveImage(file,data){fs.writeFileSync(path.join(out,file),Buffer.from(data.split('base64,')[1],'base64'));}
function writeGallery(){
    const names=['The Neighborhood','City Traffic','Highway Madness','The Final Delivery'];
    const sections=report.stills.map(r=>`<section><h2>${names[r.route]} · ${r.style==='clean'?'Clean 3D':'Retro 3D'}</h2><p>${r.profile}; matched scene, cup pose, coffee and guidance. Before uses the approved commit. Lighting Off is pixel-identical to it.</p><div class="pair"><figure><figcaption>Before · approved lighting</figcaption><img src="${r.before}"></figure><figure><figcaption>After · environmental lighting</figcaption><img src="${r.after}"></figure></div>${report.clips.filter(c=>c.route===r.route&&c.style===r.style).map(c=>`<p>Uninterrupted cruise → throttle → cruise → brake → cruise; synchronized simulation and input. Audio is the unchanged production mix.</p><video controls muted preload="none" src="${c.file}"></video>`).join('')}</section>`).join('');
    const perf=report.performance.map(r=>`<tr><td>${r.style}</td><td>${r.enabled?'On':'Off'}</td><td>${r.motion} · ${r.device}</td><td>${r.median.toFixed(2)}</td><td>${r.p95.toFixed(2)}</td></tr>`).join('');
    fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Environmental lighting review</title><style>body{margin:24px auto;padding:0 20px;max-width:1300px;background:#211b17;color:#ead7b8;font:16px/1.5 Georgia}a{color:#bcdcc8}figure{margin:12px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}img,video{width:100%}td,th{border:1px solid #74604d;padding:6px 12px}table{border-collapse:collapse}@media(max-width:700px){.pair{grid-template-columns:1fr}}</style><h1>Environmental lighting · visual review</h1><p><a href="../../index.html">Play actual root game</a> · <a href="../../docs/dynamic-environmental-lighting.md">Design, validation and recovery</a> · <a href="observations.json">Browser data</a></p><p>Baseline: 31070dea4ad4ce004589e6deeecac790789ed5ae. Lighting affects cabin materials and both cup renderers. Original exterior artwork, HUD, ghosts and warnings retain their approved rendering. No bloom, full-screen tint or altered source images. Approval pending.</p>${sections}<h2>Rendering measurements</h2><p>CPU/submit timings with a forced canvas readback, warmed 30-frame batches, on this machine's Chrome software GPU. These are comparative development measurements, not physical-phone certification. Motion 0/1/2 = Gentle/Minimal/Still.</p><table><tr><th>Cup</th><th>Lighting</th><th>Motion</th><th>Median ms</th><th>95th percentile ms</th></tr>${perf}</table><p>Default On. Header Lighting button and Settings → Environmental Lighting switch the effect; Off restores the approved pixels. Minimal reduces moving-light contrast; Still keeps static route ambience.</p>`);
}
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){events.push(m);return;}const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});for(const m of ['Page.enable','Runtime.enable','Network.enable'])await send(m);
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    const file=pathToFileURL(path.join(root,'index.html')).href;await load(file);assert.equal(await evaluate('CoffeeGame.lighting.enabled'),true);
    await click('#menuSettings');assert.ok(await evaluate(`[...document.querySelectorAll('#menuActions button')].some(b=>b.textContent==='Environmental Lighting: on')`));
    await evaluate(`document.querySelectorAll('#menuActions button')[4].click()`);assert.equal(await evaluate('CoffeeGame.lighting.enabled'),false);
    await load(file);assert.equal(await evaluate('CoffeeGame.lighting.enabled'),false,'Off persists');
    await click('#menuStart');await click('#menuActions button');await click('#environmentLighting');assert.equal(await evaluate('CoffeeGame.lighting.enabled'),true);
    await evaluate('CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    await key('a');await waitSteps(18);await key('a',false);const held=await evaluate('CoffeeGame.state.tiltZ');await waitSteps(24);assert.equal(await evaluate('CoffeeGame.state.tiltZ'),held);assert.ok(held>.05);
    await key(' ');await key(' ',false);await waitSteps(300);assert.equal(await evaluate('CoffeeGame.state.tiltZ'),0);
    await key('p');const frozen=await evaluate('JSON.stringify(CoffeeGame.lighting.sample())');await sleep(150);assert.equal(await evaluate('JSON.stringify(CoffeeGame.lighting.sample())'),frozen);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    const points=await evaluate(`['left','forward'].map((id,i)=>{const e=document.getElementById(id);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await waitSteps(18);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.ok(await evaluate('CoffeeGame.state.tiltX>.05&&CoffeeGame.state.tiltZ>.05'));assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
    await screenshot('mobile-on.png');await click('#environmentLighting');assert.equal(await evaluate('CoffeeGame.lighting.enabled'),false);await screenshot('mobile-off.png');
    report.checks.offline=true;report.checks.preferences=true;report.checks.mobileTouch=true;report.checks.retentionCenterPause=true;
    console.log('PASS: native offline startup, On/Off persistence, menu/header settings, retention/Space/pause and mobile touch/layout.');
    await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    if(!stillsOnly){
        report.nativePerformance=[];
        for(const style of ['clean','retro'])for(const enabled of [false,true]){
            const value=await evaluate(`new Promise(resolve=>{const g=CoffeeGame;g.main.start(0);g.state.next=g.state.nextTurn=Infinity;g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${enabled});
                const start=performance.now(),times=[];let last=start;function tick(now){if(now-start>500)times.push(now-last);last=now;if(now-start>=2000){const measured=times.reduce((n,t)=>n+t,0);resolve({fps:times.length*1000/measured,frames:times.length,backend:g.cup3dBridge.status.renderer.backend});}else requestAnimationFrame(tick)}requestAnimationFrame(tick)})`);
            report.nativePerformance.push({style,enabled,...value});
        }
        console.log('Native production-loop FPS:',JSON.stringify(report.nativePerformance));
        fs.writeFileSync(path.join(out,'native-performance.json'),JSON.stringify(report.nativePerformance,null,2));
    }
    if(!nativeOnly){
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:0,uploadThroughput:0});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.realNow=performance.now.bind(performance);window.nativeRaf=requestAnimationFrame.bind(window);window.reviewSeed=123;Math.random=()=>{reviewSeed=(Math.imul(reviewSeed,1664525)+1013904223)>>>0;return reviewSeed/4294967296};performance.now=()=>0;requestAnimationFrame=fn=>window.reviewFrame=fn;const compressor=AudioContext.prototype.createDynamicsCompressor;AudioContext.prototype.createDynamicsCompressor=function(){const c=compressor.call(this);window.reviewCompressor=c;return c;};const getContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='2d'&&this.id==='c'?getContext.call(this,type,{...args[0],willReadFrequently:true}):getContext.call(this,type,...args);};`});
    const originals=new Map();
    for(const version of ['before','after']){
        await load(origin+(version==='before'?baseline:'index.html'));await evaluate(helper);
        for(let route=0;route<4;route++)for(const style of ['clean','retro']){
            const images=await evaluate(`(()=>{const g=CoffeeGame;fixture(g,${route},'${style}');const c=document.getElementById('c');g.lighting?.setEnabled(false);g.render.draw();const before=c.toDataURL();g.lighting?.setEnabled(true);g.render.draw();return{off:before,on:c.toDataURL(),profile:g.lighting?.profiles[${route}].name}})()`);
            const id=`route-${route+1}-${style}`,before=id+'-before.png',after=id+'-after.png';
            if(version==='before'){originals.set(id,images.off);saveImage(before,images.off);}
            else{
                assert.equal(images.off,originals.get(id),'Lighting Off pixel-identical to approved checkpoint, including HUD and ghosts');
                assert.notEqual(images.on,images.off,'visible material lighting');saveImage(after,images.on);
                report.stills.push({route,style,before,after,profile:images.profile});
            }
        }
    }
    // Verify alpha masking and the unchanged exterior/ghost in isolation.
    report.checks.layers=await evaluate(`(()=>{const g=CoffeeGame;fixture(g,0,'clean');const canvas=document.createElement('canvas');canvas.width=900;canvas.height=506;const c=canvas.getContext('2d');
        const base=g.sideInterior.layerFor(g.routes.imageFor('interior')),raw=base.getContext('2d').getImageData(0,0,900,506).data;
        g.lighting.drawCabin(c,g.routes.imageFor('interior'));const lit=c.getImageData(0,0,900,506).data;let holes=0,leaks=0;
        for(let i=3;i<raw.length;i+=4)if(raw[i]===0){holes++;if(lit[i]!==0)leaks++;}
        c.clearRect(0,0,900,506);g.cup3dBridge.drawGhost(c,{x:.2,z:-.15},'#a8d5a2',false,1);const ghost=canvas.toDataURL();
        g.lighting.setEnabled(false);c.clearRect(0,0,900,506);g.cup3dBridge.drawGhost(c,{x:.2,z:-.15},'#a8d5a2',false,1);const sameGhost=ghost===canvas.toDataURL();
        g.render.drawStreet();const exterior=document.getElementById('c').toDataURL();g.lighting.setEnabled(true);g.render.drawStreet();
        return{holes,leaks,sameGhost,sameExterior:exterior===document.getElementById('c').toDataURL()};})()`);
    assert.equal(report.checks.layers.leaks,0);assert.ok(report.checks.layers.holes>10000);assert.equal(report.checks.layers.sameGhost,true);assert.equal(report.checks.layers.sameExterior,true);
    writeGallery();fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(report,null,2));
    console.log('PASS: all four routes × both styles; Lighting Off matches approved pixels, window alpha/ghost/exterior isolation. Stills ready.');
    if(!stillsOnly){
        if(!performanceOnly){
        // Same-origin frames keep the two real games separate, with matched
        // physical inputs and one uninterrupted timeline in each comparison.
        fs.writeFileSync(path.join(out,'capture-host.html'),`<!doctype html><iframe id="before" src="${origin+baseline}"></iframe><iframe id="after" src="${origin}index.html"></iframe>`);
        await load(origin+output+'/capture-host.html',false);
        for(let i=0;i<150;i++){if(await evaluate(`['before','after'].every(id=>document.getElementById(id).contentWindow.CoffeeGame?.main)`))break;await sleep(50);}
        await evaluate(`window.games=['before','after'].map(id=>document.getElementById(id).contentWindow.CoffeeGame);window.makeSequence=${makeSequence.toString()}`);
        for(let route=0;route<4;route++)for(const style of ['clean','retro']){
            const film=await evaluate(`new Promise(async(resolve,reject)=>{const spec=${JSON.stringify(scenarios[0])},drivers=games.map(g=>makeSequence(g,spec,${route}));
                games.forEach(g=>g.cup3dBridge.setStyle('${style}'));games[1].lighting.setEnabled(true);
                const output=document.createElement('canvas');output.width=1800;output.height=550;const c=output.getContext('2d');
                const context=games[1].audio.context;await context.resume();const dest=context.createMediaStreamDestination();document.getElementById('after').contentWindow.reviewCompressor.connect(dest);
                const stream=output.captureStream(15);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'}),chunks=[],trace=[];
                let frames=0,timer;rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onerror=e=>reject(Error(e.error?.message||'Recording failed'));
                rec.onstop=()=>{const blob=new Blob(chunks,{type:rec.mimeType}),reader=new FileReader();reader.onload=()=>resolve({bytes:blob.size,data:reader.result.split('base64,')[1],trace});reader.readAsDataURL(blob);stream.getTracks().forEach(t=>t.stop());};
                rec.start();timer=setInterval(()=>{try{for(let i=0;i<8;i++)drivers.forEach(d=>d.step());games[1].audio.update(1/15);
                    games.forEach((g,i)=>{g.render.draw();c.drawImage(document.getElementById(i?'after':'before').contentDocument.getElementById('c'),i*900,0)});
                    const s=games[1].state,light=games[1].lighting.sample();c.fillStyle='#211b17';c.fillRect(0,506,1800,44);c.fillStyle='#ead7b8';c.font='18px Georgia';
                    c.fillText('APPROVED CHECKPOINT · ${style.toUpperCase()}',15,534);c.fillText('ENVIRONMENTAL LIGHTING · '+drivers[1].phase()+' · '+s.t.toFixed(2)+'s',915,534);
                    trace.push({t:s.t,phase:drivers[1].phase(),speed:s.speed,velocity:games[1].render.travelRate(),distance:games[1].render.scenery.scroll*.58,lightDistance:light.distance,beams:light.beams.map(b=>b.x),amount:s.amount,
                        baseline:[games[0].state.speed,games[0].state.amount,games[0].render.scenery.scroll]});
                    if(++frames>=spec.seconds*15){clearInterval(timer);rec.stop();}
                }catch(e){clearInterval(timer);rec.stop();reject(e)}},1000/15);
            })`);
            const bytes=Buffer.from(film.data,'base64');assert.equal(bytes.length,film.bytes);assert.equal(bytes.readUInt32BE(0),0x1a45dfa3);delete film.data;
            const file=`route-${route+1}-${style}.webm`;fs.writeFileSync(path.join(out,file),bytes);
            for(const row of film.trace){assert.equal(row.speed,row.baseline[0]);assert.equal(row.amount,row.baseline[1]);assert.ok(Math.abs(row.distance-row.baseline[2]*.58)<1e-8);assert.ok(row.distance-row.lightDistance>=-1e-8&&row.distance-row.lightDistance<4.00001);}
            report.clips.push({route,style,file,...film});console.log('PASS: uninterrupted matched cruise/throttle/brake clip:',route+1,style);
        }
        }
        // Return to one game for comparative rendering costs and fallback tests.
        await load(origin+'index.html');await evaluate(helper);
        for(const style of ['clean','retro'])for(const motion of [0,1,2])for(const enabled of [false,true]){
            const timing=await evaluate(`(()=>{const g=CoffeeGame;fixture(g,2,'${style}');g.state.motion=${motion};g.lighting.setEnabled(${enabled});const c=document.getElementById('c').getContext('2d'),times=[];
                for(let i=0;i<36;i++){g.render.scenery.scroll+=4/.58;g.state.tiltZ=.12+Math.sin(i*.2)*.02;const start=realNow();g.render.draw();c.getImageData(0,0,1,1);if(i>=6)times.push(realNow()-start);}
                times.sort((a,b)=>a-b);return{median:times[15],p95:times[28],backend:g.cup3dBridge.status.renderer.backend};})()`);
            assert.ok(Number.isFinite(timing.p95)&&timing.p95<1000,'no rendering stalls');report.performance.push({style,motion,enabled,device:'desktop software GPU',...timing});
        }
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await send('Emulation.setCPUThrottlingRate',{rate:4});
        for(const style of ['clean','retro'])for(const enabled of [false,true]){
            const timing=await evaluate(`(()=>{const g=CoffeeGame;fixture(g,2,'${style}');g.state.motion=0;g.lighting.setEnabled(${enabled});const c=document.getElementById('c').getContext('2d'),times=[];
                for(let i=0;i<24;i++){g.render.scenery.scroll+=4/.58;g.state.tiltZ=.12+Math.sin(i*.2)*.02;const start=realNow();g.render.draw();c.getImageData(0,0,1,1);if(i>=4)times.push(realNow()-start);}
                times.sort((a,b)=>a-b);return{median:times[10],p95:times[18],backend:g.cup3dBridge.status.renderer.backend};})()`);
            report.performance.push({style,motion:0,enabled,device:'390px mobile emulation / 4× CPU throttle',...timing});
        }
        await send('Emulation.setCPUThrottlingRate',{rate:1});
        await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
        for(const style of ['clean','retro']){
            await load(origin+'index.html?cupBackend=software');await evaluate(helper);
            const result=await evaluate(`(()=>{const g=CoffeeGame;fixture(g,2,'${style}');g.lighting.setEnabled(false);g.render.draw();const c=document.getElementById('c'),off=c.toDataURL();g.lighting.setEnabled(true);g.render.draw();return{status:g.cup3dBridge.status,changed:off!==c.toDataURL(),image:c.toDataURL()};})()`);
            assert.equal(result.status.renderer.backend,'software');assert.equal(result.status.failed,false);assert.equal(result.changed,true);saveImage(`software-${style}.png`,result.image);
        }
        for(const style of ['clean','retro']){
            await load(origin+'index.html');await evaluate(helper);
            const status=await evaluate(`new Promise(resolve=>{const g=CoffeeGame;fixture(g,2,'${style}');g.lighting.setEnabled(true);g.render.draw();
                const gl=g.cup3dBridge.renderer.canvas.getContext('webgl');gl.getExtension('WEBGL_lose_context').loseContext();setTimeout(()=>{g.render.draw();resolve(g.cup3dBridge.status)},100)})`);
            assert.equal(status.renderer.backend,'software');assert.equal(status.failed,false);
        }
        report.checks.softwareAndContextLoss=true;
        for(const clip of report.clips){
            const playback=await evaluate(`new Promise((resolve,reject)=>{const v=document.createElement('video');v.muted=true;v.src=${JSON.stringify(origin+output+'/'+clip.file)};v.onerror=()=>reject(Error('Decode failed'));v.onloadeddata=async()=>{await v.play();setTimeout(()=>{const result={width:v.videoWidth,time:v.currentTime,audio:v.webkitAudioDecodedByteCount||0};v.pause();v.remove();resolve(result)},100)};document.body.append(v);})`);
            assert.equal(playback.width,1800);assert.ok(playback.time>0&&playback.audio>0);clip.playback=playback;
        }
    }
    const canceled=e=>e.method==='Network.loadingFailed'&&e.params.type==='Media'&&e.params.canceled&&e.params.errorText==='net::ERR_ABORTED';
    report.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'&&!canceled(e)||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error'||e.method==='Network.responseReceived'&&e.params.response.status>=400);
    assert.deepEqual(report.errors,[]);fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(report,null,2));writeGallery();
    await load(origin+output+'/index.html',false);await screenshot('review.png');
    console.log('PASS: lighting browser review; no unexpected console/resource errors. Gallery:',path.join(out,'index.html'));
    }
}finally{if(socket?.readyState===WebSocket.OPEN){await send('Browser.close').catch(()=>{});socket.close();}browser.kill();await new Promise(r=>server.close(r));}
