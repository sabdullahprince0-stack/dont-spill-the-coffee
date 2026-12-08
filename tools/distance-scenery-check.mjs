// Current scenery/audio boundary: compare against the approved side-facing root.
// All artwork, physical state, controls and guidance must remain exact.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const checkpoint='.local-review/checkpoints/before-distance-scenery';
const previous=path.resolve(checkpoint,'files'),manifest=JSON.parse(fs.readFileSync(checkpoint+'/checkpoint.json'));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const dt=1/120,scale=[4.2,1.5,0],near=(a,b,label,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,`${label}: ${a} / ${b}`);
const permitted=new Set(['js/render.js','js/audio.js','README.md','docs/side-facing-perspective.md','tools/perspective-review.mjs']);
for(const [file,expected] of Object.entries(manifest.hashes)){
    assert.equal(hash(path.join(previous,file)),expected,'checkpoint intact '+file);
    if(!permitted.has(file))assert.equal(hash(file),expected,'protected '+file);
}
const protectedCount=Object.keys(manifest.hashes).filter(f=>!permitted.has(f)).length;
function model(mode='side',options={}){const h=makeGame(false,options),g=h.context.CoffeeGame;h.start(0);g.perspective.setMode(mode);h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim,r:g.render};}
console.log('PASS:',protectedCount,'protected file hashes; physics, controls, both cup styles, guidance, cabin motion, route parameters, persistence and artwork unchanged.');
const fixture=[];
for(const mode of ['forward','side'])for(const motion of [0,1,2]){
    const {h,g,s,r}=model(mode);s.motion=motion;
    s.event={kind:'FULL THROTTLE!',start:.5,dur:1.6,force:3};
    let lastSpeed=s.speed,lastRate=0;
    for(let i=0;i<480;i++){
        if(i===300)s.event={kind:'BRAKE!',start:s.t+.5,dur:1.6,force:-3};
        const distance=s.dist,scroll=r.scenery.scroll;g.physics.step(dt);r.updateScenery(dt);
        near(r.scenery.scroll-scroll,(s.dist-distance)*scale[motion],'actual distance phase');
        near(r.scenery.scrollRate,s.speed*scale[motion],'velocity-proportional rate');
        assert.ok(r.scenery.scroll>=scroll,'no reverse phase');
        assert.ok(Math.abs(s.speed-lastSpeed)<3.01*dt,'physical acceleration is already smooth');
        assert.ok(Math.abs(r.scenery.scrollRate-lastRate)<3.01*dt*scale[motion]+1e-9||i===0,'no event multiplier discontinuity');
        if(i<60)near(s.speed,8,'warning cannot change velocity');
        if(mode==='side'&&motion===0&&i%12===0)fixture.push({t:s.t,speed:s.speed,distance:s.dist,phase:r.scenery.scroll*.58,rate:r.scenery.scrollRate*.58,engineHz:29+s.speed*1.25});
        lastSpeed=s.speed;lastRate=r.scenery.scrollRate;h.audioCalls.length=0;
    }
    near(r.scenery.scroll,s.dist*scale[motion],'distance conservation across throttle/coast/brake');
    const scroll=r.scenery.scroll;r.updateScenery(dt);near(r.scenery.scroll,scroll,'same physical step cannot be counted twice');
    for(const state of ['pause','menu','end']){s.state=state;const before=JSON.stringify(r.scenery);r.updateScenery(1);assert.equal(JSON.stringify(r.scenery),before,state+' freezes scenery');}
}
{
    const {g,s,r,h}=model();
    for(const velocity of [8,0,-2,0,4]){
        s.speed=velocity;
        const before=JSON.stringify(s),rng=h.randomCalls(),scroll=r.scenery.scroll;
        r.updateScenery(dt);assert.equal(JSON.stringify(s),before);assert.equal(h.randomCalls(),rng);
        near(r.scenery.scroll,scroll,'no invented travel');near(r.scenery.scrollRate,Math.max(0,velocity)*4.2,'stationary/negative velocity rate');
    }
    s.speed=8;
    for(const motion of [0,1,2,0]){
        s.motion=motion;const scroll=r.scenery.scroll;r.updateScenery(dt);near(r.scenery.scroll,scroll,'motion switch cannot rescale phase');
        s.dist+=s.speed*dt;r.updateScenery(dt);near(r.scenery.scroll-scroll,s.speed*dt*scale[motion],'only new distance uses new comfort scale');
    }
    const phase=r.scenery.scroll;g.perspective.toggle();g.cup3dBridge.toggleStyle();r.draw();near(r.scenery.scroll,phase,'view/style/drawing do not change phase');
    s.dist=0;r.updateScenery(dt);near(r.scenery.scroll,phase,'reset/backward distance cannot reverse phase');
    g.main.start(3);near(r.scenery.scroll,0,'route restart resets phase');near(r.scenery.distance,0,'route restart resets distance anchor');
    s.amount=.0001;const dist=s.dist;g.physics.step(dt);assert.equal(s.state,'end');r.updateScenery(dt);near(r.scenery.scroll,(s.dist-dist)*4.2,'terminal physical step consumed once');
}
// AudioParam targets from the real soundscape, with the harness's stub clock.
// Real AudioParam ramps/decoding/transitions are also checked in Chrome.
{
    const {g,s,h}=model();
    for(const velocity of [0,3,8,14,23,-1])for(const az of [-4,0,4])for(const motion of [0,1,2]){
        Object.assign(s,{speed:velocity,az,motion});g.audio.update(.02);
        near(g.audio.status.engine,29+Math.max(0,velocity)*1.25,'engine target follows velocity, independent of event/load/comfort mode');
        near(g.audio.status.ambience.moving,Math.min(1,Math.max(0,velocity)/14),'moving bed shares velocity');h.audioCalls.length=0;
    }
}
console.log('PASS: actual-distance integration, smooth real-force throttle/brake ramps, no event-label boost, zero/reverse guards, pause/terminal step, motion/view/style continuity and shared engine/ambience velocity.');
let runs=0,steps=0;const natural=[];
for(const mode of ['forward','side'])for(let level=0;level<4;level++)for(const motion of [0,1,2])for(const seed of [123,731291]){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed});
    const ga=a.context.CoffeeGame,gb=b.context.CoffeeGame;
    ga.perspective.setMode(mode);gb.perspective.setMode(mode);a.start(level);b.start(level);a.sim.motion=b.sim.motion=motion;
    let i=0,throttle=0,brake=0;
    while(a.sim.state==='play'){
        const s=a.sim,gy=Math.max(2,9.81+s.ay);
        const x=Math.abs(Math.atan2(s.ax*1.22,gy)-s.tiltX)>.009?Math.sign(Math.atan2(s.ax*1.22,gy)-s.tiltX):0;
        const z=Math.abs(Math.atan2(s.az*1.22,gy)-s.tiltZ)>.009?Math.sign(Math.atan2(s.az*1.22,gy)-s.tiltZ):0;
        const view=ga.perspective.toView(x,z);
        for(const h of [a,b]){
            const g=h.context.CoffeeGame;h.sim.keys={left:view.x<0,right:view.x>0,forward:view.z>0,backward:view.z<0};
            const oldDistance=h.sim.dist,phase=g.render.scenery.scroll;
            h.step(dt);g.render.updateScenery(dt);
            if(h===b)near(g.render.scenery.scroll-phase,(h.sim.dist-oldDistance)*scale[motion],'natural per-step displacement');
            if(i%60===0){g.counterbalance.update(.5);h.audio.update(.5);h.draw();}
            h.canvasCalls.length=h.audioCalls.length=0;
        }
        assert.equal(JSON.stringify(b.sim),JSON.stringify(a.sim),'exact authoritative state, inputs, liquid, spill, particles, events, completion and saves');
        assert.equal(a.randomCalls(),b.randomCalls(),'unchanged gameplay RNG');
        assert.equal(JSON.stringify(gb.counterbalance.target),JSON.stringify(ga.counterbalance.target),'unchanged solid guidance target');
        assert.equal(JSON.stringify(gb.counterbalance.preparation),JSON.stringify(ga.counterbalance.preparation),'unchanged predictive guidance');
        if(s.event&&s.t>=s.event.start&&s.t<s.event.start+s.event.dur){
            if(s.event.kind==='FULL THROTTLE!')throttle++;if(s.event.kind==='BRAKE!')brake++;
        }
        assert.ok(++i<7000);steps++;
    }
    assert.ok(b.sim.amount>=.4,'existing corrective input passes');
    near(gb.render.scenery.scroll,b.sim.dist*scale[motion],'complete route phase equals actual distance');
    natural.push({mode,route:level+1,motion,seed,throttle,brake,delivered:b.sim.amount,distance:b.sim.dist});runs++;
}
console.log('PASS:',runs,'full checkpoint replay pairs;',steps,'identical physical steps; all routes, views, motion modes and two seeds, including unchanged guidance and successful deliveries.');
for(const mode of ['forward','side'])for(const motion of [0,1,2]){
    let reference;
    for(const fps of [20,30,60,120,144,'jitter']){
        const {g,h,s}=model(mode);s.motion=motion;g.render.draw=()=>{};
        s.event={kind:'FULL THROTTLE!',start:.5,dur:1.6,force:3};
        let now=0,i=0;while(now<5000){now=Math.min(5000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(5000.0001);
        const actual=JSON.stringify({state:s,scenery:g.render.scenery},(k,v)=>k==='monitorClock'?undefined:v);
        if(reference)assert.equal(actual,reference,'main-loop scenery/physics FPS '+mode+'/'+motion+'/'+fps);else reference=actual;
    }
}
const output='.local-review/distance-scenery';fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(output+'/physics.json',JSON.stringify({protectedCount,runs,steps,natural,fixture},null,2));
console.log('PASS: actual main-loop distance/physics at 20/30/60/120/144 FPS plus jitter, both views/all motion settings.');
