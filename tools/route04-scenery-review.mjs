// Real Chrome review. Arrival fixture is generated ONLY in ignored local files;
// a test-page URL override installs it without touching production paintings.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {reviewFinishedFraming} from './route04-framing-review.mjs';
const root=path.resolve('.'),out=path.join(root,'.local-review/route04');
const before=path.join(root,'.local-review/checkpoints/before-route04-two-part-scenery/files');
fs.mkdirSync(path.join(out,'fixtures'),{recursive:true});
let optionalAvailable=false;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
 if(name==='favicon.ico'){res.writeHead(204);res.end();return;}
 if(name==='assets/route04-arrival.png'&&!optionalAvailable){res.writeHead(404);res.end();return;}
 const file=path.resolve(name.startsWith('before/')?before:root,name.startsWith('before/')?name.slice(7):name);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-route04-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket,id=0;
const pending=new Map(),errors=[],failed=[],report={checks:[],previews:[],frames:[],sources:{}};
for(const part of ['loop','arrival']){const file=path.join(root,'assets/route04-'+part+'.png');if(fs.existsSync(file))report.sources[part]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
function send(method,params={}){return new Promise((resolve,reject)=>{
 const n=++id,t=setTimeout(()=>{pending.delete(n);reject(Error('Timed out '+method));},30000);
 pending.set(n,{resolve:r=>{clearTimeout(t);resolve(r);},reject:e=>{clearTimeout(t);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));
});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(old=false,offline=false){
 const url=offline?pathToFileURL(path.join(root,'index.html')).href:origin+(old?'before/':'')+'index.html';await send('Page.navigate',{url});
 for(let i=0;i<250;i++){
  if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)&&CoffeeGame.routes.art.every(a=>[a.street,a.interior,a.cup,a.fallbackStreet].filter(Boolean).every(im=>CoffeeGame.assets.ready(im)))&&CoffeeGame.minimap.artworkReady`))return;
  await sleep(40);
 }throw Error('Load timeout '+url);
}
async function view(width,height,mobile=false){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});}
async function capture(name){const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));report.previews.push(name+'.png');}
const fixture=(level=3,style='clean',light=true)=>`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});
 Object.assign(s,{t:11,amount:.8,tiltX:.1,tiltZ:-.1,sloshX:.03,sloshZ:-.05,ax:0,az:0,ay:0,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});
 Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});g.counterbalance.update(1/120);g.presentation.fit();g.render.draw();return document.getElementById('c').toDataURL()})()`;
const picture=t=>`(()=>{const g=CoffeeGame;g.state.t=${t};g.render.scenery.scroll=${t}*60/.58;g.render.scenery.velocity=60;g.deliveryScenery.update(g.render.scenery);g.render.draw();return g.deliveryScenery.frame(g.render.scenery)})()`;
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<120&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile),'Chrome started');
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.loadingFailed')failed.push(m.params);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push(m.params.response.url);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
 await new Promise((r,j)=>{socket.addEventListener('open',r);socket.addEventListener('error',j);});
 for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);await send('Page.bringToFront');
 const clock=await send('Page.addScriptToEvaluateOnNewDocument',{source:'requestAnimationFrame=()=>{};'});
 await view(1440,900);const baseline=new Map();
 for(const old of [true,false]){
  await load(old);
  for(let level=0;level<4;level++)for(const style of ['clean','retro'])for(const light of [false,true]){
   const key=[level,style,light].join('-'),png=await evaluate(fixture(level,style,light));
   if(old)baseline.set(key,png);else if(png!==baseline.get(key)){
    fs.writeFileSync(path.join(out,'mismatch-current-'+key+'.png'),Buffer.from(png.split(',')[1],'base64'));
    fs.writeFileSync(path.join(out,'mismatch-before-'+key+'.png'),Buffer.from(baseline.get(key).split(',')[1],'base64'));
    assert.fail('exact original scene/fallback '+key+'; images saved for inspection');
   }
  }
 }
 await capture('production-fallback');report.checks.push('16 pixel-identical fallback/other-route fixtures: all routes, cups and lighting');
 // Synthetic geometry labels make the one-shot gate easy to identify. This is
 // a renderer test plate, not proposed artwork or a replacement source file.
 const png=await evaluate(`(()=>{const c=document.createElement('canvas');c.width=2172;c.height=1024;const x=c.getContext('2d');
  const sky=x.createLinearGradient(0,0,0,920);sky.addColorStop(0,'#809bb3');sky.addColorStop(1,'#e3c5a0');x.fillStyle=sky;x.fillRect(0,0,2172,1024);
  x.fillStyle='#6c7656';for(let n=0;n<12;n++){x.beginPath();x.arc(n*210,780,120,0,7);x.fill();}
  x.fillStyle='#d1c5ae';x.fillRect(80,710,1000,200);x.fillStyle='#7d7061';for(let n=0;n<9;n++)x.fillRect(110+n*100,760,45,70);
  const gate=2172*.455;x.fillStyle='#a79880';x.fillRect(gate-220,740,440,170);x.fillStyle='#263b43';x.fillRect(gate-170,790,340,120);
  x.fillStyle='#e8d8b6';x.fillRect(gate-250,710,500,80);x.fillStyle='#293031';x.font='bold 28px sans-serif';x.textAlign='center';x.fillText('UM MATINA — ARRIVAL FIXTURE',gate,758);
  x.fillStyle='#b3a68e';x.fillRect(1500,560,550,30);x.fillRect(1540,590,22,320);x.fillRect(1980,590,22,320);
  x.fillStyle='#a89c85';x.fillRect(0,910,2172,12);x.fillStyle='#484650';x.fillRect(0,922,2172,102);
  x.fillStyle='#dfd8b4';for(let n=0;n<10;n++)x.fillRect(n*250+60,952,110,8);
  x.fillStyle='#fff';x.textAlign='left';x.font='30px sans-serif';x.fillText('TEMPORARY TEST PLATE — NOT FINAL PAINTING',70,1000);return c.toDataURL()})()`);
 fs.writeFileSync(path.join(out,'fixtures/route04-arrival.png'),Buffer.from(png.split(',')[1],'base64'));
 const override=await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{...d,set(v){d.set.call(this,v==='assets/route04-arrival.png'?'.local-review/route04/fixtures/route04-arrival.png':v)}})})()`});
 await load();assert.equal(await evaluate('CoffeeGame.deliveryScenery.ready()'),true);await evaluate(fixture());
 for(const time of [0,42.999,43,43.1,46,49,52,54.999,55,80]){
  const f=await evaluate(picture(time));report.frames.push({time,...f});if([0,43,46,49,52,55].includes(time))await capture('fixture-'+String(time).replace('.','-'));
 }
 assert.ok(report.frames.every(f=>f.active));for(const f of report.frames.slice(-2))assert.ok(Math.abs(f.x-f.endX)<1e-9);
 await evaluate(`window.streetPixels=()=>{const c=document.getElementById('c'),x=c.getContext('2d');x.clearRect(0,0,900,506);CoffeeGame.render.drawStreet();return Array.from(x.getImageData(0,0,900,506).data)};`);
 for(const boundary of [43,54.75,55]){
  await evaluate(fixture());
  await evaluate(picture(boundary-1e-6));const a=await evaluate('streetPixels()');await evaluate(picture(boundary+1e-6));const b=await evaluate('streetPixels()');
  let max=0,sum=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);max=Math.max(max,d);sum+=d;}
  // At 43 the same fractional phase switches from a repeating pattern to an
  // opaque finite image. Chrome's two samplers can differ by <=5/255, without
  // any positional jump. Keep the terminal boundary's original stricter guard.
  const limit=boundary===43?{mean:.12,max:5}:{mean:.02,max:2};
  assert.ok(sum/a.length<limit.mean&&max<=limit.max,'continuous boundary '+boundary+': '+JSON.stringify({mean:sum/a.length,max}));
  (report.handoffs??=[]).push({time:boundary,mean:sum/a.length,max});report.checks.push('position-continuous handoff at '+boundary+' s');
 }
 await evaluate(picture(55));const atEnd=await evaluate('streetPixels()');await evaluate(picture(1000));assert.deepEqual(await evaluate('streetPixels()'),atEnd,'arrival never wraps or reveals commercial layer after completion');
 for(const motion of [1,2]){
  await evaluate(fixture());await evaluate('CoffeeGame.state.motion='+motion);await evaluate(picture(49));await capture(motion===1?'minimal-transition':'still-transition');
  const end=await evaluate(picture(55));assert.equal(end.alpha,1);assert.ok(Math.abs(end.x-end.endX)<1e-9);
 }
 await evaluate('CoffeeGame.state.motion=0');await evaluate(fixture());await evaluate(picture(55));
 await evaluate(`CoffeeGame.state.save={unlocked:3,best:[.9,.9,.9,.9]};CoffeeGame.endings.finish();CoffeeGame.endings.showEnding()`);
 assert.equal(await evaluate('CoffeeGame.story.status.scene'),'ending-A');assert.ok(await evaluate('document.getElementById("storyBackground").src.includes("route04-arrival.png")'));await capture('ending-campus-fixture');
 report.checks.push('one opaque road strip and campus, shared scrolling in all modes, unchanged grade A ending on arrival backdrop');
 // Both partial and broken image pairs retain the exact old Route 04 frame.
 await evaluate('CoffeeGame.story.cancel();window.arrival=CoffeeGame.routes.art[3].delivery.arrival;CoffeeGame.routes.art[3].delivery.arrival=new Image()');
 assert.equal(await evaluate(fixture()),baseline.get('3-clean-true'),'loading pair fallback');
 await evaluate(`CoffeeGame.routes.art[3].delivery.arrival.src='missing-route04-fixture.png';new Promise(r=>CoffeeGame.routes.art[3].delivery.arrival.onerror=r)`);
 assert.equal(await evaluate(fixture()),baseline.get('3-clean-true'),'failed pair fallback');
 await evaluate('CoffeeGame.routes.art[3].delivery.arrival=arrival');
 report.checks.push('pending/failed optional arrival retains pixel-identical original street-6.jpg');
 // If the painter supplies an arrival while work is underway, review it too.
 if(report.sources.arrival){
  optionalAvailable=true;await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:override.identifier});await load();
  assert.equal(await evaluate('CoffeeGame.deliveryScenery.ready()'),true);await evaluate(fixture());
  for(const t of [43,46,49,52,55]){await evaluate(picture(t));await capture('supplied-'+t);}
  report.framing=await reviewFinishedFraming(evaluate,capture,(name,data)=>fs.writeFileSync(path.join(out,name),Buffer.from(data,'base64')));
  report.checks.push('sign lettering clears both cup styles, sampled tilt/bump/camera extremes and pillars; 543 continuous gap-free approach frames');
  const completed=await evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(3);g.cup3dBridge.setStyle('clean');s.motion=0;s.save={unlocked:3,best:[.9,.9,.9,.9]};let steps=0,settled=null;const frames=[];
   while(s.state==='play'&&steps++<7000){const target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);
    s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);
    if(!settled&&s.t>=54.75)settled={time:s.t,gate:g.deliveryScenery.frame(g.render.scenery).gate,state:s.state,panelHidden:document.getElementById('panel').hidden};
    if(s.t>=43&&(steps%8===0||s.state==='end')){g.render.draw();frames.push({time:s.t,picture:document.getElementById('c').toDataURL('image/jpeg',.82)});}}
   g.render.draw();return{time:s.t,amount:s.amount,state:s.state,frame:g.deliveryScenery.frame(g.render.scenery),settled,frames}})()`);
  report.gameplay=[];for(let i=0;i<completed.frames.length;i++){const f=completed.frames[i],file='gameplay-'+String(i).padStart(3,'0')+'.jpg';fs.writeFileSync(path.join(out,file),Buffer.from(f.picture.split(',')[1],'base64'));report.gameplay.push({file,time:f.time});}delete completed.frames;
  assert.ok(completed.time>=55&&completed.amount>=.4&&completed.state==='end','successful full route reaches campus');
  assert.ok(completed.settled.panelHidden&&completed.settled.state==='play'&&Math.abs(completed.settled.gate-735)<1e-9&&completed.time-completed.settled.time>=.24,'gate holds before the overlay');
  assert.ok(Math.abs(completed.frame.gate-735)<1e-9);assert.ok(completed.frame.terminalScroll!==null);report.completed=completed;await capture('supplied-completed-result');
  await evaluate('CoffeeGame.endings.showEnding()');assert.ok(await evaluate('document.getElementById("storyBackground").src.endsWith("/assets/route04-arrival.png")'));await capture('supplied-ending');
  report.checks.push('finished paintings, equal half-scale despite different widths, measured gate framed at X=735 in upper right window');
  report.checks.push('full successful 55-second Route 04 simulation, terminal gate held behind result, same campus in existing ending');
 }
 // Offline file://; synthetic test plate stays outside assets/.
 for(const [name,width,height,mobile]of [['desktop',1440,900,false],['portrait',390,844,true],['landscape',844,390,true]]){
  await view(width,height,mobile);await load(false,true);assert.equal(await evaluate('CoffeeGame.deliveryScenery.ready()'),true);
  await evaluate('CoffeeGame.main.start(3);CoffeeGame.state.motion=0;CoffeeGame.state.t=43;CoffeeGame.deliveryScenery.update(CoffeeGame.render.scenery)');await evaluate(picture(55));await capture('offline-arrival-'+name);
  const aspect=await evaluate('(()=>{const r=document.getElementById("c").getBoundingClientRect();return r.width/r.height})()');assert.ok(Math.abs(aspect-900/506)<.001);
 }
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:clock.identifier});await view(1440,900);await load(false,true);
 await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await sleep(200);
 await evaluate('CoffeeGame.main.start(3);CoffeeGame.state.t=42.8');
 for(let i=0;i<80;i++){if(await evaluate('CoffeeGame.state.t>43'))break;await sleep(50);}
 assert.ok(await evaluate('CoffeeGame.state.t>43'),'native animation crosses transition');const f=await evaluate('CoffeeGame.deliveryScenery.frame(CoffeeGame.render.scenery)');assert.ok(f.u>0);
 // The monitor's wall-clock refresh intentionally continues while paused.
 // Every physical/persistent value and the complete road pose must stay exact.
 const pausedSnapshot='JSON.stringify([Object.fromEntries(Object.entries(CoffeeGame.state).filter(([key])=>key!=="monitorClock")),CoffeeGame.deliveryScenery.frame(CoffeeGame.render.scenery)])';
 await evaluate('CoffeeGame.presentation.pause()');const held=await evaluate(pausedSnapshot);await sleep(180);assert.equal(await evaluate(pausedSnapshot),held);
 await evaluate('CoffeeGame.presentation.resume()');await sleep(100);assert.ok(await evaluate('CoffeeGame.state.t')>43);
 report.checks.push('offline desktop/portrait/landscape fitting; native animation crosses 43 s, pause freezes and Resume continues');
 report.errors=errors;report.expectedMissing=failed.filter(x=>typeof x==='string'&&/route04-arrival\.png|missing-route04-fixture\.png/.test(x));report.unexpected=failed.filter(x=>!report.expectedMissing.includes(x));
 assert.equal(errors.length,0,'JavaScript errors');assert.equal(report.unexpected.length,0,'unexpected resource errors');
 for(const [part,hash]of Object.entries(report.sources))assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'assets/route04-'+part+'.png'))).digest('hex'),hash,'original painting unchanged '+part);
 fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Route 04 scenery review</title><style>body{background:#171310;color:#ead7b4;font:16px/1.6 system-ui;margin:24px}a{color:#e0c394}img{max-width:100%;max-height:800px}figure{margin:0 0 30px}</style><h1>Route 04 — continuous road review</h1><p>Finished original paintings, joined as one opaque road. The synthetic fixture is confined to this isolated browser check. <a href="browser.json">Measurements</a> · <a href="../../index.html">Actual root game</a></p>${report.previews.map(name=>`<figure><figcaption>${name}</figcaption><a href="${name}"><img src="${name}" loading="lazy"></a></figure>`).join('')}`);
 if(report.framing)fs.appendFileSync(path.join(out,'index.html'),`<h2>Continuous 43–55 second approach</h2><p>Finished paintings, 15 rendered frames per second. Plays once; Replay starts the review again.</p><button id="approachPlay">Play approach</button><img id="approachFrame" src="${report.framing.sequence[0].file}"><script>const frames=${JSON.stringify(report.framing.sequence)},button=document.getElementById('approachPlay'),picture=document.getElementById('approachFrame');let playing=false;button.onclick=()=>{if(playing)return;playing=true;button.disabled=true;const start=performance.now();function tick(now){const i=Math.min(frames.length-1,Math.floor((now-start)*15/1000));picture.src=frames[i].file;if(i<frames.length-1)requestAnimationFrame(tick);else{playing=false;button.disabled=false;button.textContent='Replay approach'}}requestAnimationFrame(tick)}</script>`);
 console.log(JSON.stringify({checks:report.checks,previews:report.previews.length,clearance:report.framing?.clearance,motion:report.framing?.motion,errors:errors.length,unexpected:report.unexpected.length},null,2));
}finally{socket?.close();browser.kill();server.close();}
