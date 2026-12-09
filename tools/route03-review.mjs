// Current four-route panorama review: real Chrome, native gameplay and offline assets.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {assertPresentationSources, approvedControls} from './presentation-baseline.mjs';
assertPresentationSources();
const root=path.resolve('.'),out=path.join(root,'.local-review/route03'),before=path.join(out,'before/files');
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
 if(name==='favicon.ico'){res.writeHead(204);res.end();return;}
 const old=name.startsWith('before/'),relative=old?name.slice(7):name;
 const backup=path.resolve(before,relative),file=old&&fs.existsSync(backup)?backup:path.resolve(root,relative);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream'});res.end(old&&relative==='js/cup-controls.js'?approvedControls:fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-route03-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket,id=0;const pending=new Map(),errors=[],failed=[];
const report={previews:[],unchangedFixtures:[],loops:[],checks:[],gameplay:[]};
function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>{pending.delete(n);reject(Error('Timed out: '+method));},30000);pending.set(n,{resolve:r=>{clearTimeout(t);resolve(r);},reject:e=>{clearTimeout(t);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(old=false,offline=false){
 const url=offline?pathToFileURL(path.join(root,'index.html')).href:origin+(old?'before/':'')+'index.html';await send('Page.navigate',{url});
 for(let i=0;i<250;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.routes.art.every(a=>[a.street,a.interior,a.cup,a.fallbackStreet].filter(Boolean).every(im=>CoffeeGame.assets.ready(im)))&&CoffeeGame.minimap.artworkReady`))return;await sleep(40);}throw Error('Load timeout');
}
async function view(width,height,mobile=false){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});}
async function capture(name){await sleep(180);const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));report.previews.push(name+'.png');}
async function click(selector){const point=await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});}
const fixture=(level,style='clean',light=true)=>`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});for(let i=0;i<45;i++)g.counterbalance.update(1/120);g.presentation.fit();g.render.draw();return document.getElementById('c').toDataURL()})()`;
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<120&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.loadingFailed')failed.push(m.params);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push(m.params.response.url);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
 await new Promise((r,j)=>{socket.addEventListener('open',r);socket.addEventListener('error',j);});
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Page.bringToFront');
 const hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:'requestAnimationFrame=()=>{};'});
 await view(1440,900);const pixels=new Map();
 for(const old of [true,false]){
  await load(old);
  for(let route=0;route<4;route++)for(const style of ['clean','retro'])for(const light of [false,true]){
   const key=[route,style,light].join('-'),png=await evaluate(fixture(route,style,light));
   if(old)pixels.set(key,png);else if(route!==2){assert.equal(png,pixels.get(key),'untouched route '+key);report.unchangedFixtures.push(key);}
  }
 }
 console.log('PASS: 12 pixel-identical fixtures for Routes 01, 02 and 04.');
 await evaluate(fixture(2));await capture('highway-clean-fixture');
 await evaluate(fixture(2,'retro'));await capture('highway-retro-fixture');
 await evaluate(fixture(2));
 const custom=await evaluate('document.getElementById("c").toDataURL()');
 await evaluate(`window.savedTint=CoffeeGame.routes.art[2].tint;CoffeeGame.routes.art[2].tint='rgba(0,0,0,1)';CoffeeGame.render.draw()`);
 assert.equal(await evaluate('document.getElementById("c").toDataURL()'),custom,'custom art bypasses additional tint');
 await evaluate('CoffeeGame.routes.art[2].tint=savedTint');
 // Both pending loading and a real failed image retain the original full scene.
 await evaluate('window.customStreet=CoffeeGame.routes.art[2].street;CoffeeGame.routes.art[2].street=new Image()');
 assert.equal(await evaluate(fixture(2)),pixels.get('2-clean-true'),'pending fallback keeps original Highway pixels');await capture('highway-loading-fallback');
 await evaluate(`CoffeeGame.routes.art[2].street.src=${JSON.stringify(origin+'missing-route03-review.png')};new Promise(r=>{CoffeeGame.routes.art[2].street.onerror=r})`);
 assert.equal(await evaluate(fixture(2)),pixels.get('2-clean-true'),'failed fallback keeps original Highway pixels');await capture('highway-failed-fallback');
 await evaluate('CoffeeGame.routes.art[2].street=customStreet');
 report.checks.push('12 other-route pixel fixtures, pending/failed original street-5.jpg fallback, exact custom tint bypass');
 report.geometry=await evaluate(`(()=>{const im=customStreet;return{width:im.naturalWidth,height:im.naturalHeight,scale:294/im.naturalHeight,overlap:Math.round(im.naturalHeight*.16),period:(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight,top:40}})()`);
 await evaluate(`window.streetPixels=()=>{const c=document.getElementById('c'),x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,900,506);CoffeeGame.render.drawStreet();return x.getImageData(0,0,900,506).data};
  window.compare=(a,b,top=0,bottom=506,left=0,right=900)=>{let sum=0,max=0,n=0;for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)for(let k=0;k<4;k++){const at=(y*900+x)*4+k,d=Math.abs(a[at]-b[at]);sum+=d;max=Math.max(max,d);n++;}return{mean:sum/n,max}};`);
 report.uniformScale=await evaluate(`(()=>{const x=document.getElementById('c').getContext('2d'),original=x.scale,calls=[];x.scale=function(a,b){calls.push([a,b]);return original.call(this,a,b)};streetPixels();x.scale=original;return calls})()`);
 assert.equal(report.uniformScale.length,2);assert.ok(report.uniformScale.every(([a,b])=>a===b&&a===report.geometry.scale));
 // Independent raw-art reference away from the narrow seam and lower-road mask.
 report.sourceColors=await evaluate(`(()=>{CoffeeGame.render.scenery.scroll=0;const actual=streetPixels(),im=customStreet,scale=294/im.naturalHeight,overlap=Math.round(im.naturalHeight*.16),period=(im.naturalWidth-overlap)*scale,origin=period*.15;
  const c=document.createElement('canvas');c.width=900;c.height=506;c.getContext('2d').drawImage(im,origin-overlap*scale,40,im.naturalWidth*scale,294);
  return compare(actual,c.getContext('2d').getImageData(0,0,900,506).data,60,290,Math.ceil(origin+16),Math.floor(origin+(im.naturalWidth-2*overlap)*scale-16))})()`);
 assert.ok(report.sourceColors.mean<1&&report.sourceColors.max<=12,'night colors agree with untouched source resampling: '+JSON.stringify(report.sourceColors));
 for(const [width,height,mobile] of [[1440,900,false],[390,844,true],[844,390,true]]){
  await view(width,height,mobile);await evaluate('CoffeeGame.main.start(2);CoffeeGame.presentation.fit()');
  for(const road of [false,true]){
   const at=report.geometry.period*.85/(.58*(road?1.035:1));
   const d=await evaluate(`(()=>{const s=CoffeeGame.render.scenery;s.scroll=${at-.001};const a=streetPixels();s.scroll=${at+.001};return compare(a,streetPixels())})()`);
   assert.ok(d.mean<.05&&d.max<=2,'continuous '+(road?'road':'base')+' wrap '+JSON.stringify(d));report.loops.push({viewport:[width,height],road,...d});
  }
 }
 report.checks.push('uniform original aspect, original night/streetlight colors, base and road-layer seam continuity on three viewports');
 // Original timing loop, genuine menu entry and natural forces, with networking disabled.
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('coffee-delivery-v04','{"unlocked":2,"best":[0.8,0.8]}');localStorage.setItem('coffee-motion-v03','gentle');`});
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 for(const [name,width,height,mobile] of [['desktop',1440,900,false],['mobile-portrait',390,844,true],['mobile-landscape',844,390,true]]){
  await view(width,height,mobile);await load(false,true);await click('#menuContinue');
  assert.equal(await evaluate('CoffeeGame.story.status.scene'),'chapter-3');await capture('chapter03-'+name);
  await click('#storySkip');for(let i=0;i<80;i++){if(await evaluate('CoffeeGame.state.state==="play"&&CoffeeGame.state.t>.4'))break;await sleep(40);}
  assert.equal(await evaluate('CoffeeGame.state.level'),2);assert.equal(await evaluate('CoffeeGame.state.state'),'play');await capture('gameplay-'+name);
  report.gameplay.push(await evaluate(`(()=>{const s=CoffeeGame.state,c=document.getElementById('c'),r=c.getBoundingClientRect();return{viewport:[innerWidth,innerHeight],level:s.level,t:s.t,coffee:s.amount,speed:s.speed,scroll:CoffeeGame.render.scenery.scroll,custom:CoffeeGame.routes.imageFor('street').src.endsWith('/route03-custom.png'),aspect:r.width/r.height,canvas:[c.width,c.height]}})()`));
  assert.equal(report.gameplay.at(-1).custom,true);assert.ok(Math.abs(report.gameplay.at(-1).aspect-900/506)<.001);
  // Native animation frames move the panorama, and pause holds the same phase.
  const start=await evaluate('CoffeeGame.render.scenery.scroll');await sleep(150);assert.ok(await evaluate('CoffeeGame.render.scenery.scroll')>start);
  await click('#gamePause');const held=await evaluate('JSON.stringify([CoffeeGame.state.t,CoffeeGame.state.amount,CoffeeGame.state.tiltX,CoffeeGame.state.tiltZ,CoffeeGame.render.scenery.scroll])');await sleep(150);assert.equal(await evaluate('JSON.stringify([CoffeeGame.state.t,CoffeeGame.state.amount,CoffeeGame.state.tiltX,CoffeeGame.state.tiltZ,CoffeeGame.render.scenery.scroll])'),held);
 }
 report.checks.push('native Continue→Chapter 03→Skip→Highway gameplay, offline file://, desktop/mobile, motion and pause');
 report.errors=errors;report.expectedMissing=failed.filter(x=>typeof x==='string'&&x.endsWith('/missing-route03-review.png'));
 report.unexpectedRequests=failed.filter(x=>!report.expectedMissing.includes(x));assert.equal(errors.length,0);assert.equal(report.unexpectedRequests.length,0);
 fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Route 03 panorama review</title><style>body{background:#171310;color:#ead7b4;font:15px/1.6 system-ui;margin:24px}a{color:#e0c394}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px}img{max-width:100%;max-height:800px}figure{margin:0}</style><h1>Route 03 — Highway Madness</h1><p>Supplied hand-painted panorama; native root-game captures. <a href="browser.json">Browser measurements</a> · <a href="regression.json">Paired physics replay</a> · <a href="../../index.html">Play</a></p><div class="grid">${report.previews.map(name=>`<figure><figcaption>${name}</figcaption><a href="${name}"><img src="${name}" loading="lazy"></a></figure>`).join('')}</div>`);
 console.log(JSON.stringify({unchangedFixtures:report.unchangedFixtures.length,geometry:report.geometry,sourceColors:report.sourceColors,loops:report.loops,previews:report.previews.length,checks:report.checks,errors:errors.length,unexpectedRequests:report.unexpectedRequests.length},null,2));
}finally{socket?.close();browser.kill();server.close();}
