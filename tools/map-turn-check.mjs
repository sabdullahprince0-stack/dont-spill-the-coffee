import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeGame} from './refactor-check.mjs';
import {baselineOptions} from './turn-baseline.mjs';
import vm from 'node:vm';
import {assertPresentationSources, approvedControls} from './presentation-baseline.mjs';
assertPresentationSources();
const folder='.local-review/checkpoints/before-map-driven-turns',directory=folder+'/files',out='.local-review/map-driven-turns',dt=1/120;
const historical=process.argv.includes('--historical');
const manifest=historical?JSON.parse(fs.readFileSync(folder+'/checkpoint.json','utf8')):JSON.parse(fs.readFileSync('docs/stable-lighting-manifest.json','utf8'));
// Story ending adapters are covered against exact presentation quotes/grades by story-check.mjs.
const allowed=new Set(['index.html','js/physics.js','js/main.js','js/minimap.js','js/counterbalance.js',
    'README.md','docs/functional-minimap.md','assets/minimap/README.md','tools/release-check.mjs','tools/minimap-hud-review.mjs',
    'css/styles.css','js/render.js','js/ui.js','js/endings.js','js/cup-controls.js','js/routes.js','tools/map-turn-check.mjs','tools/map-turn-study.mjs','tools/map-turn-review.mjs','tools/map-turn-report.mjs']);
for(const [file,spec]of Object.entries(historical?manifest.hashes:manifest.files))if(!allowed.has(file)){
    const bytes=fs.readFileSync(file),input=spec.encoding==='text-lf'?Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n')):bytes;
    assert.equal(createHash('sha256').update(input).digest('hex'),typeof spec==='string'?spec:spec.sha256,'protected: '+file);}
function model(previous=false,options={}){const h=makeGame(false,{...options,...previous?baselineOptions():{}});if(previous)vm.runInContext(approvedControls,h.context);return {h,g:h.context.CoffeeGame,s:h.sim};}
const old=model(true),current=model();
for(const name of ['newEvent','updateCoffee','rimCapacity'])assert.equal(current.g.physics[name].toString().replaceAll('\r\n','\n'),old.g.physics[name].toString().replaceAll('\r\n','\n'),name+' equations/algorithm unchanged');
// Replay the old envelopes through both integrators to protect the vehicle and
// liquid equations independently of the intentionally replaced turn schedule.
for(let level=0;level<4;level++){
    for(const m of[old,current]){m.g.main.start(level);m.s.turnPrograms=undefined;m.s.next=m.s.nextTurn=Infinity;}
    for(let i=0;i<1200;i++){
        for(const m of[old,current]){
            if(i%240===0){m.s.event={kind:i%480?'BRAKE!':'FULL THROTTLE!',force:i%480?-3:4,start:m.s.t+.1,dur:1.5};
                m.s.turn={start:m.s.t+.2,dur:1.3,radius:90,direction:i%480?-1:1,intensity:1};}
            m.s.keys={left:i%90<12,forward:i%70<8};m.g.physics.step(dt);m.h.canvasCalls.length=m.h.audioCalls.length=0;
        }
        for(const key of ['t','speed','dist','az','ax','ay','curvature','yawRate','turnRadius','tiltX','tiltZ','sloshX','sloshZ','sloshVX','sloshVZ','amount','drops'])
            assert.equal(JSON.stringify(current.s[key]),JSON.stringify(old.s[key]),'unchanged legacy force/solver tape: '+key);
    }
}
const result={pairs:0,steps:0,forecasts:0,signChecks:0,laneChecks:0,endings:[],laneYaw:[]};
for(let level=0;level<4;level++)for(const motion of [0,1,2]){
    const a=model(false,{seed:123+level}),b=model(false,{seed:123+level});
    for(const m of[a,b]){m.g.main.start(level);m.s.motion=motion;}
    a.g.cup3dBridge.setStyle('clean');b.g.cup3dBridge.setStyle('retro');b.g.minimap.setEnabled(false);
    const laneIntegrals=new Map();let previousForecast=null,tick=0;
    while(a.s.state==='play'){
        for(const m of[a,b]){
            const target=m.g.counterbalance.equilibrium(),v=m.g.perspective.toView(target.x-m.s.tiltX,target.z-m.s.tiltZ);
            m.s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
            m.g.physics.step(dt);m.g.render.updateScenery(dt);m.g.counterbalance.update(dt);
        }
        assert.equal(JSON.stringify(a.s),JSON.stringify(b.s),'cup style, map On/Off and drawing never affect physics/programs');
        assert.equal(a.h.randomCalls(),b.h.randomCalls());
        assert.equal(a.s.ax,a.s.speed*a.s.speed*a.s.curvature);assert.equal(a.s.yawRate,a.s.speed*a.s.curvature);
        const sample=a.g.turns.sample(a.s),route=a.g.minimapData.routes[level];
        if(Math.abs(a.s.curvature)>1e-7){
            assert.equal(a.s.turn.direction,Math.sign(a.s.curvature),'current turn label matches force');
            if(level!==2){const p=a.s.t/a.g.routes.levels[level][1],epsilon=dt/(a.g.routes.levels[level][1]*4),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
                const delta=wrap(a.g.turns.headingAt(route,p+epsilon)-a.g.turns.headingAt(route,p-epsilon));
                assert.equal(Math.sign(delta),Math.sign(a.s.curvature),'map rotation and actual turn sense match');result.signChecks++;}
        }
        if(level===2&&sample.active){
            const e=a.s.turnPrograms.find(e=>e.id===sample.active.id),u=(a.s.t-e.start)/e.duration;
            const xdd=e.delta*60*u*(1-u)*(1-2*u)/(e.duration*e.duration);
            const acceleration=a.s.speed<=3&&a.s.az<0||a.s.speed>=23&&a.s.az>0?0:a.s.az;
            assert.ok(Math.abs(acceleration*Math.sin(sample.heading)+a.s.ax*Math.cos(sample.heading)-xdd)<1e-8,'lane path and physical normal force agree');
            laneIntegrals.set(e.id,(laneIntegrals.get(e.id)||0)+a.s.yawRate*dt);result.laneChecks++;
            assert.ok(Math.abs(sample.offset)<=3.000001);
        }
        const f=a.g.counterbalance.forecast;
        if(f&&f!==previousForecast){
            previousForecast=f;const future={...a.s};
            const steps=Math.max(1,Math.ceil((f.sampleAt-a.s.t)*120-1e-9));
            for(let i=0;i<steps;i++){future.t+=dt;a.g.physics.updateVehicle(future,dt);}
            const expected=a.g.counterbalance.equilibrium(future),actual=a.g.counterbalance.previewTarget;
            assert.ok(Math.hypot(expected.x-actual.x,expected.z-actual.z)<1e-8,'phase-aware prediction equals shared physical sampler');result.forecasts++;
        }
        if(tick%120===0){a.g.render.draw();a.g.audio.update(1);b.g.audio.update(1);}
        for(const m of[a,b])m.h.canvasCalls.length=m.h.audioCalls.length=0;
        assert.ok(++tick<7000);result.steps++;
    }
    assert.ok(a.s.t>=a.g.routes.levels[level][1],'all four timed deliveries remain reachable');
    if(level===2){assert.ok(Math.abs(a.g.turns.sample(a.s).offset)<1e-9);for(const [id,yaw]of laneIntegrals){
        assert.ok(Math.abs(yaw)<.025,'paired lane forces return physical heading to zero: '+id+' '+yaw);result.laneYaw.push({id,yaw});}}
    result.endings.push({level,motion,amount:a.s.amount,grade:a.g.endings.grade(a.s.amount)});result.pairs++;
    console.log('Validated route',level+1,'motion',motion);
}
// Pause/retry and settings preserve authoritative program time.
{const {g,s}=model();g.main.start(2);s.state='pause';const before=JSON.stringify(s);g.physics.step(1);g.minimap.draw();assert.equal(JSON.stringify(s),before);
    g.main.start(2);assert.equal(s.t,0);assert.equal(s.laneTarget,0);assert.ok(s.turnPrograms.every(e=>!e.revealed));}
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/regression.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
