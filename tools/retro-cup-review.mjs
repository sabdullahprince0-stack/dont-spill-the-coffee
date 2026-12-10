// Offline real-browser review of the root cup renderer. Uses isolated browser saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root=path.resolve(process.argv[2]||'.');
const output=path.resolve('.local-review/retro-cup/review-'+(process.argv[3]||'predictive-clean'));fs.mkdirSync(output,{recursive:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-retro-cup-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket,id=0;const pending=new Map(),events=[],report={captures:[]};
function send(method,params={}){if(socket.readyState!==WebSocket.OPEN)return Promise.reject(Error('Browser closed'));const n=++id,p=new Promise((resolve,reject)=>pending.set(n,{resolve,reject}));socket.send(JSON.stringify({id:n,method,params}));return p;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id)events.push(m);else{const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    report.browser=(await send('Browser.getVersion')).product;
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){if(location.search.includes('cupBackend=disabled')&&type==='webgl')return null;return original.call(this,type,...args)};
        const create=CanvasRenderingContext2D.prototype.createImageData;
        CanvasRenderingContext2D.prototype.createImageData=function(...args){if(location.search.includes('cupBackend=disabled'))return null;return create.apply(this,args)};`});
    async function load(query=''){
        await send('Page.navigate',{url:pathToFileURL(path.join(root,'index.html')).href+query});
        let ready=false;for(let i=0;i<120;i++){ready=await evaluate("document.readyState==='complete'&&!!window.CoffeeGame?.main");if(ready)break;await sleep(50);}assert.ok(ready);
        await evaluate('CoffeeGame.main.start(0)');await sleep(150);
    }
    async function capture(name){name=(await evaluate('CoffeeGame.cup3dBridge.style'))+'-'+name;const {data}=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(data,'base64'));report.captures.push(name);}
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    await load();report.initial=await evaluate('CoffeeGame.cup3dBridge.status');assert.equal(report.initial.active,true);
    assert.equal(report.initial.mode,'3d');
    assert.ok(await evaluate("!document.getElementById('cupView')&&!document.getElementById('controlMode')"),'no legacy comparison settings');
    assert.ok(await evaluate("!CoffeeGame.render.drawLiquid&&!CoffeeGame.cup3dBridge.setMode&&!CoffeeGame.cupControls.setMode"),'no legacy runtime API');
    report.handless=await evaluate(`(()=>{const g=CoffeeGame,x=document.getElementById('c').getContext('2d'),imageFor=g.routes.imageFor,drawImage=x.drawImage;
        let artReads=0;const draws=[];g.routes.imageFor=function(key){if(key==='cup')artReads++;return imageFor(key)};
        x.drawImage=function(image,...args){draws.push({cup:image===g.cup3dBridge.renderer.canvas,args});return drawImage.call(this,image,...args)};
        try{g.cup3dBridge.drawCup(x);return{artReads,draws}}finally{g.routes.imageFor=imageFor;x.drawImage=drawImage}})()`);
    assert.equal(report.handless.artReads,0);assert.deepEqual(report.handless.draws,[{cup:true,args:[0,0,900,506]}],'3D draws only the unchanged cup layer');
    report.projection=await evaluate(`(()=>{const g=CoffeeGame,s=g.state,savedMotion=s.motion,context=document.getElementById('c').getContext('2d');let checks=0;
        for(const style of ['retro','clean']){g.cup3dBridge.setStyle(style);const model=g.cup3dBridge.model,project=model.project;
        for(const motion of [0,1,2]){Object.assign(s,{motion,t:.375,ay:2,tiltX:.35,tiltZ:-.25});
            const f=g.cup3dBridge.frame();model.project=function(point,roll,pitch,bump){if(roll!==s.tiltX||pitch!==s.tiltZ||bump!==f.bump)throw Error('Cup/ghost transform mismatch');checks++;return project(point,roll,pitch,bump)};
            try{g.cup3dBridge.drawGhost(context,{x:s.tiltX,z:s.tiltZ},'#a8d5a2',false,1)}finally{model.project=project}}}
        s.motion=savedMotion;g.cup3dBridge.setStyle('retro');return{checks,styles:2,motionModes:3,sharedPivot:true};})()`);
    if(await evaluate('!!CoffeeGame.cupControls')){
        const key=async(value,down=true)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:value,
            code:value===' '?'Space':value.startsWith('Arrow')?value:'Key'+value.toUpperCase(),
            windowsVirtualKeyCode:value===' '?32:value.startsWith('Arrow')?{ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[value]:value.toUpperCase().charCodeAt(0)});
        const waitSteps=async count=>evaluate(`new Promise(resolve=>{const end=CoffeeGame.state.t+${count}/120;function next(){if(CoffeeGame.state.t+1e-9>=end||CoffeeGame.state.state!=='play')resolve();else requestAnimationFrame(next)}next()})`);
        const pose=()=>evaluate('({x:CoffeeGame.state.tiltX,z:CoffeeGame.state.tiltZ})');
        const click=async selector=>{const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});};
        await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
        assert.equal(await evaluate('CoffeeGame.cupControls.mode'),'retention','production default');
        await key('d');await waitSteps(24);await key('d',false);const held=await pose();assert.ok(held.x>.1&&held.x<.4);
        await waitSteps(60);assert.deepEqual(await pose(),held,'native keyboard release holds exactly');
        await key('w');await key('ArrowLeft');await waitSteps(18);await key('w',false);await key('ArrowLeft',false);
        const diagonal=await pose();assert.ok(diagonal.x<held.x&&diagonal.z>0,'native opposite/combined adjustment');
        await key('ArrowRight');await waitSteps(3);await key('ArrowRight',false);const micro=await pose();assert.ok(micro.x>diagonal.x&&micro.x-diagonal.x<.12,'native short press');
        await capture('desktop-held-angle');await key(' ');await key(' ',false);await waitSteps(1);
        const returning=await pose();assert.ok(Math.hypot(returning.x,returning.z)>0&&Math.hypot(returning.x,returning.z)<Math.hypot(micro.x,micro.z),'Space starts smooth return');
        await waitSteps(300);assert.deepEqual(await pose(),{x:0,z:0});
        assert.equal(await evaluate('CoffeeGame.cup3dBridge.status.mode'),'3d');
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await send('Emulation.setTouchEmulationEnabled',{enabled:true});
        await evaluate('CoffeeGame.main.start(0);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity');
        const points=await evaluate(`['right','forward'].map((id,i)=>{const e=document.getElementById(id);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await waitSteps(24);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        const touch=await pose();assert.ok(touch.x>.05&&touch.z>.05,'native simultaneous touch');await waitSteps(60);assert.deepEqual(await pose(),touch,'touch release holds both axes');
        await capture('mobile-held-angle');
        const center=await evaluate(`(()=>{const e=document.getElementById('centerCup');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:3}})()`);
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await waitSteps(300);assert.deepEqual(await pose(),{x:0,z:0},'mobile Center cup');
        assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'mobile control layout');
        await capture('mobile-centered');
        report.controls={default:'retention',held,diagonal,micro,touch,centered:await pose(),permanentRetention:true};
        await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
        console.log('PASS: native keyboard/arrow hold, opposite and diagonal adjustments, micro press, Space return, permanent defaults and mobile multitouch/Center cup.');
    }
    await evaluate('window.reviewPhysicsStep=CoffeeGame.physics.step');
    report.warningLatency=await evaluate(`new Promise((resolve,reject)=>{
        const g=CoffeeGame,s=g.state,draw=g.render.draw,ghost=g.cup3dBridge.drawGhost;let currentFrame=0,firstFrame=null,startMs=0;
        const timeout=setTimeout(()=>{g.render.draw=draw;g.cup3dBridge.drawGhost=ghost;reject(Error('Natural warning probe timed out'))},8000);
        g.main.start(0);g.counterbalance.setMode('beginner');
        g.cup3dBridge.drawGhost=function(context,angle,color,upcoming,alpha){
            if(upcoming&&firstFrame===currentFrame){
                const result={samePaintedFrame:true,simulationLatencyMs:Math.max(0,(g.counterbalance.forecast.shownAt-s.t)*1000),
                    preparedBeforePaintMs:(s.t-g.counterbalance.forecast.shownAt)*1000,
                    withinFrameMs:performance.now()-startMs,leadMs:(s.event.start-s.t)*1000,alpha,target:{...angle},event:s.event.kind};
                clearTimeout(timeout);g.render.draw=draw;g.cup3dBridge.drawGhost=ghost;g.physics.step=()=>{};
                const surface=ghost(context,angle,color,upcoming,alpha);resolve(result);return surface;
            }
            return ghost(context,angle,color,upcoming,alpha);
        };
        g.render.draw=function(){currentFrame++;if(firstFrame===null&&s.event&&s.t<s.event.start){firstFrame=currentFrame;startMs=performance.now();}draw();};
    })`);
    assert.equal(report.warningLatency.simulationLatencyMs,0);assert.equal(report.warningLatency.alpha,1);await capture('first-natural-warning');
    await evaluate('CoffeeGame.physics.step=()=>{};CoffeeGame.counterbalance.setMode("immersive")');
    for(const style of ['retro','clean']){
    await evaluate(`CoffeeGame.cup3dBridge.setStyle('${style}')`);
    for(const mobile of [false,true]){
        await send('Emulation.setDeviceMetricsOverride',{width:mobile?390:1280,height:mobile?844:900,deviceScaleFactor:1,mobile});
        await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
        for(const [name,roll,pitch,sx,sz,amount] of [['upright',0,0,0,0,1],['right',.4,0,.10,0,.85],['left',-.4,0,-.12,0,.85],['forward',0,.45,0,.20,.85],['back',0,-.45,0,-.20,.85],['diagonal',.35,-.35,.16,-.22,.72],['deep-forward',0,.85,0,.4,.8],['deep-back',0,-.85,0,-.4,.8],['deep-diagonal',.7,-.7,.35,-.45,.7],['near-rim',.1,0,.23,0,1],['low-fill',-.25,.20,-.3,.35,.18]]){
            await evaluate(`Object.assign(CoffeeGame.state,{tiltX:${roll},tiltZ:${pitch},sloshX:${sx},sloshZ:${sz},amount:${amount},ay:0,tiltVX:0,tiltVZ:0,sloshVX:0,sloshVZ:0});CoffeeGame.render.draw()`);
            await capture((mobile?'mobile-':'desktop-')+name);
            if(!mobile&&name==='upright'){
                const data=await evaluate('CoffeeGame.cup3dBridge.renderer.canvas.toDataURL("image/png")');
                fs.writeFileSync(path.join(output,style+'-cup-layer.png'),Buffer.from(data.split(',')[1],'base64'));
            }
            assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'viewport width');
        }
        await evaluate('CoffeeGame.counterbalance.setMode("beginner");Object.assign(CoffeeGame.state,{ax:3,az:-2,tiltX:.12,tiltZ:-.08,sloshX:0,sloshZ:0,amount:.85});CoffeeGame.counterbalance.update(.2);CoffeeGame.render.draw()');
        await capture((mobile?'mobile-':'desktop-')+'ghost');
        assert.ok(await evaluate('(()=>{const frozen=JSON.stringify(CoffeeGame.state);CoffeeGame.render.draw();return JSON.stringify(CoffeeGame.state)===frozen})()'),'3D drawing is read-only');
        await evaluate('CoffeeGame.counterbalance.setMode("immersive")');
        const frozen=await evaluate('JSON.stringify(CoffeeGame.state,(key,value)=>key==="monitorClock"?undefined:value)');
        for(let i=0;i<2;i++){
            const point=await evaluate("(()=>{const e=document.getElementById('cupStyle');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
            if(mobile){await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:98}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
            else for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point});
            assert.equal(await evaluate('CoffeeGame.cup3dBridge.style'),i===0?(style==='retro'?'clean':'retro'):style);
            assert.equal(await evaluate('JSON.stringify(CoffeeGame.state,(key,value)=>key==="monitorClock"?undefined:value)'),frozen,'native style toggle is presentation-only');
        }
    }
    }
    report.styles={default:report.initial.style,nativeToggleChecks:8,choices:['retro','clean']};
    report.warningLayout=[];
    for(const [width,height] of [[320,720],[390,844],[844,390],[1280,900]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<650});
        const layout=await evaluate(`(()=>{const warning=document.getElementById('predictiveWarning'),canvas=document.getElementById('c'),text=warning.textContent,hidden=warning.hidden;
            warning.hidden=true;const before={height:warning.getBoundingClientRect().height,top:canvas.getBoundingClientRect().top};
            warning.textContent='PREPARE ONLY (BOTH): W + A · Side -60° / Forward -60° · Wait for force; follow current target.';warning.hidden=false;
            const after={height:warning.getBoundingClientRect().height,top:canvas.getBoundingClientRect().top};warning.textContent=text;warning.hidden=hidden;return{before,after};})()`);
        assert.deepEqual(layout.after,layout.before,'warning cannot shift the cup at viewport '+width);report.warningLayout.push({width,height,...layout});
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    report.spill=await evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(2);g.counterbalance.setMode('immersive');s.next=s.nextTurn=Infinity;s.speed=13;
        s.event={kind:'FULL THROTTLE!',start:0,dur:3,force:4};s.turn={kind:'LEFT TURN!',start:0,dur:3,direction:-1,radius:30,intensity:1};s.keys={right:true};
        for(let i=0;i<180&&s.drops.length<3;i++)reviewPhysicsStep(1/120);g.render.draw();return{particles:s.drops.length,amount:s.amount}})()`);
    assert.ok(report.spill.particles>=3);await capture('chunky-spill');
    await evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(0);g.counterbalance.setMode('beginner');s.event={kind:'BRAKE!',start:1,dur:1.6,force:-3};
        for(let i=0;i<60;i++){s.t=(i+1)/120;g.counterbalance.update(1/120)}g.render.draw()})()`);
    assert.equal(await evaluate('CoffeeGame.counterbalance.phase'),'anticipation');
    report.warning=await evaluate(`(()=>{const g=CoffeeGame,draw=g.cup3dBridge.drawGhost,calls=[];
        g.cup3dBridge.drawGhost=function(context,angle,color,upcoming,alpha){calls.push({angle:{...angle},upcoming});return draw(context,angle,color,upcoming,alpha)};
        try{g.render.drawSloshGuide();return{calls,current:{...g.counterbalance.target},future:{...g.counterbalance.previewTarget},visible:!document.getElementById('predictiveWarning').hidden}}
        finally{g.cup3dBridge.drawGhost=draw}})()`);
    assert.equal(report.warning.visible,true);assert.deepEqual(report.warning.calls,[{angle:report.warning.future,upcoming:true},{angle:report.warning.current,upcoming:false}]);assert.notDeepEqual(report.warning.current,report.warning.future);
    await capture('upcoming-warning');
    for(const style of ['retro','clean']){await evaluate(`CoffeeGame.cup3dBridge.setStyle('${style}');CoffeeGame.render.draw()`);await capture('upcoming-warning');}
    await evaluate('for(let i=0;i<70;i++){reviewPhysicsStep(1/120);CoffeeGame.counterbalance.update(1/120)}CoffeeGame.render.draw()');
    assert.equal(await evaluate('CoffeeGame.counterbalance.preparation.stage'),'handoff');
    for(const style of ['retro','clean']){await evaluate(`CoffeeGame.cup3dBridge.setStyle('${style}');CoffeeGame.render.draw()`);await capture('onset-handoff');}
    await evaluate('for(let i=0;i<30;i++){reviewPhysicsStep(1/120);CoffeeGame.counterbalance.update(1/120)}CoffeeGame.render.draw()');
    assert.equal(await evaluate('CoffeeGame.counterbalance.preparation'),null);
    for(const style of ['retro','clean']){await evaluate(`CoffeeGame.cup3dBridge.setStyle('${style}');CoffeeGame.render.draw()`);await capture('active-guidance');}
    // Both runs use the exact same real physics/RNG/inputs. Drawing is performed
    // in the actual browser backend, not just the Node fallback test harness.
    report.replay=await evaluate(`(()=>{
        const g=CoffeeGame,s=g.state,originalRandom=Math.random;let steps=0;
        function run(level,seed,rendering){let random=seed,calls=0;Math.random=()=>{calls++;random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296};
            s.save={unlocked:0,best:[]};s.motion=level%3;s.monitorClock=0;s.cafeTrigger=null;g.cup3dBridge.setStyle(rendering?'clean':'retro');g.counterbalance.setMode(rendering?'beginner':'immersive');g.main.start(level);const trace=[];let i=0;
            while(s.state==='play'){
                const gy=Math.max(2,9.81+s.ay),dir=axis=>i%48<18&&Math.abs(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis])>.09?Math.sign(Math.atan2(s[axis==='X'?'ax':'az']*1.22,gy)-s['tilt'+axis]):0;
                const x=dir('X'),z=dir('Z');s.keys={left:x<0,right:x>0,forward:z>0,backward:z<0};reviewPhysicsStep(1/120);g.render.updateScenery(1/120);
                if(rendering&&i%120===0){g.counterbalance.update(1);g.render.draw()}
                trace.push(JSON.stringify({state:s,calls}));if(++i>7000)throw Error('Replay did not end');
            }return trace;
        }
        try{for(let level=0;level<4;level++)for(const seed of [123,731291]){const a=run(level,seed,false),b=run(level,seed,true);if(a.length!==b.length)throw Error('Replay length mismatch');for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error('Physics/view mismatch at '+level+'/'+i);steps+=a.length;}}
        finally{Math.random=originalRandom}
        return{pairs:8,steps,backend:g.cup3dBridge.renderer.status.backend};})()`);
    // Rendering/assistance on and off must match through complete route replays.
    assert.equal(report.replay.pairs,8);assert.ok(report.replay.steps>0);
    if(report.initial.renderer.backend==='webgl'){
        const supported=await evaluate('(()=>{const gl=CoffeeGame.cup3dBridge.renderer.canvas.getContext("webgl"),ext=gl.getExtension("WEBGL_lose_context");if(!ext)return false;ext.loseContext();return true})()');
        if(supported){await sleep(250);await evaluate('CoffeeGame.render.draw()');report.contextLoss=await evaluate('CoffeeGame.cup3dBridge.status');assert.equal(report.contextLoss.renderer.backend,'software');assert.equal(report.contextLoss.active,true);}
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    await load('?cupBackend=software');await evaluate('CoffeeGame.physics.step=()=>{};CoffeeGame.counterbalance.setMode("immersive");Object.assign(CoffeeGame.state,{tiltX:.3,tiltZ:-.35,sloshX:.12,sloshZ:-.2,amount:.65});CoffeeGame.render.draw()');
    report.software={};report.softwareTiming={};
    for(const style of ['retro','clean']){
        await evaluate(`CoffeeGame.cup3dBridge.setStyle('${style}');CoffeeGame.render.draw()`);
        report.software[style]=await evaluate('CoffeeGame.cup3dBridge.status');assert.equal(report.software[style].renderer.backend,'software');await capture('software-fallback');
        report.softwareTiming[style]=await evaluate('(()=>{const r=CoffeeGame.cup3dBridge.renderer,f=CoffeeGame.cup3dBridge.frame(),start=performance.now();for(let i=0;i<24;i++)r.draw({...f,roll:.2+i*.004});return{frames:24,averageMs:(performance.now()-start)/24}})()');
    }
    const parityFrames=[{tiltX:0,tiltZ:0,sloshX:0,sloshZ:0,amount:1},{tiltX:.35,tiltZ:-.25,sloshX:.16,sloshZ:-.22,amount:.72},{tiltX:.1,tiltZ:0,sloshX:.23,sloshZ:0,amount:1}];
    async function layers(){const layers=[];for(const frame of parityFrames)layers.push(await evaluate(`(()=>{const g=CoffeeGame;Object.assign(g.state,${JSON.stringify(frame)},{ay:0,sloshVX:0,sloshVZ:0,lastSpill:0});g.cup3dBridge.drawCup(document.getElementById('c').getContext('2d'));return g.cup3dBridge.renderer.canvas.toDataURL()})()`));return layers;}
    await load();await evaluate("CoffeeGame.physics.step=()=>{};CoffeeGame.counterbalance.setMode('immersive')");const currentLayers=await layers();
    const baselineURL=pathToFileURL(path.resolve('.local-review/checkpoints/stable-guidance-before-prediction-clean-cup/files/index.html')).href;
    await send('Page.navigate',{url:baselineURL});for(let i=0;i<120;i++){if(await evaluate("location.href==="+JSON.stringify(baselineURL)+"&&document.readyState==='complete'&&!!window.CoffeeGame?.main"))break;await sleep(50);}
    await evaluate("CoffeeGame.main.start(0);CoffeeGame.physics.step=()=>{};CoffeeGame.counterbalance.setMode('immersive')");const previousLayers=await layers();
    assert.ok(currentLayers.every((layer,i)=>layer===previousLayers[i]),'matched Retro WebGL pixels remain unchanged');report.retroPixelParity={poses:3,matched:true};
    await load('?cupView=2d');assert.equal(await evaluate('CoffeeGame.cup3dBridge.active'),true,'retired URL cannot enable 2D');
    await load('?cupBackend=disabled');await sleep(100);report.unavailable=await evaluate('CoffeeGame.cup3dBridge.status');assert.equal(report.unavailable.active,false);assert.equal(report.unavailable.failed,true);
    assert.equal(await evaluate('CoffeeGame.state.state'),'pause');assert.ok(await evaluate("document.getElementById('cupViewStatus').textContent.length>0"));await capture('renderer-unavailable');
    await evaluate("CoffeeGame.cup3dBridge.setStyle('clean');CoffeeGame.render.draw()");assert.equal(await evaluate('CoffeeGame.cup3dBridge.status.failed'),true);assert.equal(await evaluate('CoffeeGame.state.state'),'pause');
    report.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error');
    assert.deepEqual(report.errors,[],'console/resource errors');
    fs.writeFileSync(path.join(output,'observations.json'),JSON.stringify(report,null,2));
    fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><meta charset="utf-8"><title>Retro 3D cup review</title><style>body{background:#211b17;color:#ead7b8;font:16px Georgia;margin:24px}img{width:900px;max-width:100%}figure{margin:24px 0}</style><h1>Retro cup — in-game captures</h1><p>Real game data rendered as a faceted 3D cup. Static fixtures are for visual review, not gameplay tuning.</p>'+report.captures.map(name=>'<figure><figcaption>'+name+'</figcaption><img src="'+name+'.png"></figure>').join(''));
    console.log('PASS: offline in-game retro cup, independent axes/diagonals/depth, 3D ghost, permanent 3D/retention, separate warnings, exact approved physics, software fallback and mobile layout; no console/resource errors.');
    console.log('Review:',path.join(output,'index.html'));
}finally{if(socket){await send('Browser.close').catch(()=>{});socket.close();}browser.kill();}
