// Offline browser review of draft assets only; never opens or changes the game.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const out=path.resolve('.local-review/minimap-preparation');
const layouts=JSON.parse(fs.readFileSync('assets/minimap/route-layouts.json','utf8'));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-minimap-preview-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
    '--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket,id=0;const pending=new Map(),errors=[],report={offline:true,images:[],progress:[],mobile:{}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function send(method,params={}){const key=++id;return new Promise((resolve,reject)=>{
    pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));});}
async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;}
async function capture(selector,file){const clip=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()`);
    const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip});
    fs.writeFileSync(path.join(out,file),Buffer.from(result.data,'base64'));}
function expected(route,p){const ps=route.points.map(([u,v])=>[u*1200,v*1600]);
    const lengths=ps.slice(1).map((a,i)=>Math.hypot(a[0]-ps[i][0],a[1]-ps[i][1]));
    let target=lengths.reduce((a,c)=>a+c,0)*p,index=0;
    while(index<lengths.length-1&&target>lengths[index])target-=lengths[index++];
    return ps[index].map((v,k)=>(v+(ps[index+1][k]-v)*target/lengths[index])/[1200,1600][k]);}
try{
    const portFile=path.join(profile,'DevToolsActivePort');
    for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);
    assert.ok(fs.existsSync(portFile),'Headless Chrome did not start');
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
    const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){
        if(m.method==='Runtime.exceptionThrown')errors.push(m.params);return;}
        const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    await send('Page.enable');await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:pathToFileURL(path.join(out,'index.html')).href});
    let ready=false;
    for(let i=0;i<150;i++){
        ready=await evaluate(`document.readyState==='complete'&&document.images.length===5&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)`);
        if(ready)break;await sleep(50);}
    assert.ok(ready,'All five preview images load offline');
    report.images=await evaluate(`[...document.images].map(i=>({file:i.getAttribute('src'),width:i.naturalWidth,height:i.naturalHeight}))`);
    for(const [i,route]of layouts.routes.entries()){
        assert.equal(route.cumulativeProgress[0],0);assert.equal(route.cumulativeProgress.at(-1),1);
        assert.ok(route.cumulativeProgress.every((p,k,a)=>!k||p>a[k-1]));
        for(const progress of [0,.25,.5,.75,1]){
            const actual=await evaluate(`(()=>{const input=document.querySelector('[data-route="${i}"]');input.value=${progress*1000};input.dispatchEvent(new Event('input'));const panel=input.closest('article'),marker=panel.querySelector('.marker'),box=panel.querySelector('.map');return{uv:at(routes[${i}],${progress}),text:panel.querySelector('output').textContent,left:parseFloat(marker.style.left),top:parseFloat(marker.style.top),width:box.clientWidth,height:box.clientHeight}})()`);
            const uv=expected(route,progress);
            assert.ok(uv.every((v,k)=>Math.abs(v-actual.uv[k])<1e-8),'Correct aspect-aware arc-length interpolation');
            assert.ok(actual.left>=0&&actual.left<=actual.width&&actual.top>=0&&actual.top<=actual.height,'Marker stays in map bounds');
            assert.ok(actual.text.includes((progress*route.routeDurationSeconds).toFixed(1)));
            report.progress.push({route:route.id,progress,elapsedSeconds:progress*route.routeDurationSeconds});
        }
        await evaluate(`(()=>{const input=document.querySelector('[data-route="${i}"]');input.value=0;input.dispatchEvent(new Event('input'))})()`);
    }
    await capture('#complete','complete-map.png');
    await capture('.grid','four-routes.png');
    for(let i=0;i<4;i++)await capture('#route-'+(i+1),`route-0${i+1}.png`);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await evaluate(`dispatchEvent(new Event('resize'))`);
    report.mobile=await evaluate(`({width:innerWidth,documentWidth:document.documentElement.scrollWidth,images:[...document.images].every(i=>i.complete&&i.naturalWidth>0)})`);
    assert.ok(report.mobile.documentWidth<=390,'Review gallery has no horizontal overflow');
    await capture('#route-1','mobile-route-01.png');
    assert.equal(errors.length,0,'No preview JavaScript exceptions');
    report.errors=errors;
    fs.writeFileSync(path.join(out,'browser-check.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({images:report.images.length,progressChecks:report.progress.length,mobile:report.mobile,errors:errors.length,previews:out},null,2));
}finally{socket?.close();browser.kill();}
