// Matched force/wave inputs diagnose presentation stability, independently of physics tuning.
import fs from 'node:fs';
import path from 'node:path';
import { makeGame } from './refactor-check.mjs';
const previous=path.resolve('.local-review/checkpoints/approved-retro3d-angle-retention-before-guidance/files');
const output=path.resolve('.local-review/stable-guidance');fs.mkdirSync(output,{recursive:true});
const deg=180/Math.PI,dt=1/120;
const scenarios={
    sustained:t=>({ax:3,az:-2}),
    waves:t=>({ax:3,az:-2,sloshX:.28*Math.sin(t*5.3),sloshZ:.22*Math.cos(t*4.7),sloshVX:.28*5.3*Math.cos(t*5.3),sloshVZ:-.22*4.7*Math.sin(t*4.7),tiltVX:.7*Math.sin(t*9)}),
    smallNoise:t=>({ax:3+.025*Math.sin(t*29),az:-2+.025*Math.cos(t*23),sloshVX:.1*Math.sin(t*19)}),
    changing:t=>({ax:t<.5?0:t<2.5?3:-3,az:t<.5?0:t<2.5?-2:2}),
    roughRoad:t=>({ax:3,az:-2,ay:3*Math.sin(t*14),sloshX:.18*Math.sin(t*6),sloshVX:1.08*Math.cos(t*6)})
};
const result={};
for(const [version,directory] of [['approved',previous],['current',process.argv[2]||'.']]){
    result[version]={};
    for(const [name,forces] of Object.entries(scenarios)){
        const h=makeGame(false,{directory}),g=h.context.CoffeeGame,s=h.sim;h.start(0);s.next=s.nextTurn=Infinity;
        const frames=[];let travel=0,squaredError=0,maxError=0,last,settledAt;
        for(let i=0;i<960;i++){
            const t=(i+1)*dt;Object.assign(s,{t,ax:0,az:0,ay:0,sloshX:0,sloshZ:0,sloshVX:0,sloshVZ:0,tiltVX:0,tiltVZ:0},forces(t));
            g.counterbalance.update(dt);const target={...g.counterbalance.target};
            const equilibrium={x:Math.atan2(s.ax*1.22,Math.max(2,9.81+s.ay)),z:Math.atan2(s.az*1.22,Math.max(2,9.81+s.ay))};
            const error=Math.hypot(target.x-equilibrium.x,target.z-equilibrium.z)*deg;
            if(name==='changing'&&t>=.5&&t<2.5&&error<Math.hypot(equilibrium.x,equilibrium.z)*deg*.1)settledAt??=t-.5;
            if(t>=1){if(last)travel+=Math.hypot(target.x-last.x,target.z-last.z)*deg;squaredError+=error*error;maxError=Math.max(maxError,error);}
            last=target;frames.push({t,target,equilibrium,error});
        }
        const steady=frames.filter(f=>f.t>=1),xs=steady.map(f=>f.target.x*deg),zs=steady.map(f=>f.target.z*deg);
        result[version][name]={travelDegrees:travel,travelDegreesPerSecond:travel/7,peakToPeakDegrees:{x:Math.max(...xs)-Math.min(...xs),z:Math.max(...zs)-Math.min(...zs)},rmsEquilibriumErrorDegrees:Math.sqrt(squaredError/steady.length),maxEquilibriumErrorDegrees:maxError,response90Ms:settledAt===undefined?null:Math.round(settledAt*1000)};
        fs.writeFileSync(path.join(output,version+'-'+name+'.json'),JSON.stringify(frames));
    }
}
fs.writeFileSync(path.join(output,'stability.json'),JSON.stringify(result,null,2));
console.table(Object.entries(result).flatMap(([version,cases])=>Object.entries(cases).map(([name,r])=>({version,name,travelDegPerSec:+r.travelDegreesPerSecond.toFixed(2),rangeX:+r.peakToPeakDegrees.x.toFixed(2),rangeZ:+r.peakToPeakDegrees.z.toFixed(2),rmsError:+r.rmsEquilibriumErrorDegrees.toFixed(2),response90Ms:r.response90Ms}))));
console.log('Measurements:',path.join(output,'stability.json'));
