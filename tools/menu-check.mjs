// Menu integration against the preserved, spatial-arrival working tree.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeGame} from './refactor-check.mjs';
const folder='.local-review/checkpoints/before-canva-main-menu',directory=folder+'/files';
const snapshot=JSON.parse(fs.readFileSync(folder+'/checkpoint.json'));
const allowed=new Set(['index.html','js/ui.js','README.md']);let protectedFiles=0;
const hash=b=>createHash('sha256').update(b).digest('hex');
for(const [file,expected]of Object.entries(snapshot.hashes))if(!allowed.has(file)){
 assert.equal(hash(fs.readFileSync(file)),expected,'pre-menu work unchanged: '+file);protectedFiles++;
}
assert.equal(hash(fs.readFileSync('assets/main-menu.png')),hash(fs.readFileSync('assets/main-menu.png.png')),'canonical image is byte-identical to supplied export');
const cases=[{}, {storageThrows:true},
 {storage:{'coffee-delivery-v04':JSON.stringify({unlocked:2,best:[.9,.8]})}},
 {storage:{'coffee-delivery-v04':JSON.stringify({unlocked:3,best:[.95,.8,.7,.6]})}},
 {storage:{'coffee-delivery-v03':JSON.stringify({unlocked:5,best:[.9,.8,.7,.6,.7,.6]})}},
 {storage:{'coffee-delivery-v1':JSON.stringify({unlocked:3})}}];
for(const options of cases){
 const h=makeGame(false,options),g=h.context.CoffeeGame,old=makeGame(false,{...options,directory});
 assert.equal(JSON.stringify(g.state.save),JSON.stringify(old.sim.save),'unchanged save migration');
 const saved=JSON.stringify(g.state.save);g.ui.cafeRoutes();const actions=h.nodes.get('menuActions').children;
 const routeButtons=actions.filter(b=>/^\d\./.test(b.textContent));assert.equal(routeButtons.length,4);
 routeButtons.forEach((b,i)=>assert.equal(b.disabled,i>g.state.save.unlocked,'same unlock rules'));
 assert.equal(JSON.stringify(g.state.save),saved,'opening routes does not write progression');
 g.ui.closeCafeDialog();h.nodes.get('menuStart').click();h.nodes.get('menuActions').children[0].click();
 assert.equal(g.story.status.scene,'opening');g.story.skip();g.story.update(.2);
 assert.equal(g.state.level,0);assert.equal(g.state.amount,1);assert.equal(JSON.stringify(g.state.save),saved,'Start preserves saved progress');
 g.ui.showCafe();h.nodes.get('menuCredits').click();assert.ok(h.nodes.get('menuDesc').textContent.includes('Kevin Luce'));
 assert.ok(h.nodes.get('menuDesc').textContent.includes('Sole game developer: Prince Mikael O. Sabdullah'));
 assert.ok(!h.nodes.get('menuDesc').textContent.includes('Team member names'));
}
let steps=0;
for(let level=0;level<4;level++){
 const a=makeGame(false,{directory}),b=makeGame(false),old=a.context.CoffeeGame,g=b.context.CoffeeGame;
 old.main.start(level);g.main.start(level);
 while(old.state.state==='play'){
  const target=old.counterbalance.equilibrium(),v=old.perspective.toView(target.x-old.state.tiltX,target.z-old.state.tiltZ);
  const keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
  for(const m of [old,g]){m.state.keys={...keys};m.physics.step(1/120);m.render.updateScenery(1/120);m.counterbalance.update(1/120);}
  assert.equal(JSON.stringify(g.state),JSON.stringify(old.state),'gameplay unchanged');
  assert.equal(JSON.stringify(g.render.scenery),JSON.stringify(old.render.scenery),'spatial road and persistent scenery state unchanged');
  assert.equal(a.randomCalls(),b.randomCalls());
  if(steps%120===0){old.audio.update(1/120);g.audio.update(1/120);assert.equal(JSON.stringify(g.audio.status),JSON.stringify(old.audio.status));}
  a.canvasCalls.length=a.audioCalls.length=b.canvasCalls.length=b.audioCalls.length=0;steps++;
 }
 console.log('PASS: route '+(level+1));
}
const report={protectedFiles,saveCases:cases.length,pairs:4,steps,passed:true};fs.mkdirSync('.local-review/canva-menu',{recursive:true});fs.writeFileSync('.local-review/canva-menu/regression.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
