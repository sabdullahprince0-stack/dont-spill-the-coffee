// Focused cabin-framing review. All outputs stay under ignored .local-review/.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root=path.resolve('.'),out=path.resolve('.local-review/cabin-frame'),inspect=process.argv.includes('--inspect');
const previous='.local-review/checkpoints/before-cabin-frame-cleanup/files/index.html';
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}/`,profile=fs.mkdtempSync(path.join(os.tmpdir(),'coffee-cabin-frame-'));
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
let socket,id=0;const pending=new Map(),events=[],report={diagnosis:[],pairs:[],poses:[],preservation:[]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function send(method,params={}){const n=++id,p=new Promise((resolve,reject)=>pending.set(n,{resolve,reject}));socket.send(JSON.stringify({id:n,method,params}));return p;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(file){const url=file.startsWith('file:')?file:origin+file;await send('Page.navigate',{url});for(let i=0;i<150;i++){if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.CoffeeGame?.main&&CoffeeGame.routes.art.every(a=>CoffeeGame.assets.ready(a.interior)&&CoffeeGame.assets.ready(a.street))&&CoffeeGame.assets.ready(CoffeeGame.assets.images.font)`))return;await sleep(50);}throw Error('Game/assets load failed');}
function save(file,data){fs.writeFileSync(path.join(out,file),Buffer.from(data.split('base64,')[1],'base64'));}
try{
    const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);assert.ok(fs.existsSync(portFile));
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(!m.id){events.push(m);return;}const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);});
    socket.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Chrome closed'));pending.clear();});
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve);socket.addEventListener('error',reject);});
    for(const m of ['Page.enable','Runtime.enable','Network.enable'])await send(m);
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`requestAnimationFrame=fn=>window.reviewFrame=fn;window.seed=123;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};`});
    const before=new Map(),beforeLayers=new Map(),beforeCups=new Map();
    for(const version of inspect?['before']:['before','after']){
        await load(version==='before'?previous:'index.html');
        for(let route=0;route<4;route++){
            const raw=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(${route});const image=g.routes.imageFor('interior'),layer=g.sideInterior.layerFor(image),c=layer.getContext('2d'),pixels=c.getImageData(0,0,900,506).data;
                const src=document.createElement('canvas');src.width=900;src.height=506;const p=src.getContext('2d');p.drawImage(image,0,0,900,506);const original=p.getImageData(0,0,900,506).data;
                let holes=0;const rows=[];for(let y=0;y<100;y++){let missing=0;for(let x=0;x<900;x++)if(pixels[(y*900+x)*4+3]<255)missing++;if(y<74)holes+=missing;if(missing)rows.push({y,missing});}
                const sourceRows=[];for(let y=0;y<120;y++){let n=0;for(let x=0;x<900;x++)if(original[(y*900+x)*4+3]<255)n++;if(n)sourceRows.push({y,n});}
                const roof=document.createElement('canvas');roof.width=900;roof.height=180;roof.getContext('2d').drawImage(layer,0,0,900,90,0,0,900,180);
                return{layer:layer.toDataURL(),roof:roof.toDataURL(),holes,rows,sourceRows,source:image.src};})()`);
            save(`route-${route+1}-${version}-layer.png`,raw.layer);save(`route-${route+1}-${version}-roof.png`,raw.roof);
            report.diagnosis.push({route,version,holes:raw.holes,rows:raw.rows,sourceRows:raw.sourceRows,source:raw.source});
            if(inspect)continue;
            if(version==='before')beforeLayers.set(route,raw.layer);
            else{
                assert.equal(raw.holes,0,'fully opaque roof band on every route');
                const preserved=await evaluate(`(async()=>{const images=await Promise.all([${JSON.stringify(beforeLayers.get(route))},${JSON.stringify(raw.layer)}].map(async src=>{const im=new Image();im.src=src;await im.decode();return im}));
                    const c=document.createElement('canvas');c.width=900;c.height=506;const x=c.getContext('2d');x.drawImage(images[0],0,0);const a=x.getImageData(0,0,900,506).data;
                    x.clearRect(0,0,900,506);x.drawImage(images[1],0,0);const b=x.getImageData(0,0,900,506).data;
                    let wallDifferences=0,opaqueWallDifferences=0,originalOpaqueDifferences=0,maxDelta=0,alphaDifferences=0;const rows={};for(let i=0;i<a.length;i++){
                        if(i>=900*74*4&&a[i]!==b[i]){wallDifferences++;const y=Math.floor(i/(900*4));rows[y]=(rows[y]||0)+1;maxDelta=Math.max(maxDelta,Math.abs(a[i]-b[i]));if(i%4===3)alphaDifferences++;if(a[Math.floor(i/4)*4+3]===255)opaqueWallDifferences++;}
                        if(i<900*74*4&&a[Math.floor(i/4)*4+3]===255&&a[i]!==b[i])originalOpaqueDifferences++;
                    }return{wallDifferences,opaqueWallDifferences,originalOpaqueDifferences,maxDelta,alphaDifferences,rows};})()`);
                fs.writeFileSync(path.join(out,`preservation-route-${route+1}.json`),JSON.stringify(preserved,null,2));
                // Readback/unpremultiplication can differ by one RGB unit at
                // translucent raster edges. Require exact alpha and opaque paint.
                assert.equal(preserved.alphaDifferences,0,'window opening alpha unchanged');
                assert.equal(preserved.opaqueWallDifferences,0,'opaque wall/bench paint unchanged');
                assert.ok(preserved.maxDelta<=1,'only 8-bit rounding at translucent edges');
                assert.equal(preserved.originalOpaqueDifferences,0,'existing opaque roof paint/lamp unchanged');
                report.preservation.push({route,...preserved});
            }
            const poses=await evaluate(`(()=>{const g=CoffeeGame,c=document.createElement('canvas');c.width=900;c.height=506;const x=c.getContext('2d'),rows=[];
                for(const lighting of [false,true]){g.lighting.setEnabled(lighting);for(const dx of [-1.1,1.1])for(const dy of [-3.36,3.36])for(const roll of [-.0075,.0075]){
                    x.clearRect(0,0,900,506);x.save();x.translate(450+dx,253+dy);x.rotate(roll);x.scale(1.017,1.017);x.translate(-450,-253);
                    g.lighting.drawCabin(x,g.routes.imageFor('interior'));x.restore();const pixels=x.getImageData(0,0,900,56).data;let gaps=0,topGaps=0;
                    for(let i=3;i<pixels.length;i+=4)if(pixels[i]<255){gaps++;if(i<900*16*4)topGaps++;}rows.push({lighting,dx,dy,roll,gaps,topGaps});
                }}return rows;})()`);
            if(version==='after')for(const pose of poses)assert.equal(pose.gaps,0,'roof/corners covered at maximum combined camera bounds');
            report.poses.push({route,version,poses});
            for(const style of ['clean','retro'])for(const lighting of [false,true]){
                const rendered=await evaluate(`(()=>{const g=CoffeeGame;g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${lighting});
                    Object.assign(g.state,{t:1.2,amount:.86,tiltX:.12,tiltZ:.22,sloshX:.05,sloshZ:-.12,az:2.4,ax:.3,next:Infinity,nextTurn:Infinity,event:null,turn:null});
                    g.render.scenery.scroll=320/.58;for(let i=0;i<90;i++)g.counterbalance.update(1/120);g.render.draw();return{scene:document.getElementById('c').toDataURL(),cup:g.cup3dBridge.renderer.canvas.toDataURL()}})()`);
                const image=rendered.scene;
                const key=`route-${route+1}-${style}-${lighting?'on':'off'}`,file=key+'-'+version+'.png';save(file,image);
                if(version==='before'){before.set(key,image);beforeCups.set(key,rendered.cup);}else{
                    assert.equal(rendered.cup,beforeCups.get(key),'Clean/Retro cup pixels unchanged');
                    assert.notEqual(image,before.get(key),'roof repair visible');
                    const bodyDifferences=await evaluate(`(async()=>{const images=await Promise.all([${JSON.stringify(before.get(key))},${JSON.stringify(image)}].map(async src=>{const im=new Image();im.src=src;await im.decode();return im}));
                        const c=document.createElement('canvas');c.width=900;c.height=506;const x=c.getContext('2d');x.drawImage(images[0],0,0);const a=x.getImageData(0,100,900,406).data;
                        x.clearRect(0,0,900,506);x.drawImage(images[1],0,0);const b=x.getImageData(0,100,900,406).data;let channels=0,maxDelta=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i]){channels++;maxDelta=Math.max(maxDelta,Math.abs(a[i]-b[i]));}return{channels,maxDelta};})()`);
                    assert.ok(bodyDifferences.maxDelta<=1,'lower scene unchanged within one raster rounding unit');
                    report.pairs.push({route,style,lighting,before:key+'-before.png',after:file,bodyDifferences,cupIdentical:true});
                }
            }
        }
    }
    if(!inspect){
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        for(const style of ['clean','retro'])for(const on of [false,true]){
            await evaluate(`CoffeeGame.main.start(0);CoffeeGame.cup3dBridge.setStyle('${style}');CoffeeGame.lighting.setEnabled(${on});CoffeeGame.render.draw()`);
            assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
            const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,`mobile-${style}-${on?'on':'off'}.png`),Buffer.from(shot.data,'base64'));
        }
        await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
        await load(pathToFileURL(path.join(root,'index.html')).href);
        for(const style of ['clean','retro'])for(const on of [false,true]){
            const status=await evaluate(`(()=>{const g=CoffeeGame;g.main.start(0);g.cup3dBridge.setStyle('${style}');g.lighting.setEnabled(${on});g.render.draw();return g.cup3dBridge.status})()`);
            assert.equal(status.failed,false);assert.equal(status.active,true);
        }
        report.offline=true;report.mobile=true;
    }
    report.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||e.method==='Runtime.consoleAPICalled'&&e.params.type==='error'||e.method==='Network.responseReceived'&&e.params.response.status>=400);assert.deepEqual(report.errors,[]);
    fs.writeFileSync(path.join(out,inspect?'diagnosis.json':'observations.json'),JSON.stringify(report,null,2));
    if(!inspect){
        const names=['The Neighborhood','City Traffic','Highway Madness','The Final Delivery'];
        fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Cabin upper frame cleanup</title><style>body{max-width:1300px;margin:24px auto;padding:0 20px;background:#211b17;color:#ead7b8;font:16px/1.5 Georgia}a{color:#c5dfce}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}figure{margin:12px 0}img{width:100%}.roof{background:repeating-conic-gradient(#654b64 0% 25%,#352c35 0% 50%) 0/16px 16px}@media(max-width:700px){.pair{grid-template-columns:1fr}}</style><h1>Cabin upper frame cleanup</h1><p><a href="../../index.html">Play root game</a> · <a href="../../docs/cabin-frame-cleanup.md">Diagnosis, validation and recovery</a></p><p>Before is the manually approved lighting build. Matching poses, light positions, scenery and controls; only the upper cabin material coverage changes. No source artwork is replaced.</p>${names.map((name,i)=>`<h2>${name} · roof detail (2×)</h2><div class="pair"><figure><figcaption>Before · checkerboard reveals the roof leaks</figcaption><img class="roof" src="route-${i+1}-before-roof.png"></figure><figure><figcaption>After · continuous roof coverage</figcaption><img class="roof" src="route-${i+1}-after-roof.png"></figure></div>`).join('')}${report.pairs.map(p=>`<h2>${names[p.route]} · ${p.style} · Lighting ${p.lighting?'On':'Off'}</h2><div class="pair"><figure><figcaption>Before</figcaption><img src="${p.before}"></figure><figure><figcaption>After</figcaption><img src="${p.after}"></figure></div>`).join('')}`);
    }
    console.log('PASS:',inspect?'roof/source alpha diagnosis':report.pairs.length+' full-frame before/after comparisons; all routes, cups and lighting modes',out);
}finally{if(socket?.readyState===WebSocket.OPEN){await send('Browser.close').catch(()=>{});socket.close();}browser.kill();await new Promise(r=>server.close(r));}
