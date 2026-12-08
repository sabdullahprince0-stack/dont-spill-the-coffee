// Paired difficulty study with identical longitudinal event tapes. No runtime writes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {makeGame} from './refactor-check.mjs';
import {baselineOptions} from './turn-baseline.mjs';
const baseline='.local-review/checkpoints/before-map-driven-turns/files',out='.local-review/map-driven-turns';
fs.mkdirSync(out,{recursive:true});
export function run({level,seed=123,delay=0,previous=false,tape,driveOnly=false,record=false,frames=false}){
    const h=makeGame(false,{seed,...previous?baselineOptions():{}}),g=h.context.CoffeeGame,s=g.state;
    g.main.start(level);let tapeIndex=0;const events=[],records=[],targets=[],values=[];
    const original=g.physics.newEvent;
    g.physics.newEvent=()=>{
        if(tape){const e=tape[tapeIndex++];assert.ok(e&&Math.abs(e.at-s.t)<1e-7,'Same longitudinal schedule');
            const candidate={...e.event,kind:e.requested};if(candidate.kind==='BRAKE!')candidate.force=-Math.abs(candidate.force);
            s.event=g.drivingEvents.select(s,candidate);assert.equal(JSON.stringify(s.event),JSON.stringify(e.event));
            s.next=e.next;s.chain=e.chain;s.brakeRecoveryUntil=e.recovery;g.audio.warning();
        }else{original();events.push({at:s.t,event:{...s.event},requested:g.drivingEvents.lastDecision.requested,
            next:s.next,chain:s.chain,recovery:s.brakeRecoveryUntil});}
    };
    if(driveOnly)g.physics.updateCoffee=()=>{};
    let tick=0,peak=0,impulse=0,duty=0,reversals=0,priorSign=0,peakYaw=0;
    while(s.state==='play'){
        targets.push(g.counterbalance.equilibrium());const target=targets[Math.max(0,tick-Math.round(delay*.12))];
        const v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);
        s.keys=delay===Infinity?{}:{left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
        g.physics.step(1/120);g.render.updateScenery(1/120);
        if(frames){g.counterbalance.update(1/120);if(tick%2===0)g.render.draw();}
        peak=Math.max(peak,Math.abs(s.ax));peakYaw=Math.max(peakYaw,Math.abs(s.yawRate));impulse+=Math.abs(s.ax)/120;
        if(Math.abs(s.ax)>.15)duty+=1/120;
        const sign=Math.abs(s.ax)>.15?Math.sign(s.ax):0;if(sign&&priorSign&&sign!==priorSign)reversals++;if(sign)priorSign=sign;
        if(record&&tick%6===0)records.push({t:s.t,ax:s.ax,az:s.az,v:s.speed,coffee:s.amount,curvature:s.curvature,
            yaw:s.yawRate,kind:s.turn?.kind||'',offset:g.turns?.sample(s).offset||0});
        if(tape)values.push([s.speed,s.az,s.dist,g.render.scenery.velocity]);
        h.canvasCalls.length=h.audioCalls.length=0;assert.ok(++tick<7000);
    }
    return {g,h,s,events,values,records,summary:{level,seed,delay:delay===Infinity?'none':delay,previous,
        coffee:s.amount,pass:s.amount>=.4,completed:s.t>=g.routes.levels[level][1],seconds:s.t,peak,impulse,duty,reversals,peakYaw}};
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('map-turn-study.mjs')){
    const quick=process.argv.includes('--quick'),seeds=quick?[123,731291]:[123,731291,42,2026,81,904];
    const results=[],traces=[];
    for(let level=0;level<4;level++){
        for(const seed of seeds){const source=run({level,seed,previous:true,driveOnly:true});
            const oldDrive=run({level,seed,previous:true,tape:source.events,driveOnly:true,record:seed===123});
            const newDrive=run({level,seed,tape:source.events,driveOnly:true,record:seed===123});
            assert.equal(JSON.stringify(oldDrive.values),JSON.stringify(newDrive.values),'SI speed, distance, az and persistent travel speed unchanged under the same longitudinal tape');
            if(seed===123)traces.push({level,old:oldDrive.records,current:newDrive.records});
            for(const delay of quick?[0,250]:[0,250,400,Infinity]){
                const a=run({level,seed,delay,previous:true,tape:source.events}),b=run({level,seed,delay,tape:source.events});
                results.push({before:a.summary,after:b.summary});
            }
            results.push({forceOnly:true,before:oldDrive.summary,after:newDrive.summary});
        }
        console.log('Studied route',level+1);
    }
    fs.writeFileSync(out+'/difficulty'+(quick?'-quick':'')+'.json',JSON.stringify(results,null,2));
    fs.writeFileSync(out+'/traces.json',JSON.stringify(traces));
    console.log(JSON.stringify([0,1,2,3].map(level=>{
        const force=results.filter(r=>r.forceOnly&&r.before.level===level),r=results.filter(r=>!r.forceOnly&&r.before.level===level&&r.before.delay===250);
        const mean=(arr,key,side)=>arr.reduce((a,r)=>a+r[side][key],0)/arr.length;
        return {route:level+1,peak:[Math.max(...force.map(r=>r.before.peak)),Math.max(...force.map(r=>r.after.peak))],
            impulse:[mean(force,'impulse','before'),mean(force,'impulse','after')],coffee250:[mean(r,'coffee','before'),mean(r,'coffee','after')]};}),null,2));
}
