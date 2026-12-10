// Presentation-only Route 04 checks against the published story checkpoint.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {makeGame} from './refactor-check.mjs';
const ref='b290ba491a2fd989297b8dc31abb22f8a86ed0a9',dt=1/120;
const hash=b=>createHash('sha256').update(b).digest('hex');
const manifest=JSON.parse(fs.readFileSync('docs/story-presentation-manifest.json'));
const allowed=new Set(['index.html','js/routes.js','js/render.js','js/story.js']);
let protectedFiles=0;
for(const [file,spec]of Object.entries(manifest.files))if(!allowed.has(file)){
 const bytes=fs.readFileSync(file),input=spec.encoding==='text-lf'?Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n')):bytes;
 assert.equal(hash(input),spec.sha256,'protected runtime/art '+file);protectedFiles++;
}
const snapshot=JSON.parse(fs.readFileSync('.local-review/checkpoints/before-route04-two-part-scenery/checkpoint.json'));
assert.equal(hash(fs.readFileSync('assets/route04-loop.png')),snapshot.hashes['assets/route04-loop.png'],'supplied painting untouched');
const finished=JSON.parse(fs.readFileSync('.local-review/checkpoints/before-route04-final-framing/checkpoint.json'));
for(const part of ['loop','arrival'])assert.equal(hash(fs.readFileSync('assets/route04-'+part+'.png')),finished.hashes['assets/route04-'+part+'.png'],'finished artwork untouched: '+part);
const oldStory=execFileSync('git',['show',ref+':js/story.js'],{encoding:'utf8'}).replaceAll('\r\n','\n');
assert.equal(fs.readFileSync('js/story.js','utf8').replaceAll('\r\n','\n'),oldStory.replace(
 "const background = scene.background || game.routes.art[scene.route ?? 3].street.src;",
 "const background = scene.background || game.deliveryScenery.backgroundFor(scene) || game.routes.art[scene.route ?? 3].street.src;"),'only the story backdrop selector changes');
function pair(g,valid=true){for(const part of ['loop','arrival'])Object.assign(g.routes.art[3].delivery[part],{complete:true,naturalWidth:part==='arrival'?1827:2172,naturalHeight:valid?1024:999});}
{
 const h=makeGame(false),g=h.context.CoffeeGame;
 for(const part of ['loop','arrival'])assert.equal(g.deliverySeamData.hashes[part],hash(fs.readFileSync('assets/route04-'+part+'.png')),'offline seam atlas matches original '+part);
 for(let phase=0;phase<2008;phase+=8)for(const side of ['left','right']){
  const path=g.roadSeams.path(side,phase);assert.equal(path.length,128);
  assert.ok(path.every(x=>side==='left'?x>=0&&x<=128:x>=1699&&x<1827),'solid cuts stay outside signage/architecture');
 }
 assert.equal(g.deliveryScenery.ready(),false);g.main.start(3);
 pair(g);assert.equal(g.deliveryScenery.frame(g.render.scenery).active,false,'late decode waits for retry');
 g.main.start(3);assert.equal(g.deliveryScenery.frame(g.render.scenery).active,true);
 for(const part of ['loop','arrival']){
  pair(g);g.routes.art[3].delivery[part].complete=false;g.main.start(3);
  assert.equal(g.deliveryScenery.frame(g.render.scenery).active,false,'partial pair falls back');
 }
 pair(g,false);g.main.start(3);assert.equal(g.deliveryScenery.frame(g.render.scenery).active,false,'mismatched size falls back');
 pair(g);g.main.start(3);
 assert.equal(g.deliveryScenery.backgroundFor({kind:'chapter',route:3}),g.routes.art[3].delivery.loop.src);
 assert.equal(g.deliveryScenery.backgroundFor({kind:'ending',route:3}),g.routes.art[3].delivery.arrival.src);
 assert.equal(g.deliveryScenery.backgroundFor({kind:'ending',route:0}),null);
 for(const rate of [16.8,60,120,240])for(const motion of [0,1,2]){
  g.main.start(3);g.state.motion=motion;g.state.t=43;g.render.scenery.velocity=rate;g.deliveryScenery.update(g.render.scenery);
  let previous=-Infinity,previousRoad=null,previousX=null;
  for(let i=0;i<=1440;i++){
   g.state.t=43+i*dt;const f=g.deliveryScenery.frame(g.render.scenery);
   assert.ok(f.x>=previous-1e-9,'left-to-right, never reversing/wrapping');previous=f.x;
   assert.ok(f.progress>=-1e-9&&f.progress<=1+1e-9);assert.ok(Number.isFinite(f.x));
   if(i===0)assert.equal(f.start,43);
   assert.equal(f.alpha,1,'no opacity transition in any motion setting');
   if(g.state.t>=54.75)assert.ok(Math.abs(f.gate-735)<1e-9,'gate settled before result overlay');
   if(previousRoad!==null)assert.ok(Math.abs((f.roadTravel-previousRoad)-(f.x-previousX))<1e-9,'all joined pieces share one displacement');
   previousRoad=f.roadTravel;previousX=f.x;
  }
  const end=g.deliveryScenery.frame(g.render.scenery);assert.ok(Math.abs(end.x-end.endX)<1e-9);assert.equal(end.alpha,1);assert.ok(end.width>0);
  assert.ok(Math.abs(end.gate-735)<1e-9,'measured gate framed in upper right window');
  assert.deepEqual({...end.signage},{left:581.5,top:105,right:888.5,bottom:142},'original sign bounds at uniform half-scale');
  g.state.t=1000;assert.ok(Math.abs(g.deliveryScenery.frame(g.render.scenery).x-end.endX)<1e-9,'never repeats after arrival');
 }
 let draws=0,loops=0;const context={save(){},restore(){},drawImage(){draws++;},set globalAlpha(value){throw Error('No opacity changes allowed');}};
 const tile=()=>{const c=h.context.document.createElement('canvas');c.width=2008;return {tile:c};};
 g.main.start(3);g.state.motion=0;g.state.t=42.999;g.deliveryScenery.draw(context,g.render.scenery,()=>loops++,tile);assert.equal(draws,0);
 g.state.t=49;g.deliveryScenery.update(g.render.scenery);g.deliveryScenery.draw(context,g.render.scenery,()=>loops++,tile);assert.equal(draws,1,'one opaque road with one campus per frame');assert.equal(loops,1,'no independently moving commercial layer');
 const frozen=JSON.stringify(g.state);g.presentation.pause();const f=g.deliveryScenery.frame(g.render.scenery);
 for(let i=0;i<120;i++)g.render.updateScenery(dt);
 assert.deepEqual(g.deliveryScenery.frame(g.render.scenery),f,'pause freezes arrival');
 g.presentation.resume();assert.equal(g.state.t,49);
}
let pairs=0,steps=0;
for(let level=0;level<4;level++)for(let motion=0;motion<3;motion++){
 const before=makeGame(false,{ref}),after=makeGame(false),a=before.context.CoffeeGame,b=after.context.CoffeeGame;
 pair(b);for(const g of [a,b]){g.main.start(level);g.state.motion=motion;}
 while(a.state.state==='play'){
  const target=a.counterbalance.equilibrium(),v=a.perspective.toView(target.x-a.state.tiltX,target.z-a.state.tiltZ);
  const keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
  for(const g of [a,b]){g.state.keys={...keys};g.physics.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);}
  assert.equal(JSON.stringify(b.state),JSON.stringify(a.state),'vehicle/liquid/events/controls/minimap progression unchanged');
  assert.equal(JSON.stringify(b.render.scenery),JSON.stringify(a.render.scenery),'persistent speed, lighting distance and comfort unchanged');
  assert.equal(before.randomCalls(),after.randomCalls(),'same gameplay randomness');
  if(steps%120===0){a.audio.update(dt);b.audio.update(dt);assert.equal(JSON.stringify(b.audio.status),JSON.stringify(a.audio.status));}
  before.canvasCalls.length=before.audioCalls.length=after.canvasCalls.length=after.audioCalls.length=0;steps++;
 }
 assert.equal(a.state.t,b.state.t);assert.equal(a.state.amount,b.state.amount);pairs++;
 console.log('PASS: route '+(level+1)+' motion '+motion);
}
const report={ref,protectedFiles,pairs,steps,passed:true};
fs.mkdirSync('.local-review/route04',{recursive:true});fs.writeFileSync('.local-review/route04/regression.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
