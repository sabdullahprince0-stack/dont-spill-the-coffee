// Narrative integration against the published presentation build; no browser needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {makeGame} from './refactor-check.mjs';
import {assertPresentationSources, makePresentationBaseline} from './presentation-baseline.mjs';
const baseline='002764b93990f001ef074cb54be20d40be8232c1', dt=1/120;
const protectedFiles=assertPresentationSources();
const plain=()=>makePresentationBaseline(), current=options=>makeGame(false,options);
// The renderer has only the authorized label and shared bitmap-context adapter.
const oldRender=execFileSync('git',['show',baseline+':js/render.js'],{encoding:'utf8'}).replaceAll('\r\n','\n');
const expectedRender=oldRender.replace("    function text(s, a, b, size = 18, color = '#ebdab9', align = 'left') {",`    function textWidth(s, size = 18) {
        return [...String(s).toUpperCase()].reduce((n, ch) => n + (game.assets.glyphs[ch]?.[4] || 18) * size / 64, 0);
    }
    // Story headings share these exact glyph placements on their own canvas.
    // Existing HUD callers keep the gameplay context and all original defaults.
    function text(s, a, b, size = 18, color = '#ebdab9', align = 'left', context = x) {
        const x = context;`)
 .replace("game.render.text('TO CAMPUS', 875, CH - 78, 18, undefined, 'right');","game.render.text(sim.level === 3 ? 'TO CAMPUS' : 'NEXT STOP', 875, CH - 78, 18, undefined, 'right');")
 .replace('        text,\n','        text,\n        textWidth,\n');
const cutsceneRender=expectedRender.replace('    function draw() {',`    function draw() {
        // Cutscenes and the menu own presentation; keep the hidden 3D view cached.
        if (sim.state === 'story' || $('game').hidden) return;`);
assert.equal(fs.readFileSync('js/render.js','utf8').replaceAll('\r\n','\n'),cutsceneRender,'no other renderer edits');
{
 const h=current(),g=h.context.CoffeeGame,labels=[],draw=g.render.text;
 g.render.text=(...args)=>{labels.push(args);return draw(...args);};
 for(let level=0;level<4;level++){
  g.main.start(level);g.state.t=11.25;labels.length=0;g.render.draw();
  assert.ok(labels.some(a=>a[0]===(level===3?'TO CAMPUS':'NEXT STOP')&&a[1]===875&&a[2]===g.config.CH-78&&a[3]===18&&a[5]==='right'));
  assert.ok(labels.some(a=>a[0]===Math.max(0,Math.ceil(g.routes.levels[level][1]-11.25))+' S LEFT'));
 }
}
const settle=g=>{g.story.skip();g.story.update(.2);assert.equal(g.story.active,false);};
function read(g){let guard=0;while(g.story.active){g.story.advance();g.story.update(.2);assert.ok(++guard<80);}return guard;}
function tick(h,inputs){const g=h.context.CoffeeGame;g.state.keys=inputs;g.physics.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);g.story?.update(dt);}
// Manual-review copy is literal, including Bisaya capitalization and the heart.
{
 const h=current(),g=h.context.CoffeeGame;
 assert.deepEqual(Array.from(g.storyData.opening.lines,l=>[l.speaker,l.text,!!l.outgoing]),[
  ['Crush','heyyy, naa naka sa school?',false],['You','wala pa, padulong pa ko haha',true],
  ['Crush','kapoya uy, wala pa jud ko naka coffee',false],['You','want me to get you one?',true],
  ['Crush','hala sure ka??',false],['You','of course, libre nako',true],
  ['Crush','halaaa thank youuu',false],['Crush','wait tika sa gate ha',false],
  ['You','sige sige, see youu',true],['Crush','ampinggg ♡',false]
 ]);
 assert.deepEqual(Array.from(g.storyData.narration.lines,l=>l.text),[
  'She told me to take care.','Unfortunately, she forgot to tell the jeepney driver.'
 ]);
 g.story.enterRoute(0,true);const order=[];let last;
 while(g.story.active){const id=g.story.status.scene;if(id!==last){order.push(id);last=id;}
  g.story.advance();g.story.update(.2);}
 assert.deepEqual(order,['opening','opening-narration','game-title','chapter-1']);
 // A scene boundary remains frozen on blur; narration can still be skipped.
 g.ui.showCafe();g.story.enterRoute(0,true);
 for(let i=0;i<20;i++)g.story.advance();
 assert.equal(g.story.status.transitioning,true);g.story.focusChanged(false);g.story.update(5);
 assert.equal(g.story.status.scene,'opening');g.story.focusChanged(true);g.story.update(.2);
 assert.equal(g.story.status.scene,'opening-narration');g.story.skip();g.story.update(.2);
 assert.equal(g.state.t,0);assert.equal(g.state.amount,1);
}
// Start/Continue and old-save migrations: read, skip and cancel preserve progress.
let sceneChecks=0;
for(const options of [{},{storageThrows:true},{reduced:true},
 {storage:{'coffee-delivery-v1':'{"unlocked":3}'}},
 {storage:{'coffee-delivery-v03':'{"unlocked":4,"best":[0.95,0.8,.5,.6,.7,.8]}'}},
 {storage:{'coffee-delivery-v04':'{"unlocked":3,"best":[.95,.8,.7,.6]}'}}]){
 const h=current(options),g=h.context.CoffeeGame,s=g.state,saved=JSON.stringify(s.save);
 h.nodes.get('menuStart').click();h.nodes.get('menuActions').children[0].click();
 assert.equal(g.story.status.scene,'opening');assert.equal(s.state,'story');
 const frozen=JSON.stringify(s),scenery=JSON.stringify(g.render.scenery),rng=h.randomCalls();
 for(let i=0;i<1200;i++){g.physics.step(dt);g.render.updateScenery(dt);g.counterbalance.update(dt);g.story.update(dt);}
 assert.equal(JSON.stringify(s),frozen,'ten seconds of dialogue consume no simulation time/coffee');
 assert.equal(JSON.stringify(g.render.scenery),scenery);assert.equal(h.randomCalls(),rng,'story consumes no gameplay RNG');
 for(const key of ['w','a','s','d','r','p','i','arrowup'])h.key(key);
 assert.equal(JSON.stringify(s),frozen,'gameplay shortcuts are isolated while reading');
 assert.equal(JSON.stringify(s.save),saved);read(g);assert.equal(s.state,'play');assert.equal(s.t,0);assert.equal(s.amount,1);
 const before=JSON.stringify(s.save);g.ui.showCafe();
 if(g.hasProgress()){
  h.nodes.get('menuContinue').click();
  if(g.story.active){assert.equal(g.story.status.scene,'chapter-'+(s.save.unlocked+1));settle(g);assert.equal(s.level,s.save.unlocked);}
  else assert.equal(h.nodes.get('menuTitle').textContent,'Journey complete');
 }
 assert.equal(JSON.stringify(s.save),before);g.ui.showCafe();g.story.enterRoute(0,true);h.nodes.get('storyMenu').click();
 assert.equal(s.state,'menu');assert.equal(g.story.active,false);assert.equal(JSON.stringify(s.save),saved);sceneChecks++;
}
// Every route is identical with skipped/read chapters, optional chatter and both cups.
let pairs=0,steps=0,chats=0;
for(let level=0;level<4;level++)for(const style of ['clean','retro']){
 const h=current(),g=h.context.CoffeeGame,b=plain(),old=b.context.CoffeeGame;
 g.state.save.unlocked=old.state.save.unlocked=3;g.state.motion=old.state.motion=level%3;
 g.cup3dBridge.setStyle(style);old.cup3dBridge.setStyle(style);
 if(style==='retro')g.story.togglePassenger();
 assert.equal(g.story.enterRoute(level,level===0),true);
 if(style==='clean')settle(g);else read(g);
 old.main.start(level);assert.equal(JSON.stringify(g.state),JSON.stringify(old.state),'read/skip route initial state');
 const emissions=[];let caption='';
 while(g.state.state==='play'){
  const target=g.counterbalance.equilibrium(),v=g.perspective.toView(target.x-g.state.tiltX,target.z-g.state.tiltZ);
  const inputs={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};
  tick(h,{...inputs});tick(b,{...inputs});
  assert.equal(JSON.stringify(g.state),JSON.stringify(old.state),'identical physical/program/save state including particles');
  assert.equal(JSON.stringify(g.render.scenery),JSON.stringify(old.render.scenery),'lighting/scenery travel untouched');
  assert.equal(h.randomCalls(),b.randomCalls());
  const text=h.nodes.get('passengerText').textContent;
  if(text&&text!==caption){emissions.push(g.state.t);chats++;}caption=text;
  if(steps%120===0){g.render.draw();old.render.draw();g.audio.update(1);old.audio.update(1);}
  h.canvasCalls.length=h.audioCalls.length=b.canvasCalls.length=b.audioCalls.length=0;steps++;
 }
 assert.ok(g.state.t>=g.routes.levels[level][1]);assert.ok(emissions.length<=3);
 for(let i=1;i<emissions.length;i++)assert.ok(emissions[i]-emissions[i-1]>=13-1e-7,'chatter cooldown');
 assert.equal(JSON.stringify(g.audio.status),JSON.stringify(old.audio.status),'driving audio unchanged');pairs++;
}
// Ending selection/quotes/records are authoritative; read and skip never rewrite results.
const endingResults=[];
for(const amount of [.399999999,.4,.599999999,.6,.799999999,.8,.949999999,.95,1]){
 const h=current(),g=h.context.CoffeeGame,b=plain(),old=b.context.CoffeeGame;
 for(const m of[g,old]){m.main.start(3);m.state.save={unlocked:3,best:[amount,amount,amount,amount]};m.state.amount=amount;m.endings.finish();}
 assert.equal(g.endings.grade(amount),old.endings.grade(amount));
 assert.equal(g.endings.campaignScore(),old.endings.campaignScore());
 assert.equal(h.nodes.get('pd').textContent,b.nodes.get('pd').textContent);
 const result=JSON.stringify(g.state.save);g.endings.showEnding();old.endings.showEnding();
 if(amount<.4){assert.equal(g.story.active,false);assert.equal(g.endings.campaignScore(),null);continue;}
 assert.equal(g.story.status.scene,'ending-'+old.endings.grade(amount));
 assert.equal(h.nodes.get('pt').textContent,b.nodes.get('pt').textContent,'canonical ending title');
 assert.equal(h.nodes.get('pd').textContent,b.nodes.get('pd').textContent,'all canonical ending text');
 const frozen={t:g.state.t,amount:g.state.amount,speed:g.state.speed,dist:g.state.dist};
 for(let i=0;i<200;i++){g.physics.step(dt);g.story.update(dt);}
 assert.equal(JSON.stringify(frozen),JSON.stringify({t:g.state.t,amount:g.state.amount,speed:g.state.speed,dist:g.state.dist}));
 if(amount<.8)read(g);else settle(g);
 assert.equal(g.state.state,'end');assert.equal(JSON.stringify(g.state.save),result);
 endingResults.push({amount,grade:g.endings.grade(amount)});
}
// Pointer reveal is immediate; text and chatter settings tolerate blocked storage.
{const h=current(),g=h.context.CoffeeGame;g.story.enterRoute(0,true);g.story.skip();h.blur();g.story.update(5);
 assert.equal(g.story.active,true,'blur freezes the exit before it can start driving');assert.equal(g.state.state,'story');
 g.story.focusChanged(true);g.story.update(.2);assert.equal(g.story.active,false);assert.equal(g.state.state,'play');assert.equal(g.state.t,0);
}
{const h=current(),g=h.context.CoffeeGame;g.story.enterRoute(0,true);assert.equal(g.story.status.revealed,false);
 g.story.update(.1);assert.equal(g.story.status.revealed,false);g.story.advance();assert.equal(g.story.status.revealed,true);
 h.nodes.get('storyTextMode').click();g.story.advance();assert.equal(g.story.status.revealed,true);settle(g);
 const t=g.state.t;g.ui.pause();g.story.update(5);assert.equal(g.state.t,t);assert.equal(h.nodes.get('passengerDialogue').hidden,true);
}
fs.mkdirSync('.local-review/story-mode',{recursive:true});
const report={baseline,protectedFiles,sceneChecks,pairs,steps,chats,endingResults,passed:true};
fs.writeFileSync('.local-review/story-mode/regression.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
