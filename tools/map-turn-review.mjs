// Root-game browser evidence. No review UI or driver is shipped in the game.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {baselinePage} from './turn-baseline.mjs';
const root=path.resolve('.'),out=path.join(root,'.local-review/map-driven-turns');fs.mkdirSync(out,{recursive:true});
const previous=baselinePage();
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{const p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});res.end(fs.readFileSync(p));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}/`;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-map-turns-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run',
    '--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket,id=0;const pending=new Map(),errors=[],report={fixtures:[],screens:[],performance:[],clips:[],endings:[]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function send(method,params={}){const n=++id;return new Promise((resolve,reject)=>{pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(file,offline=false,query=''){const url=(offline?pathToFileURL(file).href:origin+path.relative(root,file).replaceAll('\\','/'))+query;
    await send('Page.navigate',{url});for(let i=0;i<200;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&(!CoffeeGame.minimap||CoffeeGame.minimap.artworkReady)&&CoffeeGame.routes.art.every(a=>CoffeeGame.assets.ready(a.interior)&&CoffeeGame.assets.ready(a.street))&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)`))return;await sleep(50);}throw Error('Game load timeout');}
async function capture(selector,file){const clip=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()`);
    assert.ok(clip.width>0);const data=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip});fs.writeFileSync(path.join(out,file),Buffer.from(data.data,'base64'));}
const driver=`window.reviewDriveStep=()=>{const g=CoffeeGame,s=g.state,t=g.counterbalance.equilibrium(),v=g.perspective.toView(t.x-s.tiltX,t.z-s.tiltZ);s.keys={left:v.x<-.009,right:v.x>.009,forward:v.z>.009,backward:v.z<-.009};g.physics.step(1/120);g.render.updateScenery(1/120);g.counterbalance.update(1/120)};`;
async function setup(level,style,time){return evaluate(`(()=>{window.seed=123;const g=CoffeeGame;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(true);g.minimap?.setEnabled(true);${driver}
    for(let i=0;i<${time}*120&&g.state.state==='play';i++)reviewDriveStep();g.render.draw();return{t:g.state.t,coffee:g.state.amount,ax:g.state.ax,turn:g.state.turn,forecast:g.counterbalance.forecast,map:g.minimap?.status||null}})()`);}
async function fixture(level,style,light){return evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null});if(g.turns)s.turnPrograms=[];Object.assign(g.render.scenery,{scroll:2000,velocity:120,pan:0,sway:0});g.counterbalance.update(1/120);g.render.draw();return document.getElementById('c').toDataURL()})()`);}
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);return;}
        const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    await send('Page.enable');await send('Runtime.enable');
    const hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.nativeFrame=requestAnimationFrame.bind(window);requestAnimationFrame=fn=>window.reviewFrame=fn;window.seed=123;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}`});
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
    const originals=new Map(),times=[14,18,8.5,30.3];
    for(const version of ['before','current']){
        await load(version==='before'?previous:path.resolve('index.html'));
        for(let level=0;level<4;level++)for(const style of ['clean','retro'])for(const light of [true,false]){
            const key=[level,style,light].join('-'),png=await fixture(level,style,light);
            if(version==='before')originals.set(key,png);else{assert.ok(png===originals.get(key),'Approved artwork/cabin/cup fixed-state pixels: '+key);report.fixtures.push(key);}
        }
        for(let level=0;level<4;level++)for(const style of ['clean','retro']){
            const state=await setup(level,style,times[level]);report.screens.push({version,level,style,...state});
            await capture('#game',`${version}-route-${level+1}-${style}.png`);
        }
    }
    for(const mobile of [false,true]){
        await send('Emulation.setDeviceMetricsOverride',{width:mobile?390:1440,height:mobile?844:1100,deviceScaleFactor:mobile?2:1,mobile});
        for(let i=0;i<40;i++){await evaluate('CoffeeGame.render.draw()');await sleep(40);if(await evaluate(`CoffeeGame.minimap.status.mobile===${mobile}&&document.getElementById('minimap').getBoundingClientRect().width>0`))break;}
        for(let level=0;level<4;level++)for(const style of ['clean','retro']){
            const state=await setup(level,style,times[level]);
            if(mobile){const layout=await evaluate(`(()=>{const a=document.getElementById('minimap').getBoundingClientRect(),b=document.querySelector('.controls').getBoundingClientRect();return{overflow:document.documentElement.scrollWidth>innerWidth,belowControls:a.top>=b.bottom}})()`);assert.ok(!layout.overflow&&layout.belowControls);}
            await capture('#game',`${mobile?'mobile':'desktop'}-route-${level+1}-${style}.png`);
            report.screens.push({mobile,level,style,heading:state.map.heading,offset:state.map.laneOffset});
        }
        const perf=await evaluate(`(()=>{const g=CoffeeGame,s=g.state,original=s.t,values=[];g.main.start(2);for(let i=0;i<8*120;i++)reviewDriveStep();
            for(let i=0;i<180;i++){const begin=performance.now();for(let j=0;j<2;j++)reviewDriveStep();g.render.draw();values.push(performance.now()-begin)}values.sort((a,b)=>a-b);return{median:values[90],p95:values[171],max:values.at(-1),backend:g.cup3dBridge.status.renderer.backend}})()`);
        report.performance.push({mobile,...perf});
    }
    // Record the actual scene/minimap render surfaces at normal simulation time.
    // The diagnostic composite excludes DOM controls; stills show the full HUD.
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
    await sleep(100);
    for(const [level,start,seconds,name]of [[2,5.5,16,'highway-overtake-return'],[1,24.5,5.5,'city-roundabout']]){
        await setup(level,'clean',start);
        const clip=await evaluate(`(async()=>{const g=CoffeeGame,source=document.getElementById('c'),mini=document.getElementById('minimapCanvas'),c=document.createElement('canvas');c.width=900;c.height=506;const x=c.getContext('2d'),chunks=[],stream=c.captureStream(30),type=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:1400000});recorder.ondataavailable=e=>chunks.push(e.data);const stopped=new Promise(r=>recorder.onstop=r);recorder.start();let last=performance.now(),acc=0;const until=g.state.t+${seconds};await new Promise(resolve=>{function frame(now){acc+=Math.min(.05,(now-last)/1000);last=now;while(acc>=1/120&&g.state.state==='play'){reviewDriveStep();acc-=1/120}g.render.draw();x.drawImage(source,0,0);const a=source.getBoundingClientRect(),b=mini.getBoundingClientRect();x.drawImage(mini,(b.left-a.left)*900/a.width,(b.top-a.top)*506/a.height,b.width*900/a.width,b.height*506/a.height);if(g.state.t>=until||g.state.state!=='play')resolve();else nativeFrame(frame)}nativeFrame(frame)});recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());return await new Promise(r=>{const reader=new FileReader();reader.onload=()=>r(reader.result);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}))})})()`);
        fs.writeFileSync(path.join(out,name+'.webm'),Buffer.from(clip.split(',')[1],'base64'));report.clips.push(name+'.webm');
    }
    await load(path.resolve('index.html'),false,'?cupBackend=software');
    report.software=[];for(const style of ['clean','retro']){await setup(3,style,30);const backend=await evaluate('CoffeeGame.cup3dBridge.status.renderer.backend');assert.equal(backend,'software');report.software.push(style);await capture('#game','software-'+style+'.png');}
    // Exercise every route completion panel using the unchanged ending logic.
    for(let level=0;level<4;level++){
        await evaluate(`CoffeeGame.main.start(${level});CoffeeGame.state.amount=.8;CoffeeGame.state.t=CoffeeGame.routes.levels[${level}][1];CoffeeGame.endings.finish()`);
        const ending=await evaluate(`({title:document.getElementById('pt').textContent,description:document.getElementById('pd').textContent,unlocked:CoffeeGame.state.save.unlocked})`);
        assert.ok(ending.title&&ending.description);report.endings.push({level,...ending});
    }
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});await load(path.resolve('index.html'),true);
    await evaluate(`CoffeeGame.main.start(0);CoffeeGame.audio.unlock()`);const t=await evaluate('CoffeeGame.state.t');let advanced=false;
    for(let i=0;i<40;i++){await sleep(100);if(await evaluate(`CoffeeGame.state.t>${t}`)){advanced=true;break;}}assert.ok(advanced,'Uninstrumented file:// root game runs');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'p'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'p'});const paused=await evaluate('CoffeeGame.state.t');await sleep(150);assert.equal(await evaluate('CoffeeGame.state.t'),paused);
    report.filePlay=true;report.audio=await evaluate('CoffeeGame.audio.status');report.errors=errors;assert.equal(errors.length,0);
    fs.writeFileSync(out+'/browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify({fixtures:report.fixtures.length,screens:report.screens.length,performance:report.performance,clips:report.clips,filePlay:true,errors:errors.length},null,2));
}finally{socket?.close();browser.kill();server.close();}
