// Real Chromium audio/transition review, without an autoplay-policy bypass.
// Uses an isolated profile and synthetic input gestures; never player saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.local-review/immersive-jeepney-audio');
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coffee-music-'));
const browser = spawn(process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
class CDP {
    id = 0; pending = new Map(); events = [];
    constructor(socket) {
        this.socket = socket;
        socket.addEventListener('message', e => {
            const m = JSON.parse(e.data);
            if (!m.id) return this.events.push(m);
            const p = this.pending.get(m.id); this.pending.delete(m.id);
            m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result);
        });
        socket.addEventListener('close', () => {
            for (const p of this.pending.values()) p.reject(Error('Browser connection closed'));
            this.pending.clear();
        });
    }
    send(method, params = {}) {
        const id = ++this.id, promise = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
        this.socket.send(JSON.stringify({ id, method, params })); return promise;
    }
    async evaluate(expression, userGesture = false) {
        const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
        if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
        return r.result.value;
    }
}
let c;
try {
 const portFile=path.join(profile,'DevToolsActivePort');
 for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>socket.addEventListener('open',r));c=new CDP(socket);
 await c.send('Page.enable'); await c.send('Runtime.enable');await c.send('Network.enable');
 await c.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await c.send('Page.navigate',{url:pathToFileURL(path.join(root,'index.html')).href});
 for(let i=0;i<100;i++){if(await c.evaluate('!!window.CoffeeGame?.main'))break;await sleep(100);}
 assert.equal(await c.evaluate('CoffeeGame.music.status.voices[0].paused'),true);
 await c.evaluate("document.dispatchEvent(new Event('pointerdown')); CoffeeGame.music.setVolume(35)",true);
 await sleep(1800);
 let s=await c.evaluate('CoffeeGame.music.status');assert.equal(s.voices[0].paused,false);assert.ok(s.voices[0].time>0);
 for(let i=0;i<4;i++){
 await c.evaluate('CoffeeGame.main.start('+i+')',true);await sleep(1500);
 s=await c.evaluate('CoffeeGame.music.status');assert.equal(s.scene,i+1);assert.equal(s.voices.length,1);assert.equal(s.voices[0].failed,false);assert.ok(s.voices[0].time>0);
 }
 await c.evaluate("CoffeeGame.state.state='pause'");await sleep(150);
 const t=await c.evaluate('CoffeeGame.music.status.voices[0].time');await sleep(300);
 assert.equal(await c.evaluate('CoffeeGame.music.status.voices[0].time'),t);
 await c.evaluate("CoffeeGame.state.state='play'");await sleep(300);assert.ok(await c.evaluate('CoffeeGame.music.status.voices[0].time')>t);
 await c.evaluate("CoffeeGame.state.t=CoffeeGame.routes.levels[3][1];CoffeeGame.state.amount=.8;CoffeeGame.endings.finish()");
 await sleep(3000);s=await c.evaluate('CoffeeGame.music.status');assert.equal(s.scene,5);assert.equal(s.voices.length,1);assert.ok(s.voices[0].time>0);
 await sleep(4000);const before=await c.evaluate('CoffeeGame.music.status.voices[0].time');
 await c.evaluate('CoffeeGame.state.save.best=[.8,.8,.8,.8];CoffeeGame.endings.showEnding()');await sleep(300);
 assert.ok(await c.evaluate('CoffeeGame.music.status.voices[0].time')>before);
 await c.evaluate('CoffeeGame.music.setVolume(0)');assert.equal(await c.evaluate('CoffeeGame.music.status.voices[0].volume'),0);
 assert.equal(await c.evaluate("document.getElementById('pauseBgmVolume').value"),'0');
 await c.evaluate('CoffeeGame.ui.showCafe()');await sleep(1500);assert.equal(await c.evaluate('CoffeeGame.music.status.scene'),0);
 await c.send('Page.reload');await sleep(1500);assert.equal(await c.evaluate('CoffeeGame.music.status.volume'),0);
 await c.evaluate("CoffeeGame.music.scene(2);document.dispatchEvent(new Event('pointerdown'));CoffeeGame.music.setVolume(35)",true);
 await sleep(1000);await c.evaluate("CoffeeGame.music.scene(3);CoffeeGame.music.scene(4);CoffeeGame.music.scene(4,true)",true);await sleep(1500);
 assert.equal(await c.evaluate('CoffeeGame.music.status.voices.length'),1);
 await c.evaluate("CoffeeGame.state.muted=true;CoffeeGame.ui.updateSound()");assert.equal(await c.evaluate('CoffeeGame.music.status.voices[0].volume'),0);
 await c.evaluate("CoffeeGame.state.muted=false;CoffeeGame.ui.updateSound();document.getElementById('pauseBgmVolume').value=42;document.getElementById('pauseBgmVolume').dispatchEvent(new Event('input'))");assert.equal(await c.evaluate("document.getElementById('menuBgmVolume').value"),'42');
 await c.evaluate("window.Audio=class extends Audio {set src(v){super.src='assets/audio/jeepney/missing-test.mp3'}get src(){return super.src}};CoffeeGame.music.scene(2)",true);await sleep(1600);
 assert.equal(await c.evaluate('CoffeeGame.music.status.voices[0].failed'),true);
 assert.equal(await c.evaluate('!!CoffeeGame.main'),true);
 console.log('PASS: offline file media, gesture unlock, six assignments, pause/resume, campus and ending continuity, mute/persistence, rapid changes');
} finally {if(c)await c.send('Browser.close').catch(()=>{});browser.kill();}
