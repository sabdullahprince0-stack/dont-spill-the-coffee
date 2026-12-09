// Actual root game: before/after layouts, native fullscreen and frozen-state checks.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {assertPresentationSources, approvedControls, approvedRoutes} from './presentation-baseline.mjs';
assertPresentationSources();
const root=path.resolve('.'),out=path.join(root,'.local-review/fullscreen');
const before=path.join(out,'before/files');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
 if(name==='favicon.ico'){res.writeHead(204);res.end();return;}
 const old=name.startsWith('before/'),relative=old?name.slice(7):name;
 const backup=path.resolve(before,relative),file=old&&fs.existsSync(backup)?backup:path.resolve(root,relative);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const approved=old&&relative==='js/cup-controls.js'?approvedControls:old&&relative==='js/routes.js'?approvedRoutes:null;
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream'});res.end(approved??fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-fullscreen-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket,id=0;
const pending=new Map(),errors=[],requests=[],report={layouts:[],previews:[],checks:[]};
const nativeOnly=process.argv.includes('--native-only');
function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>{pending.delete(n);reject(Error('Timed out '+method));},30000);pending.set(n,{resolve:r=>{clearTimeout(t);resolve(r);},reject:e=>{clearTimeout(t);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(old=false,offline=false){
 const url=offline?pathToFileURL(path.join(root,'index.html')).href:origin+(old?'before/':'')+'index.html';
 await send('Page.navigate',{url});
 for(let i=0;i<250;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.routes.art.every(a=>CoffeeGame.assets.ready(a.street)&&CoffeeGame.assets.ready(a.interior))&&CoffeeGame.minimap.artworkReady`))return;await sleep(40);}throw Error('Load timeout');
}
async function capture(name){await sleep(180);const result=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(result.data,'base64'));report.previews.push(name+'.png');}
async function click(selector){const p=await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});}
async function key(key,code,number,modifiers=0){for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:number,nativeVirtualKeyCode:number,modifiers});}
const fixture=(level=1,style='clean',light=true)=>`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});for(let i=0;i<45;i++)g.counterbalance.update(1/120);g.presentation?.fit();g.render.draw();return document.getElementById('c').toDataURL()})()`;
const snapshot=`JSON.stringify(Object.fromEntries(['t','amount','tiltX','tiltZ','tiltVX','tiltVZ','sloshX','sloshZ','sloshVX','sloshVZ','speed','dist','ax','az','ay','event','bumpEvent','turn','drops','save','turnRandomState','next','nextTurn','hold'].map(k=>[k,CoffeeGame.state[k]])))`;
async function frozen(label){const a=await evaluate(snapshot);await sleep(220);assert.equal(await evaluate(snapshot),a,label);}
async function geometry(){return evaluate(`(()=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
 const g=CoffeeGame;return{canvas:rect('c'),host:rect('viewportBox'),root:rect('game'),hud:rect('gameHud'),guidance:rect('guidanceDeck'),map:rect('minimap'),controls:g.presentation.status.controls,
  layout:document.getElementById('game').getAttribute('data-layout'),viewport:[innerWidth,innerHeight],pixelSize:[document.getElementById('c').width,document.getElementById('c').height],
  buttons:['forward','backward','left','right','centerCup'].map(id=>({id,...rect(id)}))}})()`);}
function contained(r,w,h,label){assert.ok(r.x>=-.1&&r.y>=-.1&&r.right<=w+.1&&r.bottom<=h+.1,label+': '+JSON.stringify(r));}
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let n=0;n<120&&!fs.existsSync(portFile);n++)await sleep(100);assert.ok(fs.existsSync(portFile));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.loadingFailed')requests.push(m.params);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)requests.push(m.params.response.url);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
 await new Promise((r,j)=>{socket.addEventListener('open',r);socket.addEventListener('error',j);});
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 const hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.nativeFrame=requestAnimationFrame.bind(window);requestAnimationFrame=fn=>window.reviewFrame=fn;'});
 const sizes=[['desktop',1440,900,false],['widescreen',1920,1080,false],['ultrawide',2560,1080,false],['laptop',1366,768,false],['short-laptop',1280,600,false],['mobile',390,844,true],['small-mobile',320,568,true],['tablet',768,1024,true],['mobile-landscape',844,390,true],['short-mobile-landscape',568,320,true]];
 if(!nativeOnly){
 const oldPixels=new Map();
 for(const old of [true,false]){
  for(const [name,width,height,mobile] of sizes){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});await load(old);const png=await evaluate(fixture());
   if(old)oldPixels.set(name,png);else{assert.equal(png,oldPixels.get(name),'unchanged game pixels '+name);const layout=await geometry();
    assert.ok(Math.abs(layout.canvas.w*506/900-layout.canvas.h)<.02,'uniform scaling '+name+': '+JSON.stringify(layout));assert.deepEqual(layout.pixelSize,[900,506]);
    contained(layout.canvas,width,height,name+' canvas');contained(layout.hud,width,height,name+' menu');contained(layout.map,width,height,name+' minimap');contained(layout.guidance,width,height,name+' guidance');
    assert.ok(layout.canvas.x>=layout.host.x-.1&&layout.canvas.y>=layout.host.y-.1&&layout.canvas.right<=layout.host.right+.1&&layout.canvas.bottom<=layout.host.bottom+.1,'no host clipping '+name);
    if(mobile)for(const b of layout.buttons){contained(b,width,height,name+' '+b.id);assert.ok(b.w>=44&&b.h>=44,name+' touch target '+b.id);}
    report.layouts.push({name,...layout});
   }
   await capture((old?'before-':'after-')+name);
  }
 }
 report.checks.push('10 before/after layouts with identical canvas pixels, full uncropped aspect, safe control/map/menu/guidance bounds');
 console.log('PASS: 10 viewport comparisons and geometry.');
 for(const [name,width,height,mobile] of [['desktop',1440,900,false],['mobile',390,844,true],['short-mobile-landscape',568,320,true]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});await load();await evaluate(fixture());
  await evaluate(`CoffeeGame.state.event={kind:'FULL THROTTLE!',start:11.6,dur:1,force:3.2};CoffeeGame.counterbalance.syncPreparation();CoffeeGame.render.draw();CoffeeGame.presentation.fit()`);
  const g=await geometry();contained(g.guidance,width,height,name+' full warning');contained(g.map,width,height,name+' warning map');
  assert.ok(g.canvas.y>=g.host.y-.1&&g.canvas.bottom<=g.host.bottom+.1,'warning leaves full frame visible '+name);
  if(name==='short-mobile-landscape')assert.ok(g.guidance.y>=g.map.bottom-1,'warning does not cover map');
  await capture('warning-'+name);
 }
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await send('Emulation.setTouchEmulationEnabled',{enabled:false});await load();
 // Both cups and every route/lighting fixture retain exact game pixels.
 const pixels=new Map();for(const old of [true,false]){await load(old);for(let route=0;route<4;route++)for(const style of ['clean','retro'])for(const light of [false,true]){const k=[route,style,light].join('-'),p=await evaluate(fixture(route,style,light));if(old)pixels.set(k,p);else assert.equal(p,pixels.get(k),k);}}
 report.checks.push('16 exact canvas pixel fixtures: four routes, both cups and both lighting settings');
 await key('Escape','Escape',27);assert.equal(await evaluate('CoffeeGame.state.state'),'pause');await frozen('pause freezes delivery');await capture('pause-home');
 assert.equal(await evaluate('document.activeElement.id'),'pauseResume');
 await key('Tab','Tab',9,8);assert.equal(await evaluate('document.activeElement.id'),'menuBack');await key('Tab','Tab',9);assert.equal(await evaluate('document.activeElement.id'),'pauseResume');
 await click('#pauseSettingsOpen');await frozen('settings freeze delivery');await capture('pause-settings');
 for(const id of ['motion','cupStyle','environmentLighting','minimapToggle','mute','sloshGuide','passengerToggle']){await click('#'+id);await frozen('setting '+id);}
 await click('#pauseSettingsBack');await click('#pauseResume');assert.equal(await evaluate('CoffeeGame.state.state'),'play');
 report.checks.push('Escape pause, focus trap, Resume and all gameplay settings');
 }
 // Override the browser's actual env(safe-area-inset-*) values, not mock CSS.
 for(const [name,width,height,insets] of [['notched-portrait',390,844,{top:44,bottom:34,left:0,right:0}],['notched-landscape',844,390,{top:0,bottom:21,left:44,right:44}]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await send('Emulation.setSafeAreaInsetsOverride',{insets});await load();await evaluate(fixture());
  // The earlier settings test deliberately saved Minimap: off. This fixture
  // measures visible controls/map inside the safe area, so enable both first.
  await evaluate('CoffeeGame.minimap.setEnabled(true);if(!CoffeeGame.presentation.status.controls)CoffeeGame.presentation.toggleControls();CoffeeGame.presentation.fit()');
  const g=await geometry();
  for(const r of [g.canvas,g.hud,g.map,...g.buttons])assert.ok(r.x>=insets.left-.1&&r.y>=insets.top-.1&&r.right<=width-insets.right+.1&&r.bottom<=height-insets.bottom+.1,name+' safe region: '+JSON.stringify(r));
  await capture(name);
 }
 await send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:0,left:0,right:0}});
 report.checks.push('actual safe-area env overrides: portrait notch/home indicator and landscape side notches');
 // Re-enable the true animation loop for wall-time, resize and fullscreen tests.
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});await load();
 await evaluate('CoffeeGame.main.start(1)');await sleep(100);await click('#gamePause');
 await key(' ','Space',32);assert.equal(await evaluate('CoffeeGame.state.state'),'play','Space activates focused Resume');
 await click('#gamePause');await frozen('native loop paused');
 report.checks.push('Space activates focused pause buttons without centering the paused cup');
 if(nativeOnly){await capture('pause-home');await click('#pauseSettingsOpen');await capture('pause-settings');await click('#pauseSettingsBack');}
 await evaluate(`Object.assign(CoffeeGame.state,{tiltX:.31,tiltZ:-.22,amount:.73});window.beforeResume=${snapshot}`);
 await click('#pauseResume');
 await evaluate(`window.beforeViewport=${snapshot};addEventListener('resize',()=>window.atViewport=${snapshot},{once:true})`);
 await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await sleep(150);
 assert.equal(await evaluate('CoffeeGame.state.state'),'pause');assert.equal(await evaluate(snapshot),await evaluate('atViewport'));await frozen('resizing has no catch-up time');
 report.checks.push('native-loop resize auto-pauses without time/coffee/angle/state changes after the event');
 await click('#pauseResume');
 await evaluate(`window.nativeRequest=document.documentElement.requestFullscreen;document.documentElement.requestFullscreen=function(...args){const p=nativeRequest.apply(this,args);p.catch(e=>window.fullscreenError={name:e.name,message:e.message});return p};document.getElementById('gameFullscreen').addEventListener('click',()=>window.atFullscreen=${snapshot},{capture:true,once:true})`);
 await click('#gameFullscreen');await sleep(200);
 report.nativeFullscreen=await evaluate('!!document.fullscreenElement');
 console.log('FULLSCREEN',await evaluate('({native:!!document.fullscreenElement,enabled:document.fullscreenEnabled,error:window.fullscreenError,active:navigator.userActivation.isActive,focus:document.hasFocus(),state:CoffeeGame.state.state,status:document.getElementById("fullscreenStatus").textContent,button:document.getElementById("gameFullscreen").disabled})'));
 assert.equal(report.nativeFullscreen,true,'native Fullscreen API entered');
 assert.equal(await evaluate(snapshot),await evaluate('atFullscreen'));await frozen('enter fullscreen freezes delivery');await capture('native-fullscreen-paused');
 await click('#pauseResume');await sleep(90);await key('Escape','Escape',27);await sleep(100);
 report.escapeExitedFullscreen=await evaluate('!document.fullscreenElement');
 if(!report.escapeExitedFullscreen)await evaluate('document.exitFullscreen()');
 await sleep(100);assert.equal(await evaluate('CoffeeGame.state.state'),'pause');await frozen('fullscreen exit stays paused');
 report.checks.push('trusted Fullscreen button enters native API; Escape/exit returns to pause without changing delivery');
 await click('#pauseSettingsOpen');await click('#pauseSettingsBack');
 await evaluate('Object.defineProperty(document,"fullscreenEnabled",{configurable:true,value:false});CoffeeGame.presentation.enter()');
 assert.equal(await evaluate('document.getElementById("pauseFullscreen").disabled'),true);await frozen('unavailable fullscreen leaves immersive view paused');
 await evaluate('Object.defineProperty(document,"fullscreenEnabled",{configurable:true,value:true});document.documentElement.requestFullscreen=()=>Promise.reject(new Error("Review denial"));CoffeeGame.presentation.enter();CoffeeGame.presentation.pause()');
 await click('#pauseFullscreen');await sleep(100);assert.ok(await evaluate('document.getElementById("fullscreenStatus").textContent.includes("Immersive")'));await frozen('denied fullscreen leaves state intact');
 report.checks.push('unavailable and rejected native fullscreen retain immersive view safely');
 await evaluate('CoffeeGame.presentation.confirmMainMenu()');await click('#pauseConfirmYes');assert.equal(await evaluate('CoffeeGame.state.state'),'menu');
 // Native file:// with networking disabled and real touch activation.
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await load(false,true);
 await evaluate('CoffeeGame.main.start(0)');
 const touch=await evaluate('(()=>{const r=document.getElementById("forward").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...touch,id:1}]});await sleep(100);assert.equal(await evaluate('CoffeeGame.state.keys.forward'),true);
 await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await click('#gamePause');await frozen('offline mobile pause');await capture('offline-mobile-paused');
 await click('#pauseFullscreen');await sleep(150);report.offlineNativeFullscreen=await evaluate('!!document.fullscreenElement');await frozen('file fullscreen entry or rejection preserves paused delivery');
 if(report.offlineNativeFullscreen)await evaluate('document.exitFullscreen()');
 await click('#pauseResume');assert.equal(await evaluate('CoffeeGame.state.state'),'play');
 report.checks.push('offline file:// immersive layout, native touch input, pause and resume');
 report.errors=errors;report.failedRequests=requests;assert.equal(errors.length,0);assert.equal(requests.length,0);
 fs.writeFileSync(path.join(out,nativeOnly?'native-browser.json':'browser.json'),JSON.stringify(report,null,2));
 if(!nativeOnly){
 const pairs=sizes.map(([name])=>`<article><h2>${name}</h2><div class="pair"><figure><figcaption>Before</figcaption><a href="before-${name}.png"><img src="before-${name}.png" loading="lazy"></a></figure><figure><figcaption>Immersive</figcaption><a href="after-${name}.png"><img src="after-${name}.png" loading="lazy"></a></figure></div></article>`).join('');
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fullscreen review</title><style>body{background:#171310;color:#ead7b4;font:15px/1.6 system-ui;margin:24px}a{color:#e0c394}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}figure{margin:0}img{max-width:100%;max-height:720px}h2{font-size:20px}@media(max-width:650px){.pair{grid-template-columns:1fr}}</style><h1>Immersive gameplay review</h1><p>Actual root game, unchanged 900×506 canvas. <a href="browser.json">Measured checks</a> · <a href="../../index.html">Play</a></p>${pairs}<h2>Pause / fullscreen</h2>${report.previews.filter(n=>!n.startsWith('before-')&&!n.startsWith('after-')).map(n=>`<figure><figcaption>${n}</figcaption><a href="${n}"><img src="${n}"></a></figure>`).join('')}`);
 }
 console.log(JSON.stringify({layouts:report.layouts.length,previews:report.previews.length,checks:report.checks,nativeFullscreen:report.nativeFullscreen,offlineNativeFullscreen:report.offlineNativeFullscreen,escapeExitedFullscreen:report.escapeExitedFullscreen,errors:errors.length,failedRequests:requests.length},null,2));
}finally{socket?.close();browser.kill();server.close();}
