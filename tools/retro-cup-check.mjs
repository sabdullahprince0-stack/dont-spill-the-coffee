// Root cup geometry and exact physics checks; an optional directory tests older candidates.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const directory=path.resolve(process.argv[2]||'.');
const previous=path.resolve('.local-review/retro-cup/contact-depth-ready');
const rootIntegration=directory===path.resolve('.');
const manifest=JSON.parse(fs.readFileSync(path.join(rootIntegration?previous:directory,'renderer-baseline.json')));
const comparison=rootIntegration?path.resolve('.local-review/checkpoints/approved-retro3d-angle-retention-before-guidance/files'):manifest.source;
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for(const [file,expected] of Object.entries(manifest.baseline)){
    // The subsequent controls pass intentionally changes these three files.
    // stable-guidance-check protects the approved controls/physics boundary.
    if(rootIntegration&&['js/physics.js','js/counterbalance.js','js/ui.js'].includes(file))continue;
    assert.equal(hash(path.join(directory,file)),expected,file+' protected source');
}
if(manifest.prototypeSha256)assert.equal(hash('.local-review/coffee-cup-3d-prototype.html'),manifest.prototypeSha256,'original standalone prototype unchanged');
let assets=0;
function compareAssets(folder='assets'){
    for(const entry of fs.readdirSync(path.join(comparison,folder),{withFileTypes:true})){
        const file=path.join(folder,entry.name);
        if(entry.isDirectory())compareAssets(file);else{assert.equal(hash(path.join(directory,file)),hash(path.join(comparison,file)),file);assets++;}
    }
}
compareAssets();
const sample=makeGame(false,{directory}),model=sample.context.CoffeeGame.cup3d;
assert.equal(model.geometry.sides,12);
const upright=model.project([0,model.geometry.top,0]),right=model.project([0,model.geometry.top,0],.4,0),forward=model.project([0,model.geometry.top,0],0,.4);
assert.ok(right[0]>upright[0]&&Math.abs(forward[0]-upright[0])<1e-9,'independent roll and pitch');
assert.ok(Math.abs(forward[1]-upright[1])>10&&Math.abs(forward[2]-upright[2])>.1,'pitch changes real depth, not just 2D scaling');
let geometries=0;
for(const roll of [-.8,0,.8])for(const pitch of [-.8,0,.8])for(const amount of [.01,.18,.5,1])for(const [sx,sz] of [[0,0],[.4,0],[0,-.4],[.8,-.7]]){
    const frame={roll,pitch,sloshX:sx,sloshZ:sz,amount,fill0:.87,bump:.5};
    const data=model.mesh(frame),polygon=model.liquidPolygon(amount,sx,sz);
    assert.ok(data.length%27===0&&data.length>0&&Array.from(data).every(Number.isFinite));
    assert.ok(polygon.length>=3&&polygon.every(p=>p[1]>=model.geometry.bottom-1e-9&&p[1]<=model.geometry.top+1e-9));
    const h=model.planeHeight(model.displayFill?model.displayFill(amount,.87):amount*.87,Math.tan(sx),Math.tan(sz));
    for(const p of polygon)assert.ok(Math.abs(p[1]-h-Math.tan(sx)*p[0]-Math.tan(sz)*p[2])<1e-8,'liquid plane follows both existing slosh angles');
    const before=JSON.stringify(frame);model.mesh(frame);assert.equal(JSON.stringify(frame),before);geometries++;
}
assert.equal(model.liquidPolygon(0,.4,.2).length,0);
assert.ok(model.planeHeight(.1,0,0)<model.planeHeight(.7,0,0),'amount controls actual visible liquid depth');
if(model.displayFill){
    assert.equal(model.displayFill(0),0);assert.ok(model.displayFill(1)>.87&&model.displayFill(1)<.94);
    for(const amount of [.1,.25,.5,.75,1])assert.ok(Math.abs(model.displayFill(amount)-amount*model.displayFill(1))<1e-12,'displayed fill remains proportional to real coffee');
}
const bridge=sample.context.CoffeeGame.cup3dBridge;
if(rootIntegration){
    // The shared factory now includes Clean. Exact Retro mesh parity and the
    // shared liquid/projection behavior are protected by predictive-cup-check.
    assert.equal(bridge.status.mode,'3d','root permanently uses Retro 3D');
    assert.equal(bridge.setMode,undefined);
    const adapter=fs.readFileSync(path.join(directory,'js/cup3d-bridge.js'),'utf8');
    assert.ok(!/handBoundary|frontFingers|handLayout|maskFor|drawHand|frontFaces|clipFront|drawHandLayer|shadow/.test(adapter),'3D adapter contains no hand/mask/shadow path');
    assert.ok(!adapter.includes("imageFor('cup')"),'3D adapter never requests the painted hand');
    assert.equal(bridge.handLayout,undefined);assert.equal(bridge.frontFaces,undefined);
}
{
    sample.start(0);Object.assign(sample.sim,{sloshX:0,sloshZ:0,sloshVX:0,sloshVZ:0,ay:0});
    const before=JSON.stringify(sample.sim);assert.equal(bridge.frame().danger,0);
    assert.equal(JSON.stringify(sample.sim),before,'danger sampling cannot change physics');
    sample.sim.sloshX=.23;const risk=bridge.frame();assert.ok(risk.danger>.4&&risk.danger<1);
    sample.sim.amount=.18;assert.equal(bridge.frame().danger,0,'low fill does not falsely signal a full-cup rim hazard');
}
console.log('PASS:',geometries,'finite 3D geometry/volume/combined-angle cases;',assets,'asset hashes; presentation assets/prototype unchanged. Physics/control isolation is checked by stable-guidance-check.');
if(rootIntegration)console.log('PASS: root 3D default, no hand/mask/shadow code and read-only danger sampling; exact Retro appearance is checked by predictive-cup-check.');
let steps=0;
for(let level=0;level<4;level++)for(const seed of [123,731291]){
    const a=makeGame(false,{directory:comparison,seed}),b=makeGame(false,{directory,seed});a.start(level);b.start(level);let i=0;
    while(a.sim.state==='play'){
        const s=a.sim,gy=Math.max(2,9.81+s.ay);
        const dir=axis=>i%48<18&&Math.abs(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis])>.09?Math.sign(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis]):0;
        const x=dir('X'),z=dir('Z');
        for(const h of [a,b]){
            h.sim.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};h.step(1/120);
            h.context.CoffeeGame.render.updateScenery(1/120);
            if(i%60===0){h.context.CoffeeGame.counterbalance.update(.5);h.draw();}
            h.audioCalls.length=h.canvasCalls.length=0;
        }
        assert.equal(JSON.stringify(b.sim),JSON.stringify(a.sim),'exact physics, particles, RNG-dependent events, scores and progression');
        assert.equal(b.randomCalls(),a.randomCalls());
        assert.ok(++i<7000);steps++;
    }
}
console.log('PASS: 8 full approved-retention replay pairs,',steps,'fixed steps including guidance/render hooks and unchanged particle state.');
