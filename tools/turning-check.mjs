// Deterministic physics, controls, circular-rim and fixed-step checks. Node only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { makeGame, root } from './refactor-check.mjs';
const routeCount = makeGame(false).context.CoffeeGame.routes.levels.length;

const near=(a,b,message,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,`${message}: ${a} / ${b}`);
function model(level=0,seed=123){const h=makeGame(false,{seed});const g=h.context.CoffeeGame;g.render.draw=()=>{};g.main.start(level);return {h,g,s:g.state};}
function fixture(kind,turn=0){
  const m=model();m.s.next=m.s.nextTurn=Infinity;
  if(kind)m.s.event={kind,start:0,dur:2,force:kind==='BRAKE!'?-3:3};
  if(turn)m.s.turn={kind:turn<0?'LEFT TURN!':'RIGHT TURN!',direction:turn,start:0,dur:2,radius:40,intensity:1};
  return m;
}
function advance(m,n=90){for(let i=0;i<n;i++){m.g.physics.step(1/120);m.g.render.updateScenery(1/120);}return m.s;}
const signs=[];
for(const [kind,turn,x,z] of [['FULL THROTTLE!',0,0,-1],['BRAKE!',0,0,1],[null,-1,1,0],[null,1,-1,0],['FULL THROTTLE!',-1,1,-1],['BRAKE!',1,-1,1]]){
  const m=fixture(kind,turn),s=advance(m);
  if(x)assert.equal(Math.sign(s.sloshX),x);else near(s.sloshX,0,'no lateral coupling');
  if(z)assert.equal(Math.sign(s.sloshZ),z);else near(s.sloshZ,0,'no longitudinal coupling');
  near(s.ax,s.speed*s.speed*s.curvature,'signed centripetal acceleration');
  near(s.yawRate,s.speed*s.curvature,'signed yaw rate');
  if(turn)near(Math.abs(s.ax),s.speed*s.speed/s.turnRadius,'effective radius');
  signs.push({event:kind||'coast',turn,ax:s.ax,az:s.az,sloshX:s.sloshX,sloshZ:s.sloshZ});
}
console.log('PASS: all direction signs, axis independence, combined disturbances and v²/r.');
{
  const m=fixture('FULL THROTTLE!',-1);m.s.bumpEvent={start:0,dur:.72};
  const s=advance(m,30);assert.ok(s.az>0&&s.ax<0&&Math.abs(s.ay)>.1,'three simultaneous acceleration axes');
}
{
  const m=fixture(null,-1);m.s.turn.start=1;
  let previous=0;
  for(let i=0;i<480;i++){
    advance(m,1);assert.ok(m.s.ax<=0,'left turn sign throughout');
    assert.ok(Math.abs(m.s.ax-previous)<.022,'smooth entry and exit');
    if(m.s.t<1)near(m.s.ax,0,'no turn force during warning');
    previous=m.s.ax;
  }
  near(m.s.ax,0,'turn exits to straight');near(m.s.yawRate,0,'yaw exits to zero');
}

// The existing speed and pothole formulas survive the axis rename to Z.
for(const kind of ['FULL THROTTLE!','BRAKE!','POTHOLE!','ROUGH ROAD!']){
  const m=fixture(kind),old=makeGame(true);old.start(0);old.sim.next=Infinity;
  old.sim.event={kind,start:0,dur:2,force:kind==='BRAKE!'?-3:3};
  for(let i=0;i<180;i++){
    m.g.physics.step(1/120);old.step(1/120);
    near(m.s.az,old.sim.ax,'longitudinal formula');near(m.s.ay,old.sim.ay,'pothole formula');
    near(m.s.speed,old.sim.speed,'speed');near(m.s.dist,old.sim.dist,'distance');
  }
}
console.log('PASS: original longitudinal speed/distance, pothole acceleration, gravity and speed bounds.');

{
  const {g}=model(),capacity=g.physics.rimCapacity;
  near(capacity(0,0),180,'upright capacity');
  near(capacity(.2,0),164,'analytic shallow slope');
  for(const slope of [.1,.4,.9,1.5,3,6])for(let i=0;i<32;i++){
    const angle=i*Math.PI/16;
    near(capacity(slope*Math.cos(angle),slope*Math.sin(angle)),capacity(slope,0),'circular rotational symmetry');
  }
  function firstSpill(x,z){const m=fixture(null);m.s.sloshX=m.s.tiltX=Math.atan(x);m.s.sloshZ=m.s.tiltZ=Math.atan(z);m.s.t=.1;m.g.physics.updateCoffee(1/120);return m.s.amount;}
  near(firstSpill(.24,0),1,'single X fits rim');near(firstSpill(0,.24),1,'single Z fits rim');
  assert.ok(firstSpill(.24,.24)<1,'combined diagonal spills at the circular rim');
  // Verify continuous rim locations, including diagonal/front/back spill origins.
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,m=fixture(null),x=Math.cos(a),z=Math.sin(a);
    m.s.tiltX=m.s.sloshX=Math.atan(x);m.s.tiltZ=m.s.sloshZ=Math.atan(z);m.s.t=.1;
    let point;m.g.render.cupPoint=(u,v)=>{point=[u,v];return [450,200];};
    m.g.physics.updateCoffee(1/120);
    assert.ok(point,'spill particle exists');near(point[0],.458+.244*x,'circular rim X',.001);near(point[1],.184-.103*z,'circular rim Z',.001);
  }
  // Compare quadrature against a much finer numerical disk integral at deep tilt.
  for(const slope of [.8,1.3,2.8]){
    let total=0,weight=0;for(let i=0;i<8192;i++){const u=-1+(i+.5)/4096,w=Math.sqrt(1-u*u);weight+=w;total+=Math.max(0,Math.min(180,180-80*slope+80*slope*u))*w;}
    near(capacity(slope,0),total/weight,'disk quadrature accuracy',.16);
  }
}
console.log('PASS: full circular rim, diagonal overflow, eight spill directions and deep-tilt capacity.');

{
  const {h,g,s}=model();
  for(const [key,axis] of [['w','forward'],['ArrowUp','forward'],['s','backward'],['ArrowDown','backward'],['a','left'],['d','right']]){
    h.key(key);assert.equal(s.keys[axis],true);h.key(key,'keyup');assert.equal(s.keys[axis],false);
  }
  h.key('w');h.key('ArrowUp');h.key('w','keyup');assert.equal(s.keys.forward,true,'keyboard aliases remain held');
  g.ui.clearInputs();
  h.nodes.get('forward').onpointerdown({preventDefault(){},pointerId:1});h.nodes.get('right').onpointerdown({preventDefault(){},pointerId:2});
  assert.ok(s.keys.forward&&s.keys.right,'simultaneous touch directions');
  h.nodes.get('forward').onpointerup({pointerId:1});assert.ok(!s.keys.forward&&s.keys.right);
  h.blur();assert.deepEqual(JSON.parse(JSON.stringify(s.keys)),{});assert.equal(s.state,'pause');
  g.ui.pause();assert.equal(s.state,'play');g.main.start(1);near(s.tiltX,0,'restart X');near(s.tiltZ,0,'restart Z');assert.equal(s.turn,null);
  for(const key of ['left','right','forward','backward']){
    const m=fixture(null);m.s.keys[key]=true;advance(m,1200);
    assert.ok(m.s.amount<.4,'sustained '+key+' remains risky: '+m.s.amount);
  }
}
console.log('PASS: four-way keys, aliases, simultaneous pointers, blur/pause/restart and sustained tilt risk.');

function core(s){return JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k])=>!['cafeTrigger','monitorClock','motion','scroll','drops'].includes(k))));}
const balance=[];
function correction(s,i,g){
  if(g.cupControls?.mode==='retention'){
    const target=g.counterbalance.angleTarget(),x=Math.abs(target.x-s.tiltX)>.009?Math.sign(target.x-s.tiltX):0,z=Math.abs(target.z-s.tiltZ)>.009?Math.sign(target.z-s.tiltZ):0;
    return {left:x<0,right:x>0,forward:z>0,backward:z<0};
  }
  const gy=Math.max(2,9.81+s.ay),targetX=Math.atan2(s.ax*1.22,gy),targetZ=Math.atan2(s.az*1.22,gy);
  const x=i%48<18&&Math.abs(targetX-s.tiltX)>.09?Math.sign(targetX-s.tiltX):0;
  const z=i%48<18&&Math.abs(targetZ-s.tiltZ)>.09?Math.sign(targetZ-s.tiltZ):0;
  return {left:x<0,right:x>0,forward:z>0,backward:z<0};
}
for(let level=0;level<routeCount;level++)for(const seed of [123,731291])for(const policy of ['neutral','corrections']){
  const a=model(level,seed),b=model(level,seed),still=model(level,seed);still.s.motion=2;
  const turnStarts=new Set();
  let i=0;
  while(a.s.state==='play'){
    const keys=policy==='neutral'?{}:correction(a.s,i,a.g);
    for(const m of [a,b,still]){m.s.keys={...keys};advance(m,1);}
    assert.equal(core(a.s),core(b.s),'deterministic state');assert.equal(core(a.s),core(still.s),'motion settings do not affect physical state');
    assert.equal(JSON.stringify(a.s.drops),JSON.stringify(b.s.drops),'deterministic particle trajectories');
    for(const value of [a.s.amount,a.s.sloshX,a.s.sloshZ,a.s.sloshVX,a.s.sloshVZ,a.s.ax,a.s.az,a.s.speed])assert.ok(Number.isFinite(value));
    assert.ok(a.s.amount>=0&&a.s.amount<=1&&a.s.speed>=3&&a.s.speed<=23);
    if(a.s.turn)turnStarts.add(a.s.turn.start);
    assert.ok(++i<7000);
  }
  if(seed===123)balance.push({route:level+1,policy,time:a.s.t,coffee:a.s.amount,turns:turnStarts.size});
  if(seed===123&&policy==='corrections')assert.ok(a.s.amount>=.4,'reference correction policy can pass each route');
}
console.log('PASS: deterministic full routes, finite states and identical physics across motion modes.');
console.table(balance);

for(let level=0;level<routeCount;level++){
  let reference;
  for(const fps of [20,30,60,120,144,'jitter']){
    const m=model(level);let now=0,i=0;
    while(now<12000){now=Math.min(12000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));m.h.frame(now);}
    m.h.frame(12000.0001);
    const value={core:core(m.s)+JSON.stringify(m.s.drops),scroll:m.g.render.scenery.scroll,pan:m.g.render.scenery.pan};
    if(!reference)reference=value;else {assert.equal(value.core,reference.core,'frame-independent physics');near(value.scroll,reference.scroll,'frame-independent scroll');near(value.pan,reference.pan,'frame-independent pan');}
  }
}
console.log('PASS: actual fixed-step main loop at 20/30/60/120/144 FPS plus jitter on all four routes.');

{
  const m=fixture(null);
  for(let i=0;i<12000;i++){
    m.s.t=i/120;m.s.ax=Math.sin(i*.11)*80;m.s.az=Math.cos(i*.09)*80;m.s.ay=Math.sin(i*.17)*15;
    m.s.keys={left:i%300<90,forward:i%200<80};m.g.physics.updateCoffee(1/120);
    for(const v of [m.s.amount,m.s.sloshX,m.s.sloshZ,m.s.sloshVX,m.s.sloshVZ,m.s.tiltX,m.s.tiltZ])assert.ok(Number.isFinite(v));
    assert.ok(Math.hypot(m.s.sloshX,m.s.sloshZ)<=1.25+1e-9);assert.ok(m.s.amount>=0&&m.s.amount<=1);
  }
  const hash=b=>createHash('sha256').update(b).digest('hex');
  for(const file of execFileSync('git',['ls-tree','-r','--name-only','HEAD','assets'],{cwd:root,encoding:'utf8'}).trim().split('\n')){
    assert.equal(hash(fs.readFileSync(root+file)),hash(execFileSync('git',['show','HEAD:'+file],{cwd:root,maxBuffer:32*1024*1024})),file+' artwork checksum');
  }
  for(const score of [.399,.4,.6,.8,.95])near(m.g.endings.grade(score)==='F'?0:1,score<.4?0:1,'pass threshold');
  const saved=makeGame(false,{storage:{'coffee-delivery-v03':'{"unlocked":4,"best":[0.95,0.8]}','coffee-motion-v03':'minimal'}});
  assert.equal(saved.sim.save.unlocked,2);assert.equal(saved.sim.save.best[0],.95);assert.equal(saved.sim.motion,1);
  const migrated=makeGame(false,{storage:{'coffee-delivery-v1':'{"unlocked":3}'}});assert.equal(migrated.sim.save.unlocked,2);
  const restricted=makeGame(false,{storageThrows:true});restricted.start(0);assert.equal(restricted.sim.state,'play');
}
console.log('PASS: extreme combined-force stability, unchanged artwork, grades and existing save compatibility.');
