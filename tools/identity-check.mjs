// Protect the complete pre-identity working tree, including all original art,
// story, action handlers and gameplay. No browser or mutation is needed here.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const folder='.local-review/checkpoints/before-visual-identity';
const snapshot=JSON.parse(fs.readFileSync(folder+'/checkpoint.json'));
const allowed=new Set(['index.html','js/panel-typography.js','tools/menu-review.mjs']);
let protectedFiles=0;
for(const [file,expected]of Object.entries(snapshot.hashes))if(!allowed.has(file)){
 assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),expected,file+' preserved');protectedFiles++;
}
const html=fs.readFileSync('index.html','utf8'),normal=s=>s.replaceAll('\r\n','\n');
assert.equal(normal(html).replace('    <link rel="stylesheet" href="css/identity.css">\n',''),normal(fs.readFileSync(folder+'/files/index.html','utf8')),'only new stylesheet link in entry point');
for(const m of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g))assert.ok(fs.existsSync(m[1]),m[1]);
const source=fs.readFileSync('js/panel-typography.js','utf8');
assert.ok(!/localStorage|game\.(?:physics|main|story|audio)\.[A-Za-z]+\s*\(/.test(source),'lettering has no gameplay/audio/storage actions');
assert.ok(source.includes('Do not observe typewriter dialogue'));
const report={protectedFiles,entryPaths:true,noNewGameplayActions:true,passed:true};
fs.mkdirSync('.local-review/visual-identity',{recursive:true});fs.writeFileSync('.local-review/visual-identity/preservation.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
