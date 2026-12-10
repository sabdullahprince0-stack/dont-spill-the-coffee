// Deterministic model regression against the published pre-fullscreen game,
// with the separately approved cup response applied to both sides.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {makeGame} from './refactor-check.mjs';
import {assertPresentationSources, makePresentationBaseline} from './presentation-baseline.mjs';
const folder='.local-review/fullscreen',dt=1/120;
fs.mkdirSync(folder,{recursive:true});
const unchanged=assertPresentationSources();
let pairs=0,steps=0;
const physical=g=>JSON.stringify(Object.fromEntries(Object.entries(g.state).filter(([key])=>key!=='keys')));
for(let level=0;level<4;level++)for(const style of ['clean','retro']){
 const before=makePresentationBaseline(),after=makeGame(false),a=before.context.CoffeeGame,b=after.context.CoffeeGame;
 for(const g of [a,b]){g.main.start(level);g.cup3dBridge.setStyle(style);g.state.motion=level%3;}
 while(a.state.state==='play'){
  const target=a.counterbalance.equilibrium(),view=a.perspective.toView(target.x-a.state.tiltX,target.z-a.state.tiltZ);
  const keys={left:view.x<-.009,right:view.x>.009,forward:view.z>.009,backward:view.z<-.009};
  if(steps%480===0){
   const frozen=physical(b);b.presentation.pause();
   for(let i=0;i<240;i++){b.physics.step(dt);b.render.updateScenery(dt);b.counterbalance.update(dt);}
   b.presentation.resume();assert.equal(physical(b),frozen,'pause/resume preserves simulation while clearing held inputs');
  }
  for(const g of [a,b]){g.state.keys={...keys};g.physics.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);}
  assert.equal(JSON.stringify(b.state),JSON.stringify(a.state),'exact pre-fullscreen vehicle/liquid/particles/progression');
  assert.equal(before.randomCalls(),after.randomCalls(),'same gameplay RNG');
  before.canvasCalls.length=after.canvasCalls.length=0;steps++;
 }
 pairs++;
}
// A real wall-time gap must not become catch-up steps on resume.
{
 const h=makeGame(false),g=h.context.CoffeeGame;let now=0;h.context.performance.now=()=>now;
 g.main.start(0);h.frame(0);now=16;h.frame(now);g.presentation.pause();const time=g.state.t,angle=g.state.tiltX,amount=g.state.amount;
 now=90000;h.frame(now);g.presentation.resume();h.frame(now);
 assert.equal(g.state.t,time);assert.equal(g.state.amount,amount);assert.equal(g.state.tiltX,angle);
 now+=16;h.frame(now);assert.ok(g.state.t-time<=.017,'resume only advances the new active frame');
}
const report={unchanged,pairs,steps,passed:true};fs.writeFileSync(folder+'/regression.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
