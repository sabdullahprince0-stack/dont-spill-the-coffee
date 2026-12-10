// Historical comparison support for fresh Git clones. Playing needs no Git/Node.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
export const baselineRef='70507613a4232c7f66e82d97d5caa8c5e732dc6a';
export const snapshot='.local-review/checkpoints/before-map-driven-turns';
export function baselineOptions(){return fs.existsSync(snapshot+'/files/index.html')?{directory:snapshot+'/files'}:{ref:baselineRef};}
export function baselinePage(){
    if(fs.existsSync(snapshot+'/files/index.html'))return path.resolve(snapshot+'/files/index.html');
    const output=path.resolve('.local-review/baselines/lighting-'+baselineRef.slice(0,8));
    if(fs.existsSync(path.join(output,'index.html')))return path.join(output,'index.html');
    const files=execFileSync('git',['ls-tree','-r','--name-only',baselineRef],{encoding:'utf8'}).trim().split('\n')
        .filter(file=>file==='index.html'||/^(?:assets|js|css)\//.test(file));
    // Write the entry point last: a partial export is never mistaken for ready.
    files.sort((a,b)=>Number(a==='index.html')-Number(b==='index.html'));
    for(const file of files){const target=path.join(output,file);fs.mkdirSync(path.dirname(target),{recursive:true});
        fs.writeFileSync(target,execFileSync('git',['show',baselineRef+':'+file],{maxBuffer:32*1024*1024}));}
    return path.join(output,'index.html');
}
