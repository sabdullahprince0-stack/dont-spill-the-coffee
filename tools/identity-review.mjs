// Actual Chrome identity audit and native input checks. Isolated saves;
// generated evidence stays outside production assets and source history.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const root=path.resolve('.'),out=path.join(root,'.local-review/visual-identity');fs.mkdirSync(out,{recursive:true});
let failMenu=false,failControls=false;
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
 if(name==='favicon.ico'){res.writeHead(204);res.end();return;}
 const file=path.resolve(root,name);
 if((failMenu&&name==='assets/main-menu.png')||(failControls&&/assets\/menu-(surface|selection|labels)\.png/.test(name))||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-menu-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket,id=0;
const pending=new Map(),requests=new Map(),errors=[],failed=[],report={checks:[],screenshots:[],layouts:[]};
function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>{pending.delete(n);reject(Error('Timed out '+method));},30000);pending.set(n,{resolve:r=>{clearTimeout(t);resolve(r);},reject:e=>{clearTimeout(t);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(offline=false,expect=true){
 const url=offline?pathToFileURL(path.join(root,'index.html')).href:origin+'index.html';await send('Page.navigate',{url});
 for(let i=0;i<250;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)&&${expect?'CoffeeGame.menuSkin.active':'true'}`))return;await sleep(40);}throw Error('Load timeout '+url);
}
async function view(width,height,mobile=false){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});}
async function screenshot(name){const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));report.screenshots.push(name+'.png');return r.data;}
async function click(selector){const p=await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});}
async function key(key,code,num,modifiers=0){for(const type of ['keyDown','keyUp']){
 const text=type==='keyDown'?(key==='Enter'?'\r':key===' '?' ':undefined):undefined;
 await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:num,nativeVirtualKeyCode:num,modifiers,text,unmodifiedText:text});
}}

const baseline='.local-review/checkpoints/before-visual-identity/files/';
async function page(folder='',offline=false){
 const url=offline?pathToFileURL(path.join(root,folder,'index.html')).href:origin+folder+'index.html';
 await send('Page.navigate',{url});
 for(let i=0;i<250;i++){
  if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)&&CoffeeGame.routes.art.every(a=>CoffeeGame.assets.ready(a.interior)&&CoffeeGame.assets.ready(a.street))&&CoffeeGame.deliveryScenery.ready()`))return;
  await sleep(40);
 }
 throw Error('Load timeout '+url);
}
async function settled(){
 await evaluate(`(async()=>{CoffeeGame.panelTypography.refresh();CoffeeGame.storyHeading.refresh();document.getAnimations().forEach(a=>a.finish());await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));CoffeeGame.panelTypography.refresh();})()`);
}
const gameFixture=(level=0,style='clean',light=true)=>`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});s.monitorOn=false;document.getElementById('physicsMonitor').hidden=true;g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});Object.assign(s,{state:'pause',t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});g.counterbalance.update(1/120);g.render.draw();return location.protocol==='http:'?document.getElementById('c').toDataURL():null})()`;

async function measure(scope){
 return evaluate(`(()=>{
  const root=document.querySelector(${JSON.stringify(scope)}),issues=[];
  const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).clipPath!=='inset(50%)';
  const hiddenNarration=e=>e.closest('#storyScene[data-kind=narration] .story-heading');
  for(const el of root.querySelectorAll('button,h2,h3,p,.sheet,.pause-sheet,.story-shell')){
   if(!visible(el)||hiddenNarration(el))continue;
   if(el.scrollWidth>el.clientWidth+1)issues.push('horizontal overflow '+(el.id||el.className));
  }
  const runs=[...root.querySelectorAll('.panel-hogfish')].filter(e=>visible(e)&&!hiddenNarration(e));
  for(const run of runs){
   const c=run.querySelector('canvas'),r=c.getBoundingClientRect(),parent=run.closest('button,h2,h3,p,b,span#storySpeaker')||run.parentElement,p=parent.getBoundingClientRect();
   if(c.hidden||r.width<1||r.left<p.left-.5||r.right>p.right+.5||r.top<p.top-.5||r.bottom>p.bottom+.5)issues.push('clipped lettering '+run.textContent+' in '+parent.id);
   if(location.protocol==='http:'){
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let ink=0,edge=0;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]){ink++;if(!x||!y||x===c.width-1||y===c.height-1)edge++;}
    if(!ink||edge)issues.push('cropped glyph ink '+run.textContent);
   }
  }
  for(const selector of ['#pd','#pauseHelp','#pauseDescription','#storyText','#storyCaption','.story-message p']){
   for(const p of root.querySelectorAll(selector))if(p.querySelector('.panel-hogfish'))issues.push('body font changed '+selector);
  }
  if(root.id==='cafe-dialog'&&document.getElementById('menuTitle').textContent==='Credits'&&!document.getElementById('menuDesc').textContent.includes('Sole game developer: Prince Mikael O. Sabdullah'))issues.push('credit attribution');
  const buttons=[...root.querySelectorAll('button')].filter(b=>visible(b)&&!b.disabled&&getComputedStyle(b).pointerEvents!=='none');
  const lum=c=>{const v=c.slice(0,3).map(n=>{const x=n/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
  for(const button of buttons){
   if(button.classList.contains('canva-hit'))continue;
   const s=getComputedStyle(button),fg=s.color.match(/[\\d.]+/g).map(Number),bg=s.backgroundColor.match(/[\\d.]+/g).map(Number);
   if(bg.length<4||bg[3]>.8){const a=lum(fg),b=lum(bg);if((Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5)issues.push('low button contrast '+button.id);}
  }
  for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){
   const a=buttons[i].getBoundingClientRect(),b=buttons[j].getBoundingClientRect();
   if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push('overlapping actions '+buttons[i].id+'/'+buttons[j].id);
  }
  return{runs:runs.length,buttons:buttons.length,issues};
 })()`);
}
const reset=`CoffeeGame.ui.showCafe();CoffeeGame.state.save={unlocked:3,best:[.98,.85,.65,.45]};`;
const scenes=[
 ['main-menu',reset,'#cafe'],
 ['route-select',reset+'CoffeeGame.ui.cafeRoutes()','#cafe-dialog'],
 ['settings',reset+'CoffeeGame.ui.cafeSettings()','#cafe-dialog'],
 ['credits',reset+'document.getElementById("menuCredits").click()','#cafe-dialog'],
 ['start-confirmation',reset+'document.getElementById("menuStart").click()','#cafe-dialog'],
 ['campaign-options',reset+'document.getElementById("menuContinue").click()','#cafe-dialog'],
 ['story-phone',reset+'CoffeeGame.story.open([CoffeeGame.storyData.opening],()=>{});for(let i=0;i<5;i++){CoffeeGame.story.update(10);CoffeeGame.story.advance()}CoffeeGame.story.update(10)','#storyScene'],
 ['story-narration',reset+'CoffeeGame.story.open([CoffeeGame.storyData.narration],()=>{});CoffeeGame.story.update(10);CoffeeGame.story.advance();CoffeeGame.story.update(10)','#storyScene'],
 ['story-title',reset+'CoffeeGame.story.open([CoffeeGame.storyData.titleCard],()=>{});CoffeeGame.story.update(10)','#storyScene'],
 ...[0,1,2,3].map(level=>['chapter-'+(level+1),reset+`CoffeeGame.story.enterRoute(${level});CoffeeGame.story.update(10)`,'#storyScene']),
 ['gameplay-controls',gameFixture(),'#game'],
 ['physics-monitor',gameFixture()+';CoffeeGame.state.monitorOn=true;document.getElementById("physicsMonitor").hidden=false;CoffeeGame.ui.updatePhysics()','#physicsMonitor'],
 ['pause',gameFixture()+';CoffeeGame.presentation.pause()','#pauseMenu'],
 ['pause-settings',gameFixture()+';CoffeeGame.presentation.pause();document.getElementById("pauseSettingsOpen").click()','#pauseMenu'],
 ['pause-confirm',gameFixture()+';CoffeeGame.presentation.confirmMainMenu()','#pauseMenu'],
 ['delivery-complete',gameFixture()+';CoffeeGame.state.amount=.85;CoffeeGame.endings.finish()','#panel'],
 ['delivery-failed',gameFixture()+';CoffeeGame.state.save={unlocked:0,best:[]};CoffeeGame.state.amount=.2;CoffeeGame.endings.finish()','#panel'],
 ['campus-arrival',gameFixture(3)+';CoffeeGame.state.t=43;CoffeeGame.deliveryScenery.update(CoffeeGame.render.scenery);CoffeeGame.state.t=54.9;CoffeeGame.deliveryScenery.update(CoffeeGame.render.scenery);CoffeeGame.render.draw()','#game'],
 ['campus-complete',gameFixture(3)+';CoffeeGame.state.save={unlocked:3,best:[.98,.85,.65]};CoffeeGame.state.amount=.85;CoffeeGame.endings.finish()','#panel'],
 ...[['S',.98],['A',.85],['B',.65],['C',.45]].flatMap(([grade,score])=>[
  ['ending-'+grade,gameFixture(3)+`;CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${score})};CoffeeGame.endings.showEnding();CoffeeGame.story.update(10);CoffeeGame.story.advance();CoffeeGame.story.update(10)`,'#storyScene'],
  ['summary-'+grade,gameFixture(3)+`;CoffeeGame.state.save={unlocked:3,best:Array(4).fill(${score})};CoffeeGame.endings.showEnding();CoffeeGame.story.skip();CoffeeGame.story.update(.3)`,'#panel']
 ])
];
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<120&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.requestWillBeSent')requests.set(m.params.requestId,m.params.request.url);if(m.method==='Network.loadingFailed')failed.push({...m.params,url:requests.get(m.params.requestId)});if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push(m.params.response.url);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});await new Promise((r,j)=>{socket.addEventListener('open',r);socket.addEventListener('error',j);});
 for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 await view(1440,900);const pixels=new Map();
 for(const version of ['before','current']){
  await page(version==='before'?baseline:'');await settled();
  const menu=await screenshot(version+'-menu');if(version==='before')pixels.set('menu',menu);else assert.equal(menu,pixels.get('menu'),'approved desktop Canva menu pixels unchanged');
  for(let level=0;level<4;level++)for(const style of ['clean','retro'])for(const light of [true,false]){
   const name=[level,style,light].join('-'),png=await evaluate(gameFixture(level,style,light));
   if(version==='before')pixels.set(name,png);else assert.equal(png,pixels.get(name),'approved canvas scene '+name);
   const map=await evaluate('CoffeeGame.minimap.draw();document.getElementById("minimapCanvas").toDataURL()');
   if(version==='before')pixels.set('map-'+name,map);else assert.equal(map,pixels.get('map-'+name),'approved minimap '+name);
  }
 }
 report.checks.push('approved Canva desktop pixels, 16 gameplay/cup/scenery/lighting canvas fixtures and 16 minimap fixtures are identical');
 for(const [context,w,h,mobile,offline,full]of [
  ['desktop',1440,900,false,false,false],['portrait',390,844,true,false,false],
  ['landscape',844,390,true,false,false],['small-phone',320,568,true,false,false],
  ['fullscreen',1440,900,false,false,true],['offline',390,844,true,true,false]]){
  await view(w,h,mobile);await page('',offline);
  for(const [name,code,scope]of scenes){
   await evaluate(code);
   if(full&&!await evaluate('!!document.fullscreenElement'))await evaluate('document.documentElement.requestFullscreen()');
   await settled();
   if(full&&!await evaluate('!!document.fullscreenElement')){await evaluate('document.documentElement.requestFullscreen()');await settled();}
   if(full)assert.equal(await evaluate('!!document.fullscreenElement'),true,context+' '+name);
   const result=await measure(scope);
   report.layouts.push({context,screen:name,...result});await screenshot(context+'-'+name);
   // Scroll containers are intentional on short viewports; verify that their
   // final action is reachable, rather than shrinking readable text to fit.
   const action=await evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(scope)}),buttons=[...root.querySelectorAll('button')].filter(b=>!b.disabled&&b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden'&&getComputedStyle(b).pointerEvents!=='none');const last=buttons.at(-1);if(!last)return{reachable:true};const y=last.getBoundingClientRect().top;last.scrollIntoView({block:'nearest'});const r=last.getBoundingClientRect();return{scrolled:Math.abs(y-r.top)>1,reachable:r.top>=-.5&&r.bottom<=innerHeight+.5&&r.left>=-.5&&r.right<=innerWidth+.5}})()`);
   if(!action.reachable)result.issues.push('last action unreachable');
   if(mobile&&(action.scrolled||['story-phone','pause-settings'].includes(name)))await screenshot(context+'-'+name+'-controls');
   fs.writeFileSync(path.join(out,'progress.json'),JSON.stringify(report,null,2));
  }
  if(await evaluate('!!document.fullscreenElement'))await evaluate('document.exitFullscreen()');
  console.log('Captured and measured '+context+': '+scenes.length+' screens.');
 }
 // Native focus, hover, navigation and controls, including nested lettering.
 await view(1440,900);await page();await click('#canvaSettings');await settled();
 const motion=await evaluate('CoffeeGame.state.motion');await click('#menuActions button');await settled();assert.equal(await evaluate('CoffeeGame.state.motion'),(motion+1)%3);
 await key('Tab','Tab',9);const focus=await evaluate(`(()=>{const s=getComputedStyle(document.activeElement);return{style:s.outlineStyle,width:s.outlineWidth}})()`);assert.equal(focus.style,'solid');assert.equal(focus.width,'2px');
 await key('Escape','Escape',27);await click('#canvaCredits');assert.ok(await evaluate('document.getElementById("menuDesc").textContent.includes("Sole game developer: Prince Mikael O. Sabdullah")'));await key('Escape','Escape',27);
 await evaluate('CoffeeGame.main.start(0)');await settled();await click('#gamePause');assert.equal(await evaluate('CoffeeGame.state.state'),'pause');await click('#pauseSettingsOpen');await settled();await click('#pauseSettingsBack');await click('#pauseResume');assert.equal(await evaluate('CoffeeGame.state.state'),'play');
 for(const [button,direction]of [['left','left'],['right','right'],['forward','forward'],['backward','backward']]){
  const p=await evaluate(`(()=>{const b=document.getElementById('${button}'),r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  // Desktop controls may be hidden until their existing Controls toggle is used.
  if(!await evaluate('CoffeeGame.presentation.status.controls')){await click('#gameControls');await evaluate('CoffeeGame.presentation.resume()');await settled();}
  const point=await evaluate(`(()=>{const r=document.getElementById('${button}').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});assert.equal(await evaluate(`CoffeeGame.state.keys.${direction}`),true,button+' press');
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});assert.equal(await evaluate(`CoffeeGame.state.keys.${direction}`),false,button+' release');
 }
 await evaluate('CoffeeGame.presentation.pause()');
 report.checks.push('native settings, Credits/Escape, pause/settings/Back/resume and 2px keyboard focus work with nested lettering');
 report.errors=errors;report.failed=failed.filter(v=>!String(typeof v==='string'?v:v.url).endsWith('main-menu-background.png'));
 report.issues=report.layouts.filter(r=>r.issues.length);fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visual identity review</title><style>body{background:#171310;color:#f0dcb8;font:16px/1.6 system-ui;margin:24px}a{color:#e0c394}img{display:block;max-width:100%;max-height:850px;margin:8px 0 30px}h2{font-size:20px}</style><h1>Visual identity review — actual Chrome captures</h1><p><a href="../../index.html">Play root game</a> · <a href="browser.json">Measured checks</a></p>${report.screenshots.map(name=>`<h2>${name}</h2><a href="${name}"><img loading="lazy" src="${name}" alt="${name}"></a>`).join('')}`);
 console.log(JSON.stringify({screens:report.layouts.length,screenshots:report.screenshots.length,issues:report.issues.slice(0,15),issueCount:report.issues.length,errors:errors.length,failed:report.failed},null,2));
 assert.deepEqual(report.issues,[],'layout audit');assert.deepEqual(errors,[],'no script errors');assert.deepEqual(report.failed,[],'no unexpected missing resources');
}finally{socket?.close();browser.kill();server.close();}
