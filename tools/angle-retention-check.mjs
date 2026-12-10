// Control changes are intentional; forces/liquid and Original replays are protected.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const checkpoint=path.resolve('.local-review/checkpoints/handless-approved-before-angle-retention');
const previous=path.join(checkpoint,'files'),dt=1/120;
const manifest=JSON.parse(fs.readFileSync(path.join(checkpoint,'checkpoint.json')));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const near=(a,b,label,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<epsilon,`${label}: ${a} / ${b}`);
for(const [file,expected] of Object.entries(manifest.hashes))assert.equal(hash(path.join(previous,file)),expected,'checkpoint intact: '+file);
for(const file of ['js/config.js','js/state.js','js/routes.js','js/assets.js','js/main.js','js/audio.js','js/ambience.js','js/immersion.js','js/endings.js','js/render.js','js/cup3d.js','js/cup3d-bridge.js',...Object.keys(manifest.hashes).filter(f=>f.startsWith('assets/'))])
    assert.equal(hash(file),manifest.hashes[file],file+' unchanged');
const oldPhysics=fs.readFileSync(path.join(previous,'js/physics.js'),'utf8');
const newPhysics=fs.readFileSync('js/physics.js','utf8');
const tiltBlock=/function updateCoffee\(dt\) \{[\s\S]*?(?=        const gy =)/;
assert.equal(newPhysics.replace(tiltBlock,'function updateCoffee(dt) {\n'),oldPhysics.replace(tiltBlock,'function updateCoffee(dt) {\n'),'all vehicle/slosh/damping/spill/particle algorithms unchanged');
assert.match(newPhysics,/game\.cupControls\.update\(sim, dt\)/);
console.log('PASS: 97 checkpoint hashes; unchanged cup/art/audio/cabin/main/config/routes and unchanged physics beyond cup orientation.');
function model(mode='retention',options={}){
    const h=makeGame(false,options),g=h.context.CoffeeGame;g.cupControls?.setMode(mode);h.start(0);
    h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim};
}
function advance(m,n,keys={}){m.s.keys=keys;for(let i=0;i<n;i++)m.g.physics.updateCoffee(dt);}
{
    const m=model();assert.equal(m.g.cupControls.mode,'retention');
    advance(m,120,{right:true});near(m.s.tiltX,48*Math.PI/180,'48 degrees per second');
    const angle=m.s.tiltX;advance(m,360);near(m.s.tiltX,angle,'release holds exactly');near(m.s.tiltVX,0,'no hidden angular drift');
    advance(m,6,{left:true});near(m.s.tiltX,angle-2.4*Math.PI/180,'short opposite micro-adjustment');
    m.s.tiltX=m.s.tiltZ=0;advance(m,60,{right:true,forward:true});near(m.s.tiltX,m.s.tiltZ,'independent simultaneous axes');near(Math.hypot(m.s.tiltX,m.s.tiltZ),m.g.cupControls.rate*.5,'normalized diagonal rate');
    advance(m,300,{right:true,forward:true});near(Math.hypot(m.s.tiltX,m.s.tiltZ),1.05,'combined maximum');
    m.g.cupControls.center();let before=Math.hypot(m.s.tiltX,m.s.tiltZ);
    for(let i=0;i<480;i++){advance(m,1);const after=Math.hypot(m.s.tiltX,m.s.tiltZ);assert.ok(after<=before+1e-12);assert.ok(before-after<=m.g.cupControls.rate*dt+1e-9);before=after;}
    assert.equal(before,0,'center finishes upright');
    advance(m,12,{left:true,backward:true});m.g.cupControls.center();advance(m,4,{right:true});assert.equal(m.s.centering,undefined,'manual input cancels centering');
    m.g.cupControls.setMode('original');const pose=[m.s.tiltX,m.s.tiltZ];m.g.cupControls.center();assert.equal(m.s.centering,undefined);assert.deepEqual([m.s.tiltX,m.s.tiltZ],pose,'mode/reset cannot teleport cup');
}
{
    const m=model(),{h,g,s}=m;
    h.key('d');advance(m,1,s.keys);h.key('d','keyup');const angle=s.tiltX;advance(m,50,s.keys);near(s.tiltX,angle,'native key release holds');
    const forward=h.nodes.get('forward'),right=h.nodes.get('right');
    forward.onpointerdown({preventDefault(){},pointerId:1});right.onpointerdown({preventDefault(){},pointerId:2});advance(m,12,s.keys);assert.ok(s.tiltZ>0&&s.tiltX>angle);
    forward.onpointercancel({pointerId:1});right.onlostpointercapture({pointerId:2});const pose=[s.tiltX,s.tiltZ];advance(m,50,s.keys);assert.deepEqual([s.tiltX,s.tiltZ],pose,'touch release/cancel retains both axes');
    h.key(' ');assert.equal(s.centering,true);g.physics.step(dt);assert.ok(Math.hypot(s.tiltX,s.tiltZ)<Math.hypot(...pose));
    h.blur();assert.equal(s.state,'pause');const frozen=JSON.stringify(s);g.physics.step(dt);assert.equal(JSON.stringify(s),frozen,'pause freezes all physics');
    h.key(' ');assert.equal(s.centering,undefined,'Space cannot move a paused cup');h.key('p');
    h.nodes.get('centerCup').click();assert.equal(s.centering,true);h.key('r');assert.equal(s.centering,undefined);assert.equal(s.tiltX,0);assert.equal(s.tiltZ,0);
    const settings=[s.motion,g.counterbalance.mode,g.cup3dBridge.mode];h.nodes.get('controlMode').click();assert.equal(g.cupControls.mode,'original');assert.equal(h.nodes.get('centerCup').hidden,true);
    assert.deepEqual([s.motion,g.counterbalance.mode,g.cup3dBridge.mode],settings,'control setting independent of view/motion/assistance');
    g.ui.showCafe();h.key(' ');assert.equal(s.centering,undefined);h.nodes.get('menuSettings').click();assert.ok(h.nodes.get('menuActions').children.some(b=>b.textContent==='Controls: Original'));
}
console.log('PASS: gradual hold/release/opposite/micro/diagonal/limit/reset controls, keyboard and touch parity, pause/blur/retry and independent settings.');
let forecasts=0;
for(const mode of ['original','retention'])for(let n=0;n<16;n++)for(const direction of model(mode).g.counterbalance.directions){
    const m=model(mode),s=m.s;
    Object.assign(s,{t:.5,amount:.9,ax:Math.sin(n)*3,az:Math.cos(n)*4,ay:Math.sin(n*.7),tiltX:Math.sin(n*.9)*.4,tiltZ:Math.cos(n*.7)*.4,
        tiltVX:mode==='original'?.2:0,tiltVZ:0,sloshX:Math.sin(n*.3)*.2,sloshZ:Math.cos(n*.4)*.2,sloshVX:Math.sin(n*.5),sloshVZ:Math.cos(n*.6)});
    if(mode==='retention'&&n%4===0)s.centering=true;
    const before=JSON.stringify(s),rng=m.h.randomCalls(),result=m.g.counterbalance.predict(s,direction,{scheduled:false});
    assert.equal(JSON.stringify(s),before);assert.equal(m.h.randomCalls(),rng);
    for(let i=0;i<54;i++){s.t+=dt;s.keys=i<18?{right:direction.x>0,left:direction.x<0,forward:direction.z>0,backward:direction.z<0}:{};m.g.physics.updateCoffee(dt);}
    for(const key of ['tiltX','tiltZ','tiltVX','tiltVZ','sloshX','sloshZ','sloshVX','sloshVZ','hold','lastDirX','lastDirZ','amount'])near(s[key],result.state[key],mode+' forecast '+key,1e-10);
    assert.equal(s.centering,result.state.centering);forecasts++;
}
console.log('PASS:',forecasts,'forecasts match real two-axis integration, momentum, spill and centering in both control modes; no state/RNG writes.');
let steps=0,pairs=0;
for(const baseline of [previous,'main'])for(let level=0;level<4;level++)for(const seed of [123,731291]){
    const a=makeGame(false,baseline==='main'?{ref:'2c4cb68',seed}:{directory:baseline,seed}),b=makeGame(false,{seed,controlMode:'original'});a.start(level);b.start(level);let i=0;
    while(a.sim.state==='play'){
        const s=a.sim,gy=Math.max(2,9.81+s.ay),dir=axis=>i%48<18&&Math.abs(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis])>.09?Math.sign(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis]):0;
        const x=dir('X'),z=dir('Z');
        for(const h of [a,b]){h.sim.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};h.step(dt);h.context.CoffeeGame.render.updateScenery(dt);if(i%120===0){h.context.CoffeeGame.counterbalance.update(1);h.audio.update(1);h.draw();}h.canvasCalls.length=h.audioCalls.length=0;}
        assert.equal(JSON.stringify(b.sim),JSON.stringify(a.sim),'Original exact replay '+baseline);assert.equal(b.randomCalls(),a.randomCalls());assert.ok(++i<7000);steps++;
    }pairs++;
}
console.log('PASS:',pairs,'Original replay pairs,',steps,'identical fixed steps against the approved checkpoint and main 2c4cb68.');
for(const mode of ['original','retention'])for(let level=0;level<4;level++){
    let reference;
    for(const fps of [20,30,60,120,144,'jitter']){
        const h=makeGame(false,{seed:123,controlMode:mode}),g=h.context.CoffeeGame;h.start(level);g.counterbalance.setMode('immersive');g.render.draw=()=>{};
        const step=g.physics.step;let tick=0;
        g.physics.step=delta=>{if(h.sim.state==='play'){
            if(tick===60)h.key('d');if(tick===81)h.key('d','keyup');
            if(tick===120){h.key('a');h.key('w');}if(tick===153){h.key('a','keyup');h.key('w','keyup');}
            if(tick===240)h.key(' ');if(tick===420)h.key('s');if(tick===432)h.key('s','keyup');tick++;
        }step(delta);};
        let now=0,i=0;while(now<10000){now=Math.min(10000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(10000.0001);
        const actual=JSON.stringify({state:h.sim,rng:h.randomCalls()},(k,v)=>k==='monitorClock'?undefined:v);
        if(reference)assert.equal(actual,reference,mode+' frame rate '+fps);else reference=actual;
    }
}
console.log('PASS: input changes and smooth centering on actual main loop at 20/30/60/120/144 FPS and jitter, both modes/all routes.');
const outcomes=[];
for(const mode of ['original','retention'])for(let level=0;level<4;level++)for(const policy of ['neutral','old-taps','adjust-and-hold']){
    const h=makeGame(false,{controlMode:mode,seed:123}),g=h.context.CoffeeGame,s=h.sim;h.start(level);let i=0;
    while(s.state==='play'){
        const desired=g.counterbalance.angleTarget();
        const dir=axis=>policy==='neutral'?0:policy==='old-taps'?(i%48<18&&Math.abs(Math.atan2(s[axis==='x'?'ax':'az']*1.22,Math.max(2,9.81+s.ay))-s['tilt'+axis.toUpperCase()])>.09?Math.sign(Math.atan2(s[axis==='x'?'ax':'az']*1.22,Math.max(2,9.81+s.ay))-s['tilt'+axis.toUpperCase()]):0):Math.abs(desired[axis]-s['tilt'+axis.toUpperCase()])>.009?Math.sign(desired[axis]-s['tilt'+axis.toUpperCase()]):0;
        const x=dir('x'),z=dir('z');s.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};h.step(dt);h.canvasCalls.length=h.audioCalls.length=0;assert.ok(++i<7000);
    }
    outcomes.push({mode,route:level+1,policy,coffee:Number((s.amount*100).toFixed(2)),time:Number(s.t.toFixed(3))});
    if(mode==='retention'&&policy==='adjust-and-hold')assert.ok(s.amount>=.4,'skilled angle adjustments can pass route '+(level+1));
}
const output='.local-review/angle-retention';fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'outcomes.json'),JSON.stringify(outcomes,null,2));console.table(outcomes);
console.log('PASS: intentional control differences measured without retuning forces/liquid/routes. Outcomes:',path.resolve(output,'outcomes.json'));
