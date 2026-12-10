// Continuous, real-rAF cutscene capture. No packages; isolated Chrome profile.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const root=path.resolve('.'),out=path.join(root,'.local-review/story-flicker');
fs.mkdirSync(out,{recursive:true});
const before=process.argv.includes('--before'),tag=before?'before':'after';
const server=http.createServer((req,res)=>{
 let name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
 if(name==='favicon.ico'){res.writeHead(204);res.end();return;}
 const backup=path.join(out,'before',name),file=before&&fs.existsSync(backup)?backup:path.resolve(root,name);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-story-motion-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket,id=0;const pending=new Map(),errors=[],runs=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function send(method,params={}){return new Promise((resolve,reject)=>{
 const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('Timed out: '+method));},30000);
 pending.set(n,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));
});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
// Browser instrumentation is passive: it wraps native callbacks/setters and
// samples real animation frames without replacing or manually advancing them.
const instrumentation=`(()=>{
 const m=window.motionReview={record:false,frames:[],events:[],counts:{width:0,height:0,clear:0,draw:0,observer:0,animation:0,main:0,heading:0},lastMain:null,maxMainPerFrame:0};
 const note=(kind,value)=>{if(m.record)m.events.push({t:performance.now(),kind,value});};
 for(const key of ['width','height']){const d=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,key);
  Object.defineProperty(HTMLCanvasElement.prototype,key,{...d,set(v){if(m.record&&this.id==='storyTitleBitmap'){m.counts[key]++;note(key,{old:d.get.call(this),value:v});}d.set.call(this,v);}});}
 for(const key of ['drawImage','clearRect']){const fn=CanvasRenderingContext2D.prototype[key];CanvasRenderingContext2D.prototype[key]=function(...args){
  if(m.record){if(this.canvas.id==='storyTitleBitmap')m.counts[key==='drawImage'?'draw':'clear']++;
   if(key==='clearRect'&&this.canvas.id==='c')m.counts.hiddenGameClears=(m.counts.hiddenGameClears||0)+1;
   if(key==='drawImage'&&!this.canvas.id&&args[0]?.src?.endsWith('hud-lettering.png'))m.counts.glyphs=(m.counts.glyphs||0)+1;}
  return fn.apply(this,args);};}
 const RO=ResizeObserver;window.ResizeObserver=class extends RO{constructor(fn){super((entries,o)=>{
  if(m.record&&entries.some(e=>e.target.id==='storyTitle'||e.target.classList.contains('story-heading'))){m.counts.observer++;note('observer',entries.map(e=>({id:e.target.id||e.target.className,w:e.contentRect.width,h:e.contentRect.height})));}fn(entries,o);});}};
 const animate=Element.prototype.animate;Element.prototype.animate=function(...args){if(m.record&&this.closest?.('#storyScene')){m.counts.animation++;note('animation',this.id);}return animate.apply(this,args);};
 const raf=requestAnimationFrame.bind(window);let frameCalls=0;
 window.requestAnimationFrame=fn=>raf(t=>{if(m.record){if(fn.name==='loop'){m.counts.main++;if(t!==m.lastMain){m.lastMain=t;frameCalls=0;}m.maxMainPerFrame=Math.max(m.maxMainPerFrame,++frameCalls);}else{m.counts.heading++;}}fn(t);});
 function sample(t){if(m.record){const h=document.getElementById('storyTitle'),c=document.getElementById('storyTitleBitmap'),s=document.getElementById('storyShell');
  if(h&&c&&s){const r=h.getBoundingClientRect(),style=getComputedStyle(s);
   const bitmapVersion=[m.counts.width,m.counts.height,m.counts.draw].join(',');
   if(!c.hidden&&(m.frames.length%3===0||bitmapVersion!==m.hashVersion)){const data=new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);let hash=2166136261;for(const v of data)hash=Math.imul(hash^v,16777619);m.hash=hash>>>0;m.hashVersion=bitmapVersion;}
   m.frames.push({t,w:r.width,h:r.height,x:r.x,y:r.y,cw:c.width,ch:c.height,opacity:Number(style.opacity),bitmap:!c.hidden,hash:m.hash,
   scene:window.CoffeeGame?.story.status.scene,leaving:document.getElementById('storyScene').getAttribute('data-transition')==='true',
   animations:s.getAnimations().map(a=>({state:a.playState,time:a.currentTime})),...m.counts});}}
  raf(sample);}raf(sample);
})();`;
async function load(){
 await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.html`});
 for(let n=0;n<200;n++){if(await evaluate('document.readyState==="complete"&&!!window.CoffeeGame?.story&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)'))return;await sleep(40);}throw Error('Load timeout');
}
async function record(name,start,seconds=3,mode='static',events=[]){
 await evaluate(`(()=>{const m=motionReview;m.frames=[];m.events=[];for(const k in m.counts)m.counts[k]=0;m.maxMainPerFrame=0;m.record=true;${start}})()`);
 const frames=[],folder=path.join(out,tag+'-'+name);fs.mkdirSync(folder,{recursive:true});
 const began=Date.now();
 while(Date.now()-began<seconds*1000){
  for(const event of events)if(!event.done&&Date.now()-began>=event.at){event.done=true;await event.run();}
  const at=Date.now()-began,frame=await send('Page.captureScreenshot',{format:'jpeg',quality:78,fromSurface:true});
  const file=String(frames.length).padStart(4,'0')+'.jpg';fs.writeFileSync(path.join(folder,file),Buffer.from(frame.data,'base64'));frames.push({at,file});await sleep(60);
 }
 const measured=await evaluate('motionReview.record=false;JSON.parse(JSON.stringify(motionReview))');
 // First paint can be delayed while a browser warms up its compositor. Measure
 // stability after the entrance actually finishes, then inspect EVERY later
 // frame so a restarted fade, blank bitmap or layout oscillation cannot hide.
 const settledAt=measured.frames.findIndex(f=>f.opacity===1&&!f.animations.some(a=>a.state==='running'));
 const settled=settledAt<0?[]:measured.frames.slice(settledAt);
 const first=settled[0],last=settled.at(-1);
 const summary={name,mode,captures:frames.length,samples:measured.frames.length,counts:measured.counts,maxMainPerFrame:measured.maxMainPerFrame,
  settledWidthWrites:last&&last.width-first.width,settledHeightWrites:last&&last.height-first.height,
  settledDraws:last&&last.draw-first.draw,settledClears:last&&last.clear-first.clear,settledLayouts:new Set(settled.map(f=>[f.w,f.h,f.cw,f.ch].join(','))).size,
  settledOpacity:[...new Set(settled.map(f=>f.opacity))],settledHidden:settled.filter(f=>!f.bitmap).length,
  maxAnimations:Math.max(...measured.frames.map(f=>f.animations.length)),settledSamples:settled.length,
  settledHashes:new Set(settled.map(f=>f.hash)).size,scenes:[...new Set(measured.frames.map(f=>f.scene))]};
 fs.writeFileSync(path.join(folder,'timeline.json'),JSON.stringify({summary,frames,measured},null,2));
 runs.push({...summary,folder:path.basename(folder),frames});console.log(JSON.stringify(summary));return summary;
}
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<120&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
 await send('Page.enable');await send('Runtime.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:instrumentation});
 for(const [width,height,ratio] of [[1440,1000,1],[390,844,2],[1280,720,1]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:ratio,mobile:width<700});await load();
  await record('title-'+width,`CoffeeGame.ui.showCafe();CoffeeGame.story.open([CoffeeGame.storyData.titleCard],()=>{});`,4);
 }
 if(!before){
  for(let level=0;level<4;level++)await record('chapter-'+(level+1),`CoffeeGame.ui.showCafe();CoffeeGame.state.save.unlocked=3;CoffeeGame.story.enterRoute(${level});`);
  for(const [grade,amount] of [['S',.98],['A',.85],['B',.65],['C',.45]])await record('ending-'+grade,`CoffeeGame.ui.showCafe();CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${amount})};CoffeeGame.endings.showEnding();`);
  await record('title-repeat',`CoffeeGame.ui.showCafe();CoffeeGame.story.open([CoffeeGame.storyData.titleCard],()=>{});
   for(let i=0;i<30;i++)CoffeeGame.storyHeading.set(CoffeeGame.storyData.titleCard.title);`);
  assert.equal(runs.at(-1).counts.glyphs,0,'revisit reuses the cached glyph raster');
  await record('opening-through-title',`CoffeeGame.ui.showCafe();if(document.getElementById('storyTextMode').getAttribute('aria-pressed')!=='true')document.getElementById('storyTextMode').click();
   CoffeeGame.story.enterRoute(0,true);for(let i=0;i<10;i++)CoffeeGame.story.advance();
   function waitFor(scene,action){if(CoffeeGame.story.status.scene===scene&&!CoffeeGame.story.status.transitioning)action();else setTimeout(()=>waitFor(scene,action),20);}
   waitFor('opening-narration',()=>{CoffeeGame.story.advance();CoffeeGame.story.advance();waitFor('game-title',()=>setTimeout(()=>CoffeeGame.story.advance(),1800));});`,5,'sequence');
  assert.ok(runs.at(-1).scenes.includes('game-title')&&runs.at(-1).scenes.includes('chapter-1'),'real opening queue reaches title and first chapter');
  await record('title-resize-dpr',`CoffeeGame.ui.showCafe();CoffeeGame.story.open([CoffeeGame.storyData.titleCard],()=>{});`,5,'resize',[
   {at:1000,run:()=>send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true})},
   {at:3000,run:()=>send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false})}
  ]);
  assert.ok(runs.at(-1).counts.width<=3&&runs.at(-1).counts.draw<=3,'one publication per actual viewport/DPR change');
  assert.ok(await evaluate('getComputedStyle(document.getElementById("cafe")).visibility==="hidden"&&document.getElementById("cafe").inert'),'inactive menu is hidden and inert');
  await evaluate('CoffeeGame.ui.showCafe()');
  assert.equal(await evaluate('getComputedStyle(document.getElementById("cafe")).visibility'),'visible','menu restored after cutscene');
 }
 fs.writeFileSync(path.join(out,tag+'.json'),JSON.stringify({runs,errors},null,2));
 const gallery=fs.readdirSync(out).filter(name=>/^(before|after)-/.test(name)&&fs.existsSync(path.join(out,name,'timeline.json'))).map(name=>{
  const data=JSON.parse(fs.readFileSync(path.join(out,name,'timeline.json')));return{name,...data};});
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Story motion review</title><style>body{background:#171310;color:#ead7b4;font:15px/1.6 system-ui;margin:24px}select,button{font:inherit;padding:8px}img{display:block;max-width:100%;max-height:75vh;margin:16px 0}pre{white-space:pre-wrap}</style><h1>Continuous story motion review</h1><p>Captured screen frames with native animation frames running. Choose a run; playback follows capture timestamps. Full per-frame layout and rendering counters are in each timeline.json.</p><select id="run"></select> <button id="play">Pause / Play</button> <span id="time"></span><img id="frame"><pre id="stats"></pre><script>const runs=${JSON.stringify(gallery.map(({name,summary,frames})=>({name,summary,frames})))};let selected=Math.max(0,runs.findIndex(r=>r.name==="after-opening-through-title")),started=performance.now(),playing=true;run.innerHTML=runs.map((r,i)=>'<option value="'+i+'">'+r.name+'</option>').join('');run.value=String(selected);run.onchange=()=>{selected=+run.value;started=performance.now();if(!runs[selected].images)runs[selected].images=runs[selected].frames.map(f=>{const im=new Image();im.src=runs[selected].name+'/'+f.file;return im});stats.textContent=JSON.stringify(runs[selected].summary,null,2)};play.onclick=()=>{playing=!playing;started=performance.now()};function tick(t){const r=runs[selected];if(playing){const at=(t-started)%(r.frames.at(-1).at+100),f=r.frames.findLast(f=>f.at<=at)||r.frames[0];const src=r.name+'/'+f.file;if(frame.getAttribute('src')!==src)frame.src=src;time.textContent=(at/1000).toFixed(2)+' s'}requestAnimationFrame(tick)}run.onchange();requestAnimationFrame(tick);</script>`);
 if(!before)for(const run of runs){
  assert.equal(run.maxMainPerFrame,1,run.name+' single gameplay loop');assert.equal(run.counts.hiddenGameClears||0,0,run.name+' no hidden 3D redraws');
  if(run.mode!=='static')continue;
  assert.equal(run.settledClears,0,run.name+' no settled canvas clearing');
  assert.ok(run.settledSamples>=10,run.name+' continuous settled frames');assert.equal(run.settledWidthWrites,0,run.name+' stable canvas width');assert.equal(run.settledHeightWrites,0,run.name+' stable canvas height');assert.equal(run.settledDraws,0,run.name+' cached bitmap');assert.equal(run.settledLayouts,1,run.name+' stable layout');assert.deepEqual(run.settledOpacity,[1],run.name+' stable opacity');assert.equal(run.settledHidden,0,run.name+' visible bitmap');assert.equal(run.maxAnimations,1,run.name+' one entrance animation');assert.equal(run.settledHashes,1,run.name+' identical heading pixels across frames');}
 assert.equal(errors.length,0);console.log('Motion evidence: '+out);
}finally{socket?.close();browser.kill();server.close();}
