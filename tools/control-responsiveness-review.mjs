// Isolated Chrome saves; native input events, actual renderer, file:// and HTTP.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const buildArg=process.argv.indexOf('--build');
const root=path.resolve(buildArg<0?'.':process.argv[buildArg+1]),out=path.join(root,'.local-review/control-responsiveness');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
    if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
    const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'};
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}/`;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-controls-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),pending=new Map(),errors=[],failed=[];let socket,id=0;
const report={checks:[],captures:[],fixtures:0};
function send(method,params={}){
    const n=++id;return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{pending.delete(n);reject(Error('Browser request timeout '+method));},30000);
        pending.set(n,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));
    });
}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(file='index.html',offline=false){
    const url=offline?pathToFileURL(path.join(root,file)).href:origin+file;
    await send('Page.navigate',{url});
    for(let i=0;i<200;i++){
        if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.routes.art.every(a=>CoffeeGame.assets.ready(a.interior)&&CoffeeGame.assets.ready(a.street))&&CoffeeGame.minimap.artworkReady`))return;
        await sleep(40);
    }throw Error('Page load timed out '+url);
}
async function key(value,down=true){await send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:value,code:value===' '?'Space':value.startsWith('Arrow')?value:'Key'+value.toUpperCase(),windowsVirtualKeyCode:value===' '?32:value.startsWith('Arrow')?{ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[value]:value.toUpperCase().charCodeAt(0)});}
async function capture(name){const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));report.captures.push(name+'.png');}
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-9,`${label}: ${a} / ${b}`);
const pose=()=>evaluate('({x:CoffeeGame.state.tiltX,z:CoffeeGame.state.tiltZ})');
const advance=n=>evaluate(`for(let i=0;i<${n};i++)CoffeeGame.physics.updateCoffee(1/120)`);
const start=()=>evaluate('CoffeeGame.main.start(3);CoffeeGame.state.next=CoffeeGame.state.nextTurn=Infinity;CoffeeGame.presentation.fit();document.activeElement?.blur()');
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile),'Chrome debugging available');
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(m.method==='Network.loadingFailed')failed.push(m.params);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push(m.params.response.url);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);
    report.browser=(await send('Browser.getVersion')).product;
    // Freeze only the test page clock; native listeners and renderers stay real.
    const hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.nativeFrame=requestAnimationFrame.bind(window);requestAnimationFrame=fn=>window.reviewFrame=fn;'});
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    const baseline=new Map();
    for(const version of buildArg<0?['before','current']:['current']){
        await load(version==='before'?'.local-review/checkpoints/before-control-responsiveness/files/index.html':'index.html');
        for(let level=0;level<4;level++)for(const style of ['retro','clean'])for(const light of [true,false]){
            const png=await evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(${level});g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${light});
                Object.assign(s,{t:11,amount:.65,tiltX:.3,tiltZ:-.2,sloshX:.11,sloshZ:-.16,ax:1.2,az:2.1,ay:.4,speed:12,dist:150,event:null,turn:null,bumpEvent:null,turnPrograms:[]});
                g.counterbalance.update(1/120);g.presentation.fit();g.render.draw();return document.getElementById('c').toDataURL()})()`);
            const tag=[level,style,light].join('-');if(version==='before')baseline.set(tag,png);else{if(buildArg<0)assert.equal(png,baseline.get(tag),'approved scene '+tag);assert.ok(png.startsWith('data:image/png'));report.fixtures++;}
        }
    }
    report.checks.push((buildArg<0?'16 pixel-identical':'16 rendered clean-export')+' fixed-state scenes: four routes, both 3D styles, lighting on/off');
    for(const offline of [true,false]){
        await load('index.html',offline);await start();
        await key('d');await advance(1);let p=await pose();near(p.z,-Math.PI/180*.64,'first-step keyboard response');near(p.x,0,'passenger basis');
        await key('d',false);await advance(120);assert.deepEqual(await pose(),p,'native keyboard release retention');
        await key('a');await advance(1);near((await pose()).z,0,'native immediate reversal');await key('a',false);
        await key('ArrowUp');await key('ArrowRight');await advance(1);p=await pose();near(Math.hypot(p.x,p.z),Math.PI/180*.64,'native normalized diagonal');
        await key('ArrowUp',false);await key('ArrowRight',false);
        await evaluate('Object.assign(CoffeeGame.state,{tiltX:.7,tiltZ:-.6})');await key(' ');await key(' ',false);await advance(1);p=await pose();assert.ok(Math.hypot(p.x,p.z)<Math.hypot(.7,.6));
        await advance(240);assert.deepEqual(await pose(),{x:0,z:0},'native Space centers');
        await key('p');assert.equal(await evaluate('CoffeeGame.state.state'),'pause');await key('p',false);
        await key('p');await key('p',false);assert.equal(await evaluate('CoffeeGame.state.state'),'play');
        await evaluate('CoffeeGame.render.draw()');await capture(offline?'desktop-offline':'desktop-http');
        report.checks.push((offline?'file://':'HTTP')+' native first-step keys, reversal, diagonals, release, Space, pause/resume and assets');
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true});await load('index.html',true);await start();
    await evaluate(`if(!CoffeeGame.presentation.status.controls)document.getElementById('gameControls').click();CoffeeGame.presentation.fit()`);
    const points=await evaluate(`['right','forward'].map((id,i)=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}})`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await advance(1);let p=await pose();
    near(Math.hypot(p.x,p.z),Math.PI/180*.64,'native multitouch speed');assert.ok(p.x>0&&p.z<0,'multitouch passenger basis');
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[points[1]]});await advance(1);let q=await pose();near(p.x,q.x,'independent finger release');assert.ok(q.z<p.z);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});p=await pose();await advance(120);assert.deepEqual(await pose(),p,'touch release retention');
    const center=await evaluate(`(()=>{const r=document.getElementById('centerCup').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:3}})()`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await advance(240);assert.deepEqual(await pose(),{x:0,z:0},'native Center cup');
    await evaluate('CoffeeGame.render.draw()');await capture('mobile-offline');
    report.checks.push('native mobile multitouch, independent release, angle retention and Center cup; emulated phone');
    // Restore the native frame clock and smoke-test the real story/audio/pause flow.
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});await load('index.html',true);
    await evaluate('CoffeeGame.story.enterRoute(0,true)');assert.equal(await evaluate('CoffeeGame.story.status.scene'),'opening');
    await sleep(120);near(await evaluate('CoffeeGame.state.t'),0,'story does not advance physics');
    await start();await evaluate('CoffeeGame.audio.unlock()');await sleep(700);assert.ok(await evaluate('CoffeeGame.state.t>0'));
    await key('p');await key('p',false);const paused=await evaluate('CoffeeGame.state.t');await sleep(150);near(await evaluate('CoffeeGame.state.t'),paused,'native pause freezes physics');
    report.audio=await evaluate('CoffeeGame.audio.status');assert.equal(report.audio.ambience.state,'ready');
    report.checks.push('native animation clock, opening story, audio readiness and pause');
    report.errors=errors;report.failed=failed;assert.equal(errors.length,0,'console errors');assert.equal(failed.length,0,'failed resources');
    fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{socket?.close();browser.kill();server.close();}
