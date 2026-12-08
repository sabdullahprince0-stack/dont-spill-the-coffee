// Current oracle: approved retention physics stay exact; assistance presentation may change.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
import './guidance-stability-study.mjs';
const checkpoint=path.resolve('.local-review/checkpoints/approved-retro3d-angle-retention-before-guidance');
const previous=path.join(checkpoint,'files'),manifest=JSON.parse(fs.readFileSync(path.join(checkpoint,'checkpoint.json')));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex'),dt=1/120,deg=180/Math.PI;
const near=(a,b,message,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<epsilon,`${message}: ${a} / ${b}`);
for(const [file,expected] of Object.entries(manifest.hashes))assert.equal(hash(path.join(previous,file)),expected,'checkpoint '+file);
for(const file of ['js/physics.js','js/config.js','js/routes.js','js/state.js','js/main.js','js/assets.js','js/audio.js','js/ambience.js','js/immersion.js','js/endings.js',...Object.keys(manifest.hashes).filter(f=>f.startsWith('assets/'))])assert.equal(hash(file),manifest.hashes[file],file+' unchanged');
const retainedBody=source=>source.slice(source.indexOf('        if (dt <= 0)'),source.indexOf('    function update(')).replaceAll('\r\n','\n');
assert.equal(retainedBody(fs.readFileSync('js/cup-controls.js','utf8')),retainedBody(fs.readFileSync(path.join(previous,'js/cup-controls.js'),'utf8')),'approved retention integrator unchanged');
function model(options={}){const h=makeGame(false,options),g=h.context.CoffeeGame;h.start(0);h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim};}
{
    const {g,h,s}=model(),old=makeGame(false,{directory:previous});
    assert.equal(g.cupControls.mode,'retention');assert.equal(g.cupControls.setMode,undefined);assert.equal(g.cup3dBridge.setMode,undefined);
    for(const id of ['cupView','controlMode'])assert.equal(h.nodes.has(id),false,id+' retired');
    assert.equal(g.render.drawLiquid,undefined);assert.equal(g.render.liquidGeometry,undefined);
    for(const file of ['js/render.js','js/cup3d-bridge.js'])assert.ok(!fs.readFileSync(file,'utf8').includes("imageFor('cup')"),'no painted cup/hand drawing');
    for(const tiltX of [-.7,0,.4])for(const tiltZ of [-.4,0,.7])for(const motion of [0,1,2]){
        Object.assign(s,{t:.4,tiltX,tiltZ,ay:2,motion});Object.assign(old.sim,s);
        assert.deepEqual(Array.from(g.render.cupPoint(.458,.184)),Array.from(old.context.CoffeeGame.render.cupPoint(.458,.184)),'authoritative particle spawn coordinates unchanged');
    }
    g.ui.showCafe();h.nodes.get('menuSettings').click();assert.equal(h.nodes.get('menuActions').children.length,5);
    assert.ok(!h.nodes.get('menuActions').children.some(b=>/Original|Controls:|Cup:/.test(b.textContent)));
}
console.log('PASS: verified checkpoint; protected physical/art/audio/cup sources and spawn math; permanent 3D/retention with no legacy settings or renderer.');
{
    const {g,s,h}=model(),guide=g.counterbalance;
    for(const ax of [-100,-3,0,3,100])for(const az of [-100,-2,0,2,100])for(const wave of [-10,0,10]){
        Object.assign(s,{ax,az,ay:0,sloshX:wave,sloshZ:-wave,sloshVX:-wave*2,sloshVZ:wave*2,tiltVX:wave});
        const base=guide.equilibrium(),target=guide.angleTarget();
        assert.ok(Math.hypot(target.x,target.z)<=1.05+1e-12);
        assert.ok(Math.hypot(target.x-base.x,target.z-base.z)<=.020+1e-12,'bounded momentum correction');
    }
    Object.assign(s,{ax:3,az:-2,ay:0,sloshX:0,sloshZ:0,sloshVX:0,sloshVZ:0,tiltVX:0,tiltVZ:0});
    const base=guide.equilibrium();
    near(base.x+Math.atan2(-s.ax*1.22,9.81),0,'lateral equilibrium cancels force');near(base.z+Math.atan2(-s.az*1.22,9.81),0,'longitudinal equilibrium cancels force');
    const cases=[[0,'under'],[.3,'under'],[1,'balanced'],[1.8,'over'],[-1,'wrong']];
    for(const [factor,expected] of cases){s.tiltX=base.x*factor;s.tiltZ=base.z*factor;assert.equal(guide.feedback(s,base).kind,expected);}
    s.tiltX=.3;s.tiltZ=.25;assert.equal(guide.feedback(s,{x:.3,z:0}).kind,'over','excess on the second axis is not labelled more tilt');
    guide.reset();s.tiltX=base.x+.09;s.tiltZ=base.z+.09;for(let i=0;i<120;i++)guide.update(dt);
    assert.equal(guide.balance.kind,'balanced','forgiving diagonal alignment');
    for(let i=0;i<120;i++){s.tiltX=base.x+(i%2?.11:.12);guide.update(dt);assert.equal(guide.balance.kind,'balanced','alignment hysteresis');}
    s.tiltX=base.x+.20;guide.update(dt);assert.notEqual(guide.balance.kind,'balanced','genuine error exits tolerance');
    for(const assistance of guide.modes)for(const motion of [0,1,2]){
        guide.setMode(assistance);s.motion=motion;const before=JSON.stringify(s),rng=h.randomCalls();
        const ownRng=g.state.turnRandomState;for(let i=0;i<120;i++)guide.update(dt);
        assert.equal(JSON.stringify(s),before);assert.equal(g.state.turnRandomState,ownRng);assert.equal(h.randomCalls(),rng);
    }
    for(const assistance of guide.modes){guide.setMode(assistance);assert.equal(model({storage:Object.fromEntries(h.storage)}).g.counterbalance.mode,assistance,'assistance preference survives reload');}
    assert.equal(model({storage:{'coffee-counterbalance-v01':'off'}}).g.counterbalance.mode,'immersive','legacy opt-out');
    assert.equal(model({storageThrows:true}).g.counterbalance.mode,'beginner','blocked storage');
}
const measurements=JSON.parse(fs.readFileSync('.local-review/stable-guidance/stability.json'));
assert.ok(measurements.current.waves.travelDegrees<measurements.approved.waves.travelDegrees*.1,'at least 90% less wave-driven travel');
assert.ok(measurements.current.waves.peakToPeakDegrees.x<3&&measurements.current.waves.peakToPeakDegrees.z<3);
assert.ok(measurements.current.waves.maxEquilibriumErrorDegrees<2);
assert.ok(measurements.current.smallNoise.travelDegreesPerSecond<.5);
assert.ok(measurements.current.changing.response90Ms<=200);
assert.ok(measurements.current.sustained.maxEquilibriumErrorDegrees<1);
console.log('PASS: bounded momentum, achievable force equilibrium, two-axis tolerance/hysteresis, read-only assistance; measured stability, accuracy and response bounds.');
{
    const {g,h,s}=model(),guide=g.counterbalance;let previewAt;
    s.event={kind:'BRAKE!',start:1,dur:1.6,force:-3};
    for(let i=0;i<120;i++){
        g.physics.step(dt);guide.update(dt);
        if(guide.preview){previewAt??=s.t;assert.ok(s.t<1);}
        if(s.t<.9){near(guide.target.x,0,'current lateral target stays upright before force');near(guide.target.z,0,'upcoming never moves current ghost');}
    }
    assert.ok(previewAt<=dt+1e-9,'preparation begins on the first warning tick');
    s.event=null;guide.update(.05);assert.equal(guide.preview,'','cancelled preview');s.chain='BRAKE!';guide.reset();guide.update(.1);assert.equal(guide.preview,'','unknown chains never guessed');
    s.event={kind:'BRAKE!',start:s.t+.5,dur:2,force:-3};s.ax=3;for(let i=0;i<30;i++)guide.update(dt);
    let ghost;
    const draw=g.cup3dBridge.drawGhost;g.cup3dBridge.drawGhost=(x,angle,color,upcoming)=>{ghost={angle:{...angle},upcoming};return true;};
    g.render.drawSloshGuide();assert.equal(ghost.upcoming,false);assert.deepEqual(ghost.angle,{...guide.target});assert.equal(h.nodes.get('predictiveWarning').hidden,false,'warning remains separate during current correction');
    const target={...guide.target};s.state='pause';guide.update(1);g.render.drawSloshGuide();assert.deepEqual({...guide.target},target);assert.equal(h.nodes.get('predictiveWarning').hidden,true);
    s.state='play';guide.setMode('standard');ghost=null;guide.update(.2);g.render.drawSloshGuide();assert.equal(ghost,null);
    guide.setMode('immersive');g.render.drawSloshGuide();assert.equal(h.nodes.get('balanceFeedback').hidden,true);assert.equal(h.nodes.get('predictiveWarning').hidden,true);
    g.cup3dBridge.drawGhost=draw;
}
console.log('PASS: first-warning preparation, cancellation/unknown chains, distinct current/preparation ghosts, pause and accessibility modes.');
let pairs=0,steps=0;
for(let level=0;level<4;level++)for(const seed of [123,731291])for(const policy of ['neutral','adjustments']){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed});a.start(level);b.start(level);let i=0;
    while(a.sim.state==='play'){
        const t=a.sim,baseX=Math.atan2(t.ax*1.22,Math.max(2,9.81+t.ay)),baseZ=Math.atan2(t.az*1.22,Math.max(2,9.81+t.ay));
        const x=policy==='neutral'?0:Math.abs(baseX-t.tiltX)>.009?Math.sign(baseX-t.tiltX):0,z=policy==='neutral'?0:Math.abs(baseZ-t.tiltZ)>.009?Math.sign(baseZ-t.tiltZ):0;
        for(const h of [a,b]){
            h.sim.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};
            if(policy==='adjustments'&&i%1200===900)h.key(' ');
            h.step(dt);h.context.CoffeeGame.render.updateScenery(dt);h.context.CoffeeGame.counterbalance.update(dt);
            if(i%120===0){h.audio.update(1);h.draw();}h.audioCalls.length=h.canvasCalls.length=0;
        }
        assert.equal(JSON.stringify(b.sim),JSON.stringify(a.sim),'exact approved state: controls/liquid/particles/events/progress');assert.equal(a.randomCalls(),b.randomCalls());assert.ok(++i<7000);steps++;
    }pairs++;
}
console.log('PASS:',pairs,'approved retention replay pairs;',steps,'identical steps including centering, drawing, guide, audio, particles, scores and progression.');
for(let level=0;level<4;level++){
    let reference;
    for(const fps of [20,30,60,120,144,'jitter']){
        const h=makeGame(false,{seed:123}),g=h.context.CoffeeGame;h.start(level);g.render.draw=()=>{};
        const step=g.physics.step;let tick=0;
        g.physics.step=delta=>{if(h.sim.state==='play'){
            if(tick===60)h.key('d');if(tick===84)h.key('d','keyup');if(tick===120){h.key('a');h.key('w');}
            if(tick===150){h.key('a','keyup');h.key('w','keyup');}if(tick===240)h.key(' ');tick++;
        }step(delta);};
        let now=0,i=0;while(now<8000){now=Math.min(8000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(8000.0001);
        const actual=JSON.stringify({state:h.sim,target:g.counterbalance.target,balance:g.counterbalance.balance,preview:g.counterbalance.preview,rng:h.randomCalls()},(k,v)=>k==='monitorClock'?undefined:v);
        if(reference)assert.equal(actual,reference,'frame-independent controls, guide and physics '+fps);else reference=actual;
    }
}
console.log('PASS: actual main-loop physics AND guidance at 20/30/60/120/144 FPS and jitter, all four routes.');
