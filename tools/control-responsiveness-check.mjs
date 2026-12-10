// Matched driving tapes isolate control speed from random spill-particle calls.
// Node only; no packages, game settings, saves or assets are changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {makeGame} from './refactor-check.mjs';
import {execFileSync} from 'node:child_process';
import {assertPresentationSources, presentationRef} from './presentation-baseline.mjs';

const out='.local-review/control-responsiveness';
const dt=1/120, deg=180/Math.PI;
fs.mkdirSync(out,{recursive:true});
const near=(a,b,label,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${label}: ${a} / ${b}`);
const oldControls=execFileSync('git',['show',presentationRef+':js/cup-controls.js'],{encoding:'utf8'});
function model(level=0,seed=123,scale=null){
    const h=makeGame(false,{seed}),g=h.context.CoffeeGame,s=h.sim;
    if(scale!==null)vm.runInContext(oldControls.replace('48 * Math.PI','(48 * '+scale+') * Math.PI').replace('dt / .18','dt / ('+(.18/scale)+')'),h.context);
    h.start(level);return {h,g,s};
}
function keys(g,error,dead=.009){
    const v=g.perspective.toView(error.x,error.z);
    return {left:v.x < -dead,right:v.x > dead,forward:v.z > dead,backward:v.z < -dead};
}
const driveFields=['t','speed','dist','ax','ay','az','curvature','yawRate','turnRadius','scroll','visualSpeed'];
function tape(level,seed){
    const m=model(level,seed,1),{h,g,s}=m,events=[],frames=[];
    const generate=g.physics.newEvent;
    g.physics.newEvent=()=>{generate();events.push(structuredClone({t:s.t,event:s.event,next:s.next,chain:s.chain,brakeRecoveryUntil:s.brakeRecoveryUntil}));};
    g.physics.updateCoffee=()=>{};
    while(s.state==='play'){
        h.step(dt);frames.push(driveFields.map(k=>s[k]));
        h.audioCalls.length=h.canvasCalls.length=0;
        assert.ok(frames.length<7000);
    }
    return {events,frames};
}
function keyTravel(g,source,target){
    const p={...source};let steps=0;
    while(Math.hypot(target.x-p.tiltX,target.z-p.tiltZ)>.014 && steps<600){
        const v=g.perspective.toView(target.x-p.tiltX,target.z-p.tiltZ);
        const d=g.perspective.toVehicle(Math.abs(v.x)>.009?Math.sign(v.x):0,Math.abs(v.z)>.009?Math.sign(v.z):0);
        g.cupControls.advance(p,dt,d);steps++;
    }
    assert.ok(steps<600,'eight-direction target is reachable inside the radial limit');
    return steps*dt;
}
function run(level,seed,scale,policy,source,measure=false){
    const {h,g,s}=model(level,seed,scale),history=[],ghosts=[],segments={};let tick=0,eventIndex=0,error=0;
    g.physics.newEvent=()=>{
        const e=source.events[eventIndex++];assert.ok(e);near(e.t,s.t,'event tape time');
        Object.assign(s,structuredClone({event:e.event,next:e.next,chain:e.chain,brakeRecoveryUntil:e.brakeRecoveryUntil}));g.audio.warning();
    };
    const seen=new Set();
    while(s.state==='play'){
        const target=g.counterbalance.equilibrium();history.push(target);
        const delay=policy==='follow400'?48:policy==='follow250'?30:0;
        const desired=history[Math.max(0,tick-delay)];
        s.keys=policy==='neutral'?{}:policy==='fixed'?{right:tick%240<35,left:tick%240>=120&&tick%240<155,forward:tick%360<24,backward:tick%360>=180&&tick%360<204}:
            keys(g,{x:desired.x-s.tiltX,z:desired.z-s.tiltZ});
        h.step(dt);
        assert.deepEqual(driveFields.map(k=>s[k]),source.frames[tick],'identical forces/speed/distance, route '+(level+1)+' tick '+tick);
        const delta=Math.hypot(target.x-s.tiltX,target.z-s.tiltZ);error+=delta;
        const active=g.turns.sample(s).active;
        const categories=[active?.type,Math.abs(s.ax)>.15&&s.az<-.15?'braking+turn':null].filter(Boolean);
        for(const type of categories){const a=segments[type]||={ticks:0,error:0};a.ticks++;a.error+=delta;}
        if(measure&&(measure==='everyStep'||tick%12===0)){
            g.counterbalance.update(measure==='everyStep'?dt:.1);
            const f=g.counterbalance.forecast,p=g.counterbalance.previewTarget;
            const id=f&&JSON.stringify([f.shownAt,f.start,p.x,p.z]);
            if(f&&!seen.has(id)){
                seen.add(id);
                const travel=keyTravel(g,s,p),available=f.start-s.t,untilSample=f.sampleAt-s.t;
                ghosts.push({level,seed,scale,at:s.t,target:{...p},lead:available,untilSample,travel,
                    idealTravel:Math.hypot(p.x-s.tiltX,p.z-s.tiltZ)/g.cupControls.rate,
                    reaction:.25,onsetReachable:travel+.25<=available+dt,sampleReachable:travel+.25<=untilSample+dt,
                    immediateOnsetReachable:travel<=available+dt,immediateSampleReachable:travel<=untilSample+dt,
                    combined:f.combined,turn:active?.type||'',kind:s.event?.kind});
            }
        }
        h.audioCalls.length=h.canvasCalls.length=0;assert.ok(++tick<7000);
    }
    assert.equal(eventIndex,source.events.length,'entire event tape consumed');
    return {level,seed,scale,policy,coffee:s.amount,pass:s.amount>=.4,time:s.t,meanErrorDegrees:error/tick*deg,
        segments:Object.fromEntries(Object.entries(segments).map(([k,v])=>[k,{seconds:v.ticks*dt,meanErrorDegrees:v.error/v.ticks*deg}])),ghosts};
}

if(process.argv.includes('--report')){
    const study=JSON.parse(fs.readFileSync(out+'/study.json'));
    const reach=JSON.parse(fs.readFileSync(out+'/reachability.json'));
    const mean=rows=>rows.reduce((sum,r)=>sum+r.coffee,0)/rows.length*100;
    const summary=[];
    for(let level=0;level<4;level++){
        const policies=['neutral','fixed','follow0','follow250','follow400'].map(policy=>{
            const rows=scale=>study.filter(r=>r.level===level&&r.scale===scale&&r.policy===policy);
            return {policy,before:mean(rows(1)),after:mean(rows(1.6)),passesBefore:rows(1).filter(r=>r.pass).length,passesAfter:rows(1.6).filter(r=>r.pass).length};
        });
        near(policies[0].before,policies[0].after,'all-seed neutral liquid outcome');
        const segments=['bend','corner','roundabout','lane','braking+turn'].map(type=>{
            const rows=scale=>study.filter(r=>r.level===level&&r.scale===scale&&r.policy==='follow250'&&r.segments[type]);
            const seconds=rows=>rows.reduce((sum,r)=>sum+r.segments[type].seconds,0);
            const error=rows=>seconds(rows)?rows.reduce((sum,r)=>sum+r.segments[type].meanErrorDegrees*r.segments[type].seconds,0)/seconds(rows):null;
            return {type,seconds:seconds(rows(1)),beforeErrorDegrees:error(rows(1)),afterErrorDegrees:error(rows(1.6))};
        }).filter(r=>r.seconds);
        const ghosts=[1,1.6].map(scale=>{
            const cues=reach.filter(r=>r.level===level&&r.scale===scale).flatMap(r=>r.ghosts);
            // Euclidean distance is a LOWER bound even with eight-direction
            // controls and the radial cap. Include the arrival tolerance before
            // calling a cue provably too late, rather than assuming one policy
            // is the fastest possible path.
            const necessary=f=>Math.max(0,f.idealTravel-.014/(48*scale/deg));
            return {scale,cues:cues.length,onsetReachable:cues.filter(f=>f.onsetReachable).length,
                sampleReachable:cues.filter(f=>f.sampleReachable).length,
                sampleTooLateEvenIdeal:cues.filter(f=>necessary(f)+.25>f.untilSample+dt).length,
                worst:cues.toSorted((a,b)=>(necessary(b)+.25-b.untilSample)-(necessary(a)+.25-a.untilSample)).slice(0,2)};
        });
        summary.push({route:level+1,policies,segments,ghosts});
    }
    fs.writeFileSync(out+'/report.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
} else if(process.argv.includes('--reachability')){
    const results=[];
    for(let level=0;level<4;level++){
        for(const seed of [123,731291,42,2026,81,904]){
            const source=tape(level,seed);
            for(const scale of [1,1.6])results.push(run(level,seed,scale,'follow250',source,'everyStep'));
        }
        console.log('PASS: first-visible-cue reachability on the actual 120 Hz guidance clock, route',level+1);
    }
    fs.writeFileSync(out+'/reachability.json',JSON.stringify(results,null,2));
    const summary=[];
    for(let level=0;level<4;level++)for(const scale of [1,1.6]){
        const cues=results.filter(r=>r.level===level&&r.scale===scale).flatMap(r=>r.ghosts);
        summary.push({route:level+1,rate:48*scale,cues:cues.length,
            onsetWithReaction:cues.filter(f=>f.onsetReachable).length,sampleWithReaction:cues.filter(f=>f.sampleReachable).length,
            onsetImmediate:cues.filter(f=>f.immediateOnsetReachable).length,sampleImmediate:cues.filter(f=>f.immediateSampleReachable).length});
    }
    fs.writeFileSync(out+'/reachability-summary.json',JSON.stringify(summary,null,2));console.table(summary);
} else if(process.argv.includes('--study')){
    const results=[];
    for(let level=0;level<4;level++){
        for(const seed of [123,731291,42,2026,81,904]){
            const source=tape(level,seed);
            for(const scale of [1,1.4,1.5,1.6])for(const policy of ['neutral','fixed','follow0','follow250','follow400'])
                results.push(run(level,seed,scale,policy,source,policy==='follow250'));
        }
        console.log('PASS: identical driving sequences, all four speeds and five input policies, route',level+1);
    }
    fs.writeFileSync(out+'/study.json',JSON.stringify(results,null,2));
    const summary=[];
    for(let level=0;level<4;level++)for(const scale of [1,1.4,1.5,1.6]){
        const rows=results.filter(r=>r.level===level&&r.scale===scale&&r.policy==='follow250');
        const ghosts=rows.flatMap(r=>r.ghosts);
        summary.push({route:level+1,degreesPerSecond:48*scale,coffee:100*rows.reduce((n,r)=>n+r.coffee,0)/rows.length,
            passes:rows.filter(r=>r.pass).length,errorDegrees:rows.reduce((n,r)=>n+r.meanErrorDegrees,0)/rows.length,
            ghosts:ghosts.length,onsetReachable:ghosts.filter(f=>f.onsetReachable).length,sampleReachable:ghosts.filter(f=>f.sampleReachable).length});
    }
    fs.writeFileSync(out+'/summary.json',JSON.stringify(summary,null,2));console.table(summary);
} else {
    const protectedCount=assertPresentationSources();
    console.log('PASS:',protectedCount,'published runtime/artwork files unchanged; exact approved control and panorama changes.');
    const {h,g,s}=model();near(g.cupControls.rate,76.8/deg,'76.8 degrees/s');near(g.cupControls.limit,1.05,'combined tilt limit');
    for(const x of [-1,0,1])for(const z of [-1,0,1])if(x||z){
        Object.assign(s,{tiltX:0,tiltZ:0});g.cupControls.advance(s,dt,{x,z});
        near(Math.hypot(s.tiltX,s.tiltZ),g.cupControls.rate*dt,'instant cardinal/diagonal speed');
        const a=[s.tiltX,s.tiltZ];g.cupControls.advance(s,dt,{x:0,z:0});assert.deepEqual([s.tiltX,s.tiltZ],a,'exact release retention');
        g.cupControls.advance(s,dt,{x:-x,z:-z});near(Math.hypot(s.tiltX,s.tiltZ),0,'first-step reversal');
    }
    for(const direction of ['left','right','forward','backward']){
        h.start(3);h.key({left:'a',right:'d',forward:'w',backward:'s'}[direction]);g.physics.updateCoffee(dt);const keyboard=[s.tiltX,s.tiltZ,s.tiltVX,s.tiltVZ];
        h.start(3);h.nodes.get(direction).onpointerdown({pointerId:7,preventDefault(){}});g.physics.updateCoffee(dt);
        assert.deepEqual([s.tiltX,s.tiltZ,s.tiltVX,s.tiltVZ],keyboard,'keyboard/pointer parity '+direction);
        h.nodes.get(direction).onpointercancel({pointerId:7});const a=[s.tiltX,s.tiltZ];g.physics.updateCoffee(dt);assert.deepEqual([s.tiltX,s.tiltZ],a);
    }
    for(const channel of ['keyboard','pointer']){
        h.start(3);Object.assign(s,{tiltX:.7,tiltZ:-.6});
        if(channel==='keyboard')h.key(' ');else h.nodes.get('centerCup').click();
        let prior=Math.hypot(s.tiltX,s.tiltZ),ticks=0;
        while(s.centering){g.physics.updateCoffee(dt);const next=Math.hypot(s.tiltX,s.tiltZ);assert.ok(next<=prior);assert.ok((prior-next)/dt<=g.cupControls.rate+1e-9);prior=next;assert.ok(++ticks<240);}
        near(s.tiltX,0,'center X');near(s.tiltZ,0,'center Z');
    }
    h.start(3);s.tiltX=.7;h.key(' ');h.key('w');g.physics.updateCoffee(dt);assert.equal(s.centering,undefined);assert.ok(s.tiltX>.7,'direction interrupts centering immediately');
    h.key('p');const paused=s.tiltX;h.step(dt);near(s.tiltX,paused,'pause freezes angle');assert.equal(Object.keys(s.keys).length,0);
    h.key('p');h.key('d');h.blur();assert.equal(s.state,'pause');assert.equal(Object.keys(s.keys).length,0);assert.equal(s.centering,undefined);
    for(const scale of [1,1.6]){
        const m=model(3,123,scale);Object.assign(m.s,{tiltX:.7,tiltZ:-.6,centering:true});let ticks=0;
        while(Math.hypot(m.s.tiltX,m.s.tiltZ)>.01){m.g.cupControls.advance(m.s,dt,{x:0,z:0});ticks++;}
        console.log('Center to <0.57 degrees:',48*scale,'degrees/s,',ticks*dt,'seconds');
    }
    // The production forecaster must use precisely the same new angular motion.
    let forecasts=0;
    for(const centering of [false,true])for(const direction of g.counterbalance.directions){
        h.start(3);Object.assign(s,{next:Infinity,nextTurn:Infinity,tiltX:.3,tiltZ:-.2,sloshX:.13,sloshZ:-.1,sloshVX:.2,sloshVZ:-.3,centering,event:{start:0,dur:2,force:-5,kind:'BRAKE!'}});
        const result=g.counterbalance.predict(s,direction).state;
        for(let i=0;i<54;i++){
            const view=g.perspective.toView(i<18?direction.x:0,i<18?direction.z:0);s.keys={left:view.x<0,right:view.x>0,forward:view.z>0,backward:view.z<0};h.step(dt);
        }
        for(const field of ['tiltX','tiltZ','tiltVX','tiltVZ','sloshX','sloshZ','sloshVX','sloshVZ','amount','speed','az'])near(s[field],result[field],'forecast/live '+field);
        forecasts++;
    }
    // Radial limits and finite liquid state under rapid opposing combined inputs.
    h.start(3);s.next=s.nextTurn=Infinity;
    for(let i=0;i<2400;i++){
        s.keys=i%240<120?{forward:true,right:true}:{backward:true,left:true};g.physics.updateCoffee(dt);
        assert.ok(Math.hypot(s.tiltX,s.tiltZ)<=1.05+1e-12);for(const field of ['amount','sloshX','sloshZ','sloshVX','sloshVZ'])assert.ok(Number.isFinite(s[field]));
    }
    console.log('PASS: immediate input/reversal, normalized diagonals, retention, keyboard/touch parity, Space/Center, interruption, pause/blur, radial limits and',forecasts,'exact forecast/live comparisons.');
    let frameCases=0;
    for(let level=0;level<4;level++)for(const cadence of [20,30,60,120,144,'jitter']){
        const actual=model(level),reference=model(level);let ticks=0;
        for(const m of [actual,reference]){m.s.next=m.s.nextTurn=Infinity;m.g.render.draw=()=>{};}
        const input=(m,tick)=>{
            if(tick===42)m.g.cupControls.center();
            m.s.keys=tick<18?{right:true,forward:true}:tick<36?{left:true,backward:true}:tick>=70&&tick<95?{forward:true}:{};
        };
        const step=actual.g.physics.step;
        actual.g.physics.step=dt=>{input(actual,ticks);step(dt);input(reference,ticks);reference.h.step(dt);ticks++;};
        const jitter=[7,19,11,29,13,21];let now=0;
        for(let i=0;now<1100;i++){now+=cadence==='jitter'?jitter[i%jitter.length]:1000/cadence;actual.h.frame(now);}
        for(const field of ['t','tiltX','tiltZ','tiltVX','tiltVZ','sloshX','sloshZ','sloshVX','sloshVZ','amount','speed'])near(actual.s[field],reference.s[field],'main accumulator '+cadence+' '+field);
        assert.ok(ticks>=120);frameCases++;
    }
    console.log('PASS:',frameCases,'all-route main-loop/direct-step comparisons at 20/30/60/120/144 FPS and jitter, including reversals, release and centering.');
    for(let level=0;level<4;level++){
        const source=tape(level,123);
        for(const policy of ['neutral','fixed','follow250']){
            const actual=run(level,123,null,policy,source),candidate=run(level,123,1.6,policy,source);
            near(actual.coffee,candidate.coffee,'production/candidate coffee');near(actual.meanErrorDegrees,candidate.meanErrorDegrees,'production/candidate error');
            if(policy==='neutral')near(actual.coffee,run(level,123,1,policy,source).coffee,'neutral liquid unchanged');
        }
    }
    console.log('PASS: production matches the selected candidate on identical all-route driving tapes; neutral outcomes identical to baseline.');
}
