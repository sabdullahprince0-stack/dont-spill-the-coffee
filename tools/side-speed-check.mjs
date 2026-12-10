// Current feature boundary: permanent Side + Clean default + perceived speed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const folder='.local-review/checkpoints/before-permanent-side-speed',previous=path.resolve(folder,'files');
const manifest=JSON.parse(fs.readFileSync(folder+'/checkpoint.json'));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const allowed=new Set(['index.html','css/styles.css','js/render.js','js/audio.js','js/perspective.js','js/ui.js','js/cup3d-bridge.js','README.md',
    'docs/side-facing-perspective.md','docs/distance-scenery-playtest.md']);
for(const [file,value] of Object.entries(manifest.hashes)){
    assert.equal(hash(path.join(previous,file)),value,'checkpoint intact '+file);
    if(!allowed.has(file))assert.equal(hash(file),value,'protected '+file);
}
const dt=1/120,near=(a,b,label,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<epsilon,`${label}: ${a} / ${b}`);
const json=value=>JSON.parse(JSON.stringify(value));
function model(options={}){const h=makeGame(false,options),g=h.context.CoffeeGame;h.start(0);h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim,r:g.render};}
{
    const {h,g,s}=model();assert.equal(g.perspective.mode,'side');assert.equal(g.perspective.side,true);
    assert.equal(g.perspective.toggle,undefined);assert.equal(g.perspective.setMode,undefined);assert.ok(!h.nodes.has('perspective'));
    assert.equal(g.cup3dBridge.style,'clean');assert.equal(g.cupControls.mode,'retention');
    for(const [key,x,z] of [['a',0,1],['d',0,-1],['w',1,0],['s',-1,0]]){
        h.start(0);h.key(key);g.physics.updateCoffee(dt);h.key(key,'keyup');near(s.tiltX,x*g.cupControls.rate*dt,key+' X');near(s.tiltZ,z*g.cupControls.rate*dt,key+' Z');
        const pose=[s.tiltX,s.tiltZ];for(let i=0;i<60;i++)g.physics.updateCoffee(dt);assert.deepEqual([s.tiltX,s.tiltZ],pose,'retention unchanged');
    }
    g.ui.showCafe();h.nodes.get('menuSettings').click();assert.ok(!h.nodes.get('menuActions').children.some(b=>/Perspective|Forward/.test(b.textContent)));
    assert.ok(h.nodes.get('menuActions').children.some(b=>b.textContent==='Cup Style: Clean 3D'));
    h.nodes.get('cupStyle').click();assert.equal(g.cup3dBridge.style,'retro');assert.equal(h.storage.get('coffee-cup-style-v01'),'retro');
    h.start(3);assert.equal(g.cup3dBridge.style,'retro');assert.equal(model({storage:Object.fromEntries(h.storage)}).g.cup3dBridge.style,'retro');
    for(const value of ['forward','side','broken','{"mode":"forward"}']){
        const storage={'coffee-perspective-v01':value,'coffee-perspective-v1':value,'coffee-delivery-v04':'{"unlocked":2,"best":[0.9,0.8]}'};
        const old=model({storage}),save=JSON.stringify(old.s.save);assert.equal(old.g.perspective.mode,'side');assert.equal(old.h.storage.get('coffee-perspective-v01'),value);
        old.h.start(0);assert.equal(JSON.stringify(old.s.save),save,'perspective migration never erases progress');
    }
    for(const storage of [{},{'coffee-cup-style-v01':'bad'},{'coffee-cup-style-v01':'clean'}])assert.equal(model({storage}).g.cup3dBridge.style,'clean');
    const blocked=model({storageThrows:true});assert.equal(blocked.g.perspective.mode,'side');assert.equal(blocked.g.cup3dBridge.style,'clean');blocked.g.cup3dBridge.toggleStyle();assert.equal(blocked.g.cup3dBridge.style,'retro');
}
console.log('PASS: fixed Side/no toggle, safe obsolete preferences, Clean default/persisted Retro, blocked storage, side WASD and Angle Retention.');
const gains=[];
for(const motion of [0,1,2])for(const speed of [0,3,8,23])for(const [kind,wanted] of [['CRUISE',1],['FULL THROTTLE!',2.25],['BRAKE!',.22]]){
    const {g,s,r,h}=model();s.motion=motion;s.speed=speed;
    s.event=kind==='CRUISE'?null:{kind,start:1,dur:3,force:kind==='BRAKE!'?-3:3};s.t=.5;
    for(let i=0;i<60;i++){s.dist+=speed*dt;r.updateScenery(dt);}near(r.scenery.driveGain,1,'no future-event boost');
    s.t=1;let maxStep=0;
    for(let i=0;i<120;i++){
        const scroll=r.scenery.scroll,gain=r.scenery.driveGain;s.t+=dt;s.dist+=speed*dt;r.updateScenery(dt);
        near(r.scenery.scroll-scroll,speed*dt*[4.2,1.5,0][motion]*r.scenery.driveGain,'continuous new-distance gain');
        assert.ok(r.scenery.scroll>=scroll);maxStep=Math.max(maxStep,Math.abs(r.scenery.driveGain-gain));
    }
    near(r.scenery.driveGain,wanted,'settled presentation gain',.00003);assert.ok(maxStep<.12,'bounded first-frame transition');
    near(r.scenery.scrollRate,speed*[4.2,1.5,0][motion]*r.scenery.driveGain,'actual-velocity rate');
    g.audio.update(.1);near(g.audio.status.engine,29+speed*r.scenery.driveGain*1.25,'same perceived engine speed');
    const phase=r.scenery.scroll,physical=JSON.stringify(s),rng=h.randomCalls();r.draw();assert.equal(JSON.stringify(s),physical);assert.equal(h.randomCalls(),rng);near(r.scenery.scroll,phase,'drawing cannot change phase');
    if(!speed||motion===2)near(phase,0,'zero speed and Still stop');
    s.state='pause';const frozen=JSON.stringify(r.scenery);r.updateScenery(1);assert.equal(JSON.stringify(r.scenery),frozen,'pause freezes multiplier');
    gains.push({motion,speed,kind,gain:r.scenery.driveGain,rate:r.scenery.scrollRate*.58,maxStep});
}
console.log('PASS: 36 velocity/motion/event fixtures, 2.25/.22 gains including physical limits, no warning boost, smooth onset, zero speed/Still/pause, exact audio targets and read-only drawing.');
// Compare complete authoritative state with the approved side-facing checkpoint.
// Save natural phase snapshots for independent Chrome transform/pixel measurements.
let runs=0,steps=0;const cases=[],outcomes=[];
function corrective(g){const s=g.state,target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};}
function seedAfter(calls){let seed=123;for(let i=0;i<calls;i++)seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;}
for(let level=0;level<4;level++)for(const motion of [0,1,2])for(const seed of [123,731291]){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed}),ga=a.context.CoffeeGame,gb=b.context.CoffeeGame;
    ga.perspective.setMode('side');a.start(level);b.start(level);a.sim.motion=b.sim.motion=motion;
    const seen=new Set();let ticks=0;
    while(a.sim.state==='play'){
        for(const h of [a,b]){const g=h.context.CoffeeGame;corrective(g);h.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);
            if(ticks%120===0){h.audio.update(1);h.draw();}h.canvasCalls.length=h.audioCalls.length=0;}
        assert.equal(JSON.stringify(b.sim),JSON.stringify(a.sim),'all physics/controls/liquid/spills/events/saves');assert.equal(a.randomCalls(),b.randomCalls());
        assert.equal(JSON.stringify(gb.counterbalance.target),JSON.stringify(ga.counterbalance.target),'stable guidance target');assert.equal(JSON.stringify(gb.counterbalance.preparation),JSON.stringify(ga.counterbalance.preparation),'predictive guidance');
        assert.equal(JSON.stringify(gb.immersion.camera),JSON.stringify(ga.immersion.camera),'immersion unchanged');
        if(seed===123&&motion===0){
            const s=a.sim,e=s.event,kind=s.t>=1&&s.t<1+dt?'CRUISE':e&&s.t>=e.start+.45&&s.t<e.start+.45+dt?e.kind:null;
            if(['CRUISE','FULL THROTTLE!','BRAKE!'].includes(kind)&&!seen.has(kind)){
                seen.add(kind);cases.push({route:level,kind,state:json(s),before:json(ga.render.scenery),after:json(gb.render.scenery),randomState:seedAfter(a.randomCalls())});
            }
        }
        if(ticks%360===0)gb.cup3dBridge.toggleStyle();assert.ok(++ticks<7000);steps++;
    }
    assert.ok(b.sim.amount>=.4);outcomes.push({route:level+1,motion,seed,amount:b.sim.amount,seconds:b.sim.t});runs++;
}
assert.equal(cases.length,12,'all routes have cruise/throttle/brake measurement cases');
console.log('PASS:',runs,'full approved-game replay pairs,',steps,'identical physical steps; guidance and immersion unchanged throughout style changes.');
for(const motion of [0,1,2]){
    let reference;
    for(const fps of [20,30,60,120,144,'jitter']){
        const {g,h,s}=model();s.motion=motion;g.render.draw=()=>{};s.event={kind:'FULL THROTTLE!',start:.5,dur:1.6,force:3};
        let now=0,i=0;while(now<5000){now=Math.min(5000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(5000.0001);
        const value=JSON.stringify({state:s,scenery:g.render.scenery},(k,v)=>k==='monitorClock'?undefined:v);
        if(reference)assert.equal(value,reference,'main accumulator FPS '+fps);else reference=value;
    }
}
const output='.local-review/permanent-side-speed';fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(output+'/cases.json',JSON.stringify(cases));fs.writeFileSync(output+'/physics.json',JSON.stringify({runs,steps,gains,outcomes},null,2));
console.log('PASS: main-loop physics/presentation at 20/30/60/120/144 FPS and jitter, all motion settings; saved 12 natural measurement cases.');
