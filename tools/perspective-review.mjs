// Real Chrome checks against the root game, with isolated saves; no dependencies.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root=path.resolve('.'),output=path.join(root,'.local-review/side-facing');
fs.mkdirSync(output,{recursive:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-perspective-'));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
    if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required',
    '--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket,id=0;const pending=new Map(),events=[],report={captures:[]};
function send(method,params={}){const n=++id,p=new Promise((resolve,reject)=>pending.set(n,{resolve,reject}));socket.send(JSON.stringify({id:n,method,params}));return p;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function capture(name,canvas=false){const {data}=await send('Page.captureScreenshot',{format:'png',...(canvas?{clip:{x:0,y:0,width:900,height:506,scale:1}}:{})});const bytes=Buffer.from(data,'base64');fs.writeFileSync(path.join(output,name+'.png'),bytes);report.captures.push(name);return bytes;}
async function key(value,down=true){await send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:value,code:value===' '?'Space':value.startsWith('Arrow')?value:'Key'+value.toUpperCase(),windowsVirtualKeyCode:value===' '?32:value.startsWith('Arrow')?{ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[value]:value.toUpperCase().charCodeAt(0)});}
async function click(selector){const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});}
async function load(url){await send('Page.navigate',{url});for(let i=0;i<120;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main`))return;await sleep(50);}throw Error('Game did not load: '+url);}
const pose=()=>evaluate('({x:CoffeeGame.state.tiltX,z:CoffeeGame.state.tiltZ})');
const waitSteps=count=>evaluate(`new Promise((resolve,reject)=>{const end=CoffeeGame.state.t+${count}/120,deadline=performance.now()+20000;function next(){if(CoffeeGame.state.t+1e-9>=end)return resolve();if(CoffeeGame.state.state!=='play'||performance.now()>deadline)return reject(Error('Native simulation stopped'));requestAnimationFrame(next)}next()})`);
// JPEG decode resolution can depend on the first requested draw size. The new
// side-view loop cache draws at intrinsic size, so normalize both candidates'
// decoded inputs before exact Forward comparisons. Source files stay untouched.
const primeStreetImages=()=>evaluate(`(()=>{window.reviewDecodedStreets=[];for(const im of new Set(CoffeeGame.routes.art.flatMap(a=>[a.street,a.fallbackStreet].filter(Boolean)))){const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);reviewDecodedStreets.push(c);}})()`);
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile),'Chrome started');
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id)events.push(m);else{const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    const fileURL=pathToFileURL(path.join(root,'index.html')).href;
    await load(fileURL);await click('#menuStart');await click('#menuActions button');
    await evaluate('CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    await click('#perspective');assert.equal(await evaluate('CoffeeGame.perspective.mode'),'side');
    await key('a');await waitSteps(24);await key('a',false);const a=await pose();assert.ok(a.z>.09&&Math.abs(a.x)<1e-9,'A leans toward vehicle front/screen-left');
    await waitSteps(24);assert.deepEqual(await pose(),a,'native release retains angle');
    await key('w');await waitSteps(18);await key('w',false);const w=await pose();assert.ok(w.x>.06&&w.z===a.z,'W leans away/vehicle-right');
    await key('ArrowRight');await waitSteps(6);await key('ArrowRight',false);assert.ok((await pose()).z<a.z,'right arrow corrects front lean');
    await key('p');assert.equal(await evaluate('CoffeeGame.state.state'),'pause');
    const frozen=await evaluate('JSON.stringify(CoffeeGame.state,(k,v)=>k==="monitorClock"?undefined:v)');await sleep(150);assert.equal(await evaluate('JSON.stringify(CoffeeGame.state,(k,v)=>k==="monitorClock"?undefined:v)'),frozen,'pause freezes physics');
    const pausedPose=await pose();await click('#perspective');assert.deepEqual(await pose(),pausedPose,'toggle preserves retained pose');await click('#perspective');await key('p');
    await key(' ');await key(' ',false);await waitSteps(300);assert.deepEqual(await pose(),{x:0,z:0},'Space centers gradually');
    await key('r');assert.equal(await evaluate('CoffeeGame.perspective.mode'),'side','retry retains perspective');
    await evaluate('CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
    await click('#cupStyle');assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),'clean');
    await click('#motion');await click('#motion');assert.equal(await evaluate('CoffeeGame.state.motion'),2);await click('#motion');
    await click('#mute');assert.equal(await evaluate('CoffeeGame.state.muted'),true);await click('#mute');
    await click('#physicsToggle');assert.equal(await evaluate('CoffeeGame.state.monitorOn'),true);await click('#physicsToggle');
    await capture('native-desktop-side-clean');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true});
    const points=await evaluate(`['left','forward'].map((id,i)=>{const e=document.getElementById(id);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await waitSteps(24);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const touch=await pose();assert.ok(touch.x>.05&&touch.z>.05,'side-facing simultaneous native touch');await waitSteps(18);assert.deepEqual(await pose(),touch,'touch release retention');
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'390px layout has no horizontal overflow');await capture('native-mobile-side-clean');
    await send('Emulation.setTouchEmulationEnabled',{enabled:false});
    report.native={a,w,touch,releaseRetention:true,pause:true,spaceCenter:true,retry:true,settings:true};
    console.log('PASS: offline native keyboard/arrows/Space, retained angles, live toggle, pause/retry, settings and mobile multitouch.');

    // Deterministic rendered fixtures and pixel parity with the actual pre-change
    // game. This hook is limited to visual fixtures; native loop tested above.
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'requestAnimationFrame=fn=>window.reviewFrame=fn;'});
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await load(fileURL);
    await primeStreetImages();
    await evaluate(`CoffeeGame.main.start(0);const st=document.createElement('style');st.textContent='.stage{position:fixed;left:0;top:0;width:900px;height:506px;z-index:9999;border:0}';document.head.append(st);`);
    const current=[];
    for(let level=0;level<4;level++)for(const style of ['retro','clean'])for(const mode of ['forward','side']){
        await evaluate(`(()=>{const g=CoffeeGame;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.perspective.setMode('${mode}');g.counterbalance.setMode('immersive');Object.assign(g.state,{t:.5,tiltX:.22,tiltZ:-.15,sloshX:.10,sloshZ:-.14,amount:.72,ax:0,az:0,ay:0,motion:0});g.render.draw()})()`);
        const name=`route-${level+1}-${mode}-${style}`,bytes=await capture(name,true);if(mode==='forward')current.push({level,style,bytes});
    }
    report.guidance=[];
    for(const style of ['retro','clean']){
        const prep=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(1);g.perspective.setMode('side');g.cup3dBridge.setStyle('${style}');g.counterbalance.setMode('beginner');
            Object.assign(g.state,{next:Infinity,nextTurn:Infinity,event:{kind:'FULL THROTTLE!',start:.4,dur:1.6,force:3},turn:{kind:'RIGHT TURN!',start:.4,dur:1.6,direction:1,radius:25,intensity:1}});
            g.render.draw();return{keys:g.counterbalance.preparation.keys,current:g.counterbalance.recommendation,warning:document.getElementById('predictiveWarning').textContent,frame:g.cup3dBridge.frame()}})()`);
        assert.equal(prep.keys,'WA');assert.equal(prep.current,'');assert.ok(prep.warning.includes('W + A')&&prep.warning.includes('Away'));
        await capture('side-'+style+'-combined-prepare',true);
        const active=await evaluate(`(()=>{const g=CoffeeGame;for(let i=0;i<120;i++){g.physics.step(1/120);g.counterbalance.update(1/120);g.render.updateScenery(1/120);}g.render.draw();return{keys:g.counterbalance.recommendation,target:g.perspective.toView(g.counterbalance.target.x,g.counterbalance.target.z),warningHidden:document.getElementById('predictiveWarning').hidden,feedback:document.getElementById('balanceFeedback').textContent}})()`);
        assert.equal(active.keys,'WA');assert.ok(active.target.x<0&&active.target.z>0);assert.equal(active.warningHidden,true);await capture('side-'+style+'-combined-active',true);
        report.guidance.push({style,prep,active});
    }
    report.spills=[];
    for(const [label,x,z] of [['throttle',0,-.55],['brake',0,.55],['right-turn',-.55,0],['left-turn',.55,0]]){
        const spill=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(0);g.perspective.setMode('side');g.counterbalance.setMode('immersive');Object.assign(g.state,{t:1,next:Infinity,nextTurn:Infinity,sloshX:${x},sloshZ:${z}});g.physics.updateCoffee(1/120);const d=g.state.drops[0];if(!d)throw Error('Expected real spill');
            const c=document.getElementById('c').getContext('2d'),translate=c.translate,positions=[];c.translate=function(...v){positions.push(v);return translate.apply(this,v)};
            const draw=()=>{g.cup3dBridge.drawDrops(c,true);g.cup3dBridge.drawDrops(c,false)};
            let first,last;try{draw();first=positions[0];positions.length=0;d.x+=d.vx*.2;d.y+=d.vy*.2+250*.2*.2;d.vy+=100;d.life-=.2;draw();last=positions[0];}finally{c.translate=translate;}
            const before=JSON.stringify(g.state);g.render.draw();if(JSON.stringify(g.state)!==before)throw Error('Rendering changed physical state');
            return{first,last,view:g.perspective.toView(g.state.sloshX,g.state.sloshZ),amount:g.state.amount}})()`);
        if(spill.view.x>.01)assert.ok(spill.last[0]>spill.first[0],'rightward side-view spill');
        if(spill.view.x<-.01)assert.ok(spill.last[0]<spill.first[0],'leftward side-view spill');
        if(Math.abs(spill.view.x)<.01)assert.equal(spill.last[0],spill.first[0],'near/far spill has no invented sideways speed');
        report.spills.push({label,...spill});await capture('side-spill-'+label,true);
    }
    const baseline=pathToFileURL(path.join(root,'.local-review/checkpoints/before-side-facing-passenger/files/index.html')).href;
    await load(baseline);await primeStreetImages();await evaluate(`CoffeeGame.main.start(0);const st=document.createElement('style');st.textContent='.stage{position:fixed;left:0;top:0;width:900px;height:506px;z-index:9999;border:0}';document.head.append(st);`);
    for(const {level,style,bytes} of current){
        await evaluate(`(()=>{const g=CoffeeGame;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.counterbalance.setMode('immersive');Object.assign(g.state,{t:.5,tiltX:.22,tiltZ:-.15,sloshX:.10,sloshZ:-.14,amount:.72,ax:0,az:0,ay:0,motion:0});g.render.draw()})()`);
        const {data}=await send('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:900,height:506,scale:1}});
        const previousPixels=Buffer.from(data,'base64');
        if(!previousPixels.equals(bytes))fs.writeFileSync(path.join(output,`baseline-forward-${level+1}-${style}.png`),previousPixels);
        // Buffer.deepEqual can exhaust memory formatting a PNG mismatch. Keep
        // exact equality, with a compact failure and a saved comparison image.
        assert.ok(previousPixels.equals(bytes),`Forward pixels preserved: route ${level+1}, ${style}`);
    }
    report.forwardPixelParity={routes:4,styles:2,exact:true};
    console.log('PASS: Forward canvas pixels are identical to the pre-change root game, all four routes/both styles.');
    // HTTP permits alpha readback for a measured window-visibility comparison.
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:0,uploadThroughput:0});
    const httpURL=`http://127.0.0.1:${server.address().port}/index.html`;
    await load(httpURL);await evaluate('CoffeeGame.main.start(0);CoffeeGame.perspective.setMode("side");CoffeeGame.render.draw()');
    report.windows=await evaluate(`(()=>{const g=CoffeeGame,c=document.createElement('canvas');c.width=900;c.height=506;const x=c.getContext('2d');const count=()=>{const d=x.getImageData(0,0,900,506).data;let open=0;for(let y=74;y<337;y++)for(let px=0;px<900;px++)if(d[(y*900+px)*4+3]<32)open++;return{pixels:open,fraction:open/(900*263)}};x.drawImage(g.routes.imageFor('interior'),0,0,900,506);const forward=count();x.clearRect(0,0,900,506);g.sideInterior.draw(x,g.routes.imageFor('interior'));return{forward,side:count()}})()`);
    assert.ok(report.windows.side.pixels>report.windows.forward.pixels*1.7,'broad opposite windows expose more panorama');
    await capture('http-side');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await load(fileURL+'?cupBackend=software');
    report.software=[];
    for(const style of ['retro','clean']){
        const status=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(0);g.perspective.setMode('side');g.cup3dBridge.setStyle('${style}');Object.assign(g.state,{tiltX:.3,tiltZ:-.2,sloshX:.1,sloshZ:-.15,amount:.7});g.render.draw();return g.cup3dBridge.status})()`);
        assert.equal(status.renderer.backend,'software');assert.equal(status.failed,false);report.software.push(status);await capture('side-'+style+'-software');
    }
    report.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error'||e.method==='Network.responseReceived'&&e.params.response.status>=400);
    assert.deepEqual(report.errors,[],'no console/resource errors');
    fs.writeFileSync(path.join(output,'observations.json'),JSON.stringify(report,null,2));
    fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><meta charset="utf-8"><title>Passenger perspective review</title><style>body{background:#211b17;color:#ead7b8;font:16px Georgia;margin:24px}img{max-width:100%;width:900px}figure{margin:24px 0}</style><h1>Passenger perspective — root game</h1>'+report.captures.map(name=>`<figure><figcaption>${name}</figcaption><img src="${name}.png"></figure>`).join(''));
    console.log('PASS: HTTP rendering/assets, no console/resource errors. Window visibility:',JSON.stringify(report.windows));console.log('Review:',path.join(output,'index.html'));
}finally{if(socket?.readyState===WebSocket.OPEN){await send('Browser.close').catch(()=>{});socket.close();}browser.kill();await new Promise(resolve=>server.close(resolve));}
