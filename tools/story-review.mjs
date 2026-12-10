// Actual root-game scene previews and browser checks. Captures remain ignored.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {assertPresentationSources, approvedControls, approvedRoutes} from './presentation-baseline.mjs';
assertPresentationSources();
const root=path.resolve('.'),out=path.join(root,'.local-review/story-mode');fs.mkdirSync(out,{recursive:true});
const ref='002764b93990f001ef074cb54be20d40be8232c1',baseline=path.join(out,'baseline');
if(!fs.existsSync(path.join(baseline,'index.html'))){
 const files=execFileSync('git',['ls-tree','-r','--name-only',ref],{encoding:'utf8'}).trim().split('\n').filter(p=>p==='index.html'||/^(assets|css|js)\//.test(p));
 files.sort((a,b)=>Number(a==='index.html')-Number(b==='index.html'));
 for(const file of files){const target=path.join(baseline,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,execFileSync('git',['show',ref+':'+file],{maxBuffer:32*1024*1024}));}
}
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
 const requested=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 const file=requested===path.join(baseline,'assets/route03-custom.png')?path.join(root,'assets/route03-custom.png'):requested;
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 // Compare story pixels with the exact approved response/art on both sides.
 const approved=file===path.join(baseline,'js/cup-controls.js')?approvedControls:file===path.join(baseline,'js/routes.js')?approvedRoutes:null;
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(approved??fs.readFileSync(file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}/`;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-story-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run',
 '--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket,id=0;const pending=new Map(),errors=[],failed=[];
const report={baseline:ref,fixtures:[],previews:[],checks:[],performance:{}};
function send(method,params={}){const n=++id;return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>{pending.delete(n);reject(Error('Browser request timed out: '+method));},30000);
 pending.set(n,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});
 socket.send(JSON.stringify({id:n,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(file,offline=false,query=''){
 const url=(offline?pathToFileURL(file).href:origin+path.relative(root,file).replaceAll('\\','/'))+query;
 await send('Page.navigate',{url});
 for(let i=0;i<200;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.routes.art.every(a=>CoffeeGame.assets.ready(a.interior)&&CoffeeGame.assets.ready(a.street))&&(!CoffeeGame.minimap||CoffeeGame.minimap.artworkReady)`))return;await sleep(40);}throw Error('Load timeout');
}
async function key(key,code,number,modifiers=0){for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:number,nativeVirtualKeyCode:number,modifiers});}
async function click(selector){const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});}
async function capture(name){await sleep(260);const png=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(png.data,'base64'));report.previews.push(name+'.png');}
const fixture=(level,style,light)=>`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});g.counterbalance.update(1/120);g.render.draw();return document.getElementById('c').toDataURL()})()`;
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.loadingFailed')failed.push(m.params);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push(m.params.response.url);return;}
  const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Review browser closed'));pending.clear();});
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 const hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.nativeFrame=requestAnimationFrame.bind(window);requestAnimationFrame=fn=>window.reviewFrame=fn;'});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 const old=new Map();
 for(const version of ['before','current']){
  await load(version==='before'?path.join(baseline,'index.html'):path.join(root,'index.html'));
  if(version==='before')await evaluate(`(()=>{const original=CoffeeGame.render.text;CoffeeGame.render.text=(s,...args)=>original(s==='TO CAMPUS'&&CoffeeGame.state.level<3?'NEXT STOP':s,...args)})()`);
  for(let level=0;level<4;level++)for(const style of ['clean','retro'])for(const light of [true,false]){
   const tag=[level,style,light].join('-'),png=await evaluate(fixture(level,style,light));
   if(version==='before')old.set(tag,png);else{assert.equal(png,old.get(tag),'approved gameplay scene: '+tag);report.fixtures.push(tag);}
  }
 }
 console.log('PASS: 16 pixel-identical game fixtures with approved controls, panorama and countdown label applied to the baseline.');
 report.checks.push('16 gameplay pixel comparisons; exact approved controls/Route 03 art and NEXT STOP label applied to baseline');
 async function headingCheck(pixels=true){
  await evaluate('CoffeeGame.storyHeading.refresh()');
  assert.ok(await evaluate(`(()=>{const h=document.getElementById('storyTitle'),c=document.getElementById('storyTitleBitmap'),t=document.getElementById('storyTitleText');
   const r=c.getBoundingClientRect();return h.getAttribute('data-bitmap')==='true'&&!c.hidden&&c.getAttribute('aria-hidden')==='true'&&t.textContent.length>0&&r.width>0&&r.right<=innerWidth+1&&r.left>=0})()`),'visible original atlas heading and real accessible text');
  // Native file:// drawing works, but Chrome forbids pixel readback there.
  // The offline path uses the same geometry checks plus a screen capture.
  if(pixels)assert.ok(await evaluate(`(()=>{const c=document.getElementById('storyTitleBitmap'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   if(!p.some((v,i)=>i%4===3&&v>0))return false;
   for(let y=0;y<c.height;y++)for(const x of [0,c.width-1])if(p[(y*c.width+x)*4+3]>32)return false;
   for(let x=0;x<c.width;x++)for(const y of [0,c.height-1])if(p[(y*c.width+x)*4+3]>32)return false;return true})()`),'glyph ink is not clipped by canvas edges');
 }
 for(const mobile of [false,true]){
  await send('Emulation.setDeviceMetricsOverride',{width:mobile?390:1440,height:mobile?844:1000,deviceScaleFactor:1,mobile});
  const prefix=mobile?'mobile':'desktop';
  await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.motion=0;CoffeeGame.story.enterRoute(0,true);for(let i=0;i<11;i++)CoffeeGame.story.advance();`);
  await capture(prefix+'-opening-early');
  await evaluate(`for(let i=0;i<8;i++)CoffeeGame.story.advance();`);
  await capture(prefix+'-opening');
  assert.equal(await evaluate('document.querySelectorAll(".story-message").length'),10);
  assert.equal(await evaluate('document.querySelectorAll(".story-message-name").length'),0);
  assert.ok(await evaluate('document.querySelectorAll(".story-message-joined").length===1'));
  assert.ok(await evaluate('(()=>{const t=document.getElementById("storyMessages"),b=t.lastElementChild.getBoundingClientRect(),r=t.getBoundingClientRect();return b.bottom<=r.bottom&&b.top>=r.top&&t.scrollHeight-t.clientHeight-t.scrollTop<2})()'),'latest bubble fully in view');
  assert.ok(await evaluate('getComputedStyle(document.querySelector(".story-message p")).fontFamily.includes("system-ui")'));
  await headingCheck();
  assert.equal(await evaluate('getComputedStyle(document.getElementById("storyNext")).backgroundColor'),'rgb(224, 195, 148)','readable gold primary action');
  assert.ok(await evaluate('document.getElementById("storyScene").scrollWidth<=innerWidth+1'),'no horizontal scene overflow');
  if(mobile){await evaluate('document.getElementById("storyNext").scrollIntoView({block:"end"})');await capture('mobile-opening-controls');}
  await evaluate('CoffeeGame.story.advance();CoffeeGame.story.update(.2);CoffeeGame.story.advance()');
  assert.equal(await evaluate('CoffeeGame.story.status.scene'),'opening-narration');await capture(prefix+'-narration-1');
  await evaluate('CoffeeGame.story.advance();CoffeeGame.story.advance()');await capture(prefix+'-narration-2');
  await evaluate('CoffeeGame.story.advance();CoffeeGame.story.update(.2);CoffeeGame.story.advance()');
  assert.equal(await evaluate('CoffeeGame.story.status.scene'),'game-title');await capture(prefix+'-title');
  await headingCheck();
  await evaluate('CoffeeGame.story.advance();CoffeeGame.story.update(.2)');
  assert.equal(await evaluate('CoffeeGame.story.status.scene'),'chapter-1');
  for(let level=0;level<4;level++){
   await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.save.unlocked=3;CoffeeGame.story.enterRoute(${level});CoffeeGame.story.advance();`);
   await capture(prefix+'-chapter-'+(level+1));
   await headingCheck();
  }
  for(const [grade,amount] of [['S',.98],['A',.85],['B',.65],['C',.45]]){
   await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${amount})};CoffeeGame.endings.showEnding();CoffeeGame.story.advance();CoffeeGame.story.advance();CoffeeGame.story.advance();`);
   assert.equal(await evaluate('CoffeeGame.story.status.scene'),'ending-'+grade);await capture(prefix+'-ending-'+grade);
   await headingCheck();
  }
  for(let level=0;level<4;level++){
   await evaluate(fixture(level,'clean',true));await capture(prefix+'-countdown-route-'+(level+1));
  }
 }
 console.log('PASS: all opening, chapter and ending previews on desktop/mobile.');
 report.checks.push('exact conversation sequence, grouped bubbles, system UI/display fonts and latest-message visibility');
 // The semantic h2 keeps its real title while its canvas is hidden from AT.
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.story.enterRoute(0,true)');
 const ax=await send('Accessibility.getFullAXTree');
 assert.ok(ax.nodes.some(n=>n.role?.value==='heading'&&n.name?.value==='One small promise'));
 await evaluate(`window.readyBeforeHeadingTest=CoffeeGame.assets.ready;CoffeeGame.assets.ready=im=>im===CoffeeGame.assets.images.font?false:readyBeforeHeadingTest(im);
  CoffeeGame.storyHeading.set('One small promise')`);
 assert.ok(await evaluate('document.getElementById("storyTitleBitmap").hidden&&getComputedStyle(document.getElementById("storyTitleText")).position!=="absolute"'));
 await evaluate('CoffeeGame.assets.ready=readyBeforeHeadingTest;CoffeeGame.storyHeading.refresh()');await headingCheck();
 report.checks.push('all cinematic titles use original HUD bitmap, accessible h2 names and visible text fallback when atlas unavailable');
 // Exercise wrapping during the typewriter, manual history scrolling, narrow
 // phones, tablet and short landscape layouts rather than only final text.
 for(const [width,height] of [[320,568],[360,640],[390,844],[844,390],[768,1024]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.motion=0;CoffeeGame.story.enterRoute(0,true);
   for(let i=0;i<3;i++)CoffeeGame.story.advance();`);
  // The long third message wraps on narrow phones while being typed.
  await headingCheck();
  await evaluate('CoffeeGame.story.advance()');
  for(let i=0;i<18;i++){
   await evaluate('CoffeeGame.story.update(.05)');await sleep(15);
   assert.ok(await evaluate('(()=>{const t=document.getElementById("storyMessages"),b=t.lastElementChild.getBoundingClientRect(),r=t.getBoundingClientRect();return b.bottom<=r.bottom+1})()'),'typewriter follows wrapped bubble');
  }
  await evaluate('CoffeeGame.story.update(1);for(let i=0;i<10;i++)CoffeeGame.story.advance()');
  await evaluate('document.getElementById("storyMessages").scrollTop=0');await sleep(50);
  assert.equal(await evaluate('document.getElementById("storyMessages").scrollTop'),0,'history can be read');
  await evaluate('CoffeeGame.story.advance();CoffeeGame.story.advance();CoffeeGame.story.advance()');await sleep(50);
  assert.ok(await evaluate('(()=>{const t=document.getElementById("storyMessages");return t.scrollHeight-t.clientHeight-t.scrollTop<2})()'),'new message restores following');
  assert.ok(await evaluate('document.getElementById("storyScene").scrollWidth<=innerWidth+1'),'no horizontal overflow at '+width+'x'+height);
  await evaluate('document.getElementById("storyNext").scrollIntoView({block:"nearest"})');
  assert.ok(await evaluate('(()=>{const r=document.getElementById("storyNext").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.height>=44})()'),'reachable action at '+width+'x'+height);
  if(width===320||width===844){await evaluate('CoffeeGame.story.advance()');await capture(`compact-${width}x${height}-controls`);}
 }
 report.checks.push('five viewport sizes, typewriter scroll following, readable history, new-message scroll and reachable 44px controls');
 for(const [width,height,ratio] of [[320,568,1],[390,844,2],[768,1024,1]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:ratio,mobile:true});
  for(let level=0;level<4;level++){
   await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.save.unlocked=3;CoffeeGame.story.enterRoute(${level})`);await headingCheck();
  }
  for(const amount of [.98,.85,.65,.45]){
   await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${amount})};CoffeeGame.endings.showEnding()`);await headingCheck();
   if(width===320&&amount===.65){await evaluate('CoffeeGame.story.advance()');await capture('narrow-ending-B');}
  }
  await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.story.open([CoffeeGame.storyData.titleCard],()=>{})`);await headingCheck();
  assert.equal(await evaluate('document.getElementById("storyTitleBitmap").width'),await evaluate('Math.floor(document.getElementById("storyTitle").getBoundingClientRect().width*devicePixelRatio)'));
  if(ratio===2)await capture('retina-title');
 }
 report.checks.push('all chapters/endings/title at 320px, 390px retina and tablet, correct DPR resolution and no clipped glyph ink');
 for(const motion of [1,2]){
  await evaluate(`CoffeeGame.ui.showCafe();CoffeeGame.state.motion=${motion};CoffeeGame.story.enterRoute(0,true)`);
  assert.equal(await evaluate('CoffeeGame.story.status.revealed'),true);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".story-shell")).animationName'),'none');
 }
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.state.motion=0;CoffeeGame.story.enterRoute(0,true)');
 assert.equal(await evaluate('CoffeeGame.story.status.revealed'),true);
 await send('Emulation.setEmulatedMedia',{features:[]});
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.state.motion=0');
 report.checks.push('Minimal, Still and OS reduced motion use instant text without fades');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.story.enterRoute(0,true)');
 const frozen=await evaluate('JSON.stringify(CoffeeGame.state)');
 await key('r','KeyR',82);await key('w','KeyW',87);await key('p','KeyP',80);
 assert.equal(await evaluate('JSON.stringify(CoffeeGame.state)'),frozen,'scene input isolation');
 assert.equal(await evaluate('CoffeeGame.story.status.revealed'),false);
 await key('Enter','Enter',13);assert.equal(await evaluate('CoffeeGame.story.status.revealed'),true);assert.equal(await evaluate('CoffeeGame.story.status.line'),0);
 await key('Enter','Enter',13);assert.equal(await evaluate('CoffeeGame.story.status.line'),1);
 await evaluate('document.getElementById("storyNext").focus()');await key('Tab','Tab',9);assert.equal(await evaluate('document.activeElement.id'),'storyTextMode');
 await key('Tab','Tab',9,8);assert.equal(await evaluate('document.activeElement.id'),'storyNext');
 await key('Escape','Escape',27);await evaluate('CoffeeGame.story.update(.2)');assert.equal(await evaluate('CoffeeGame.state.t'),0);assert.equal(await evaluate('CoffeeGame.state.amount'),1);
 assert.equal(await evaluate('CoffeeGame.state.state'),'play');assert.equal(await evaluate('document.getElementById("game").inert'),false);
 report.checks.push('keyboard reveal/advance, focus trap, scene input isolation, Escape and inert cleanup');
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.story.enterRoute(0,true);CoffeeGame.story.skip();window.dispatchEvent(new Event("blur"));CoffeeGame.story.update(5)');
 assert.equal(await evaluate('CoffeeGame.story.active'),true);assert.equal(await evaluate('CoffeeGame.state.state'),'story');
 await evaluate('window.dispatchEvent(new Event("focus"));CoffeeGame.story.update(.2)');assert.equal(await evaluate('CoffeeGame.state.t'),0);
 report.checks.push('blur freezes pending drive transition until focus returns');
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.state.motion=2;CoffeeGame.story.enterRoute(0,true)');
 assert.equal(await evaluate('CoffeeGame.story.status.revealed'),true);assert.equal(await evaluate('getComputedStyle(document.querySelector(".story-shell")).animationName'),'none');
 await click('#storySkip');assert.equal(await evaluate('CoffeeGame.story.active'),false);report.checks.push('Still instant text and transition');
 assert.ok(await evaluate('["storyPortraitLeft","storyPortraitRight","storyIllustration"].every(id=>document.getElementById(id).hidden&&!document.getElementById(id).getAttribute("src"))'));
 // The existing result buttons enter chapters without changing already-saved scores.
 for(let level=0;level<3;level++){
  await evaluate(`CoffeeGame.main.start(${level});CoffeeGame.state.amount=.8;CoffeeGame.endings.finish();`);
  const saved=await evaluate('JSON.stringify(CoffeeGame.state.save)');
  await evaluate('[...document.querySelectorAll("#actions button")].find(b=>b.textContent.startsWith("Next route")).click()');
  assert.equal(await evaluate('CoffeeGame.story.status.scene'),'chapter-'+(level+2));
  assert.equal(await evaluate('JSON.stringify(CoffeeGame.state.save)'),saved);await click('#storySkip');
  assert.equal(await evaluate('CoffeeGame.state.level'),level+1);
 }
 report.checks.push('all next-route result buttons');
 // Touch activation uses the same root controls and scene queue.
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await evaluate('CoffeeGame.ui.showCafe();CoffeeGame.state.motion=2;CoffeeGame.story.enterRoute(0,true);document.getElementById("storySkip").scrollIntoView()');
 const touch=await evaluate('(()=>{const r=document.getElementById("storySkip").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...touch,id:1}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await sleep(100);assert.equal(await evaluate('CoffeeGame.story.active'),false);report.checks.push('mobile touch Skip');
 // Both approved cup renderers remain available without WebGL.
 await load(path.join(root,'index.html'),false,'?cupBackend=software');
 for(const style of ['clean','retro']){await evaluate(fixture(3,style,true));assert.equal(await evaluate('CoffeeGame.cup3dBridge.status.renderer.backend'),'software');await capture('software-'+style+'-driving');}
 report.checks.push('Clean and Retro software renderer fallbacks');
 // Confirm native file:// scenes hold time and the actual menu starts gameplay.
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await load(path.join(root,'index.html'),true);
 await evaluate('localStorage.clear()');await load(path.join(root,'index.html'),true,'?storyReview=fresh');
 await click('#menuStart');await click('#menuActions button');assert.equal(await evaluate('CoffeeGame.story.status.scene'),'opening');
 await headingCheck(false);await capture('native-offline-opening');
 const held=await evaluate('JSON.stringify([CoffeeGame.state.t,CoffeeGame.state.amount,CoffeeGame.state.speed,CoffeeGame.state.dist])');await sleep(1000);
 assert.equal(await evaluate('JSON.stringify([CoffeeGame.state.t,CoffeeGame.state.amount,CoffeeGame.state.speed,CoffeeGame.state.dist])'),held);
 await click('#storySkip');await sleep(700);assert.equal(await evaluate('CoffeeGame.state.state'),'play');assert.ok(await evaluate('CoffeeGame.state.t>0'));
 await key('p','KeyP',80);const paused=await evaluate('CoffeeGame.state.t');await sleep(200);assert.equal(await evaluate('CoffeeGame.state.t'),paused);
 await evaluate('CoffeeGame.ui.pause();CoffeeGame.audio.unlock()');await sleep(500);
 report.audio=await evaluate('CoffeeGame.audio.status');assert.equal(report.audio.ambience.state,'ready');assert.deepEqual(report.audio.ambience.channels,[2,2]);
 report.checks.push('native offline opening, no time/coffee loss, Start, Skip, pause/resume and stereo audio');
 report.performance=await evaluate('(()=>{const start=performance.now();for(let i=0;i<5000;i++)CoffeeGame.story.update(1/60);const total=performance.now()-start;return{isolatedUpdates:5000,totalMs:total,meanMicroseconds:total/5}})()');
 report.errors=errors;report.failedRequests=failed;assert.equal(errors.length,0);assert.equal(failed.length,0);
 fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));
 const gallery='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Story mode review</title><style>body{background:#171310;color:#ead7b4;font:16px/1.6 Georgia,serif;margin:24px}a{color:#e0c394}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px}img{max-width:100%;height:auto;border:1px solid #8e7350}figure{margin:0}h1,h2{font-weight:normal}</style><h1>A campus coffee story</h1><p>Actual root-game previews. No character art added. <a href="../../index.html">Play</a> · <a href="../../docs/story-script.md">Script</a> · <a href="../../docs/story-mode.md">Implementation/recovery</a> · <a href="browser.json">Browser results</a></p><div class="grid">'+report.previews.map(name=>`<figure><figcaption>${name.replace('.png','')}</figcaption><a href="${name}"><img src="${name}" loading="lazy"></a></figure>`).join('')+'</div></html>';
 fs.writeFileSync(path.join(out,'index.html'),gallery);console.log(JSON.stringify({fixtures:report.fixtures.length,previews:report.previews.length,checks:report.checks,audio:report.audio.ambience,performance:report.performance,errors:errors.length,failedRequests:failed.length},null,2));
}finally{socket?.close();browser.kill();server.close();}
