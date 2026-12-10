// Force-driven cabin motion stays visual, bounded and camera-relative.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeGame } from './refactor-check.mjs';
const h=makeGame(false),g=h.context.CoffeeGame,s=g.state,dt=1/120,results=[];
h.start(0);s.next=s.nextTurn=Infinity;
function sample(mode,motion,ax,az,ay=0){
    g.perspective.setMode(mode);Object.assign(s,{motion,ax,az,ay,speed:8});g.render.resetScenery();
    const before=JSON.stringify(s),rng=h.randomCalls(),trace=[];
    for(let i=0;i<240;i++){
        g.render.updateScenery(dt);const camera={...g.immersion.camera};
        assert.ok(Math.abs(camera.x)<=1.25&&Math.abs(camera.y)<=2.5&&Math.abs(camera.roll)<=.0015,'bounded passenger response');trace.push(camera);
    }
    assert.equal(JSON.stringify(s),before,'cabin motion cannot change physical state');assert.equal(h.randomCalls(),rng,'motion never consumes gameplay RNG');
    const last=trace.at(-1);results.push({mode,motion,ax,az,ay,last});return trace;
}
for(const mode of ['forward','side'])for(const [ax,az,ay] of [[0,0,0],[3,0,0],[0,3,0],[0,0,3],[0,0,-3]]){
    const gentle=sample(mode,0,ax,az,ay),minimal=sample(mode,1,ax,az,ay),still=sample(mode,2,ax,az,ay);
    for(let i=0;i<gentle.length;i++)for(const key of ['x','y','roll']){
        assert.ok(Math.abs(minimal[i][key]-gentle[i][key]*.25)<1e-12,'Minimal retains 25% immersion response');
        assert.equal(still[i][key],0,'Still disables vibration/suspension/sway');
    }
    if(!ax&&!az&&!ay)assert.ok(Math.max(...gentle.map(c=>c.y))-Math.min(...gentle.map(c=>c.y))>.1,'engine vibration remains visible');
    if(ay)assert.equal(Math.sign(gentle.at(-1).y),Math.sign(ay),'suspension follows vertical road pulse');
    if(ax)assert.ok(mode==='side'?gentle.at(-1).y<0:gentle.at(-1).x<0,'turn sway follows passenger basis');
    if(az)assert.ok(mode==='side'?gentle.at(-1).x>0:gentle.at(-1).y<0,'surge follows passenger basis');
}
g.perspective.setMode('side');Object.assign(s,{motion:0,ax:2,az:3,ay:2,yawRate:.1});g.render.updateScenery(dt);
g.ui.pause();const frozen=JSON.stringify({camera:g.immersion.camera,scenery:g.render.scenery,state:s});
for(let i=0;i<30;i++)g.render.updateScenery(dt);
assert.equal(JSON.stringify({camera:g.immersion.camera,scenery:g.render.scenery,state:s}),frozen,'pause freezes passenger/scenery motion');
fs.mkdirSync('.local-review/side-facing',{recursive:true});fs.writeFileSync('.local-review/side-facing/motion.json',JSON.stringify(results,null,2));
console.log('PASS: 30 camera/motion/force fixtures; bounded engine vibration, suspension bounce and passenger sway; Minimal 25%, Still zero, pause and physical/RNG isolation.');
