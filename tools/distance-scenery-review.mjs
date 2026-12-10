// Actual root scripts in Chrome: offline inputs, pixel/loop checks, audio and
// a shareable captured playtest clip. No dependencies or player-save access.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root=path.resolve('.'),out=path.join(root,'.local-review/distance-scenery');
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
    if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-distance-scenery-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket,id=0;const pending=new Map(),events=[],report={captures:[],routes:[]};
function send(method,params={}){const n=++id,p=new Promise((resolve,reject)=>pending.set(n,{resolve,reject}));socket.send(JSON.stringify({id:n,method,params}));return p;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(url){await send('Page.navigate',{url});for(let i=0;i<120;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main`))return;await sleep(50);}throw Error('Root game did not load');}
async function click(selector){const point=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point});}
async function capture(name){const {data}=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));report.captures.push(name);}
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile),'Chrome started');
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id)events.push(m);else{const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    const file=pathToFileURL(path.join(root,'index.html')).href;
    // First run the unmodified native rAF loop over file://.
    await load(file);await click('#menuStart');await click('#menuActions button');await click('#perspective');
    await sleep(650);
    const native=await evaluate(`(()=>{const g=CoffeeGame;return{t:g.state.t,distance:g.state.dist,scroll:g.render.scenery.scroll,rate:g.render.scenery.scrollRate,mode:g.perspective.mode,style:g.cup3dBridge.style,audio:g.audio.status}})()`);
    assert.equal(native.mode,'side');assert.ok(native.t>0&&native.distance>0);assert.ok(Math.abs(native.scroll-native.distance*4.2)<1e-7);
    assert.equal(native.audio.state,'running','real mouse gesture unlocks audio');await capture('offline-native-side');
    await click('#motion');const minimal=await evaluate('({motion:CoffeeGame.state.motion,rate:CoffeeGame.render.scenery.scrollRate})');assert.equal(minimal.motion,1);
    await sleep(150);assert.ok(await evaluate('CoffeeGame.render.scenery.scrollRate>0'),'Minimal keeps velocity-responsive scenery');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'p'});assert.equal(await evaluate('CoffeeGame.state.state'),'pause');
    const pause=await evaluate('JSON.stringify(CoffeeGame.render.scenery)');await sleep(150);assert.equal(await evaluate('JSON.stringify(CoffeeGame.render.scenery)'),pause);report.native={...native,minimal,pause:true};
    console.log('PASS: offline native root loop, actual-distance phase, real audio unlock, Minimal and pause.');
    // Only controlled rendering fixtures use a suspended rAF; the native loop
    // above and unit suite cover the real main accumulator independently.
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
        window.nativeRAF=requestAnimationFrame;performance.now=()=>0;requestAnimationFrame=fn=>window.reviewFrame=fn;
        // Keep repeated pixel readbacks on one 2D backend. Otherwise Chrome can
        // switch GPU -> CPU mid-comparison and change text-edge antialiasing.
        const context=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='2d'&&this.id==='c')return context.call(this,type,{...args[0],willReadFrequently:true});return context.call(this,type,...args);};
        const compressor=AudioContext.prototype.createDynamicsCompressor;
        AudioContext.prototype.createDynamicsCompressor=function(){const c=compressor.call(this);window.reviewCompressor=c;return c;};
        window.patternSources=[];const pattern=CanvasRenderingContext2D.prototype.createPattern;
        CanvasRenderingContext2D.prototype.createPattern=function(source,...args){const value=pattern.call(this,source,...args);if(this.canvas.id==='c')patternSources.push({source,value});return value;};`});
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:0,uploadThroughput:0});
    const httpURL=`http://127.0.0.1:${server.address().port}/index.html`;
    await load(httpURL);
    for(let level=0;level<4;level++){
        const observation=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(${level});g.perspective.setMode('side');g.counterbalance.setMode('immersive');const c=document.getElementById('c'),x=c.getContext('2d');
            const im=g.routes.imageFor('street');g.render.drawStreet();
            const custom=g.routes.art[${level}].panorama===true,patterns=patternSources.filter(p=>p.source.height===im.naturalHeight);
            const width=(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight;
            function street(phase){g.render.scenery.scroll=phase/.58;x.clearRect(0,0,900,506);g.render.drawStreet();return x.getImageData(0,0,900,506).data;}
            const boundary=width*.85,a=street(boundary-.02),b=street(boundary+.02);
            let total=0,max=0;for(let i=0;i<a.length;i+=4)for(let ch=0;ch<3;ch++){const d=Math.abs(a[i+ch]-b[i+ch]);total+=d;max=Math.max(max,d);}
            const seamMean=total/(900*506*3);
            // Inspect the actual cabin draw calls, independently of HUD shadows
            // and the 3D backend. Its transform/source/pixels must not use phase.
            const cabinDraw=g.sideInterior.draw,poses=[],canvases=[];
            g.sideInterior.draw=(context,image)=>{const m=context.getTransform();poses.push([m.a,m.b,m.c,m.d,m.e,m.f,image.src]);
                const layer=document.createElement('canvas');layer.width=900;layer.height=506;const p=layer.getContext('2d',{willReadFrequently:true});cabinDraw(p,image);canvases.push(p.getImageData(0,0,900,506).data);return cabinDraw(context,image);};
            try{g.render.draw();g.render.scenery.scroll+=500;g.render.draw();}finally{g.sideInterior.draw=cabinDraw;}
            const cabinIndependent=JSON.stringify(poses[0])===JSON.stringify(poses[1])&&canvases[0].every((v,i)=>v===canvases[1][i]);
            // A changing turn pan must not push the side texture backward.
            const turnA=street(150);g.render.scenery.pan=-14;const turnB=street(150);const yawIndependent=turnA.every((v,i)=>v===turnB[i]);
            let road=null;
            if(custom){const masked=patterns.find(p=>p.source.getContext('2d').getImageData(0,0,1,1).data[3]===0);const d=masked.source.getContext('2d').getImageData(0,0,masked.source.width,masked.source.height).data;
                let first=-1;for(let y=0;y<masked.source.height&&first<0;y++)for(let px=0;px<masked.source.width;px++)if(d[(y*masked.source.width+px)*4+3]){first=y;break;}
                road={firstRow:first,height:masked.source.height};}
            g.render.resetScenery();g.render.draw();return{level:${level},custom,seamMean,seamMax:max,cabinIndependent,yawIndependent,road,period:width,images:Object.values(g.assets.images).concat(g.routes.art.flatMap(a=>[a.street,a.interior,a.cup])).every(im=>im.complete&&im.naturalWidth>0)};
        })()`);
        console.log('Panorama fixture:',JSON.stringify(observation));
        assert.ok(observation.images);assert.ok(observation.seamMean<.6,'no wrap jump');assert.ok(observation.cabinIndependent&&observation.yawIndependent,'separate cabin and no reverse yaw pan');
        if(observation.custom)assert.ok(observation.road.firstRow/observation.road.height>=.894,'parallax mask stays below buildings/curb');else assert.equal(observation.road,null);
        report.routes.push(observation);await capture('route-'+(level+1)+'-side');
    }
    report.zero=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(0);g.perspective.setMode('side');g.state.next=g.state.nextTurn=Infinity;g.state.speed=0;const before=g.render.scenery.scroll;for(let i=0;i<120;i++){g.render.updateScenery(1/120);g.audio.update(1/120);}const zero={scroll:g.render.scenery.scroll-before,rate:g.render.scenery.scrollRate};g.state.speed=-2;g.render.updateScenery(1/120);return{...zero,negativeRate:g.render.scenery.scrollRate,amount:g.state.amount}})()`);
    assert.equal(report.zero.scroll,0);assert.equal(report.zero.rate,0);assert.equal(report.zero.negativeRate,0);
    // Capture an actual root canvas + Web Audio mix. Two explicitly scheduled
    // force fixtures exercise approved physics; the production game is unchanged.
    const recording=await evaluate(`new Promise(async(resolve,reject)=>{
        const g=CoffeeGame;g.main.start(0);g.perspective.setMode('side');g.cup3dBridge.setStyle('retro');g.counterbalance.setMode('beginner');
        g.state.next=g.state.nextTurn=Infinity;g.state.event={kind:'FULL THROTTLE!',start:.5,dur:1.6,force:3};await g.audio.context.resume();
        const destination=g.audio.context.createMediaStreamDestination();reviewCompressor.connect(destination);
        const stream=document.getElementById('c').captureStream(24);destination.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
        const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'}),chunks=[],trace=[];
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        recorder.onerror=e=>reject(Error(e.error?.message||'Recorder failed'));
        recorder.onstop=async()=>{const blob=new Blob(chunks,{type:recorder.mimeType}),reader=new FileReader();window.reviewClip=blob;
            // A codec list contains commas before the base64 payload delimiter.
            reader.onload=()=>resolve({data:reader.result.slice(reader.result.indexOf('base64,')+7),trace,type:blob.type,bytes:blob.size});reader.readAsDataURL(blob);stream.getTracks().forEach(t=>t.stop());reviewCompressor.disconnect(destination);};
        let first=null,braking=false,lastSample=-1;const loop=window.reviewFrame,deadline=Date.now()+90000;
        recorder.start();function frame(now){
            if(first===null)first=now;loop(now-first);
            if(g.state.t>=2.4&&!braking){g.state.event={kind:'BRAKE!',start:2.9,dur:1.6,force:-3};braking=true;}
            const sample=Math.floor(g.state.t*10);if(sample!==lastSample){lastSample=sample;trace.push({t:g.state.t,speed:g.state.speed,distance:g.state.dist,phase:g.render.scenery.scroll*.58,rate:g.render.scenery.scrollRate*.58,engine:g.audio.status.engine});}
            if(g.state.t>=6.5||g.state.state!=='play'||Date.now()>deadline){recorder.stop();return;}nativeRAF(frame);
        }nativeRAF(frame);
    })`);
    const clip=Buffer.from(recording.data,'base64');assert.equal(clip.length,recording.bytes,'complete WebM export');assert.equal(clip.readUInt32BE(0),0x1a45dfa3,'valid EBML/WebM header');
    fs.writeFileSync(path.join(out,'throttle-braking.webm'),clip);delete recording.data;
    recording.playback=await evaluate(`new Promise((resolve,reject)=>{const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(reviewClip);v.onerror=()=>reject(Error('Captured clip cannot decode'));v.onloadeddata=async()=>{await v.play();setTimeout(()=>{v.pause();resolve({width:v.videoWidth,height:v.videoHeight,time:v.currentTime,readyState:v.readyState,error:v.error?.message||null});URL.revokeObjectURL(v.src);},300)};})`);
    assert.equal(recording.playback.width,900);assert.equal(recording.playback.height,506);assert.ok(recording.playback.time>0);assert.equal(recording.playback.error,null);report.recording=recording;
    assert.ok(recording.trace.at(-1).t>=6.5,'capture completed with real physics');
    for(const sample of recording.trace)assert.ok(Math.abs(sample.phase-sample.distance*4.2*.58)<1e-7,'captured phase matches real distance');
    const rising=recording.trace.filter(s=>s.t>.8&&s.t<1.8),falling=recording.trace.filter(s=>s.t>3.2&&s.t<4.2);
    assert.ok(rising.at(-1).rate>rising[0].rate&&rising.at(-1).engine>rising[0].engine,'scenery and engine accelerate together');
    assert.ok(falling.at(-1).rate<falling[0].rate&&falling.at(-1).engine<falling[0].engine,'scenery and engine brake together');
    await capture('recording-final');
    report.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error'||e.method==='Network.responseReceived'&&e.params.response.status>=400);
    assert.deepEqual(report.errors,[],'console and resources');
    fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(report,null,2));
    fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><meta charset="utf-8"><title>Distance-driven scenery review</title><style>body{background:#211b17;color:#ead7b8;font:16px/1.5 Georgia;margin:24px}img,video{width:900px;max-width:100%}a{color:#e7c28b}figure{margin:24px 0}</style><h1>Distance-driven passenger scenery</h1><p><a href="../../index.html">Play the actual root game</a> · <a href="../../docs/distance-scenery-playtest.md">Implementation and manual playtest checklist</a></p><p>This clip captures the actual root canvas and Web Audio mix. Scheduled throttle/brake forces are labelled fixtures; production schedules and physics are unchanged. Normal gameplay retains its 3 m/s minimum; zero speed was tested separately.</p><video controls loop preload="metadata" src="throttle-braking.webm"></video>'+report.captures.map(name=>`<figure><figcaption>${name}</figcaption><img src="${name}.png"></figure>`).join(''));
    console.log('PASS: all four root panoramas, wrap continuity, road-only parallax, cabin separation, zero speed, real engine/scenery ramps and captured WebM with audio; no console/resource errors.');console.log('Review:',path.join(out,'index.html'));
}finally{if(socket?.readyState===WebSocket.OPEN){await send('Browser.close').catch(()=>{});socket.close();}browser.kill();await new Promise(resolve=>server.close(resolve));}
