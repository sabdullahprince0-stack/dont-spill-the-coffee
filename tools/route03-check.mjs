// Compare the current four-route build with the local pre-panorama snapshot.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeGame} from './refactor-check.mjs';
import vm from 'node:vm';
import {assertPresentationSources, approvedControls} from './presentation-baseline.mjs';
assertPresentationSources();
const folder='.local-review/route03',directory=folder+'/before/files';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex').toUpperCase();
const hashes=JSON.parse(fs.readFileSync(folder+'/before/hashes.json','utf8').replace(/^\uFEFF/,''));
let protectedFiles=0;
for(const entry of hashes){if(['/js/routes.js','/js/cup-controls.js'].some(file=>entry.Path.replaceAll('\\','/').endsWith(file)))continue;
 assert.equal(hash(fs.readFileSync(entry.Path)),entry.Hash,'unchanged: '+entry.Path);protectedFiles++;}
const art=fs.readFileSync('assets/route03-custom.png');
assert.equal(hash(art),hash(fs.readFileSync('assets/route3.png')),'original upload copied without alteration');
const old=fs.readFileSync(directory+'/js/routes.js','utf8').replaceAll('\r\n','\n');
const expected=old.replace('if (i === 2) {','if (i === 2 || i === 5) {')
 .replace("// Keep City Traffic's original street and tint while the PNG is unavailable.","// Keep each route's original street and tint while its PNG is unavailable.")
 .replace("art.street.src = 'assets/route02-custom.png';","art.street.src = i === 2 ? 'assets/route02-custom.png' : 'assets/route03-custom.png';");
assert.equal(fs.readFileSync('js/routes.js','utf8').replaceAll('\r\n','\n'),expected,'only authorized artwork mapping changes');
let pairs=0,steps=0;
for(let route=0;route<4;route++)for(let motion=0;motion<3;motion++){
 const a=makeGame(false,{directory}),b=makeGame(false),before=a.context.CoffeeGame,after=b.context.CoffeeGame;
 vm.runInContext(approvedControls,a.context);
 assert.equal(JSON.stringify(after.routes.levels),JSON.stringify(before.routes.levels));
 assert.equal(JSON.stringify(after.routes.turns),JSON.stringify(before.routes.turns));
 for(const level of [0,1,3])for(const key of ['street','interior','cup','tint','panorama'])assert.equal(after.routes.art[level][key]?.src??after.routes.art[level][key],before.routes.art[level][key]?.src??before.routes.art[level][key]);
 assert.equal(after.routes.art[2].fallbackStreet.src,before.routes.art[2].street.src);assert.equal(after.routes.art[2].panorama,true);
 for(const g of [before,after]){g.main.start(route);g.state.motion=motion;}
 while(before.state.state==='play'){
  const target=before.counterbalance.equilibrium(),v=before.perspective.toView(target.x-before.state.tiltX,target.z-before.state.tiltZ);
  const keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
  for(const g of [before,after]){g.state.keys={...keys};g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);}
  assert.equal(JSON.stringify(after.state),JSON.stringify(before.state),'identical physics/events/particles/progress');
  assert.equal(JSON.stringify(after.render.scenery),JSON.stringify(before.render.scenery),'identical scroll/speed/bump/sway');
  assert.equal(a.randomCalls(),b.randomCalls(),'identical gameplay random stream');
  if(steps%120===0){before.audio.update(1/60);after.audio.update(1/60);assert.equal(JSON.stringify(after.audio.status),JSON.stringify(before.audio.status));}
  a.canvasCalls.length=a.audioCalls.length=b.canvasCalls.length=b.audioCalls.length=0;steps++;
 }
 pairs++;console.log('PASS: route '+(route+1)+' motion '+motion);
}
const report={protectedFiles,source:'assets/route3.png',artworkHash:hash(art),width:art.readUInt32BE(16),height:art.readUInt32BE(20),pairs,steps,passed:true};
fs.writeFileSync(folder+'/regression.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
