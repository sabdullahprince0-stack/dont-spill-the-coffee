// Chrome comparison of the actual checkpoint/root. Measure painted pixels as
// well as canvas transforms; record matched natural events without the game HUD.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root=path.resolve('.'),out=path.join(root,'.local-review/speed-aware-driving');
const cases=JSON.parse(fs.readFileSync(path.join(out,'cases.json')));
const beforePath='.local-review/checkpoints/before-speed-aware-driving/files/index.html';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webm':'video/webm'};
const server=http.createServer((req,res)=>{
    if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}/`,profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-speed-review-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket,id=0;const pending=new Map(),events=[],report={measurements:[],reference:[],videos:{},captures:[]};
function send(method,params={}){const n=++id,p=new Promise((resolve,reject)=>pending.set(n,{resolve,reject}));socket.send(JSON.stringify({id:n,method,params}));return p;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(url){await send('Page.navigate',{url});for(let i=0;i<150;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main`))return;await sleep(50);}throw Error('Root load failed');}
async function click(selector){const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});}
async function key(value,down=true){await send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:value,code:value===' '?'Space':'Key'+value.toUpperCase(),windowsVirtualKeyCode:value===' '?32:value.toUpperCase().charCodeAt(0)});}
const waitSteps=n=>evaluate(`new Promise((resolve,reject)=>{const end=CoffeeGame.state.t+${n}/120,deadline=Date.now()+30000;function next(){if(CoffeeGame.state.t>=end)return resolve();if(Date.now()>deadline||CoffeeGame.state.state!=='play')return reject(Error('Simulation stopped'));requestAnimationFrame(next)}next()})`);
async function capture(name){const {data}=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));report.captures.push(name);}
// Controlled fixtures use actual root physics/controls/renderers. No shipped
// script is replaced and no vehicle force/duration is changed for the comparison.
const helpers=`(()=>{
    const g=CoffeeGame,c=document.getElementById('c'),x=c.getContext('2d');
    function setup(level){window.reviewSeed=123;g.main.start(level);g.perspective.setMode?.('side');g.cup3dBridge.setStyle('clean');g.counterbalance.setMode('beginner');}
    function step(){const s=g.state,target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);
        s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);}
    function paint(){const translate=x.translate,positions=[];x.translate=function(...args){positions.push(args);return translate.apply(this,args)};
        try{x.clearRect(0,0,900,506);g.render.drawStreet();}finally{x.translate=translate;}
        return{position:positions[0][0],pixels:x.getImageData(0,0,900,506).data};}
    // Fit positive subpixel translation to actual rendered RGB samples, rather
    // than trusting scrollRate. Exclude the separate road parallax band.
    function optical(a,b,expected){let best={error:Infinity,pixels:0};
        for(let d=Math.max(0,expected-1.2);d<=expected+1.2;d+=.025){let error=0,count=0;
            for(let y=150;y<285;y+=5)for(let px=40;px<855;px+=4){const source=px-d,i=Math.floor(source),f=source-i;
                if(i<0)continue;const at=(y*900+px)*4,left=(y*900+i)*4;
                for(let ch=0;ch<3;ch++){const prediction=a[left+ch]*(1-f)+a[left+4+ch]*f;error+=(b[at+ch]-prediction)**2;count++;}}
            error/=count;if(error<best.error)best={error,pixels:d};}
        return best;}
    window.speedReview={setup,step,paint,optical};
})()`;
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id)events.push(m);else{const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    const file=pathToFileURL(path.join(root,'index.html')).href;
    await load(file);assert.equal(await evaluate('CoffeeGame.perspective.mode'),'side');assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),'clean');
    assert.equal(await evaluate('!!document.getElementById("perspective")'),false);
    await click('#menuSettings');assert.ok(await evaluate('![...document.querySelectorAll("#menuActions button")].some(b=>b.textContent.includes("Perspective"))'));await click('#menuActions button:last-child');
    await click('#menuStart');await click('#menuActions button');await evaluate('CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    await evaluate(`(()=>{const g=CoffeeGame,x=document.getElementById('c').getContext('2d'),original=g.render.drawStreet;
        window.nativeTravel={start:performance.now(),simStart:g.state.t,frames:0,pixels:0,last:null};
        const im=g.routes.imageFor('street'),period=(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight;
        window.restoreTravelProbe=()=>{g.render.drawStreet=original};
        g.render.drawStreet=()=>{const translate=x.translate,positions=[];x.translate=function(...v){positions.push(v);return translate.apply(this,v)};
            try{original()}finally{x.translate=translate;}const pos=positions[0][0],p=nativeTravel;if(p.last!==null)p.pixels+=((pos-p.last)%period+period)%period;p.last=pos;p.frames++;};})()`);
    await sleep(1200);report.nativeTravel=await evaluate(`(()=>{restoreTravelProbe();const p=nativeTravel,wall=(performance.now()-p.start)/1000;return{frames:p.frames,wallSeconds:wall,simSeconds:CoffeeGame.state.t-p.simStart,paintedPixels:p.pixels,wallPixelsPerSecond:p.pixels/wall}})()`);
    assert.ok(report.nativeTravel.frames>0&&report.nativeTravel.paintedPixels>0,'native wall-clock painted motion');
    await key('a');await waitSteps(18);await key('a',false);const a=await evaluate('({x:CoffeeGame.state.tiltX,z:CoffeeGame.state.tiltZ})');assert.ok(a.z>.08&&a.x===0);
    await waitSteps(24);assert.deepEqual(await evaluate('({x:CoffeeGame.state.tiltX,z:CoffeeGame.state.tiltZ})'),a);
    await key('w');await waitSteps(12);await key('w',false);assert.ok(await evaluate('CoffeeGame.state.tiltX>.05'));
    await key(' ');await key(' ',false);await waitSteps(300);assert.ok(await evaluate('CoffeeGame.state.tiltX===0&&CoffeeGame.state.tiltZ===0'));
    await click('#cupStyle');assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),'retro');await load(file);assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),'retro','explicit Retro persists');
    await click('#menuStart');await click('#menuActions button');await click('#cupStyle');assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),'clean');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    const points=await evaluate(`['left','forward'].map((id,i)=>{const e=document.getElementById(id);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await waitSteps(18);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.ok(await evaluate('CoffeeGame.state.tiltX>.05&&CoffeeGame.state.tiltZ>.05'));assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));await capture('mobile-clean-side');
    await key('p');const paused=await evaluate('JSON.stringify(CoffeeGame.render.scenery)');await sleep(100);assert.equal(await evaluate('JSON.stringify(CoffeeGame.render.scenery)'),paused);
    console.log('PASS: offline Clean/Side defaults, removed settings, retained Retro, keyboard/Space retention, mobile touch and pause.');
    await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
        window.reviewSeed=123;Math.random=()=>{reviewSeed=(Math.imul(reviewSeed,1664525)+1013904223)>>>0;return reviewSeed/4294967296};
        performance.now=()=>0;requestAnimationFrame=fn=>window.reviewFrame=fn;
        const context=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='2d'&&this.id==='c')return context.call(this,type,{...args[0],willReadFrequently:true});return context.call(this,type,...args);};
        const compressor=AudioContext.prototype.createDynamicsCompressor;AudioContext.prototype.createDynamicsCompressor=function(){const c=compressor.call(this);window.reviewCompressor=c;return c;};`});
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:0,uploadThroughput:0});
    for(const version of ['before','after']){
        await load(origin+(version==='before'?beforePath:'index.html'));await evaluate(helpers);
        const measurements=[];
        for(const sample of cases.filter(c=>c.version===version)){
            const measured=await evaluate(`(()=>{const g=CoffeeGame,sample=${JSON.stringify(sample)};speedReview.setup(sample.route);Object.assign(g.state,sample.state);Object.assign(g.render.scenery,sample.scenery);window.reviewSeed=sample.randomState;
                const im=g.routes.imageFor('street'),period=(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight;
                const a=speedReview.paint(),start=g.state.t,initialSpeed=g.state.speed;for(let i=0;i<24;i++)speedReview.step();const b=speedReview.paint();
                const delta=((b.position-a.position)%period+period)%period,elapsed=g.state.t-start,flow=speedReview.optical(a.pixels,b.pixels,delta);
                return{route:sample.route+1,kind:sample.kind,speed:initialSpeed,seconds:elapsed,renderedPixels:delta,pixelsPerSecond:delta/elapsed,opticalPixels:flow.pixels,opticalError:flow.error,gain:g.render.scenery.driveGain||1};})()`);
            assert.ok(measured.renderedPixels>0,'positive rendered translation');assert.ok(Math.abs(measured.renderedPixels-measured.opticalPixels)<.3,'pixel tracking corroborates actual transform');measurements.push(measured);
        }
        report.measurements.push({version,measurements});
        // Constant-speed presentation fixtures isolate the tuning targets from
        // intentional scheduler differences. The natural cases above use real physics.
        for(const [kind,gain] of [['CRUISE',1],['FULL THROTTLE!',version==='after'?2.5:2.25],['BRAKE!',version==='after'?.28:.22]]){
            const measured=await evaluate(`(()=>{const g=CoffeeGame;speedReview.setup(0);const s=g.state;s.speed=8;s.t=0;s.event=${kind==='CRUISE'?'null':JSON.stringify({kind,start:0,dur:10,force:kind==='BRAKE!'?-3:3})};
                for(let i=0;i<144;i++){s.t+=1/120;s.dist+=s.speed/120;g.render.updateScenery(1/120);}
                const a=speedReview.paint(),start=s.t;for(let i=0;i<24;i++){s.t+=1/120;s.dist+=s.speed/120;g.render.updateScenery(1/120);}const b=speedReview.paint();
                const im=g.routes.imageFor('street'),period=(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight;
                const delta=((b.position-a.position)%period+period)%period,elapsed=s.t-start,flow=speedReview.optical(a.pixels,b.pixels,delta);
                return{version:'${version}',kind:'${kind}',pixelsPerSecond:delta/elapsed,opticalPixelsPerSecond:flow.pixels/elapsed,velocity:s.speed,gain:g.render.scenery.driveGain};})()`);
            assert.ok(Math.abs(measured.pixelsPerSecond-measured.opticalPixelsPerSecond)<1.6,'reference target corroborated by painted pixels');
            if(version==='after')assert.ok(Math.abs(measured.pixelsPerSecond-60*gain)<.01,'60/150/16.8 reference target');report.reference.push(measured);
        }
        // Shared cup layer must remain identical; only its initial selection changes.
        const layers=await evaluate(`(()=>{speedReview.setup(0);const g=CoffeeGame,x=document.getElementById('c').getContext('2d'),result=[];for(const style of ['clean','retro']){g.cup3dBridge.setStyle(style);Object.assign(g.state,{tiltX:.22,tiltZ:-.15,sloshX:.1,sloshZ:-.14,amount:.72});g.cup3dBridge.drawCup(x);result.push(g.cup3dBridge.renderer.canvas.toDataURL());}return result;})()`);
        if(version==='before')report.cupLayers=layers;else{assert.ok(layers.every((layer,i)=>layer===report.cupLayers[i]),'both handless cup layer pixels match approved checkpoint');delete report.cupLayers;}
        if(version==='after'){
            report.loops=[];
            for(let level=0;level<4;level++){
                const loop=await evaluate(`(()=>{const g=CoffeeGame;speedReview.setup(${level});const im=g.routes.imageFor('street'),period=(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight,boundary=period*.85;
                    g.render.scenery.scroll=(boundary-.02)/.58;const a=speedReview.paint().pixels;g.render.scenery.scroll=(boundary+.02)/.58;const b=speedReview.paint().pixels;
                    let total=0;for(let i=0;i<a.length;i+=4)for(let ch=0;ch<3;ch++)total+=Math.abs(a[i+ch]-b[i+ch]);
                    return{route:${level+1},meanChannelDifference:total/(900*506*3),canvasFilter:document.getElementById('c').getContext('2d').filter,cssFilter:getComputedStyle(document.getElementById('c')).filter};})()`);
                assert.ok(loop.meanChannelDifference<.7,'continuous wrap, no hard tile gap');assert.equal(loop.canvasFilter,'none');assert.equal(loop.cssFilter,'none');report.loops.push(loop);
            }
        }
        // Re-run the same natural schedules with the original 120 Hz integrator.
        // Align only texture origins for visual comparison, then crop off the HUD.
        const clips=cases.filter(c=>c.version===version&&c.route===0).map(c=>({kind:c.kind,start:c.kind==='CRUISE'?.2:c.state.event.start-.4,seconds:c.kind==='CRUISE'?1.4:2}));
        const film=await evaluate(`new Promise(async(resolve,reject)=>{
            const g=CoffeeGame,clips=${JSON.stringify(clips)},c=document.getElementById('c'),output=document.createElement('canvas');output.width=900;output.height=260;const p=output.getContext('2d');
            speedReview.setup(0);await g.audio.context.resume();const destination=g.audio.context.createMediaStreamDestination();reviewCompressor.connect(destination);
            const stream=output.captureStream(20);destination.stream.getAudioTracks().forEach(t=>stream.addTrack(t));const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'}),chunks=[],trace=[];
            recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onerror=e=>reject(Error(e.error?.message||'Recorder failed'));
            recorder.onstop=()=>{const blob=new Blob(chunks,{type:recorder.mimeType});window.reviewClip=blob;const reader=new FileReader();reader.onload=()=>resolve({data:reader.result.slice(reader.result.indexOf('base64,')+7),bytes:blob.size,trace});reader.readAsDataURL(blob);stream.getTracks().forEach(t=>t.stop());reviewCompressor.disconnect(destination);};
            let index=-1,timer,frames=0;function next(){index++;if(index>=clips.length){clearInterval(timer);recorder.stop();return false;}
                speedReview.setup(0);while(g.state.t+1e-9<clips[index].start)speedReview.step();g.audio.reset();g.render.scenery.scroll=0;frames=0;return true;}
            next();recorder.start();timer=setInterval(()=>{try{for(let i=0;i<6;i++)speedReview.step();g.audio.update(.05);g.render.draw();
                p.clearRect(0,0,900,260);p.drawImage(c,0,125,900,215,0,0,900,215);p.fillStyle='#211b17';p.fillRect(0,215,900,45);p.fillStyle='#ead7b8';p.font='18px Georgia';p.fillText('${version.toUpperCase()} — '+clips[index].kind+' (natural phase; HUD cropped)',18,244);
                trace.push({kind:clips[index].kind,t:g.state.t,speed:g.state.speed,gain:g.render.scenery.driveGain||1,rate:g.render.scenery.scrollRate*.58,engine:g.audio.status.engine});
                if(++frames>=Math.round(clips[index].seconds*20))next();}catch(e){clearInterval(timer);reject(e)}},50);
        })`);
        const bytes=Buffer.from(film.data,'base64');assert.equal(bytes.length,film.bytes);assert.equal(bytes.readUInt32BE(0),0x1a45dfa3);fs.writeFileSync(path.join(out,version+'.webm'),bytes);delete film.data;
        film.playback=await evaluate(`new Promise((resolve,reject)=>{const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(reviewClip);v.onerror=()=>reject(Error('Media decode failed'));v.onloadeddata=async()=>{await v.play();setTimeout(()=>{v.pause();resolve({time:v.currentTime,width:v.videoWidth,height:v.videoHeight,error:v.error?.message||null});URL.revokeObjectURL(v.src);},250)}})`);
        assert.ok(film.playback.time>0);assert.equal(film.playback.width,900);assert.equal(film.playback.error,null);report.videos[version]=film;
        console.log('PASS:',version,'12 natural panorama transform/pixel measurements and decoded HUD-free comparison clip.');
    }
    const old=report.measurements[0].measurements,updated=report.measurements[1].measurements;
    report.comparison=updated.map(a=>{const b=old.find(b=>b.route===a.route&&b.kind===a.kind),ratio=a.pixelsPerSecond/b.pixelsPerSecond;
        assert.ok(ratio>1,'all natural phases move substantially faster');
        return{route:a.route,kind:a.kind,speedBefore:b.speed,speedAfter:a.speed,before:b.pixelsPerSecond,after:a.pixelsPerSecond,ratio,opticalBefore:b.opticalPixels/b.seconds,opticalAfter:a.opticalPixels/a.seconds};});
    await load(origin+'index.html');await evaluate(helpers);
    report.migration=await evaluate(`(()=>{localStorage.setItem('coffee-perspective-v01','forward');localStorage.setItem('coffee-cup-style-v01','retro');return true})()`);
    await load(origin+'index.html');assert.equal(await evaluate('CoffeeGame.perspective.mode'),'side');assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),'retro');
    await evaluate(helpers);await evaluate('speedReview.setup(0);CoffeeGame.render.draw()');await capture('desktop-clean-side');
    report.recoveryWarnings=[];
    for(const speed of [3,8]){
        const recovery=await evaluate(`(()=>{const g=CoffeeGame;speedReview.setup(3);g.state.speed=${speed};g.state.az=0;g.state.chain='BRAKE!';g.physics.newEvent();g.counterbalance.reset();g.counterbalance.update(1/120);
            const text=g.render.text,painted=[];g.render.text=(value,...args)=>{painted.push(String(value));return text(value,...args)};
            try{g.render.draw()}finally{g.render.text=text;}
            return{speed:${speed},kind:g.state.event.kind,reason:g.drivingEvents.lastDecision.reason,keys:g.counterbalance.preparation.keys,warning:document.getElementById('predictiveWarning').textContent,painted};})()`);
        assert.equal(recovery.kind,'FULL THROTTLE!');assert.ok(recovery.keys.includes('A')&&!recovery.keys.includes('D'));assert.ok(recovery.painted.includes('INCOMING: FULL THROTTLE!'));assert.ok(!recovery.painted.some(s=>s.includes('BRAKE!')));
        report.recoveryWarnings.push(recovery);if(speed===3)await capture('low-speed-acceleration-recovery');
    }
    for(const style of ['clean','retro']){
        await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await load(file+'?cupBackend=software');
        const status=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(0);g.cup3dBridge.setStyle('${style}');g.render.draw();return g.cup3dBridge.status})()`);assert.equal(status.renderer.backend,'software');assert.equal(status.failed,false);
    }
    report.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error'||e.method==='Network.responseReceived'&&e.params.response.status>=400);assert.deepEqual(report.errors,[]);
    fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(report,null,2));
    const rows=report.comparison.map(r=>`<tr><td>${r.route}</td><td>${r.kind}</td><td>${r.speedBefore.toFixed(2)} / ${r.speedAfter.toFixed(2)}</td><td>${r.before.toFixed(2)}</td><td>${r.after.toFixed(2)}</td><td>${r.ratio.toFixed(2)}×</td></tr>`).join('');
    const validation=JSON.parse(fs.readFileSync(path.join(out,'validation.json')));
    const referenceRows=['CRUISE','FULL THROTTLE!','BRAKE!'].map(kind=>{const a=report.reference.find(r=>r.version==='after'&&r.kind===kind),b=report.reference.find(r=>r.version==='before'&&r.kind===kind);return`<tr><td>${kind}</td><td>${b.pixelsPerSecond.toFixed(2)}</td><td>${a.pixelsPerSecond.toFixed(2)}</td></tr>`}).join('');
    const sequenceRows=[1,2,3,4].map(route=>{const a=validation.summary.filter(r=>r.version==='after'&&r.route===route),b=validation.summary.filter(r=>r.version==='before'&&r.route===route),sum=(x,k)=>x.reduce((n,r)=>n+r[k],0);return`<tr><td>${route}</td><td>${sum(b,'lowSpeedBrakes')}</td><td>${sum(a,'lowSpeedBrakes')}</td><td>${sum(a,'lowConsecutiveBrakes')}</td><td>${sum(a,'floorFrames')}</td><td>${sum(a,'rejected')}</td></tr>`}).join('');
    fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><title>Faster travel and speed-aware driving</title>
<style>body{background:#211b17;color:#ead7b8;font:16px/1.5 Georgia;margin:24px}a{color:#e7c28b}.videos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}video{width:100%}table{border-collapse:collapse}td,th{border:1px solid #75604b;padding:5px 12px}img{max-width:100%;width:900px}@media(max-width:800px){.videos{grid-template-columns:1fr}}</style>
<h1>Faster travel, natural braking recovery</h1><p><a href="../../index.html">Play root game</a> · <a href="../../docs/speed-aware-driving.md">Implementation, replay differences and manual playtest guide</a></p>
<p>Actual root/checkpoint frames, same seed and corrective input policy, aligned texture origins. Schedules intentionally differ because speed-aware selection changes gameplay. The game HUD is cropped from the videos. Both include their own audio mix; unmute one at a time.</p>
<button onclick="document.querySelectorAll('video').forEach(v=>{v.currentTime=0;v.play()})">Play both from start</button>
<div class="videos"><figure><figcaption>BEFORE: previous travel scale and scheduler</figcaption><video controls muted loop src="before.webm"></video></figure><figure><figcaption>AFTER: faster travel and speed-aware brakes</figcaption><video controls muted loop src="after.webm"></video></figure></div>
<h2>Measured 8 m/s reference fixtures</h2><p>Painted panorama px/s at the 900px logical canvas resolution; active event gain settled. Constant-velocity presentation fixtures isolate the new tuning from scheduler changes.</p><table><tr><th>Condition</th><th>Before px/s</th><th>After px/s</th></tr>${referenceRows}</table>
<h2>Actual natural gameplay phases</h2><p>Transform measurements independently checked by RGB feature tracking over 0.2 s. Physical speeds can differ because schedules changed.</p><table><tr><th>Route</th><th>Phase</th><th>Vehicle m/s before / after</th><th>Before px/s</th><th>After px/s</th><th>Ratio</th></tr>${rows}</table>
<h2>Sequence audit: 32 seeds per route, neutral and corrective inputs</h2><table><tr><th>Route</th><th>Old low-speed brakes</th><th>New low-speed brakes</th><th>New low consecutive brakes</th><th>New braking-at-floor frames</th><th>Replaced brake candidates</th></tr>${sequenceRows}</table>
<p><a href="validation.json">Full event sequences, replay deltas and challenge metrics</a> · <a href="observations.json">Browser measurements</a></p>
${report.captures.map(n=>`<figure><figcaption>${n}</figcaption><img src="${n}.png"></figure>`).join('')}`);
    console.table(report.comparison);console.log('PASS: actual painted-pixel contrast, unchanged cup pixels, safe preferences, software cups, no console/resource errors. Review:',path.join(out,'index.html'));
}finally{if(socket?.readyState===WebSocket.OPEN){await send('Browser.close').catch(()=>{});socket.close();}browser.kill();await new Promise(resolve=>server.close(resolve));}
