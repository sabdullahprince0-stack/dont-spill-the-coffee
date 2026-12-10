// Actual Chrome menu screenshots and native input checks. Isolated saves;
// generated evidence stays outside production assets and source history.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const root=path.resolve('.'),out=path.join(root,'.local-review/canva-menu');fs.mkdirSync(out,{recursive:true});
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
async function typography(panel,pauseMode=false){
 const measured=await evaluate(`(()=>{
  CoffeeGame.panelTypography.refresh();
  const paused=${pauseMode},dialog=document.getElementById(paused?'pauseMenu':'cafe-dialog'),sheet=dialog.querySelector(paused?'.pause-sheet':'.sheet'),issues=[];
  const title=document.getElementById(paused?'pauseTitle':'menuTitle'),desc=document.getElementById(paused?'pauseHelp':'menuDesc');
  if(!title.querySelector('.panel-hogfish[data-ready=true]'))issues.push('heading not lettered');
  if(title.textContent!=='Credits'&&desc.querySelector('.panel-hogfish'))issues.push('readable paragraph changed');
  const targets=[...dialog.querySelectorAll('button,h2,p')];
  for(const el of [sheet,...targets])if(el.scrollWidth>el.clientWidth+1)issues.push('horizontal overflow: '+el.id);
  const runs=[...dialog.querySelectorAll('.panel-hogfish')].filter(run=>run.getClientRects().length);
  for(const run of runs){
   if(/\\d/.test(run.textContent))issues.push('numeral changed font');
   const c=run.querySelector('canvas'),r=c.getBoundingClientRect(),p=run.closest('button,h2,h3,p').getBoundingClientRect();
   if(c.hidden||r.width<1||r.height<1||r.left<p.left-.5||r.right>p.right+.5||r.top<p.top-.5||r.bottom>p.bottom+.5)issues.push('clipped: '+run.textContent);
   // HTTP allows pixel inspection; offline still checks all layout bounds.
   if(location.protocol==='http:'){
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let ink=0,edge=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]){ink++;if(!x||!y||x===c.width-1||y===c.height-1)edge++;}
    if(!ink||edge)issues.push('ink cropped: '+run.textContent+' '+edge);
   }
  }
  if(title.textContent==='Credits'){
   if(!desc.textContent.includes('Sole game developer: Prince Mikael O. Sabdullah'))issues.push('developer attribution');
   for(const word of ['kevp888','Freesound','CC BY 4.0'])if([...desc.querySelectorAll('.panel-hogfish')].some(r=>r.textContent===word))issues.push('acknowledgment font');
  }
  return{title:title.textContent,runs:runs.length,issues};
 })()`);
 assert.ok(measured.runs>0,panel+' uses atlas');assert.deepEqual(measured.issues,[],panel+' typography');
 (report.typography??=[]).push({panel,...measured});
}
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<120&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.requestWillBeSent')requests.set(m.params.requestId,m.params.request.url);if(m.method==='Network.loadingFailed')failed.push({...m.params,url:requests.get(m.params.requestId)});if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push(m.params.response.url);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
 socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});await new Promise((r,j)=>{socket.addEventListener('open',r);socket.addEventListener('error',j);});
 for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 await view(1920,1080);await load();
 for(let i=0;i<100&&!await evaluate('CoffeeGame.menuSkin.status.controls');i++)await sleep(30);
 assert.equal(await evaluate('CoffeeGame.menuSkin.status.controls'),true);
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1800,y:1000});
 const composed=await screenshot('desktop-1920');
 await evaluate('document.getElementById("cafe").removeAttribute("data-menu-controls")');const reference=await screenshot('reference-1920');
 await evaluate('document.getElementById("cafe").setAttribute("data-menu-controls","ready")');
 report.reference=await evaluate(`(async()=>{const images=await Promise.all(${JSON.stringify([composed,reference])}.map(data=>new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.src='data:image/png;base64,'+data})));const c=document.createElement('canvas');c.width=1920;c.height=1080;const x=c.getContext('2d',{willReadFrequently:true});const p=images.map(im=>{x.clearRect(0,0,1920,1080);x.drawImage(im,0,0);return x.getImageData(0,0,1920,1080).data});let outside=0,max=0,sum=0,n=0;for(let y=0;y<1080;y++)for(let px=0;px<1920;px++)for(let k=0;k<3;k++){const d=Math.abs(p[0][(y*1920+px)*4+k]-p[1][(y*1920+px)*4+k]);if(px<80||px>=672||y<538||y>=892)outside=Math.max(outside,d);else{sum+=d;n++;max=Math.max(max,d);}}return{outside,max,mean:sum/n}})()`);
 assert.equal(report.reference.outside,0,'logo, tagline, artwork and composition are exact PNG pixels');
 for(const [name,w,h,mobile]of [['desktop',1440,900,false],['laptop',1366,768,false],['ultrawide',2560,1080,false],['portrait',390,844,true],['small-portrait',320,568,true],['landscape',844,390,true],['small-landscape',568,320,true]]){
  await view(w,h,mobile);await load();await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:w-5,y:h-5});
  const layout=await evaluate(`(()=>{const r=document.getElementById('canvaStage').getBoundingClientRect(),compact=CoffeeGame.menuSkin.status.compact;return{compact,stage:{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom},buttons:[...document.querySelectorAll(compact?'#canvaTouchActions button':'.canva-hit')].map(b=>{const r=b.getBoundingClientRect();return{label:b.getAttribute('aria-label')||b.textContent,w:r.width,h:r.height,x:r.x,y:r.y,right:r.right,bottom:r.bottom}})}})()`);
  assert.ok(Math.abs(layout.stage.w/layout.stage.h-16/9)<.001,'uniform 16:9 '+name);
  for(const b of layout.buttons)assert.ok(b.w>=44&&b.h>=44&&b.x>=0&&b.y>=0&&b.right<=w+.1&&b.bottom<=h+.1,'reachable 44px action '+name+' '+b.label);
  report.layouts.push({name,...layout});await screenshot(name+'-menu');
  for(const [action,panel]of [[1,'routes'],[2,'settings'],[3,'credits']]){
   await click(layout.compact?'#canvaTouchActions [data-menu-index="'+action+'"]':'.canva-hit[data-menu-index="'+action+'"]');
   await typography(name+'-'+panel);await screenshot(name+'-'+panel);await key('Escape','Escape',27);
  }
  await evaluate('CoffeeGame.main.start(0);CoffeeGame.presentation.pause();document.getElementById("pauseSettingsOpen").click()');
  await typography(name+'-pause-settings',true);await screenshot(name+'-pause-settings');
 }
 report.checks.push('exact original artwork outside menu control area; seven desktop/mobile layouts retain 16:9 and 44px actions');
 await view(1440,900);await load();await click('#canvaRoutes');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Route select');
 assert.deepEqual(await evaluate('[...document.querySelectorAll("#menuActions button")].slice(0,4).map(b=>b.disabled)'),[false,true,true,true]);await screenshot('route-select-fresh');
 await key('Escape','Escape',27);assert.equal(await evaluate('document.getElementById("cafe-dialog").hidden'),true);
 await click('#canvaSettings');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Settings');await screenshot('settings');
 const motion=await evaluate('CoffeeGame.state.motion');await click('#menuActions button');assert.equal(await evaluate('CoffeeGame.state.motion'),(motion+1)%3);await typography('settings-after-motion-change');
 const progressBeforeSettings=await evaluate('JSON.stringify(CoffeeGame.state.save)');
 for(let option=1;option<=7;option++){await click('#menuActions button:nth-child('+option+')');await typography('settings-option-'+option);}
 assert.equal(await evaluate('JSON.stringify(CoffeeGame.state.save)'),progressBeforeSettings);await key('Escape','Escape',27);
 await click('#canvaCredits');const credits=await evaluate('document.getElementById("menuDesc").textContent');assert.ok(credits.includes('Kevin Luce')&&credits.includes('CC BY 4.0')&&credits.includes('Sole game developer: Prince Mikael O. Sabdullah'));await screenshot('credits');
 await key('Tab','Tab',9);assert.equal(await evaluate('document.activeElement.textContent'),'Back');await key('Escape','Escape',27);
 await evaluate(`CoffeeGame.state.save={unlocked:3,best:[.9,.9,.9,.9]};CoffeeGame.persistProgress();CoffeeGame.ui.showCafe()`);
 await click('#canvaRoutes');assert.equal(await evaluate('document.querySelectorAll("#menuActions button")[0].textContent'),'Continue journey');await screenshot('route-select-complete');
 await click('#menuActions button');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Journey complete');await screenshot('completed-campaign-options');await key('Escape','Escape',27);
 const saved=await evaluate('JSON.stringify(CoffeeGame.state.save)');await click('#canvaStart');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'One coffee. One crush.');await screenshot('start-confirmation');
 await click('#menuActions button');assert.equal(await evaluate('CoffeeGame.story.status.scene'),'opening');assert.equal(await evaluate('JSON.stringify(CoffeeGame.state.save)'),saved);await screenshot('start-story');
 await evaluate('CoffeeGame.story.skip();CoffeeGame.story.update(.2)');assert.equal(await evaluate('CoffeeGame.state.level'),0);assert.equal(await evaluate('CoffeeGame.state.state'),'play');
 await evaluate('CoffeeGame.ui.showCafe()');await key('ArrowDown','ArrowDown',40);assert.equal(await evaluate('document.activeElement.id'),'canvaRoutes');await screenshot('keyboard-route-highlight');
 await key('Enter','Enter',13);assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Route select');await key('Escape','Escape',27);
 await key('End','End',35);assert.equal(await evaluate('document.activeElement.id'),'canvaCredits');await screenshot('keyboard-credits-highlight');
 report.checks.push('all four native menu actions, locked routes, completed-campaign Continue/View ending, settings changes, credits, keyboard and Start without save erase');
 // Native browser fullscreen is unchanged; exercise the new menu inside it.
 await evaluate('document.documentElement.requestFullscreen()');await sleep(150);assert.equal(await evaluate('!!document.fullscreenElement'),true);await screenshot('fullscreen-menu');
 for(const [action,panel]of [[1,'routes'],[2,'settings'],[3,'credits']]){
  if(!await evaluate('!!document.fullscreenElement'))await evaluate('document.documentElement.requestFullscreen()');
  // Native keyboard input is independent of headless fullscreen mouse scaling.
  await evaluate(`document.querySelector(CoffeeGame.menuSkin.status.compact?'#canvaTouchActions [data-menu-index="${action}"]':'.canva-hit[data-menu-index="${action}"]').focus()`);
  await key('Enter','Enter',13);assert.equal(await evaluate('!!document.fullscreenElement'),true);
  await typography('fullscreen-'+panel);await screenshot('fullscreen-'+panel);await evaluate('CoffeeGame.ui.closeCafeDialog()');
 }
 await evaluate('document.exitFullscreen()');
 await view(390,844,true);await load(true);await screenshot('offline-portrait-menu');await click('#canvaTouchActions [data-menu-index="1"]');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Route select');await typography('offline-routes');await screenshot('offline-portrait-routes');
 await key('Escape','Escape',27);await click('#canvaTouchActions [data-menu-index="2"]');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Settings');await typography('offline-settings');await screenshot('offline-portrait-settings');await key('Escape','Escape',27);
 await click('#canvaTouchActions [data-menu-index="3"]');await typography('offline-credits');await screenshot('offline-portrait-credits');await key('Escape','Escape',27);
 report.checks.push('native fullscreen; offline file:// menu and touch-sized route/settings actions');
 report.checks.push('Hogfish panel lettering: seven layouts, pause Settings, fullscreen and offline; no cropped ink, horizontal overflow or changed numeric/body fonts');
 await view(1440,900);failControls=true;await load();assert.equal(await evaluate('CoffeeGame.menuSkin.active'),true);await screenshot('complete-png-hotspot-fallback');await click('#canvaCredits');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Credits');
 failControls=false;failMenu=true;await load(false,false);assert.equal(await evaluate('CoffeeGame.menuSkin.active'),false);await screenshot('original-menu-fallback');await click('#menuSettings');assert.equal(await evaluate('document.getElementById("menuTitle").textContent'),'Settings');
 report.checks.push('failed control overlays retain complete-PNG accessible hotspots; failed Canva image restores original functional menu');
 report.errors=errors;report.expectedMissing=failed.filter(v=>/main-menu-background\.png|main-menu\.png|menu-(surface|selection|labels)\.png/.test(typeof v==='string'?v:v.url||''));report.unexpected=failed.filter(v=>!report.expectedMissing.includes(v));
 fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(report.unexpected.length,0,JSON.stringify(report.unexpected));
 fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Canva main menu review</title><style>body{background:#171310;color:#ead7b4;font:16px/1.6 system-ui;margin:24px}a{color:#e0c394}img{display:block;max-width:100%;max-height:850px;margin:8px 0 30px}h2{font-size:20px}</style><h1>Finished Canva menu — actual browser captures</h1><p><a href="../../index.html">Play root game</a> · <a href="browser.json">Measured checks</a></p>${report.screenshots.map(name=>`<h2>${name}</h2><a href="${name}"><img loading="lazy" src="${name}" alt="${name}"></a>`).join('')}`);
 console.log(JSON.stringify({reference:report.reference,checks:report.checks,screenshots:report.screenshots.length,errors:errors.length,unexpected:report.unexpected.length},null,2));
}finally{socket?.close();browser.kill();server.close();}
