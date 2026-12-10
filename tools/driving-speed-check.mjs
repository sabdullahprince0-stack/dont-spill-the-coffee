// Intentional scheduling changes: exact liquid/event-tape parity is checked
// separately from natural replay differences and gameplay/challenge measures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const folder='.local-review/checkpoints/before-speed-aware-driving',previous=path.resolve(folder,'files');
const manifest=JSON.parse(fs.readFileSync(folder+'/checkpoint.json'));
const read=file=>fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const allowed=new Set(['index.html','js/state.js','js/main.js','js/physics.js','js/render.js','js/audio.js','README.md','docs/permanent-side-speed.md']);
for(const [file,value] of Object.entries(manifest.hashes)){
    assert.equal(hash(path.join(previous,file)),value,'checkpoint intact '+file);
    if(!allowed.has(file))assert.equal(hash(file),value,'protected '+file);
}
const withoutEvents=s=>s.replace(/    function newEvent\(\) \{[\s\S]*?(?=    function step\(dt\))/,'    /* event scheduler */\n');
assert.equal(withoutEvents(read('js/physics.js')),withoutEvents(read(previous+'/js/physics.js')),'all liquid/capacity/spill/droplet/vehicle/turn equations unchanged');
assert.equal(read('js/main.js').replace('        game.drivingEvents.reset(sim);\n',''),read(previous+'/js/main.js'),'main accumulator and route reset unchanged beyond scheduler reset');
assert.equal(read('js/state.js').replace('        brakeRecoveryUntil: 0,\n',''),read(previous+'/js/state.js'),'persistence and existing state unchanged');
const artHelpers=s=>s.slice(s.indexOf('    const streetLayers'),s.indexOf('    function drawCup')).trim();
assert.equal(artHelpers(read('js/render.js')),artHelpers(read(previous+'/js/render.js')),'artwork scale, seam blend and parallax unchanged');
const output='.local-review/speed-aware-driving';fs.mkdirSync(output,{recursive:true});
const dt=1/120,near=(a,b,label,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,`${label}: ${a} / ${b}`),json=x=>JSON.parse(JSON.stringify(x));
function model(options={}){const h=makeGame(false,options),g=h.context.CoffeeGame;h.start(0);h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim};}
function corrective(g){const s=g.state,target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};}
console.log('PASS: protected checkpoint/art/control/cup/guidance/immersion sources; liquid/spill and vehicle equations, main accumulator and saves unchanged.');
let projections=0;
for(const speed of [3,5,7,8,12,23])for(const az of [-8,0,5])for(const force of [-3,-10]){
    const {g,s,h}=model();const now=.37,candidate={kind:'BRAKE!',start:now+.345,dur:1.45,force};
    const source={...s,t:now,speed,az},before=JSON.stringify(source),rng=h.randomCalls();
    const forecast=g.drivingEvents.project(source,candidate);g.drivingEvents.review(source,candidate);
    assert.equal(JSON.stringify(source),before,'projection is read-only');assert.equal(h.randomCalls(),rng,'no forecast RNG');
    Object.assign(s,source,{t:now-dt,event:candidate,next:Infinity,nextTurn:Infinity});g.endings.finish=()=>{};
    const steps=Math.round((forecast.t-s.t)*120);let entry=null,exit=null,minimum=s.speed;
    for(let i=0;i<steps;i++){g.physics.step(dt);minimum=Math.min(minimum,s.speed);if(entry===null&&s.t>=candidate.start)entry=s.speed;if(exit===null&&s.t>=candidate.start+candidate.dur)exit=s.speed;}
    near(s.speed,forecast.speed,'projected final velocity');near(s.az,forecast.az,'projected acceleration');near(entry,forecast.entry,'projected warning-onset velocity');near(exit,forecast.exit,'projected force-exit velocity');near(minimum,forecast.minimum,'projected minimum including lag tail');projections++;
}
for(let level=0;level<4;level++)for(const speed of [3,5,23]){
    const {g,s,h}=model();h.start(level);s.speed=speed;s.chain='BRAKE!';if(speed===23)s.brakeRecoveryUntil=10;
    let warnings=0;g.audio.warning=()=>warnings++;g.physics.newEvent();
    assert.equal(s.event.kind,'FULL THROTTLE!');assert.ok(s.event.force>0);assert.equal(warnings,1,'only final event warns');
    g.counterbalance.reset();g.counterbalance.syncPreparation();assert.ok(g.counterbalance.preparation.keys.includes('A'));assert.ok(!g.counterbalance.preparation.keys.includes('D'),'no rejected-brake ghost');
    g.render.drawSloshGuide();assert.ok(h.nodes.get('predictiveWarning').textContent.includes('A'));
    h.start(level);assert.equal(s.brakeRecoveryUntil,0,'retry clears recovery lock');assert.equal(g.drivingEvents.lastDecision,null);
}
// Selection retains the original random draws, timing and magnitude for each
// individual low-speed candidate; no rejection loop or empty event slot.
let replacements=0;
for(let seed=1;seed<=24;seed++){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed});a.start(3);b.start(3);a.sim.speed=b.sim.speed=3;
    a.context.CoffeeGame.physics.newEvent();b.context.CoffeeGame.physics.newEvent();
    assert.equal(a.randomCalls(),b.randomCalls());near(a.sim.event.start,b.sim.event.start,'warning time retained');near(a.sim.event.dur,b.sim.event.dur,'duration retained');near(Math.abs(a.sim.event.force),Math.abs(b.sim.event.force),'force magnitude retained');near(a.sim.next,b.sim.next,'event density retained');
    if(a.sim.event.kind==='BRAKE!'){assert.equal(b.sim.event.kind,'FULL THROTTLE!');replacements++;}else assert.equal(b.sim.event.kind,a.sim.event.kind);
}
assert.ok(replacements>0);console.log('PASS:',projections,'live velocity forecasts including pending tick/residual braking; low-speed/chain/recovery rejection, coherent A ghost, one warning and unchanged candidate cadence/draw count.');
const rates=[];
for(const motion of [0,1,2])for(const speed of [0,3,8,23])for(const [kind,gain] of [['CRUISE',1],['FULL THROTTLE!',2.5],['BRAKE!',.28]]){
    const {g,s,h}=model();s.motion=motion;s.speed=speed;s.event=kind==='CRUISE'?null:{kind,start:1,dur:4,force:kind==='BRAKE!'?-3:3};s.t=.5;
    for(let i=0;i<60;i++){s.dist+=speed*dt;g.render.updateScenery(dt);}near(g.render.scenery.driveGain,1,'no gain before actual force');
    s.t=1;for(let i=0;i<120;i++){const phase=g.render.scenery.scroll;s.t+=dt;s.dist+=speed*dt;g.render.updateScenery(dt);assert.ok(g.render.scenery.scroll>=phase);}
    near(g.render.scenery.driveGain,gain,'settled gain',.00001);const rate=g.render.scenery.scrollRate*.58;
    if(speed===8)near(rate,60*gain*[1,1.5/4.2,0][motion],'8 m/s tuning target',.0002);
    if(!speed||motion===2)near(rate,0,'stopped/Still rate');
    g.audio.update(.1);near(g.audio.status.engine,29+g.render.travelRate()/(4.2*.58)*1.25,'audio shares full perceived pace');
    rates.push({motion,speed,kind,rate,gain:g.render.scenery.driveGain});h.canvasCalls.length=h.audioCalls.length=0;
}
console.log('PASS: 36 presentation/audio fixtures; 60/150 px/s reference targets, velocity-derived braking, monotonic phase, zero speed, Minimal and Still.');
// Replay the old generated event tape in both games. Any difference here would
// be an accidental physical-model change, not the intentional selection policy.
let exactPairs=0,exactSteps=0;
for(let level=0;level<4;level++)for(const motion of [0,1,2])for(const seed of [123,731291]){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed}),ga=a.context.CoffeeGame,gb=b.context.CoffeeGame;
    a.start(level);b.start(level);a.sim.motion=b.sim.motion=motion;
    const original=ga.physics.newEvent;let packet=null;
    ga.physics.newEvent=()=>{const calls=a.randomCalls();original();packet={event:json(a.sim.event),next:a.sim.next,chain:a.sim.chain,calls:a.randomCalls()-calls};};
    gb.physics.newEvent=()=>{assert.ok(packet);for(let i=0;i<packet.calls;i++)b.context.Math.random();b.sim.event=json(packet.event);b.sim.next=packet.next;b.sim.chain=packet.chain;};
    let tick=0;
    while(a.sim.state==='play'){
        for(const h of [a,b]){const g=h.context.CoffeeGame;corrective(g);h.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);if(tick%120===0){h.audio.update(1);h.draw();}h.canvasCalls.length=h.audioCalls.length=0;}
        const state=s=>JSON.stringify(s,(k,v)=>k==='brakeRecoveryUntil'?undefined:v);
        assert.equal(state(a.sim),state(b.sim),'identical event tape: complete physical/liquid/particle/score state');assert.equal(a.randomCalls(),b.randomCalls());
        assert.equal(JSON.stringify(ga.counterbalance.target),JSON.stringify(gb.counterbalance.target));assert.equal(JSON.stringify(ga.counterbalance.preparation),JSON.stringify(gb.counterbalance.preparation));assert.ok(++tick<7000);exactSteps++;
    }exactPairs++;
}
console.log('PASS:',exactPairs,'old-event-tape replay pairs;',exactSteps,'identical physical steps, including drops, RNG, guidance, completion and saves.');
const seeds=[123,731291,...Array.from({length:30},(_,i)=>(Math.imul(i+11,1664525)+1013904223)>>>0)];
const rows=[],events=[],cases=[];let naturalSteps=0;
function seedAfter(calls){let x=123;for(let i=0;i<calls;i++)x=(Math.imul(x,1664525)+1013904223)>>>0;return x;}
for(const version of ['before','after'])for(let level=0;level<4;level++)for(const policy of ['neutral','correct'])for(const seed of seeds){
    const h=makeGame(false,{seed,...(version==='before'?{directory:previous}:{})}),g=h.context.CoffeeGame,s=h.sim;h.start(level);
    let record=null,last=null,floorFrames=0,rejected=0,turnBrake=0,turnThrottle=0,tick=0;const seen=new Set(),original=g.physics.newEvent;
    g.physics.newEvent=()=>{const speed=s.speed;original();const decision=g.drivingEvents?.lastDecision;
        record={version,route:level+1,policy,seed,kind:s.event.kind,createdAt:s.t,start:s.event.start,dur:s.event.dur,force:s.event.force,speed,previousKind:last,entry:null,minimum:23,decision:decision?json(decision):null};
        if(decision?.reason)rejected++;if(version==='after'&&s.event.kind==='BRAKE!'){
            assert.ok(speed>=7);assert.ok(s.event.start+1e-9>=decision.previousRecoveryUntil);assert.ok(decision.forecast.entry>=7);assert.ok(decision.forecast.minimum>=4.5);
        }last=s.event.kind;events.push(record);};
    while(s.state==='play'){
        if(policy==='correct')corrective(g);g.physics.step(dt);g.render.updateScenery(dt);
        const active=record&&s.t>=record.start&&s.t<record.start+record.dur;
        if(active){record.entry??=s.speed;record.minimum=Math.min(record.minimum,s.speed);
            if(record.kind==='BRAKE!'){if(s.speed<=3.001)floorFrames++;if(version==='after')assert.ok(record.entry>=7-1e-8,'live brake entry has enough speed');}
            const turn=s.turn&&s.t>=s.turn.start&&s.t<s.turn.start+s.turn.dur;
            if(turn&&record.kind==='BRAKE!')turnBrake++;if(turn&&record.kind==='FULL THROTTLE!')turnThrottle++;
        }
        if(seed===123&&policy==='correct'){
            const kind=s.t>=1&&s.t<1+dt?'CRUISE':active&&s.t>=record.start+.45&&s.t<record.start+.45+dt?record.kind:null;
            if(['CRUISE','FULL THROTTLE!','BRAKE!'].includes(kind)&&!seen.has(kind)){seen.add(kind);cases.push({version,route:level,kind,state:json(s),scenery:json(g.render.scenery),randomState:seedAfter(h.randomCalls())});}
        }
        h.audioCalls.length=h.canvasCalls.length=0;assert.ok(++tick<7000);naturalSteps++;
    }
    if(version==='after')assert.equal(floorFrames,0,'no braking clamped against speed floor');
    rows.push({version,route:level+1,policy,seed,amount:s.amount,seconds:s.t,distance:s.dist,rejected,floorFrames,turnBrake,turnThrottle});
}
assert.equal(cases.length,24,'both versions/all routes/three natural phases');
const summary=[];for(const version of ['before','after'])for(let route=1;route<=4;route++)for(const policy of ['neutral','correct']){
    const a=rows.filter(r=>r.version===version&&r.route===route&&r.policy===policy),es=events.filter(e=>e.version===version&&e.route===route&&e.policy===policy),brakes=es.filter(e=>e.kind==='BRAKE!'&&e.entry!==null);
    summary.push({version,route,policy,runs:a.length,meanAmount:a.reduce((n,r)=>n+r.amount,0)/a.length,passes:a.filter(r=>r.amount>=.4).length,
        meanSpeed:a.reduce((n,r)=>n+r.distance/r.seconds,0)/a.length,brakes:brakes.length,lowSpeedBrakes:brakes.filter(e=>e.speed<7||e.entry<7-1e-8).length,
        lowConsecutiveBrakes:brakes.filter(e=>e.previousKind==='BRAKE!'&&(e.speed<7||e.entry<7-1e-8)).length,floorFrames:a.reduce((n,r)=>n+r.floorFrames,0),rejected:a.reduce((n,r)=>n+r.rejected,0)});
}
assert.ok(rows.filter(r=>r.version==='after').reduce((n,r)=>n+r.turnBrake,0)>0);assert.ok(rows.filter(r=>r.version==='after').reduce((n,r)=>n+r.turnThrottle,0)>0);
assert.ok(summary.filter(r=>r.version==='after').every(r=>r.lowSpeedBrakes===0&&r.lowConsecutiveBrakes===0&&r.floorFrames===0));
const means=version=>rows.filter(r=>r.version===version&&r.policy==='neutral').reduce((n,r)=>n+r.amount,0)/(4*seeds.length);
assert.ok(means('after')<=means('before')+.04,'guard must not substantially improve unattended delivery');
for(let level=0;level<4;level++){
    const {g,s,h}=model();h.start(level);s.keys={left:true};while(s.state==='play'){g.physics.step(dt);h.audioCalls.length=0;}assert.ok(s.amount<.4,'sustained tilt still fails');
}
for(const motion of [0,1,2]){
    let reference;for(const fps of [20,30,60,120,144,'jitter']){
        const {g,h,s}=model();h.start(3);s.motion=motion;g.render.draw=()=>{};
        let now=0,i=0;while(now<15000){now=Math.min(15000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(15000.0001);
        const value=JSON.stringify({state:s,scenery:g.render.scenery,decision:g.drivingEvents.lastDecision},(k,v)=>k==='monitorClock'?undefined:v);
        if(reference)assert.equal(value,reference,'new scheduling/presentation independent of render FPS');else reference=value;
    }
}
fs.writeFileSync(output+'/cases.json',JSON.stringify(cases));fs.writeFileSync(output+'/validation.json',JSON.stringify({projections,exactPairs,exactSteps,naturalRuns:rows.length,naturalSteps,summary,rates,rows,events},null,2));
console.table(summary);console.log('PASS:',rows.length,'natural before/after runs;',naturalSteps,'steps; no low-speed/consecutive/floor braking, both turn combinations, retained challenge and deterministic 20–144 FPS/jitter behavior.');
