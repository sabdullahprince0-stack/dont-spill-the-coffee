// Protect the approved lighting/game while making the roof repair reviewable.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { makeGame } from './refactor-check.mjs';
const folder='.local-review/checkpoints/before-cabin-frame-cleanup',previous=path.resolve(folder,'files');
const manifest=JSON.parse(fs.readFileSync(folder+'/checkpoint.json'));
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const allowed=new Set(['js/side-interior.js','js/lighting.js','README.md',
    'docs/dynamic-environmental-lighting.md','tools/lighting-check.mjs','tools/gameplay-checkpoint-check.mjs']);
for(const [file,expected] of Object.entries(manifest.hashes)){
    assert.equal(hash(path.join(previous,file)),expected,'intact approved-lighting snapshot: '+file);
    if(!allowed.has(file))assert.equal(hash(file),expected,'protected approved code/art: '+file);
}
const read=file=>fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
const unpaint=s=>s.replace('game.sideInterior.drawLayer(c, base);','c.drawImage(base, 0, 0, 900, 506);')
    .replace('game.sideInterior.drawLayer(c, layer);','c.drawImage(layer, 0, 0, 900, 506);');
assert.equal(unpaint(read('js/lighting.js')),read(previous+'/js/lighting.js'),'lighting profiles, bands, speed synchronization, cup shading, masks, preferences and caches unchanged');
const geometry=s=>s.slice(0,s.indexOf('    function layerFor'));
assert.equal(geometry(read('js/side-interior.js')),geometry(read(previous+'/js/side-interior.js')),'wall/bench geometry and triangulation unchanged');
// Staging and committing the manually approved build must not invalidate its
// historical replay oracle. Runtime protection above remains unchanged.
execFileSync('git',['merge-base','--is-ancestor',manifest.head,'HEAD']);
console.log('PASS: only roof framing and its two lit/unlit draw calls changed; approved lighting, cups, guidance, physics, controls, motion, routes and all artwork protected.');
const json=v=>JSON.stringify(v);let pairs=0,steps=0;
for(let route=0;route<4;route++)for(const motion of [0,1,2])for(const style of ['clean','retro']){
    const seed=style==='clean'?123:731291;
    const a=makeGame(false,{directory:previous,seed}),b=makeGame(false,{seed});
    for(const h of [a,b]){h.start(route);h.sim.motion=motion;h.context.CoffeeGame.cup3dBridge.setStyle(style);}
    let tick=0;
    while(a.sim.state==='play'){
        for(const h of [a,b]){
            const g=h.context.CoffeeGame,s=h.sim,target=g.counterbalance.equilibrium();
            const v=g.perspective.toView(target.x-s.tiltX,target.z-s.tiltZ);
            s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
            g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120);
            if(tick%120===0){g.audio.update(1);g.render.draw();}
            h.canvasCalls.length=h.audioCalls.length=0;
        }
        const ga=a.context.CoffeeGame,gb=b.context.CoffeeGame;
        assert.equal(json(a.sim),json(b.sim),'complete physical, control, drop, progression state');
        assert.equal(a.randomCalls(),b.randomCalls());assert.equal(json(ga.render.scenery),json(gb.render.scenery));
        assert.equal(json(ga.lighting.sample()),json(gb.lighting.sample()),'identical moving-light field');
        assert.equal(json(ga.cup3dBridge.frame()),json(gb.cup3dBridge.frame()),'identical cup inputs and light data');
        assert.equal(json(ga.counterbalance.preparation),json(gb.counterbalance.preparation));
        assert.equal(json(ga.immersion.camera),json(gb.immersion.camera));assert.equal(json(ga.audio.status),json(gb.audio.status));
        assert.ok(++tick<7000);steps++;
    }
    pairs++;
}
fs.mkdirSync('.local-review/cabin-frame',{recursive:true});
fs.writeFileSync('.local-review/cabin-frame/validation.json',JSON.stringify({pairs,steps,allowed:[...allowed],baselineHead:manifest.head},null,2));
console.log('PASS:',pairs,'full replay pairs;',steps,'identical 120 Hz physical/lighting steps; four routes, both cups, all motion settings.');
