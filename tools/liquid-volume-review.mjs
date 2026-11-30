// Offline side-by-side liquid review plus actual-force in-game captures.
// Usage: node tools/liquid-volume-review.mjs [--baseline previous-render.js]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-liquid-volume-'));
const demo = path.join(output, 'game'); fs.mkdirSync(demo);
for (const directory of ['js','css','assets']) fs.cpSync(path.join(root, directory), path.join(demo, directory), { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(demo, 'index.html'));
const arg = process.argv.indexOf('--baseline');
fs.writeFileSync(path.join(demo, 'before-render.js'), arg >= 0 ? fs.readFileSync(process.argv[arg + 1]) : execFileSync('git', ['show','HEAD:js/render.js'], { cwd: root }));
let gallery = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contained coffee review</title>
<style>body{margin:24px;background:#19130f;color:#e7d4b2;font:16px Georgia}h1{font-size:28px;font-weight:normal}p{line-height:1.5;max-width:1100px}label{display:inline-block;margin:5px 20px 10px 0}select,input{accent-color:#ad8656;font:inherit;background:#30251b;color:inherit;padding:5px}a{color:#e7bc7f}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}figure{margin:0;border:1px solid #65513c;background:#211a14}figcaption{padding:10px}canvas{width:100%;display:block}iframe{position:fixed;left:-10000px;width:900px;height:506px;border:0}@media(max-width:850px){.grid{grid-template-columns:1fr 1fr}}@media(max-width:500px){.grid{grid-template-columns:1fr}}</style>
<h1>Coffee contained inside the cup</h1><p>Compare neutral and eight directions at the same fill and slosh magnitude. These frozen diagnostic poses change only this temporary review copy; the game simulation is unchanged. Forward means the far rim / windshield; backward means the near rim / passenger. The surface should meet the inner wall, with a darker connected body beneath it.</p>
<label>Fill <input id="fill" type="range" min=".2" max="1" value="1" step=".05"><output id="fill-value"></output></label><label>Slosh <input id="angle" type="range" min=".1" max=".8" value=".35" step=".05"><output id="angle-value"></output></label><label>Route <select id="route"></select></label><label>Compare <select id="version"><option value="after">New volume</option><option value="before">Previous surface</option><option value="both">Before + after</option></select></label>
<p><a href="game/index.html" target="_blank">Play the temporary game copy</a> · <a href="screenshots.html">In-game screenshots from real forces</a></p><div id="grid" class="grid"></div><iframe id="source" title="Renderer source" src="game/index.html"></iframe>
<script>
const poses=[['Neutral',0,0],['Left',-1,0],['Right',1,0],['Forward',0,1],['Backward',0,-1],['Forward left',-1,1],['Forward right',1,1],['Backward left',-1,-1],['Backward right',1,-1]];
const byId=id=>document.getElementById(id);
byId('source').onload=async()=>{
 const win=byId('source').contentWindow,g=win.CoffeeGame,after=g.render;
 await Promise.all(Object.values(g.assets.images).concat(g.routes.art.flatMap(a=>[a.street,a.interior,a.cup])).map(im=>im.decode().catch(()=>{})));
 const script=win.document.createElement('script');script.src='before-render.js';await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;win.document.body.append(script)});const before=g.render;g.render=after;
 g.routes.levels.forEach((r,i)=>byId('route').add(new Option(r[0],i)));
 function pose(name,renderer=after){const p=poses.find(p=>p[0]===name),norm=Math.hypot(p[1],p[2])||1;g.render=renderer;g.main.start(+byId('route').value);g.ui.pause();win.document.getElementById('panel').hidden=true;Object.assign(g.state,{amount:+byId('fill').value,sloshX:p[1]/norm*+byId('angle').value,sloshZ:p[2]/norm*+byId('angle').value,motion:2});renderer.draw();return {name,sloshX:g.state.sloshX,sloshZ:g.state.sloshZ,amount:g.state.amount}}
 function render(){byId('grid').replaceChildren();byId('fill-value').value=Math.round(+byId('fill').value*100)+'%';byId('angle-value').value=Math.round(+byId('angle').value*180/Math.PI)+' degrees';for(const p of poses){for(const which of byId('version').value==='both'?['before','after']:[byId('version').value]){pose(p[0],which==='before'?before:after);const figure=document.createElement('figure'),caption=document.createElement('figcaption'),canvas=document.createElement('canvas');caption.textContent=p[0]+(byId('version').value==='both'?' / '+which:'');canvas.width=780;canvas.height=600;canvas.setAttribute('aria-label',p[0]+' coffee '+which);canvas.getContext('2d').drawImage(win.document.getElementById('c'),270,115,390,300,0,0,780,600);figure.append(caption,canvas);byId('grid').append(figure)}}g.render=after}
 for(const id of ['fill','angle','route','version'])byId(id).oninput=render;render();window.volumeReview={render,pose,ready:true};
};
</script></html>`;
// Local file frames have opaque origins in Chrome. Keep the gallery and the
// real game DOM in one document so double-clicking works without browser flags.
gallery = gallery.replace(/<iframe[^>]*><\/iframe>/, '')
    .replace('id="route"', 'id="review-route"').replaceAll("byId('route')", "byId('review-route')")
    .replace("['fill','angle','route','version']", "['fill','angle','review-route','version']")
    .replace("byId('source').onload=async()=>{", "window.addEventListener('load',async()=>{")
    .replace("const win=byId('source').contentWindow,g=win.CoffeeGame,after=g.render;", "const win=window,g=win.CoffeeGame,after=g.render;")
    .replace('};\n</script>', '});\n</script>')
    .replace('href="game/index.html"', 'href="index.html"').replace('href="screenshots.html"', 'href="../screenshots.html"');
const style = gallery.match(/<style>[\s\S]*?<\/style>/)[0].replace('body{', 'body{display:block!important;')
    .replace('</style>', '#cafe{display:none!important}#game{position:fixed!important;left:-10000px;width:900px!important}</style>');
const markup = gallery.match(/<h1>[\s\S]*?(?=<script>)/)[0];
const script = gallery.match(/<script>[\s\S]*?<\/script>/)[0];
const original = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
fs.writeFileSync(path.join(demo, 'compare.html'), original.replace('</head>', style + '</head>').replace('<body>', '<body>' + markup).replace('</body>', script + '</body>'));
fs.writeFileSync(path.join(output, 'index.html'), '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=game/compare.html"><title>Coffee volume review</title><a href="game/compare.html">Open comparison</a>');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
class CDP {
    id = 0; pending = new Map(); events = [];
    constructor(socket) { this.socket = socket; socket.addEventListener('message', e => { const m = JSON.parse(e.data); if (!m.id) return this.events.push(m); const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result); }); socket.addEventListener('close', () => { for (const p of this.pending.values()) p.reject(Error('Browser closed')); this.pending.clear(); }); }
    send(method, params = {}) { const id = ++this.id; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); try { this.socket.send(JSON.stringify({ id, method, params })); } catch (e) { this.pending.delete(id); reject(e); } }); }
    async evaluate(expression) { const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
}
const profile = path.join(output, 'profile');
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new','--disable-gpu','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--user-data-dir=' + profile,'about:blank'], { windowsHide: true, stdio: 'ignore' });
let c, stage = 'browser startup';
try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); }); c = new CDP(socket);
    for (const method of ['Page.enable','Runtime.enable','Network.enable']) await c.send(method);
    await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
    stage = 'gallery navigation';
    await c.send('Page.navigate', { url: pathToFileURL(path.join(output, 'index.html')).href });
    let ready = false;
    for (let i = 0; i < 150; i++) { ready = await c.evaluate('!!window.volumeReview?.ready'); if (ready) break; await sleep(100); }
    assert.ok(ready, 'offline gallery initialized'); stage = 'gallery screenshots';
    async function screenshot(name, full = false) {
        const height = full ? await c.evaluate('document.documentElement.scrollHeight') : 1000;
        const { data } = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(full ? { clip: { x: 0, y: 0, width: 1600, height, scale: 1 } } : {}) });
        fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
    }
    await screenshot('nine-directions', true);
    assert.equal(await c.evaluate("document.getElementById('review-route').options.length"),await c.evaluate('CoffeeGame.routes.levels.length'),'all route palettes selectable');
    const lastRoute = await c.evaluate('CoffeeGame.routes.levels.length - 1');
    await c.evaluate(`document.getElementById('review-route').value='${lastRoute}';volumeReview.render()`);
    assert.equal(await c.evaluate('CoffeeGame.state.level'),lastRoute,'route selector uses actual route artwork');
    await screenshot('night-directions',true);
    await c.evaluate("document.getElementById('review-route').value='0';volumeReview.render()");
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.ok(await c.evaluate('document.documentElement.scrollWidth<=innerWidth'),'comparison fits mobile width');
    await screenshot('mobile-comparison');
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.evaluate("document.getElementById('fill').value='.4';volumeReview.render()"); await screenshot('low-fill', true);
    await c.evaluate("document.getElementById('fill').value='1';document.getElementById('version').value='both';volumeReview.render()"); await screenshot('before-after', true);
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    stage = 'in-game captures';
    await c.send('Page.navigate', { url: pathToFileURL(path.join(demo, 'index.html')).href });
    for (let i = 0; i < 100; i++) { if (await c.evaluate("document.readyState==='complete'&&!!window.CoffeeGame?.main")) break; await sleep(100); }
    const captures = [];
    for (const [name, x, z] of [['neutral',0,0],['left',-1,0],['right',1,0],['forward',0,1],['backward',0,-1],['forward-left',-1,1],['forward-right',1,1],['backward-left',-1,-1],['backward-right',1,-1]]) {
        const observed = await c.evaluate(`(()=>{const g=CoffeeGame,s=g.state;g.main.start(0);s.next=s.nextTurn=Infinity;if(${z})s.event={kind:${z}>0?'BRAKE!':'FULL THROTTLE!',start:0,dur:1.6,force:${-z * 3.6}};if(${x})s.turn={kind:${x}>0?'LEFT TURN!':'RIGHT TURN!',start:0,dur:1.6,radius:12,intensity:1,direction:${-x}};for(let i=0;i<75;i++)g.physics.step(1/120);g.ui.pause();document.getElementById('panel').hidden=true;g.render.draw();return{x:s.sloshX,z:s.sloshZ,amount:s.amount,drops:s.drops.length}})()`);
        if (x) assert.equal(Math.sign(observed.x), x); if (z) assert.equal(Math.sign(observed.z), z);
        await screenshot('gameplay-' + name); captures.push({ name, ...observed });
    }
    fs.writeFileSync(path.join(output, 'observations.json'), JSON.stringify(captures, null, 2));
    fs.writeFileSync(path.join(output, 'screenshots.html'), '<!doctype html><meta charset="utf-8"><title>In-game liquid captures</title><style>body{background:#19130f;color:#e7d4b2;font:18px Georgia;margin:24px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}img{width:100%}figure{margin:0}</style><h1>In-game captures from actual force integration</h1><p><a style="color:inherit" href="index.html">Back to nine-direction comparison</a>. These frames use real driving/turn envelopes, then freeze the resulting liquid state.</p><div class="grid">' + captures.map(p => '<figure><figcaption>' + p.name + ' / ' + Math.round(p.amount * 100) + '%</figcaption><img src="gameplay-' + p.name + '.png" alt="' + p.name + ' coffee inside the jeepney"></figure>').join('') + '</div>');
    const errors = c.events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Network.loadingFailed' || e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    assert.deepEqual(errors, [], 'no offline console/resource errors');
    console.log('PASS: nine synthetic directions, low fill and before/after comparison; nine actual-force in-game captures; no console/resource errors.');
    console.log('Review demo:', path.join(output, 'index.html')); console.log('Screenshots:', output);
} catch (error) { console.error('Review failed during ' + stage + ':', error); if(c)console.error(JSON.stringify(c.events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed')));throw error; }
finally { if (c) c.socket.close(); browser.kill(); }
