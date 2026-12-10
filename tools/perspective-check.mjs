// Side-facing presentation/control regression against the complete pre-change
// working tree, including uncommitted work. Node built-ins; no player saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const checkpoint=path.resolve('.local-review/checkpoints/before-side-facing-passenger');
const previous=path.join(checkpoint,'files');
const manifest=JSON.parse(fs.readFileSync(path.join(checkpoint,'checkpoint.json')));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const dt=1/120,near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-10,`${label}: ${a} / ${b}`);
for(const [file,expected] of Object.entries(manifest.hashes))assert.equal(hash(path.join(previous,file)),expected,'checkpoint intact: '+file);
const protectedFiles=['js/config.js','js/state.js','js/assets.js','js/routes.js','js/physics.js',
    'js/main.js','js/endings.js','js/audio.js','js/ambience.js','js/cup3d.js',
    ...Object.keys(manifest.hashes).filter(f=>f.startsWith('assets/'))];
for(const file of protectedFiles)assert.equal(hash(file),manifest.hashes[file],'unchanged: '+file);
const integrator=source=>source.slice(source.indexOf('    function advance('),source.indexOf('    function update('));
assert.equal(integrator(fs.readFileSync('js/cup-controls.js','utf8')),integrator(fs.readFileSync(path.join(previous,'js/cup-controls.js'),'utf8')),'exact authoritative retention integrator');
for(const file of ['index.html','js/perspective.js','js/side-interior.js'])assert.ok(!/type="module"|\bfetch\s*\(/.test(fs.readFileSync(file,'utf8')),'file:// compatible: '+file);
console.log('PASS: checkpoint intact;',protectedFiles.length,'protected source/asset hashes; authoritative vehicle/liquid physics, retention integration, routes, cup meshes, audio, persistence and loop unchanged.');
function model(mode='side',options={}){
    const h=makeGame(false,options),g=h.context.CoffeeGame;g.perspective?.setMode(mode);h.start(0);
    h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim};
}
const physical=s=>JSON.stringify(s,(k,v)=>k==='keys'?undefined:v);
{
    const {g,s,h}=model();
    for(const [x,z] of [[1,0],[0,1],[-1,2],[.3,-.7]]){
        const v=g.perspective.toView(x,z),p=g.perspective.toVehicle(v.x,v.z);
        near(v.x,-z,'front is screen-left');near(v.z,x,'vehicle right is away');near(p.x,x,'inverse X');near(p.z,z,'inverse Z');
        near(Math.hypot(v.x,v.z),Math.hypot(x,z),'length invariant');
    }
    for(const [key,dx,dz] of [['a',0,1],['d',0,-1],['w',1,0],['s',-1,0]]){
        g.main.start(0);h.key(key);g.physics.updateCoffee(dt);h.key(key,'keyup');
        near(s.tiltX,dx*g.cupControls.rate*dt,key+' vehicle X');near(s.tiltZ,dz*g.cupControls.rate*dt,key+' vehicle Z');
        const angle=[s.tiltX,s.tiltZ];for(let i=0;i<120;i++)g.physics.updateCoffee(dt);
        assert.deepEqual([s.tiltX,s.tiltZ],angle,'release holds in side view');
    }
    g.main.start(0);h.nodes.get('left').onpointerdown({preventDefault(){},pointerId:1});h.nodes.get('forward').onpointerdown({preventDefault(){},pointerId:2});
    for(let i=0;i<90;i++)g.physics.updateCoffee(dt);
    near(s.tiltX,s.tiltZ,'normalized diagonal');near(Math.hypot(s.tiltX,s.tiltZ),g.cupControls.rate*.75,'same diagonal adjustment speed');
    h.nodes.get('left').onpointercancel({pointerId:1});h.nodes.get('forward').onlostpointercapture({pointerId:2});
    const angle=[s.tiltX,s.tiltZ];for(let i=0;i<12;i++)g.physics.updateCoffee(dt);assert.deepEqual([s.tiltX,s.tiltZ],angle);
    h.key('a');const before=physical(s),rng=h.randomCalls(),saved=[...h.storage];
    for(let i=0;i<12;i++){g.perspective.toggle();g.cup3dBridge.toggleStyle();assert.equal(physical(s),before,'toggle preserves complete physical state');}
    assert.equal(Object.keys(s.keys).length,0,'toggle clears held input');assert.equal(h.randomCalls(),rng);assert.deepEqual([...h.storage],saved,'no new save key');
    h.key('a');h.blur();assert.equal(s.state,'pause');assert.equal(Object.keys(s.keys).length,0);g.ui.pause();
    g.cupControls.center();let last=Math.hypot(s.tiltX,s.tiltZ);
    for(let i=0;i<480;i++){g.physics.updateCoffee(dt);const now=Math.hypot(s.tiltX,s.tiltZ);assert.ok(now<=last+1e-12&&last-now<=g.cupControls.rate*dt+1e-10);last=now;}assert.equal(last,0);
    g.main.start(3);assert.equal(g.perspective.mode,'side','perspective persists across routes/retry');assert.equal(s.amount,1);
    assert.equal(model('forward').g.perspective.mode,'forward','reload defaults Forward');
    g.ui.showCafe();h.nodes.get('menuSettings').click();assert.ok(h.nodes.get('menuActions').children.some(b=>b.textContent==='Perspective: Side-facing'));
}
console.log('PASS: inverse camera bases, all WASD inputs, pointer diagonal/cancel, exact retention/rate/center, blur/pause, live switching, settings, no new persistence and full cup on retry.');
let forecasts=0,projections=0;
for(const mode of ['forward','side'])for(const [kind,turn,sideKeys] of [
    ['FULL THROTTLE!',0,'A'],['BRAKE!',0,'D'],[null,1,'W'],[null,-1,'S'],['FULL THROTTLE!',1,'WA'],['BRAKE!',-1,'SD']]){
    const {g,h,s}=model(mode),guide=g.counterbalance;
    if(kind)s.event={kind,start:.4,dur:1.6,force:kind==='BRAKE!'?-3:3};
    if(turn)s.turn={kind:turn>0?'RIGHT TURN!':'LEFT TURN!',start:.4,dur:1.6,direction:turn,radius:25,intensity:1};
    const before=physical(s),rng=h.randomCalls();guide.syncPreparation();
    assert.equal(physical(s),before);assert.equal(h.randomCalls(),rng);assert.equal(guide.recommendation,'','no premature countertilt');
    const target={...guide.previewTarget},forecast={...guide.forecast};
    assert.equal(guide.preparation.keys,g.perspective.keysFor(target));if(mode==='side')assert.equal(guide.preparation.keys,sideKeys,'side warning keys');
    const alternate=mode==='side'?'forward':'side';g.perspective.setMode(alternate);guide.syncPreparation();
    assert.deepEqual({...guide.previewTarget},target,'toggle preserves cached physical forecast');
    assert.equal(guide.preparation.keys,g.perspective.keysFor(target),'cached warning changes view immediately');
    g.perspective.setMode(mode);guide.syncPreparation();
    while(s.t+1e-9<forecast.sampleAt){g.physics.step(dt);guide.update(dt);}
    const actual=guide.equilibrium();near(actual.x,target.x,'scheduled force forecast X');near(actual.z,target.z,'scheduled force forecast Z');
    const desired=guide.target,viewDesired=g.perspective.toView(desired.x,desired.z);
    const viewActual=g.perspective.toView(s.tiltX,s.tiltZ);
    const direction=guide.directions.find(d=>d.keys===guide.recommendation);
    if(direction?.x)assert.ok(direction.x*(desired.x-s.tiltX)>0);if(direction?.z)assert.ok(direction.z*(desired.z-s.tiltZ)>0);
    if(mode==='side')for(const key of guide.recommendation)assert.ok(sideKeys.includes(key),'active key sign uses same camera basis');
    for(const style of ['retro','clean']){
        g.cup3dBridge.setStyle(style);const model=g.cup3dBridge.model,original=model.project,f=g.cup3dBridge.frame();
        const a=g.perspective.toView(s.tiltX,s.tiltZ),q=g.perspective.toView(s.sloshX,s.sloshZ);
        near(f.roll,a.x,'cup roll');near(f.pitch,a.z,'cup pitch');near(f.sloshX,q.x,'liquid X');near(f.sloshZ,q.z,'liquid Z');
        model.project=(p,roll,pitch,bump)=>{near(roll,viewDesired.x,'ghost roll');near(pitch,viewDesired.z,'ghost pitch');near(bump,f.bump,'shared cup/ghost bounce');projections++;return original(p,roll,pitch,bump);};
        try{g.cup3dBridge.drawGhost(h.nodes.get('c').getContext('2d'),desired,'#ffffff',false,1);}finally{model.project=original;}
        assert.ok(Math.hypot(viewDesired.x-viewActual.x,viewDesired.z-viewActual.z)<=Math.PI);
    }
    forecasts++;
}
for(const [ax,az,keys] of [[0,3,'A'],[0,-3,'D'],[3,0,'W'],[-3,0,'S'],[3,3,'WA'],[-3,-3,'SD']]){
    const {g,s}=model();Object.assign(s,{ax,az});for(let i=0;i<120;i++)g.counterbalance.update(dt);
    assert.equal(g.counterbalance.recommendation,keys,'settled active countertilt keys');
}
// Real updateCoffee and the read-only predictor must agree for view-labelled
// candidate directions, including releasing an input and smooth centering.
let predictions=0;
for(const mode of ['forward','side'])for(let n=0;n<8;n++)for(const direction of model(mode).g.counterbalance.directions){
    const {g,s,h}=model(mode);
    Object.assign(s,{t:1,ax:Math.sin(n)*3,az:Math.cos(n)*4,ay:Math.sin(n*.7),amount:.9,
        tiltX:Math.sin(n)*.4,tiltZ:Math.cos(n)*.3,sloshX:Math.sin(n*.3)*.2,sloshZ:Math.cos(n*.4)*.2,sloshVX:.4,sloshVZ:-.3});
    if(n%3===0)s.centering=true;
    const before=physical(s),rng=h.randomCalls(),prediction=g.counterbalance.predict(s,direction,{scheduled:false});
    assert.equal(physical(s),before);assert.equal(h.randomCalls(),rng);
    const view=g.perspective.toView(direction.x,direction.z);
    for(let i=0;i<54;i++){
        s.t+=dt;s.keys=i<18?{left:view.x<0,right:view.x>0,forward:view.z>0,backward:view.z<0}:{};g.physics.updateCoffee(dt);
    }
    for(const field of ['tiltX','tiltZ','tiltVX','tiltVZ','sloshX','sloshZ','sloshVX','sloshVZ','amount'])near(s[field],prediction.state[field],'prediction '+field);
    predictions++;
}
console.log('PASS:',forecasts,'signed/combined throttle/brake/turn warnings and active targets;',projections,'shared ghost/cup projection calls;',predictions,'exact liquid/control/spill forecasts across both views.');
// Full deterministic route replays against the actual pre-change root. Side
// controls differ, so compare identical physical inputs via the inverse basis.
let runs=0,steps=0;const outcomes=[];
for(const mode of ['forward','side'])for(let level=0;level<4;level++)for(const seed of [123,731291])for(const motion of [0,1,2])for(const policy of ['neutral','correct']){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed}),g=b.context.CoffeeGame;
    g.perspective.setMode(mode);a.start(level);b.start(level);a.sim.motion=b.sim.motion=motion;let i=0;
    while(a.sim.state==='play'){
        const s=a.sim,gy=Math.max(2,9.81+s.ay);
        const dir=axis=>policy==='neutral'?0:Math.abs(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis])>.009?Math.sign(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis]):0;
        const x=dir('X'),z=dir('Z'),v=g.perspective.toView(x,z);
        a.sim.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};b.sim.keys={left:v.x<0,right:v.x>0,forward:v.z>0,backward:v.z<0};
        for(const h of [a,b]){
            if(policy==='correct'&&i%1200===900)h.key(' ');
            h.step(dt);h.context.CoffeeGame.render.updateScenery(dt);
            if(i%60===0){h.context.CoffeeGame.counterbalance.update(.5);h.audio.update(.5);}
            h.canvasCalls.length=h.audioCalls.length=0;
        }
        if(i%240===0)g.cup3dBridge.toggleStyle();
        assert.equal(physical(b.sim),physical(a.sim),'all authoritative state, particles, RNG events, completion, saves/unlocks');assert.equal(b.randomCalls(),a.randomCalls(),'gameplay random stream');
        assert.ok(++i<7000);steps++;
    }
    if(seed===123&&motion===0)outcomes.push({mode,route:level+1,policy,amount:b.sim.amount,seconds:b.sim.t});
    if(policy==='correct')assert.ok(b.sim.amount>=.4,'short corrective inputs can pass every route');
    runs++;
}
console.log('PASS:',runs,'full checkpoint replay pairs;',steps,'identical 120 Hz steps across 4 routes, both views, 2 seeds, 3 motion modes, neutral/corrective inputs and style changes.');
// Severe retained lean still spills. Reduced motion/cup style never changes it.
for(const key of ['a','d','w','s']){
    const {g,s,h}=model();h.key(key);for(let i=0;i<600;i++){s.t+=dt;g.physics.updateCoffee(dt);}assert.ok(s.amount<.4,'sustained maximum '+key+' remains risky');
}
for(const mode of ['forward','side']){
    let reference;
    for(const fps of [20,30,60,120,144,'jitter']){
        const {g,h,s}=model(mode);g.render.draw=()=>{};const step=g.physics.step;let tick=0;
        g.physics.step=delta=>{if(s.state==='play'){
            if(tick===60)h.key('a');if(tick===84)h.key('a','keyup');if(tick===120)h.key('w');
            if(tick===150)h.key('w','keyup');if(tick===240)h.key(' ');tick++;}step(delta);};
        let now=0,i=0;while(now<5000){now=Math.min(5000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(5000.0001);
        const actual=JSON.stringify({state:s,target:g.counterbalance.target,rng:h.randomCalls()},(k,v)=>k==='monitorClock'?undefined:v);
        if(reference)assert.equal(actual,reference,'fixed-step behavior '+mode+'/'+fps);else reference=actual;
    }
}
const output='.local-review/side-facing';fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'physics.json'),JSON.stringify({protectedFiles:protectedFiles.length,forecasts,predictions,projections,runs,steps,outcomes},null,2));
console.log('PASS: sustained tilt remains risky; main loop is identical at 20/30/60/120/144 FPS and jitter in both views.');
