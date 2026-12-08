// Real Chrome desktop/touch review and a temporary, local-file-compatible demo.
// Usage: node tools/turning-review.mjs [path-to-chrome-or-edge] [--baseline previous-render.js]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';

const root=fileURLToPath(new URL('../',import.meta.url));
const baselineArg=process.argv.indexOf('--baseline');
const previousRenderer=baselineArg>=0?fs.readFileSync(process.argv[baselineArg+1],'utf8'):null;
const output=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-turning-review-'));
const demo=path.join(output,'demo');fs.mkdirSync(demo);
for(const folder of ['js','css','assets'])fs.cpSync(path.join(root,folder),path.join(demo,folder),{recursive:true});
fs.writeFileSync(path.join(demo,'index.html'),fs.readFileSync(path.join(root,'index.html'),'utf8').replace('</body>','<script src="review.js"></script></body>'));
fs.writeFileSync(path.join(demo,'review.js'),`(function(){
  const g=CoffeeGame,s=g.state;
  const style=document.createElement('style');style.textContent='#turn-review{font:13px Georgia;line-height:1.5;border:1px solid #82705a;padding:10px;margin:8px}#turn-review button,#turn-review select{font:inherit;padding:7px;margin:3px;background:#231c16;color:#e5d1b0;border:1px solid #82705a}#review-values{font-family:monospace}';document.head.append(style);
  // DevTools hides scrollbars for screenshots. Hide them in this temporary
  // page too, so its centered canvas does not shift between measurement/capture.
  style.textContent+='html{scrollbar-width:none}html::-webkit-scrollbar{width:0;height:0}';
  const panel=document.createElement('section');panel.id='turn-review';
  panel.innerHTML='<details open><summary>Temporary predictive guide review</summary><p>Faded keys + PREPARE ONLY: recognize the keys and wait. Bright keys + TAP TO BALANCE: tap briefly, then release. W / up = forward; S / down = back; A / D = left / right. Diagonals use both keys together. Test buttons schedule real force envelopes; they never set slosh. Notice below affects this demo only. Natural events uses the unchanged game scheduler, including its shorter late-route warnings.</p><label>Route <select id="review-route"></select></label> <label>Demo notice <select id="review-notice"><option value=".15">150 ms (short)</option><option value=".2">200 ms</option><option value=".4">400 ms</option><option value=".7">700 ms</option><option value="1.1" selected>1100 ms</option></select></label><div id="review-fixtures"></div><button id="review-restart">Reset cup</button><button id="review-natural">Natural events</button><p id="review-values"></p><p id="review-timing"></p></details>';
  document.getElementById('game').prepend(panel);
  const select=document.getElementById('review-route');g.routes.levels.forEach((l,i)=>select.add(new Option('0'+(i+1)+' · '+l[0],i)));
  const fixtures=[['throttle','Throttle'],['brake','Braking'],['left','Left turn'],['right','Right turn'],['pothole','Pothole'],['throttle-left','Throttle + left'],['brake-right','Brake + right'],['all','Throttle + left + pothole'],['coast','Clear events']];
  const coffeePresets={'coffee-forward':'brake','coffee-back':'throttle','coffee-left':'right','coffee-right':'left',
    'coffee-forward-left':'brake-right','coffee-forward-right':'brake-left','coffee-back-left':'throttle-right','coffee-back-right':'throttle-left'};
  for(const key of Object.keys(coffeePresets))fixtures.push([key,key.replace('coffee-','Coffee ').replaceAll('-',' ')]);
  function restart(natural=false){g.main.start(+select.value);timing=null;if(!natural){s.next=Infinity;s.nextTurn=Infinity;}}
  let timing=null;
  function trigger(type){
    const directionProbe=!!coffeePresets[type];
    if(directionProbe){restart();type=coffeePresets[type];}
    if(s.state!=='play')restart();s.next=s.nextTurn=Infinity;
    g.counterbalance.reset();
    if(type==='coast'){s.event=s.turn=s.bumpEvent=null;timing=null;return;}
    const start=s.t+Number(document.getElementById('review-notice').value);
    timing={start,previewAt:null,activeAt:null};
    if(type.includes('throttle')||type.includes('brake')||type==='all'){
      const brake=type.includes('brake');s.event={kind:brake?'BRAKE!':'FULL THROTTLE!',start,dur:1.6,force:(brake?-1:1)*g.routes.levels[s.level][2]*1.1};
    }
    if(type.includes('left')||type.includes('right')||type==='all'){
      const route=g.routes.turns[s.level],direction=type.includes('right')?1:-1;
      if(directionProbe){
        const force=g.routes.levels[s.level][2]*1.1;
        const expectedSpeed=Math.max(3,Math.min(23,s.speed+(type.includes('brake')?-1:type.includes('throttle')?1:0)*force*.8));
        s.turn={kind:direction<0?'LEFT TURN!':'RIGHT TURN!',direction,start,dur:1.6,radius:expectedSpeed*expectedSpeed/force,intensity:1};
      }else s.turn={kind:direction<0?'LEFT TURN!':'RIGHT TURN!',direction,start,dur:2.8,radius:Math.max(route.radius[0],s.speed*s.speed*route.intensity/route.maxA),intensity:route.intensity};
    }
    if(type==='pothole'||type==='all')s.bumpEvent={kind:'POTHOLE!',start,dur:.72};
    g.audio.warning();
  }
  for(const [type,label] of fixtures){const b=document.createElement('button');b.textContent=label;b.dataset.fixture=type;b.onclick=()=>trigger(type);document.getElementById('review-fixtures').append(b);}
  document.getElementById('review-restart').onclick=()=>restart();document.getElementById('review-natural').onclick=()=>restart(true);select.onchange=()=>restart();
  window.turnReview={trigger,restart,get timing(){return timing}};
  function stats(){document.getElementById('review-values').textContent='v '+s.speed.toFixed(1)+' m/s · ax '+s.ax.toFixed(2)+' · az '+s.az.toFixed(2)+' m/s² · slosh X '+(s.sloshX*180/Math.PI).toFixed(1)+'° / Z '+(s.sloshZ*180/Math.PI).toFixed(1)+'° · scenery '+(g.render.scenery.scrollRate*.58).toFixed(1)+' px/s';requestAnimationFrame(stats);}
  function guideStats(){
    const guide=g.counterbalance;
    if(timing){
      if(guide.phase==='anticipation'&&timing.previewAt===null)timing.previewAt=s.t;
      if(guide.phase==='active'&&timing.activeAt===null)timing.activeAt=s.t;
    }
    document.getElementById('review-timing').textContent='Guide: '+guide.phase+' '+guide.keys.split('').join(' + ')+(timing?' | Force onset in '+Math.round((timing.start-s.t)*1000)+' ms | First preview: '+(timing.previewAt===null?'pending':Math.round((timing.start-timing.previewAt)*1000)+' ms before onset')+' | First active: '+(timing.activeAt===null?'pending':Math.round((timing.activeAt-timing.start)*1000)+' ms after onset'):'');
    requestAnimationFrame(guideStats);
  }
  restart();stats();guideStats();
})();`);

const profile=path.join(output,'profile');
const executable=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser=spawn(executable,['--headless=new','--disable-gpu','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--autoplay-policy=no-user-gesture-required','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
class CDP{
  id=0;pending=new Map();events=[];
  constructor(socket){this.socket=socket;socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id)return this.events.push(m);const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});socket.addEventListener('close',()=>{for(const p of this.pending.values())p.reject(Error('Browser closed'));this.pending.clear();});}
  send(method,params={}){const id=++this.id,p=new Promise((resolve,reject)=>this.pending.set(id,{resolve,reject}));this.socket.send(JSON.stringify({id,method,params}));return p;}
  async evaluate(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
}
function pixels(base64){
  const png=Buffer.from(base64,'base64'),parts=[],width=png.readUInt32BE(16),height=png.readUInt32BE(20),channels=png[25]===6?4:3;
  for(let p=8;p<png.length;){const n=png.readUInt32BE(p);if(png.toString('ascii',p+4,p+8)==='IDAT')parts.push(png.subarray(p+8,p+8+n));p+=n+12;}
  const raw=inflateSync(Buffer.concat(parts)),stride=width*channels,out=Buffer.alloc(stride*height);
  for(let y=0,p=0;y<height;y++){const filter=raw[p++];for(let col=0;col<stride;col++){const at=y*stride+col,a=col>=channels?out[at-channels]:0,b=y?out[at-stride]:0,d=y&&col>=channels?out[at-stride-channels]:0,v=a+b-d,pa=Math.abs(v-a),pb=Math.abs(v-b),pc=Math.abs(v-d);out[at]=raw[p++]+[0,a,b,Math.floor((a+b)/2),pa<=pb&&pa<=pc?a:pb<=pc?b:d][filter];}}
  const result=channels===3?out:Buffer.from(out.filter((_,i)=>i%4!==3));result.width=width;result.height=height;return result;
}
function difference(a,b){assert.equal(a.length,b.length);let n=0;for(let i=0;i<a.length;i++)n+=Math.abs(a[i]-b[i]);return n/a.length;}
function inside(x,y,p){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function edgeDistance(x,y,p){let distance=Infinity;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));distance=Math.min(distance,Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy));}return distance;}
let c;
const observations={routes:[],directions:[],loops:[],liquidCaptures:[]};
try{
  const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});c=new CDP(socket);
  for(const method of ['Page.enable','Runtime.enable','Network.enable'])await c.send(method);
  await c.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  observations.browser=(await c.send('Browser.getVersion')).product;
  const viewport=(width,height,mobile=false)=>c.send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
  async function load(file){const url=pathToFileURL(file).href;await c.send('Page.navigate',{url});let loaded=false;for(let i=0;i<150;i++){loaded=await c.evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&typeof CoffeeGame==='object'`);if(loaded)break;await sleep(50);}assert.ok(loaded);}
  async function click(selector){const p=await c.evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await c.send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});}
  async function press(key,modifiers=0){const vk={Tab:9,Enter:13,Escape:27}[key]||key.toUpperCase().charCodeAt(0);for(const type of ['keyDown','keyUp'])await c.send('Input.dispatchKeyEvent',{type,key,code:key.length===1?'Key'+key.toUpperCase():key,modifiers,windowsVirtualKeyCode:vk,...(type==='keyDown'&&key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});}
  async function capture(name,clip=false){let box;if(clip)box=await c.evaluate(`(()=>{const r=document.getElementById('c').getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()`);const {data}=await c.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,...(box?{clip:box}:{})});if(name)fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(data,'base64'));const result=pixels(data);result.png=data;return result;}
  const state=()=>c.evaluate(`(()=>{const s=CoffeeGame.state;return{level:s.level,t:s.t,ax:s.ax,az:s.az,ay:s.ay,x:s.sloshX,z:s.sloshZ,tiltX:s.tiltX,tiltZ:s.tiltZ,amount:s.amount,radius:s.turnRadius,yaw:s.yawRate,pan:CoffeeGame.render.scenery.pan,scroll:CoffeeGame.render.scenery.scroll}})()`);
  await viewport(1280,800);await load(path.join(root,'index.html'));await capture('main-menu');
  await c.send('Accessibility.enable');
  let ax=(await c.send('Accessibility.getFullAXTree')).nodes;
  for(const name of ['Start Journey','Continue Journey','Settings','Credits'])assert.ok(ax.some(n=>n.role?.value==='button'&&n.name?.value===name),'accessible menu name: '+name);
  await press('Tab');
  // showCafe briefly focuses then blurs Start. Chrome retains that sequential
  // focus position, so the first Tab may enter at Settings; Shift+Tab must
  // still reach Start and forward navigation must skip disabled Continue.
  const entry=await c.evaluate(`document.activeElement.id`);
  assert.ok(['menuStart','menuSettings'].includes(entry),'keyboard menu entry');
  if(entry==='menuSettings')await press('Tab',8);
  assert.equal(await c.evaluate(`document.activeElement.id`),'menuStart','Start is reachable by keyboard');
  await press('Tab');assert.equal(await c.evaluate(`document.activeElement.id`),'menuSettings','disabled Continue is skipped');
  await press('Enter');assert.equal(await c.evaluate(`document.activeElement.textContent`),'Motion: gentle');
  ax=(await c.send('Accessibility.getFullAXTree')).nodes;
  assert.ok(ax.some(n=>n.role?.value==='dialog'&&n.name?.value==='Settings'),'named settings dialog');
  for(let i=0;i<4;i++)await press('Tab');
  assert.equal(await c.evaluate(`document.activeElement.textContent`),'Motion: gentle','forward dialog focus trap');
  await press('Tab',8);assert.equal(await c.evaluate(`document.activeElement.textContent`),'Back','reverse dialog focus trap');
  await press('Escape');assert.equal(await c.evaluate(`document.activeElement.id`),'menuSettings','Escape restores trigger focus');
  await click('#menuStart');await click('#menuActions button');
  ax=(await c.send('Accessibility.getFullAXTree')).nodes;
  for(const name of ['Tilt cup forward: W or up arrow','Tilt cup backward: S or down arrow','Tilt cup left: A or left arrow','Tilt cup right: D or right arrow'])
    assert.ok(ax.some(n=>n.role?.value==='button'&&n.name?.value===name),'accessible control: '+name);
  assert.ok(ax.some(n=>n.name?.value==='Coffee cup inside a moving jeepney'),'named canvas');
  assert.ok(ax.filter(n=>!n.ignored&&n.role?.value==='button').every(n=>n.name?.value?.trim()),'every exposed button is named');
  assert.equal(await c.evaluate(`document.getElementById('physicsToggle').getAttribute('aria-expanded')`),'false');
  await press('i');assert.equal(await c.evaluate(`document.getElementById('physicsToggle').getAttribute('aria-expanded')`),'true');await press('i');
  await c.evaluate(`document.getElementById('sloshGuide').focus()`);await press('Enter');
  assert.equal(await c.evaluate(`CoffeeGame.counterbalance.mode`),'standard','keyboard assistance cycle');await press('Enter');
  assert.equal(await c.evaluate(`CoffeeGame.counterbalance.enabled`),false,'keyboard guide toggle');
  assert.equal(await c.evaluate(`document.getElementById('sloshGuide').getAttribute('aria-pressed')`),'false');
  await press('Enter');assert.equal(await c.evaluate(`CoffeeGame.counterbalance.enabled`),true);
  for(const expected of [1,2,0]){await click('#motion');assert.equal(await c.evaluate(`CoffeeGame.state.motion`),expected);}
  await click('#mute');assert.equal(await c.evaluate(`document.getElementById('mute').getAttribute('aria-pressed')`),'false');await click('#mute');
  await sleep(300);assert.ok(await c.evaluate(`CoffeeGame.audio.status.state==='running'&&CoffeeGame.audio.status.bed>.5`),'native playing audio');
  await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:'w'});
  await c.evaluate(`window.dispatchEvent(new Event('blur'))`);
  assert.ok(await c.evaluate(`CoffeeGame.state.state==='pause'&&Object.keys(CoffeeGame.state.keys).length===0`),'blur pauses and clears keys');
  await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:'w'});
  await sleep(500);assert.ok(await c.evaluate(`CoffeeGame.audio.status.bed<.05`),'pause audio fade');
  await press('p');assert.equal(await c.evaluate(`CoffeeGame.state.state`),'play');
  await press('r');assert.ok(await c.evaluate(`CoffeeGame.state.t<.1`),'native restart');
  await c.evaluate(`CoffeeGame.ui.showCafe()`);await sleep(500);assert.ok(await c.evaluate(`CoffeeGame.audio.status.bed<.01`),'menu audio fade');
  await click('#menuStart');await click('#menuActions button');
  observations.accessibility={checks:'Chrome accessibility tree names, keyboard menu entry, forward/reverse dialog trap, Escape focus restoration, four control labels, named canvas, toggle states, blur/pause/restart, motion/sound controls and native Web Audio fades'};
  console.log('PASS: accessibility names, keyboard/focus navigation, toggle semantics, blur/pause/restart, all motion settings, sound and Web Audio fades.');
  for(const [key,field,sign] of [['w','tiltZ',1],['s','tiltZ',-1],['a','tiltX',-1],['d','tiltX',1],['ArrowUp','tiltZ',1],['ArrowDown','tiltZ',-1]]){
    await c.evaluate(`CoffeeGame.main.start(0)`);await c.send('Input.dispatchKeyEvent',{type:'keyDown',key});await sleep(170);assert.equal(Math.sign((await state())[field]),sign,key+' physical lean');await c.send('Input.dispatchKeyEvent',{type:'keyUp',key});
  }
  console.log('PASS: actual production file:// menu/start and native WASD/arrow controls.');
  // Observe the unmodified production scheduler and requestAnimationFrame loop,
  // with no fixture events, artificial slosh, seeded replacements or auto-input.
  observations.natural=await c.evaluate(`(async()=>{const g=CoffeeGame;g.main.start(0);let drive=false,turn=false;const phases=new Set(),keys=new Set();for(let i=0;i<240;i++){const s=g.state;drive=drive||!!(s.event&&s.t>=s.event.start&&Math.abs(s.az)>.01);turn=turn||!!(s.turn&&s.t>=s.turn.start&&Math.abs(s.ax)>.01);phases.add(g.counterbalance.phase);if(g.counterbalance.keys)keys.add(g.counterbalance.keys);if(s.t>5.8&&drive&&turn&&phases.has('anticipation')&&phases.has('active'))break;await new Promise(r=>setTimeout(r,80))}return{t:g.state.t,drive,turn,phases:[...phases],keys:[...keys]}})()`);
  assert.ok(observations.natural.drive&&observations.natural.turn,'native natural driving and turning forces');
  assert.ok(observations.natural.phases.includes('anticipation')&&observations.natural.phases.includes('active'),'predictive phases during natural native gameplay');
  await capture('natural-events',true);
  console.log('PASS: production natural driving/turning events and predictive prepare/active phases on the native animation loop.');
  // Advance the real scheduled integrator deterministically to each phase, then
  // freeze its vehicle step for captures. Production guide update/draw continues.
  await c.evaluate(`window.reviewPhysicalStep=CoffeeGame.physics.step;CoffeeGame.physics.step=()=>{}`);
  const guideCues=[];
  async function guideFixture(force,turn,time){
    await c.evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(0);s.next=s.nextTurn=Infinity;if(${force})s.event={kind:'drive',start:1,dur:1.6,force:${force}};if(${turn})s.turn={kind:'turn',start:1,dur:1.6,direction:${turn},radius:12,intensity:1};for(let i=0;i<${Math.round(time*120)};i++){reviewPhysicalStep(1/120);g.counterbalance.update(1/120)}g.render.draw()})()`);
  }
  for(const [force,turn,keys] of [[3,0,'W'],[-3,0,'S'],[0,1,'D'],[0,-1,'A'],[3,1,'WD'],[3,-1,'WA'],[-3,1,'SD'],[-3,-1,'SA']]){
    await guideFixture(force,turn,.5);
    assert.equal(await c.evaluate(`CoffeeGame.counterbalance.phase`),'anticipation');
    assert.equal(await c.evaluate(`CoffeeGame.counterbalance.keys`),keys,'scheduled faded key cue');
    assert.equal(await c.evaluate(`CoffeeGame.counterbalance.recommendation`),'','preview does not authorize input');
    await capture('prepare-'+keys,true);
    await guideFixture(force,turn,1.4);
    assert.equal(await c.evaluate(`CoffeeGame.counterbalance.recommendation`),keys,'beneficial active key cue');
    await capture('counterbalance-'+keys,true);guideCues.push({force,turn,keys});
  }
  await viewport(390,844,true);await c.evaluate(`document.getElementById('c').scrollIntoView({block:'center'})`);await capture('counterbalance-mobile');
  assert.ok(await c.evaluate(`document.documentElement.scrollWidth<=innerWidth`),'mobile guide fits viewport');
  await guideFixture(-3,-1,.5);await capture('prepare-mobile');
  await guideFixture(0,0,.5);
  assert.equal(await c.evaluate(`CoffeeGame.counterbalance.phase`),'hidden','balanced indicator hidden without impending forces');
  await c.evaluate(`CoffeeGame.physics.step=reviewPhysicalStep`);await viewport(1280,800);
  observations.guideCues=guideCues;
  console.log('PASS: eight faded/active scheduled key cues, near-cup captures, mobile layout and balanced hiding.');
  await load(path.join(demo,'index.html'));
  // Existing rendering/control regression cases use the shortest demo notice;
  // the delivered manual demo defaults to 1100 ms so both phases are easy to try.
  await c.evaluate(`document.getElementById('review-notice').value='.15'`);
  assert.ok(await c.evaluate(`CoffeeGame.render.sloshGuide&&document.getElementById('sloshGuide').getAttribute('aria-pressed')==='true'`));
  await click('#sloshGuide');assert.equal(await c.evaluate(`CoffeeGame.counterbalance.mode`),'standard');
  await click('#sloshGuide');assert.ok(await c.evaluate(`!CoffeeGame.render.sloshGuide&&document.getElementById('sloshGuide').getAttribute('aria-pressed')==='false'`));
  await click('#sloshGuide');assert.ok(await c.evaluate(`CoffeeGame.render.sloshGuide`));
  for(const [type,x,z] of [['throttle',0,-1],['brake',0,1],['left',1,0],['right',-1,0],['throttle-left',1,-1],['brake-right',-1,1]]){
    await click('#review-restart');await click('[data-fixture="'+type+'"]');await sleep(1050);
    const s=await state();if(x)assert.equal(Math.sign(s.x),x);else assert.ok(Math.abs(s.x)<.001);if(z)assert.equal(Math.sign(s.z),z);else assert.ok(Math.abs(s.z)<.001);
    observations.directions.push({type,...s});await capture('direction-'+type,true);
  }
  // Matched-state gameplay captures: directional presets use the real forces.
  // Freeze the result so optional old/new comparisons have identical simulation.
  for(const [name,dx,dz] of [['forward',0,1],['back',0,-1],['left',-1,0],['right',1,0],['forward-left',-1,1],['forward-right',1,1],['back-left',-1,-1],['back-right',1,-1]]){
    await click('[data-fixture="coffee-'+name+'"]');await sleep(1150);
    const s=await state();if(dx)assert.equal(Math.sign(s.x),dx);else assert.ok(Math.abs(s.x)<.001);if(dz)assert.equal(Math.sign(s.z),dz);else assert.ok(Math.abs(s.z)<.001);
    await c.evaluate(`CoffeeGame.ui.pause();document.getElementById('panel').hidden=true;window.currentSloshRenderer=CoffeeGame.render;window.frozenLiquidState=JSON.stringify(CoffeeGame.state,(key,value)=>key==='monitorClock'?undefined:value);CoffeeGame.render.sloshGuide=true;CoffeeGame.render.draw()`);
    await capture('slosh-'+name+'-after',true);
    if(previousRenderer){
      await c.evaluate(previousRenderer);
      await c.evaluate(`Object.assign(CoffeeGame.render.scenery,currentSloshRenderer.scenery);CoffeeGame.render.draw()`);
      await capture('slosh-'+name+'-before',true);
      await c.evaluate(`CoffeeGame.render=currentSloshRenderer;CoffeeGame.render.draw()`);
    }
    // These pixel-mask assertions specifically protect the retained 2D fallback.
    await c.evaluate(`CoffeeGame.cup3dBridge?.setMode('2d')`);
    const maskText=fs.readFileSync(path.join(root,'js/render.js'),'utf8').match(/const cavity = (\[.*\]);/)[1];
    const mask=JSON.parse(maskText.replace(/([\[,])\s*\./g,(_,prefix)=>prefix+'0.'));
    const polygon=await c.evaluate(`${JSON.stringify(mask)}.map(p=>CoffeeGame.render.cupPoint(...p))`);
    await c.evaluate(`window.savedFullDraw=CoffeeGame.render.draw;window.savedLiquidDraw=CoffeeGame.render.drawLiquid;CoffeeGame.render.draw=()=>{const c=document.getElementById('c'),x=c.getContext('2d');x.clearRect(0,0,900,506);x.fillStyle='#201a14';x.fillRect(0,0,900,506);CoffeeGame.render.drawCup()};CoffeeGame.render.drawLiquid=()=>{};CoffeeGame.render.draw()`);
    await sleep(250);const empty=await capture(null,true);
    await c.evaluate(`CoffeeGame.render.drawLiquid=savedLiquidDraw;CoffeeGame.render.draw()`);
    await sleep(250);const painted=await capture(null,true);
    const screenPolygon=polygon.map(([x,y])=>[x*painted.width/900,y*painted.height/506]);
    let outside=0,changed=0;const leaked=[];
    for(let p=0;p<painted.length;p+=3){const delta=Math.max(Math.abs(painted[p]-empty[p]),Math.abs(painted[p+1]-empty[p+1]),Math.abs(painted[p+2]-empty[p+2]));if(delta<=2)continue;changed++;const x=(p/3)%painted.width+.5,y=Math.floor(p/3/painted.width)+.5;if(!inside(x,y,screenPolygon)&&edgeDistance(x,y,screenPolygon)>2){outside++;if(leaked.length<100)leaked.push({x,y,delta,distance:edgeDistance(x,y,screenPolygon)});}}
    if(outside){fs.writeFileSync(path.join(output,'clip-empty.png'),Buffer.from(empty.png,'base64'));fs.writeFileSync(path.join(output,'clip-painted.png'),Buffer.from(painted.png,'base64'));fs.writeFileSync(path.join(output,'clip-debug.json'),JSON.stringify({name,polygon:screenPolygon,width:painted.width,height:painted.height,leaked},null,2));console.log('Clipping evidence:',output);}
    assert.ok(changed>100,'liquid visibly changes the opening');assert.equal(outside,0,'liquid/highlights/ripples remain inside cup mask');
    await c.evaluate(`CoffeeGame.render.draw=savedFullDraw;CoffeeGame.render.draw()`);
    await c.evaluate(`CoffeeGame.cup3dBridge?.setMode('3d')`);
    assert.ok(await c.evaluate(`JSON.stringify(CoffeeGame.state,(key,value)=>key==='monitorClock'?undefined:value)===frozenLiquidState`),'drawing never changes simulation state');
    observations.liquidCaptures.push({name,...s,changedOpeningPixels:changed,pixelsOutsideMask:outside,after:'slosh-'+name+'-after.png',before:previousRenderer?'slosh-'+name+'-before.png':null});
  }
  await c.evaluate(`CoffeeGame.render.sloshGuide=false`);
  console.log('PASS: eight actual displacement directions captured; old/new simulation state unchanged.');
  // Verify actual vertical road pulses separately and while a drive + turn run.
  await click('#review-restart');await click('[data-fixture="all"]');let peak=0;
  for(let i=0;i<12;i++){await sleep(45);peak=Math.max(peak,Math.abs((await state()).ay));}assert.ok(peak>.1,'pothole overlaps drive and turn');
  await capture('three-axes',true);
  for(const mobile of [false,true]){
    await viewport(mobile?390:1280,mobile?844:800,mobile);await c.send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
    for(let level=0;level<await c.evaluate('CoffeeGame.routes.levels.length');level++){
      await c.evaluate(`document.getElementById('review-route').value='${level}';document.getElementById('review-route').dispatchEvent(new Event('change'))`);
      await click('[data-fixture="throttle-left"]');await sleep(850);
      const s=await state();assert.equal(s.level,level);assert.ok(s.ax<0&&s.az>0&&s.x>0&&s.z<0);assert.ok(s.pan>0,'left yaw pans world right');
      assert.ok(await c.evaluate(`document.documentElement.scrollWidth<=innerWidth`),'responsive width');
      if(mobile){
        const points=await c.evaluate(`['forward','right'].map((id,i)=>{const n=document.getElementById(id);n.scrollIntoView({block:'center'});return id}).map((id,i)=>{const r=document.getElementById(id).getBoundingClientRect();return{id:i+1,x:r.x+r.width/2,y:r.y+r.height/2,radiusX:2,radiusY:2,force:1}})`);
        await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await sleep(130);
        assert.ok(await c.evaluate(`CoffeeGame.state.keys.forward&&CoffeeGame.state.keys.right`),'two-finger diagonal');
        // Lift the forward pointer by its id; keep the right pointer captured.
        await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[points[0]]});await sleep(50);assert.ok(await c.evaluate(`!CoffeeGame.state.keys.forward&&CoffeeGame.state.keys.right`),'partial touch release: '+await c.evaluate(`JSON.stringify(CoffeeGame.state.keys)`));
        await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(40);assert.ok(await c.evaluate(`!CoffeeGame.state.keys.forward&&!CoffeeGame.state.keys.right`));
        assert.ok(await c.evaluate(`['left','right','forward','backward'].every(id=>{const r=document.getElementById(id).getBoundingClientRect();return r.width>=44&&r.height>=44})`),'touch target sizes');
      }
      await c.evaluate(`document.getElementById('c').scrollIntoView({block:'center'})`);await capture((mobile?'mobile':'desktop')+'-route-'+(level+1));observations.routes.push({mobile,...s});
    }
  }
  await viewport(844,390,true);await click('#review-restart');await click('[data-fixture="brake-right"]');await sleep(800);await c.evaluate(`document.getElementById('c').scrollIntoView({block:'center'})`);await capture('mobile-landscape');assert.ok(await c.evaluate(`document.documentElement.scrollWidth<=innerWidth`));
  await viewport(1280,900);await c.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await c.evaluate(`document.getElementById('review-route').value='3';document.getElementById('review-route').dispatchEvent(new Event('change'))`);await click('[data-fixture="throttle-left"]');await sleep(1000);await click('#physicsToggle');
  assert.ok(await c.evaluate(`['pax','paz','pradius','pyaw','ptheta','pthetaZ','pslosh','psloshZ'].every(id=>Number.isFinite(Number(document.getElementById(id).textContent)))`),'monitor values');await capture('physics-monitor');await click('#physicsToggle');
  // Freeze the actual renderer at each wrap, with nonzero turning pan retained.
  for(let level=0;level<await c.evaluate('CoffeeGame.routes.levels.length');level++){
    await c.evaluate(`CoffeeGame.main.start(${level});CoffeeGame.ui.pause();document.getElementById('panel').hidden=true;CoffeeGame.render.scenery.pan=9;CoffeeGame.render.draw()`);
    const width=await c.evaluate(`(()=>{const g=CoffeeGame,im=g.routes.imageFor('street');return g.routes.art[g.state.level].panorama?(im.naturalWidth-Math.round(im.naturalHeight*.16))*294/im.naturalHeight:294*im.width/im.height})()`);
    const sample=async offset=>{await c.evaluate(`CoffeeGame.render.scenery.scroll=${offset};CoffeeGame.render.draw()`);return capture(null,true);};
    for(const at of [(width*.15+9)/.58,(width*.57-9)/.58]){
      const before=await sample(at-.001),after=await sample(at+.001),a=await sample(at),b=await sample(at+width/.58);
      const boundary=difference(before,after),period=difference(a,b);assert.ok(boundary<.05&&period<.001,'loop continuity with yaw pan');observations.loops.push({route:level+1,boundary,period});
    }
  }
  // Still freezes scenery and cabin offsets even during a turning disturbance.
  await c.evaluate(`turnReview.restart();turnReview.trigger('left')`);await sleep(800);await c.evaluate(`CoffeeGame.state.motion=2;CoffeeGame.ui.updateMotion()`);await sleep(40);
  const still=await c.evaluate(`JSON.stringify(CoffeeGame.render.scenery)`);await sleep(200);assert.equal(await c.evaluate(`JSON.stringify(CoffeeGame.render.scenery)`),still,'Still freezes scenery');
  // Exercise the delivered manual demo with its default long notice, native
  // buttons and timing panel, rather than only instrumented capture fixtures.
  await load(path.join(demo,'index.html'));await viewport(1280,900);
  if(!await c.evaluate(`CoffeeGame.counterbalance.enabled`))await click('#sloshGuide');
  assert.equal(await c.evaluate(`Number(document.getElementById('review-notice').value)`),1.1);
  await click('#review-restart');await click('[data-fixture="brake"]');await sleep(550);
  assert.equal(await c.evaluate(`CoffeeGame.counterbalance.phase`),'anticipation','manual demo shows prepare phase');
  await capture('manual-demo-prepare');await sleep(800);
  assert.equal(await c.evaluate(`CoffeeGame.counterbalance.recommendation`),'S','manual demo becomes active when braking correction helps');
  await capture('manual-demo-active');
  observations.manualTiming=await c.evaluate(`turnReview.timing`);
  const manualLead=observations.manualTiming.start-observations.manualTiming.previewAt;
  assert.ok(manualLead>=.5&&manualLead<=.7,'manual demo measured preparation lead');
  await click('#review-restart');assert.equal(await c.evaluate(`turnReview.timing`),null,'reset clears displayed timing');
  console.log('PASS: default manual demo preparation/activation, measured '+Math.round(manualLead*1000)+' ms onset lead and timing reset.');
  const errors=c.events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error');assert.deepEqual(errors,[],'browser errors');
  fs.writeFileSync(path.join(output,'observations.json'),JSON.stringify(observations,null,2));
  const galleryStyle='<style>body{margin:24px;background:#19130e;color:#ebdab9;font:18px Georgia}h1{font-size:26px}p{line-height:1.4}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}figure{margin:0}figcaption{padding:8px 0}img{width:100%;display:block}select{font:inherit;padding:8px;background:#30251a;color:#ebdab9}</style>';
  const tiles=observations.liquidCaptures.map(f=>'<figure><figcaption>'+f.name.replaceAll('-',' / ').toUpperCase()+' · X '+(f.x*180/Math.PI).toFixed(1)+'° · Z '+(f.z*180/Math.PI).toFixed(1)+'°</figcaption><img src="'+f.after+'" alt="'+f.name+' coffee displacement"></figure>').join('');
  fs.writeFileSync(path.join(output,'directions.html'),'<!doctype html><meta charset="utf-8"><title>Coffee slosh directions</title>'+galleryStyle+'<h1>Eight slosh directions — actual gameplay captures</h1><p>Forward is toward the far rim / windshield; back is toward the passenger. Each preset uses the real physics. The counterbalance guide suggests corrective key taps during play and hides while paused.</p><div class="grid">'+tiles+'</div>');
  if(previousRenderer)fs.writeFileSync(path.join(output,'before-after.html'),'<!doctype html><meta charset="utf-8"><title>Liquid rendering before and after</title>'+galleryStyle+'<h1>Same physical state, before / after rendering</h1><p>Select a coffee direction. Vehicle motion, slosh, fill and spill particles are identical in each pair.</p><select id="direction"></select><div class="grid"><figure><figcaption>BEFORE</figcaption><img id="before"></figure><figure><figcaption>AFTER</figcaption><img id="after"></figure></div><script>const frames='+JSON.stringify(observations.liquidCaptures)+';const select=document.getElementById("direction");frames.forEach((f,i)=>select.add(new Option(f.name,i)));function show(){const f=frames[+select.value];document.getElementById("before").src=f.before;document.getElementById("after").src=f.after}select.onchange=show;show();</script>');
  await viewport(1500,1000);await c.send('Page.navigate',{url:pathToFileURL(path.join(output,'directions.html')).href});await sleep(500);
  const height=await c.evaluate(`document.documentElement.scrollHeight`);
  const {data:sheet}=await c.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:1500,height,scale:1}});fs.writeFileSync(path.join(output,'directions-side-by-side.png'),Buffer.from(sheet,'base64'));
  console.log('PASS: real force directions, combined/pothole events, all four routes on desktop/mobile, multitouch, monitor, landscape, looping with pan and Still; no browser errors.');
  console.log('Review demo:',path.join(demo,'index.html'));console.log('Screenshots:',output);
}finally{if(c){await c.send('Browser.close').catch(()=>{});c.socket.close();}browser.kill();}
