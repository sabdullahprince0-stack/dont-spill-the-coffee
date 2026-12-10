// Current feature oracle: style is presentation; preparation starts with the warning.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeGame } from './refactor-check.mjs';
const checkpoint=path.resolve('.local-review/checkpoints/stable-guidance-before-prediction-clean-cup');
const previous=path.join(checkpoint,'files'),manifest=JSON.parse(fs.readFileSync(path.join(checkpoint,'checkpoint.json')));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex'),dt=1/120;
const near=(a,b,label,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<epsilon,`${label}: ${a} / ${b}`);
for(const [file,expected] of Object.entries(manifest.hashes))assert.equal(hash(path.join(previous,file)),expected,'checkpoint '+file);
for(const file of ['js/physics.js','js/cup-controls.js','js/config.js','js/routes.js','js/state.js','js/main.js','js/assets.js','js/audio.js','js/ambience.js','js/immersion.js','js/endings.js',...Object.keys(manifest.hashes).filter(f=>f.startsWith('assets/'))])assert.equal(hash(file),manifest.hashes[file],file+' unchanged');
function model(options={}){const h=makeGame(false,options),g=h.context.CoffeeGame;h.start(0);h.sim.next=h.sim.nextTurn=Infinity;return{h,g,s:h.sim};}
const original=model({directory:previous}),current=model();let meshes=0;
for(const roll of [-.8,0,.8])for(const pitch of [-.8,0,.8])for(const amount of [.01,.18,.5,1])for(const [sx,sz] of [[0,0],[.4,0],[0,-.4],[.8,-.7]]){
    const frame={roll,pitch,amount,sloshX:sx,sloshZ:sz,fill0:.87,bump:.7,danger:.6,spilling:amount>.5};
    assert.deepEqual(Buffer.from(current.g.cup3d.mesh(frame).buffer),Buffer.from(original.g.cup3d.mesh(frame).buffer),'Retro mesh remains byte-identical');
    for(const model of [current.g.cup3d,current.g.cup3dClean]){
        const data=model.mesh(frame);assert.ok(data.length>0&&data.length%27===0&&Array.from(data).every(Number.isFinite));
        near(model.displayFill(amount,.87),original.g.cup3d.displayFill(amount,.87),'same visible fill mapping');
        near(model.planeHeight(model.displayFill(amount,.87),Math.tan(sx),Math.tan(sz)),original.g.cup3d.planeHeight(model.displayFill(amount,.87),Math.tan(sx),Math.tan(sz)),'same liquid-depth solver');
    }
    assert.deepEqual(Array.from(current.g.cup3d.project([.2,.96,.4],roll,pitch,.7)),Array.from(current.g.cup3dClean.project([.2,.96,.4],roll,pitch,.7)),'same anchor/camera/tilt projection');meshes++;
}
assert.deepEqual(JSON.parse(JSON.stringify(current.g.counterbalance.settings)),JSON.parse(JSON.stringify(original.g.counterbalance.settings)),'approved smoothing/dead zone/hints/hysteresis preserved');
console.log('PASS: verified checkpoint/protected physics, controls, assets and immersion;',meshes,'byte-identical Retro mesh cases; both styles share fill, depth and projection.');
{
    const {g,h,s}=model();assert.equal(g.cup3dBridge.style,'retro');
    g.counterbalance.update(.2);const before=JSON.stringify({state:s,target:g.counterbalance.target,preview:g.counterbalance.preview,opacity:g.counterbalance.opacity}),rng=h.randomCalls(),instances=new Map();
    for(let i=0;i<24;i++){
        const style=i%2?'retro':'clean';g.cup3dBridge.setStyle(style);const renderer=g.cup3dBridge.renderer;
        if(instances.has(style))assert.equal(renderer,instances.get(style),'bounded renderer cache');else instances.set(style,renderer);
        g.render.draw();assert.equal(JSON.stringify({state:s,target:g.counterbalance.target,preview:g.counterbalance.preview,opacity:g.counterbalance.opacity}),before,'switch/draw cannot change simulation or guide');
        assert.equal(h.randomCalls(),rng);
    }
    h.nodes.get('cupStyle').click();assert.equal(g.cup3dBridge.style,'clean');g.ui.showCafe();h.nodes.get('menuSettings').click();
    assert.ok(h.nodes.get('menuActions').children.some(b=>b.textContent==='Cup Style: Clean 3D'));
    h.nodes.get('menuActions').children.find(b=>b.textContent==='Cup Style: Clean 3D').click();assert.equal(g.cup3dBridge.style,'retro');
    assert.equal(model().g.cup3dBridge.style,'retro','new load defaults Retro');
}
let forecasts=0;const latency=[];
for(const notice of [.2,.345,.42,.65,1,1.2])for(const [kind,turn] of [['FULL THROTTLE!',0],['BRAKE!',0],[null,-1],[null,1],['FULL THROTTLE!',-1],['BRAKE!',1]]){
    const {g,h,s}=model();
    if(kind)s.event={kind,start:notice,dur:1.6,force:kind==='BRAKE!'?-3:3};
    if(turn)s.turn={kind:turn<0?'LEFT TURN!':'RIGHT TURN!',start:notice,dur:1.6,direction:turn,radius:20,intensity:1};
    const before=JSON.stringify(s),rng=h.randomCalls();let drawn=[];
    const draw=g.cup3dBridge.drawGhost;g.cup3dBridge.drawGhost=(context,angle,color,upcoming,alpha)=>{drawn.push({angle:{...angle},upcoming,alpha});return true;};
    g.render.draw();assert.equal(JSON.stringify(s),before);assert.equal(h.randomCalls(),rng);
    const guide=g.counterbalance,initial={...guide.previewTarget},forecast={...guide.forecast};
    assert.equal(guide.preparation.stage,'prepare');assert.equal(guide.preparation.opacity,1);assert.equal(forecast.shownAt,s.t,'zero warning-to-target simulation latency');
    assert.ok(drawn.some(d=>d.upcoming&&d.alpha===1),'prep ghost drawn on first warning frame, independently of fade');assert.equal(guide.recommendation,'','preparation never commands premature tilt');
    assert.equal(h.nodes.get('predictiveWarning').hidden,false);assert.ok(h.nodes.get('predictiveWarning').textContent.includes('Wait for force; follow current target'));
    for(let i=0;i<60;i++){
        Object.assign(s,{sloshX:Math.sin(i)*.5,sloshZ:Math.cos(i)*.5,sloshVX:Math.cos(i)*3,sloshVZ:Math.sin(i)*3});guide.syncPreparation();
        assert.deepEqual({...guide.previewTarget},initial,'preparation ignores liquid oscillations');
    }
    const probe=model();Object.assign(probe.s,JSON.parse(before));probe.s.next=probe.s.nextTurn=Infinity;while(probe.s.t+1e-9<forecast.sampleAt)probe.g.physics.step(dt);
    const actual=probe.g.counterbalance.equilibrium();near(actual.x,initial.x,'scheduled lateral target accuracy');near(actual.z,initial.z,'scheduled longitudinal target accuracy');
    if(kind&&turn)assert.ok(Math.abs(initial.x)>.01&&Math.abs(initial.z)>.01,'combined force preparation');
    latency.push({noticeMs:notice*1000,kind:kind||'TURN',turn,latencyMs:0,target:initial,sampleAt:forecast.sampleAt,requiredMs:forecast.requiredSeconds*1000,reachableBeforeOnset:forecast.requiredSeconds<=notice});
    g.cup3dBridge.drawGhost=draw;forecasts++;
}
{
    const {g,s}=model(),guide=g.counterbalance;
    s.event={kind:'BRAKE!',start:.4,dur:1.6,force:-3};guide.syncPreparation();const future={...guide.previewTarget};
    while(s.t<.4){g.physics.step(dt);guide.update(dt);}
    assert.equal(guide.preparation.stage,'handoff');assert.ok(guide.preparation.opacity>.9);assert.deepEqual({...guide.preparation.target},future);
    assert.ok(Math.hypot(guide.target.x,guide.target.z)<.05,'active target is not snapped to future pose at onset');
    let last={...guide.target};for(let i=0;i<30;i++){g.physics.step(dt);guide.update(dt);assert.ok(Math.hypot(guide.target.x-last.x,guide.target.z-last.z)<.06,'smooth active transition');last={...guide.target};}
    assert.equal(guide.preparation,null,'handoff finishes');
    s.event={kind:'FULL THROTTLE!',start:s.t+.25,dur:1.6,force:3};guide.syncPreparation();assert.equal(guide.preparation.stage,'prepare');assert.ok(guide.previewTarget.z>0,'new chain has one coherent new target');
    s.event=null;guide.syncPreparation();assert.equal(guide.preparation,null,'cancellation removes stale target');
    s.chain='BRAKE!';guide.syncPreparation();assert.equal(guide.preparation,null,'unknown chain force is not invented');
    s.event={kind:'BRAKE!',start:s.t+.4,dur:1.6,force:-3};guide.syncPreparation();s.state='pause';const pose={...guide.previewTarget};guide.update(1);assert.deepEqual({...guide.previewTarget},pose);
    guide.setMode('immersive');assert.equal(guide.preparation,null);g.render.drawSloshGuide();assert.equal(g.state.state,'pause');
}
{
    const {g,s}=model();s.event={kind:'BRAKE!',start:.72,dur:1.6,force:-3};s.turn={kind:'RIGHT TURN!',start:.4,dur:1.6,direction:1,radius:20,intensity:1};
    g.counterbalance.syncPreparation();const forecast={...g.counterbalance.forecast},target={...g.counterbalance.previewTarget};
    assert.equal(forecast.start,.72);assert.equal(forecast.firstStart,.4);assert.ok(forecast.combined,'staggered warnings get a combined preparation pose immediately');
    while(s.t<.4){g.physics.step(dt);g.counterbalance.update(dt);}
    assert.equal(g.counterbalance.preparation.stage,'prepare');assert.deepEqual({...g.counterbalance.previewTarget},target,'first force entry cannot replace or delay the combined preparation pose');
    while(s.t+1e-9<forecast.sampleAt){g.physics.step(dt);g.counterbalance.update(dt);}
    const actual=g.counterbalance.equilibrium();near(actual.x,target.x,'staggered combined lateral prediction');near(actual.z,target.z,'staggered combined longitudinal prediction');
}
console.log('PASS:',forecasts,'accurate force forecasts; zero warning-to-preparation latency, stable combined targets, no premature inputs, onset handoff and chain/cancellation safety.');
let pairs=0,steps=0;
for(let level=0;level<4;level++)for(const seed of [123,731291])for(const policy of ['neutral','corrections']){
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed});a.start(level);b.start(level);let i=0;
    while(a.sim.state==='play'){
        const s=a.sim,gy=Math.max(2,9.81+s.ay),dir=axis=>policy==='neutral'?0:Math.abs(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis])>.009?Math.sign(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis]):0;
        const x=dir('X'),z=dir('Z');
        for(const h of [a,b]){h.sim.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};if(policy==='corrections'&&i%1200===900)h.key(' ');h.step(dt);h.context.CoffeeGame.render.updateScenery(dt);h.context.CoffeeGame.counterbalance.update(dt);if(i%120===0){h.audio.update(1);h.draw();}h.canvasCalls.length=h.audioCalls.length=0;}
        if(i%240===0)b.context.CoffeeGame.cup3dBridge.toggleStyle();
        assert.equal(JSON.stringify(b.sim),JSON.stringify(a.sim),'all simulation state matches approved game during style changes');assert.equal(b.randomCalls(),a.randomCalls());assert.ok(++i<7000);steps++;
    }pairs++;
}
console.log('PASS:',pairs,'approved-game replay pairs;',steps,'identical steps including style switching, centering, particles, audio, guidance, scores and progression.');
for(const style of ['retro','clean'])for(let level=0;level<4;level++){
    let reference;
    for(const fps of [20,30,60,120,144,'jitter']){
        const h=makeGame(false,{seed:123}),g=h.context.CoffeeGame,s=h.sim;h.start(level);g.cup3dBridge.setStyle(style);g.render.draw=()=>{};
        s.event={kind:'BRAKE!',start:.7,dur:1.6,force:-3};s.turn={kind:'RIGHT TURN!',start:1,dur:1.6,direction:1,radius:20,intensity:1};s.next=s.nextTurn=Infinity;
        const step=g.physics.step;let tick=0;
        g.physics.step=delta=>{if(s.state==='play'){
            if(tick===60)h.key('d');if(tick===84)h.key('d','keyup');if(tick===120){h.key('a');h.key('w');}
            if(tick===150){h.key('a','keyup');h.key('w','keyup');}if(tick===240)h.key(' ');tick++;
        }step(delta);};
        let now=0,i=0;while(now<5000){now=Math.min(5000,now+(fps==='jitter'?[1000/27,1000/144,1000/73][i++%3]:1000/fps));h.frame(now);}h.frame(5000.0001);
        const actual=JSON.stringify({state:s,target:g.counterbalance.target,preview:g.counterbalance.preview,preparation:g.counterbalance.preparation,rng:h.randomCalls()},(key,value)=>key==='monitorClock'?undefined:value);
        if(reference)assert.equal(actual,reference,'frame-independent preparation/active controls and physics '+style+'/'+fps);else reference=actual;
    }
}
console.log('PASS: actual main-loop preparation, handoff, active targets and controls at 20/30/60/120/144 FPS plus jitter, both styles/all routes.');
const natural=[];
function modeledAlignment(g,source,target){
    const p={tiltX:source.tiltX,tiltZ:source.tiltZ,tiltVX:0,tiltVZ:0,hold:0,lastDirX:0,lastDirZ:0};
    for(let ticks=0;ticks<480;ticks++){
        if(g.counterbalance.feedback(p,target).kind==='balanced')return ticks/120;
        const x=Math.abs(target.x-p.tiltX)>.004?Math.sign(target.x-p.tiltX):0,z=Math.abs(target.z-p.tiltZ)>.004?Math.sign(target.z-p.tiltZ):0;
        g.cupControls.advance(p,dt,{x,z});
    }
    throw Error('Scripted preparation could not reach the existing alignment tolerance');
}
for(let level=0;level<4;level++)for(const seed of [123,731291]){
    const {h,g,s}=model({seed});h.start(level);const seen=new Set();let i=0;
    while(s.state==='play'){
        const goal=g.counterbalance.equilibrium(),x=Math.abs(goal.x-s.tiltX)>.009?Math.sign(goal.x-s.tiltX):0,z=Math.abs(goal.z-s.tiltZ)>.009?Math.sign(goal.z-s.tiltZ):0;
        s.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};g.physics.step(dt);g.counterbalance.update(dt);
        const f=g.counterbalance.forecast;if(f&&!seen.has(f.start)){
            seen.add(f.start);const target={...g.counterbalance.previewTarget},alignmentSeconds=modeledAlignment(g,s,target);
            natural.push({route:level+1,seed,...f,target,alignmentSeconds,modeledRequiredSeconds:alignmentSeconds+.25});
        }
        h.audioCalls.length=h.canvasCalls.length=0;assert.ok(++i<7000);
    }
}
const summary={forecasts,latency,pairs,steps,natural,warningEvaluation:[.65,1,1.2].map(seconds=>({warningMs:seconds*1000,
    modeledAligned:natural.filter(f=>f.modeledRequiredSeconds<=seconds).length,straightLineExactLowerBound:natural.filter(f=>f.requiredSeconds<=seconds).length,total:natural.length})),
    actualModeledAligned:natural.filter(f=>f.modeledRequiredSeconds<=f.lead).length,actualReachableLowerBound:natural.filter(f=>f.requiredSeconds<=f.lead).length};
const output='.local-review/predictive-clean';fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'validation.json'),JSON.stringify(summary,null,2));
console.table(summary.warningEvaluation);console.log('Available natural notice (ms):',Math.round(Math.min(...natural.map(f=>f.lead))*1000),'to',Math.round(Math.max(...natural.map(f=>f.lead))*1000),'; actual modeled alignment:',summary.actualModeledAligned,'/',natural.length);
console.log('PASS: warning-window feasibility measured at approved 48°/s with an explicit 250ms reaction assumption. Schedules remain unchanged.');
