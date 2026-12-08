import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { makeGame } from './refactor-check.mjs';
import { scenarios, makeSequence } from './persistent-speed-scenarios.mjs';
const baseline = '31070dea4ad4ce004589e6deeecac790789ed5ae';
const folder = '.local-review/checkpoints/before-dynamic-environmental-lighting';
const previous = path.resolve(folder, 'files'), output = '.local-review/environmental-lighting';
const manifest = JSON.parse(fs.readFileSync(folder + '/checkpoint.json'));
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const allowed = new Set(['index.html','js/render.js','js/cup3d.js','js/cup3d-bridge.js','js/side-interior.js','js/ui.js','README.md','tools/gameplay-checkpoint-check.mjs']);
for (const [file, expected] of Object.entries(manifest.hashes)) {
    assert.equal(hash(path.join(previous, file)), expected, 'intact baseline: ' + file);
    if (!allowed.has(file)) assert.equal(hash(file), expected, 'protected file: ' + file);
}
// Keep the approved oracle pinned while allowing its stabilization commit.
execFileSync('git', ['merge-base','--is-ancestor',baseline,'HEAD']);
assert.equal(execFileSync('git', ['branch','--show-current'], { encoding: 'utf8' }).trim(), 'feat/dynamic-environmental-lighting');
const read = file => fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
assert.equal(read('js/render.js').replace('game.lighting.drawCabin(x,interior);','game.sideInterior.draw(x,interior);'), read(previous+'/js/render.js'), 'all scenery momentum, HUD, ghost, cup transform and particle code unchanged');
console.log('PASS: approved Git baseline/branch, artwork and all physics, spill, controls, audio, scheduling, guidance, routes/progression and scenery code protected.');
const json = value => JSON.stringify(value), dt = 1/120;
const near = (a,b,label,eps=1e-8) => assert.ok(Math.abs(a-b)<eps,`${label}: ${a} / ${b}`);
function model(options={}) { const h=makeGame(false,options),g=h.context.CoffeeGame;g.main.start(0);return {h,g,s:g.state}; }

for (const [storage, expected] of [[{},true],[{'coffee-environmental-lighting-v01':'off'},false],[{'coffee-environmental-lighting-v01':'on'},true],[{'coffee-environmental-lighting-v01':'invalid'},true]]) {
    const {g,h,s}=model({storage:{'coffee-delivery-v04':'{"unlocked":2,"best":[0.8,0.7]}',...storage}});
    assert.equal(g.lighting.enabled,expected);
    const state=json(s), rng=h.randomCalls(), saves=json(s.save);
    g.lighting.setEnabled(!expected);assert.equal(g.lighting.enabled,!expected);
    assert.equal(h.storage.get('coffee-environmental-lighting-v01'),expected?'off':'on');
    assert.equal(json(s),state);assert.equal(json(s.save),saves);assert.equal(h.randomCalls(),rng);
    assert.equal(h.nodes.get('environmentLighting').attrs['aria-pressed'],String(!expected));
}
{const {g}=model({storageThrows:true});assert.equal(g.lighting.enabled,true);g.lighting.setEnabled(false);assert.equal(g.lighting.sample(),null);}
{const {g,s}=model({reduced:true});assert.equal(s.motion,2);assert.equal(g.lighting.sample().beams.length,0);assert.equal(g.lighting.sample().shadows.length,0);}
const {g,h,s}=model();
for(let level=0;level<4;level++)for(const motion of [0,1,2]) {
    s.level=level;s.motion=motion;g.render.scenery.scroll=600/.58;
    const state=json(s),rng=h.randomCalls(),a=g.lighting.sample();
    s.speed=23;s.t=17;s.event={kind:'BRAKE!',start:0,dur:20,force:-5};
    assert.equal(json(g.lighting.sample()),json(a),'same accumulated scenery displacement gives the same light, regardless of event/speed/time');
    s.speed=8;s.t=0;s.event=null;assert.equal(json(s),state);assert.equal(h.randomCalls(),rng);
    if(motion===2) {near(a.distance,0,'Still phase');assert.equal(a.beams.length,0);}
    else {
        assert.ok(a.beams.length>0);near(a.strength,motion===0?1:.32,'reduced contrast');
        const b=g.lighting.sampleAt(608,level,motion),source=b.beams.find(x=>Math.abs((x.x-608)-(a.beams[0].x-600))<.01);
        assert.ok(source);near(source.x-a.beams[0].x,8,'forward travel moves light left to right');
    }
    h.canvasCalls.length=0;
}
// Positional variation is continuous across world cells/panorama loops. It is
// not a periodic event cue or a timestamp-driven flicker.
for(let level=0;level<4;level++) {
    const centers=[];
    for(let i=0;i<12;i++) {const a=g.lighting.sampleAt(i*1000,level,0);centers.push(a.beams.map(x=>[x.width,x.power]));}
    assert.ok(new Set(centers.map(json)).size>8,'irregular spatial lighting');
    let previousColor;
    for(let distance=0;distance<12000;distance+=2) {
        const sample=g.lighting.sampleAt(distance,level,0);
        const color=g.lighting.cupColor([.8,.8,.8],[450,300,0],[0,1,-.2],3,sample);
        if(previousColor)assert.ok(Math.max(...color.map((v,i)=>Math.abs(v-previousColor[i])))<.004,'no flashing or cell-boundary brightness discontinuity');
        previousColor=color;
    }
}
// The lighting modifies material colors only, including in the software path.
// Every projected position, depth, UV, material ID and liquid polygon stays exact.
let meshes=0;
const old=model({directory:previous});
for(const style of ['cup3d','cup3dClean'])for(const amount of [.2,.7,1])for(const angle of [0,.3,-.6]) {
    const frame={roll:angle,pitch:.15,sloshX:.12,sloshZ:-.2,amount,fill0:.87,bump:.2,danger:.4,spilling:true};
    const a=old.g[style].mesh(frame),off=g[style].mesh(frame);
    assert.equal(json(Array.from(a)),json(Array.from(off)),'Lighting Off exactly matches approved mesh/colors');
    for(let level=0;level<4;level++) {
        const b=g[style].mesh({...frame,lighting:g.lighting.sampleAt(420,level,0)});assert.equal(a.length,b.length);
        let changed=0;
        for(let i=0;i<a.length;i++) {
            if(i%9<3||i%9>5)assert.equal(a[i],b[i],'all geometry, depth and texture coordinates unchanged');
            else {assert.ok(Number.isFinite(b[i])&&b[i]>=0&&b[i]<3);if(a[i]!==b[i])changed++;}
        }
        assert.ok(changed>0);meshes++;
    }
}
console.log('PASS: default/persisted/blocked settings, read-only distance-driven samples, Still/Minimal, irregular nonflashing passes and',meshes,'material/geometry comparisons for both cups.');

for(const spec of scenarios) {
    const a=model({directory:previous}),b=model(),da=makeSequence(a.g,spec),db=makeSequence(b.g,spec);
    for(let tick=0;tick<spec.seconds*120;tick++) {
        da.step();db.step();assert.equal(json(a.s),json(b.s));assert.equal(json(a.g.render.scenery),json(b.g.render.scenery));
        if(tick%6===0)b.g.lighting.sample();
        a.h.canvasCalls.length=b.h.canvasCalls.length=a.h.audioCalls.length=b.h.audioCalls.length=0;
    }
}
let pairs=0,steps=0;
for(let level=0;level<4;level++)for(const motion of [0,1,2])for(const style of ['clean','retro']) {
    const options={seed:style==='clean'?123:731291};
    const a=model({...options,directory:previous}),b=model(options);
    for(const m of [a,b]){m.g.main.start(level);m.s.motion=motion;m.g.cup3dBridge.setStyle(style);}
    let tick=0;
    while(a.s.state==='play') {
        for(const m of [a,b]) {
            const {g,s,h}=m,target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);
            s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
            g.physics.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);
            if(tick%120===0){g.audio.update(1);g.render.draw();}
            h.canvasCalls.length=h.audioCalls.length=0;
        }
        assert.equal(json(a.s),json(b.s),'complete physical state, RNG-dependent droplets, scores and saves');
        assert.equal(a.h.randomCalls(),b.h.randomCalls());assert.equal(json(a.g.render.scenery),json(b.g.render.scenery),'approved persistent momentum');
        assert.equal(json(a.g.audio.status),json(b.g.audio.status),'audio unchanged');
        assert.equal(json(a.g.counterbalance.preparation),json(b.g.counterbalance.preparation));
        assert.equal(json(a.g.immersion.camera),json(b.g.immersion.camera));assert.equal(json(a.g.drivingEvents.lastDecision),json(b.g.drivingEvents.lastDecision));
        assert.ok(++tick<7000);steps++;
    }
    pairs++;
}
fs.mkdirSync(output,{recursive:true});fs.writeFileSync(output+'/validation.json',JSON.stringify({baseline,pairs,steps,meshes,sequenceCount:scenarios.length},null,2));
console.log('PASS:',pairs,'approved-gameplay replay pairs;',steps,'identical physical steps; continuous driving, both cups, all motion modes, audio/guidance/cabin/gate and saves.');
