// Rendering isolation and liquid geometry checks. Optional saved-render baseline.
// Usage: node tools/slosh-readability-check.mjs [--baseline previous-render.js]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const routeCount = makeGame(false).context.CoffeeGame.routes.levels.length;

const index=process.argv.indexOf('--baseline');
const previous=index>=0?fs.readFileSync(process.argv[index+1],'utf8'):null;
if(previous){
  const manifestFile=path.join(path.dirname(process.argv[index+1]),'hashes.json');
  if(fs.existsSync(manifestFile)){
    const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
    for(const file of ['js/physics.js','js/config.js','js/state.js','js/routes.js','js/audio.js','js/endings.js','js/main.js','js/ui.js','js/counterbalance.js'])
      if(manifest[file])assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),manifest[file],file+' unchanged from visual-task baseline');
    console.log('PASS: physics, configuration, controls, guide, initialization, audio and endings are byte-identical to the supplied baseline.');
  }
}
function model(seed,level,old=false){const h=makeGame(false,{seed}),g=h.context.CoffeeGame;if(old&&previous)vm.runInContext(previous,h.context);g.main.start(level);return {h,g,s:g.state};}
const snapshot=m=>JSON.stringify(m.s,(key,value)=>key==='cafeTrigger'||key==='monitorClock'?undefined:value);
{
  const m=model(123,0),r=m.g.render;
  for(const [x,z] of [[0,0],[.3,0],[-.3,0],[0,.3],[0,-.3],[.3,.3],[-.3,-.3]]){
    m.s.sloshX=x;m.s.sloshZ=z;m.s.event={kind:'FULL THROTTLE!',start:0,dur:99};
    const before=snapshot(m),calls=m.h.randomCalls();
    const geometry=r.liquidGeometry();
    assert.equal(Math.sign(geometry.nx),Math.sign(x));assert.equal(Math.sign(geometry.nz),Math.sign(z));
    for(let i=0;i<96;i++)assert.ok(geometry.point(i*Math.PI/48).every(Number.isFinite));
    r.drawCup();r.sloshGuide=true;r.drawSloshGuide();
    assert.equal(snapshot(m),before,'drawing does not modify liquid/vehicle state');assert.equal(m.h.randomCalls(),calls,'drawing does not use gameplay RNG');
    m.h.canvasCalls.length=0;
  }
  m.s.sloshX=0;m.s.sloshZ=.3;const forward=r.liquidGeometry();
  m.s.sloshZ=-.3;const back=r.liquidGeometry();
  assert.ok(forward.point(Math.PI/2)[1]<back.point(Math.PI/2)[1]-.015,'forward approaches far rim');
  assert.ok(forward.point(-Math.PI/2)[1]<back.point(-Math.PI/2)[1]-.015,'forward exposes near wall; back fills near rim');
  m.s.sloshZ=0;m.s.sloshX=.3;const right=r.liquidGeometry();m.s.sloshX=-.3;const left=r.liquidGeometry();
  assert.ok(right.point(0)[0]>left.point(0)[0]+.03,'right approaches right rim');
  assert.ok(right.point(Math.PI)[0]>left.point(Math.PI)[0]+.03,'right exposes left wall');
  const before=snapshot(m);m.h.nodes.get('sloshGuide').click();assert.equal(snapshot(m),before,'guide toggle has no physical effect');
  m.s.sloshX=m.s.sloshZ=0;m.s.amount=1;const full=r.liquidGeometry();
  m.s.amount=.4;const low=r.liquidGeometry();
  assert.ok(low.point(Math.PI/2)[1]>full.point(Math.PI/2)[1]+.04,'lower fill exposes deeper far wall');
  assert.ok(low.bodyPoint(-Math.PI/2)[1]>low.point(-Math.PI/2)[1]+.02,'body continues below low-fill surface into the cup');
  for(const [x,z] of [[0,0],[.3,0],[-.3,0],[0,.3],[0,-.3],[.3,.3],[-.3,.3],[.3,-.3],[-.3,-.3]]){
    m.s.amount=1;m.s.sloshX=x;m.s.sloshZ=z;const g=r.liquidGeometry();
    assert.equal(g.surface(0,0)[0],.458,'plane origin stays centered rather than translating a disk');
    assert.equal(g.surface(0,0)[1],full.surface(0,0)[1],'same resting plane origin at matched fill');
    for(let i=0;i<96;i++)assert.ok(g.bodyPoint(i*Math.PI/48).every(Number.isFinite),'finite body occlusion');
    if(x||z){
      m.s.t=1;m.s.lastSpill=.99;m.s.drops=[{x:0,y:0}];
      const wet=r.liquidGeometry(),a=Math.atan2(wet.nz,wet.nx),lip=wet.point(a);
      assert.ok(Math.hypot(lip[0]-(.458+.244*Math.cos(a)),lip[1]-(.184-.103*Math.sin(a)))<.001,'real spill surface meets the unchanged high rim origin');
      m.s.lastSpill=0;m.s.drops=[];
    }
  }
  m.s.sloshX=0;m.s.sloshZ=.3;const towardWindshield=r.liquidGeometry();
  m.s.sloshZ=-.3;const towardPassenger=r.liquidGeometry();
  assert.ok(towardWindshield.bodyPoint(-Math.PI/2)[1]<towardPassenger.bodyPoint(-Math.PI/2)[1]-.004,'forward retreat exposes near inner wall');
}
console.log('PASS: all liquid directions, fixed plane origin, fill depth, connected body, opposite-wall exposure, high-rim spill contact, finite geometry and read-only drawing.');

let steps=0,runs=0;
for(let level=0;level<routeCount;level++)for(const seed of [123,731291]){
  const a=model(seed,level,true),b=model(seed,level);
  assert.equal(a.g.render.cupPoint.toString(),b.g.render.cupPoint.toString(),'physical spill-origin projection unchanged');
  let i=0;
  while(a.s.state==='play'){
    const s=a.s,gy=Math.max(2,9.81+s.ay);
    const dx=i%48<18&&Math.abs(Math.atan2(s.ax*1.22,gy)-s.tiltX)>.09?Math.sign(Math.atan2(s.ax*1.22,gy)-s.tiltX):0;
    const dz=i%48<18&&Math.abs(Math.atan2(s.az*1.22,gy)-s.tiltZ)>.09?Math.sign(Math.atan2(s.az*1.22,gy)-s.tiltZ):0;
    for(const m of [a,b]){m.s.keys={left:dx<0,right:dx>0,forward:dz>0,backward:dz<0};m.g.physics.step(1/120);m.g.render.updateScenery(1/120);}
    if(i%60===0){for(const m of [a,b])m.g.render.drawCup();b.g.render.sloshGuide=!b.g.render.sloshGuide;b.g.render.drawSloshGuide();}
    assert.equal(snapshot(b),snapshot(a),'exact physical state, coffee, spills, particles and progression');
    assert.equal(b.h.randomCalls(),a.h.randomCalls(),'exact gameplay random stream');
    a.h.canvasCalls.length=b.h.canvasCalls.length=0;
    assert.ok(++i<7000);steps++;
  }
  runs++;
}
console.log('PASS:',runs,'paired complete route replays,',steps,'identical paired steps, including periodic liquid drawing and guide toggles.');
if(previous)console.log('Compared against the saved previous liquid renderer.');
