// Draft assets only. No game imports, simulation writes or gameplay RNG calls.
// Run after tools/prepare-minimap.py; previews stay in ignored .local-review/.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const root=path.resolve('.'), assets=path.join(root,'assets/minimap');
const out=path.join(root,'.local-review/minimap-preparation');
fs.mkdirSync(out,{recursive:true});
const source=JSON.parse(fs.readFileSync(path.join(assets,'source.json'),'utf8'));
const {worldBounds:b,width:W,height:H}=source.projection;
const norm=([x,y])=>[(x-b.left)/(b.right-b.left),(b.top-y)/(b.top-b.bottom)];
const world=([u,v])=>[b.left+u*(b.right-b.left),b.top-v*(b.top-b.bottom)];
const rounded=p=>p.map(v=>+v.toFixed(8));
const road=source.objects.find(o=>o.name==='Roads');
const mean=(a,c)=>a.map((v,i)=>(v+c[i])/2).slice(0,2);
// Follow the middle of the model's existing curved road strips, without splines
// that could cut corners or leave a narrow two-unit road.
function strip(indices,start){
    const result=[];let last=start;
    for(const index of indices){const p=road.faces[index].vertices.map(i=>road.vertices[i]);
        const ends=[mean(p[0],p[1]),mean(p[2],p[3])];
        if(Math.hypot(...ends[1].map((v,i)=>v-last[i]))<Math.hypot(...ends[0].map((v,i)=>v-last[i])))ends.reverse();
        result.push(...ends);last=ends[1];}
    return result;
}
const arc=(a,z)=>Array.from({length:25},(_,i)=>{
    const angle=a+(z-a)*i/24;return[95+9.75*Math.cos(angle),32.7+9.75*Math.sin(angle)];});
const definitions=[
    {id:'neighborhood',name:'The Neighborhood',seconds:32,color:'#e4be70',
        description:'A local-street loop through the western blocks and lower bend.',
        startLabel:'Neighborhood departure',endLabel:'Southern connector',
        points:[[-39.9,36],[-39.9,20],...strip(Array.from({length:10},(_,i)=>21+i),[-39.9,20]),
            [-15,0],[11,0],[11,-15],[35,-15],...strip([13,12,11,10,9,8,7],[35,-15]),[40.3,-69.9],[56,-69.9]]},
    {id:'city',name:'City Traffic',seconds:38,color:'#cf8e68',
        description:'An urban block loop, junctions and a roundabout exit to the north.',
        startLabel:'Northern city entry',endLabel:'City exit',
        points:[[28.65,124],[28.65,78.45],[-4.6,78.45],[-4.35,43.67],[17,44.1],[28.65,44.1],[28.65,32.55],
            [85.25,32.7],...arc(Math.PI,Math.PI/2),[95,125]]},
    {id:'highway',name:'Highway Madness',seconds:48,color:'#b4c08b',
        description:'A long, uninterrupted run along the model’s main arterial road.',
        startLabel:'Southern highway entry',endLabel:'Northern highway exit',
        points:[[-15,-225],[-15,-12]]},
    {id:'final-delivery',name:'The Final Delivery',seconds:55,color:'#9cbfc4',
        description:'The southern approach, lower bend and roundabout arc toward the eastern delivery stop.',
        startLabel:'Southern approach',endLabel:'Proposed delivery stop',
        points:[[56,-69.9],[60.5,-69.9],...strip(Array.from({length:9},(_,i)=>80+i),[60.5,-69.9]),
            [95,22.95],...arc(-Math.PI/2,0),[198,32.7]]}
];

function cumulative(points){const result=[0];for(let i=1;i<points.length;i++)
    result.push(result.at(-1)+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));
    return result.map(v=>v/result.at(-1));}
const routes=definitions.map((d,index)=>{
    const points=d.points.filter((p,i,a)=>!i||Math.hypot(...p.map((v,k)=>v-a[i-1][k]))>1e-5).map(p=>rounded(norm(p)));
    assert.ok(points.every(p=>p.every(n=>n>=0&&n<=1)));
    // Arc length uses image aspect ratio, not raw UV distance (portrait export).
    const fractions=cumulative(points.map(p=>[p[0]*W,p[1]*H]));
    return {id:d.id,campaignIndex:index,sourceRouteId:[1,2,5,6][index],name:d.name,
        routeDurationSeconds:d.seconds,color:d.color,description:d.description,
        start:{label:d.startLabel,uv:points[0]},destination:{label:d.endLabel,uv:points.at(-1)},
        points,cumulativeProgress:fractions.map(v=>+v.toFixed(10))};
});

// Validate exported triangle footprints, including every Road material object.
// Vertical faces project to zero area and are excluded; horizontal roof/base
// triangles cover the full building footprint, including nonrectangular meshes.
const area=([a,c,d])=>(c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0]);
const roads=[],obstacles=[];
for(const object of source.objects)for(const face of object.triangles){
    const p=face.vertices.map(i=>object.vertices[i].slice(0,2));if(Math.abs(area(p))<1e-7)continue;
    const item={p,name:object.name,min:p[0].map((_,i)=>Math.min(...p.map(q=>q[i]))),max:p[0].map((_,i)=>Math.max(...p.map(q=>q[i])))};
    if(face.material==='Road')roads.push(item);
    else if(object.building||object.name==='Roads')obstacles.push(item);
}
function contains(p,t){if(p.some((v,i)=>v<t.min[i]-1e-7||v>t.max[i]+1e-7))return false;
    const signs=t.p.map((a,i)=>{const c=t.p[(i+1)%3];return(c[0]-a[0])*(p[1]-a[1])-(c[1]-a[1])*(p[0]-a[0]);});
    return signs.every(n=>n>=-1e-7)||signs.every(n=>n<=1e-7);}
const roadAt=p=>roads.some(t=>contains(p,t));
const obstacleAt=p=>obstacles.find(t=>contains(p,t));
const cross=(a,c)=>a[0]*c[1]-a[1]*c[0],sub=(a,c)=>a.map((v,k)=>v-c[k]);
// Exact centerline coverage: clip each segment to every road triangle, then
// require the union of those parameter intervals to cover the whole segment.
function interval(a,c,t){let lo=0,hi=1;const sign=Math.sign(area(t.p));
    for(let i=0;i<3;i++){const edge=sub(t.p[(i+1)%3],t.p[i]);
        const start=cross(edge,sub(a,t.p[i]))*sign,change=cross(edge,sub(c,a))*sign;
        if(Math.abs(change)<1e-10){if(start< -1e-8)return null;continue;}
        const hit=-start/change;if(change>0)lo=Math.max(lo,hit);else hi=Math.min(hi,hit);
        if(lo>hi+1e-8)return null;}
    return[lo,hi];}
function covered(a,c){const spans=roads.map(t=>interval(a,c,t)).filter(Boolean).sort((x,y)=>x[0]-y[0]);
    let end=0;for(const [lo,hi]of spans){if(lo>end+1e-6)return false;end=Math.max(end,hi);}
    return end>=1-1e-6;}
function pointDistance(p,a,c){const d=sub(c,a),length=d[0]**2+d[1]**2;
    const u=length?Math.max(0,Math.min(1,sub(p,a).reduce((n,v,k)=>n+v*d[k],0)/length)):0;
    return Math.hypot(...p.map((v,k)=>v-a[k]-d[k]*u));}
function obstacleDistance(a,c,t){if(interval(a,c,t))return 0;let distance=Infinity;
    for(let i=0;i<3;i++){const p=t.p[i],q=t.p[(i+1)%3];
        distance=Math.min(distance,pointDistance(a,p,q),pointDistance(c,p,q),pointDistance(p,a,c),pointDistance(q,a,c));}
    return distance;}
const clearance=.62, spacing=.05, checks=[];
for(const route of routes){
    const ps=route.points.map(world);let samples=0,offRoad=0,blocked=0,uncoveredSegments=0,minObstacleClearance=Infinity;const failures=[];
    for(let i=1;i<ps.length;i++){
        const a=ps[i-1],c=ps[i],length=Math.hypot(c[0]-a[0],c[1]-a[1]);
        if(!covered(a,c))uncoveredSegments++;
        for(const obstacle of obstacles)minObstacleClearance=Math.min(minObstacleClearance,obstacleDistance(a,c,obstacle));
        for(let j=0,n=Math.ceil(length/spacing);j<=n;j++){
            const center=a.map((v,k)=>v+(c[k]-v)*j/n);samples++;
            // Include the stroke corridor, not only the mathematical centerline.
            for(let k=-1;k<16;k++){
                const p=k<0?center:center.map((v,d)=>v+clearance*(d?Math.sin(k*Math.PI/8):Math.cos(k*Math.PI/8)));
                const badRoad=!roadAt(p),obstacle=obstacleAt(p);
                if(badRoad)offRoad++;if(obstacle)blocked++;
                if((badRoad||obstacle)&&failures.length<8)failures.push({segment:i-1,p:rounded(p),offRoad:badRoad,obstacle:obstacle?.name});
            }
        }
    }
    checks.push({id:route.id,centerSamples:samples,corridorSamples:samples*17,offRoad,blocked,
        uncoveredSegments,minObstacleClearance:+minObstacleClearance.toFixed(6),failures});
}
const validation={status:'draft',sourceSha256:source.sourceSha256,roadObjects:[...new Set(roads.map(t=>t.name))],
    buildingObjects:source.objects.filter(o=>o.building).length,obstacleTriangles:obstacles.length,
    modelSpaceSampleSpacing:spacing,modelSpaceStrokeClearance:clearance,
    note:'Model-space clearance only; no conversion to gameplay metres.',routes:checks};
fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify(validation,null,2)+'\n');
for(const result of checks){assert.equal(result.offRoad+result.blocked+result.uncoveredSegments,0,JSON.stringify(result));
    assert.ok(result.minObstacleClearance>=clearance,JSON.stringify(result));}

const transitions=routes.slice(1).map((r,i)=>({from:routes[i].id,to:r.id,
    destination:routes[i].destination.uv,start:r.start.uv,
    connected:routes[i].destination.uv.every((v,k)=>Math.abs(v-r.start.uv[k])<1e-6)}));
for(const route of routes){const ps=route.points.map(p=>[p[0]*W,p[1]*H]);
    const lo=[0,1].map(k=>Math.min(...ps.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...ps.map(p=>p[k])));
    const pad=route.id==='highway'?24:42;
    route.crop=[lo[0]-pad,lo[1]-pad,Math.max(hi[0]-lo[0]+pad*2,route.id==='highway'?96:180),Math.max(hi[1]-lo[1]+pad*2,160)];
    route.crop[0]=(lo[0]+hi[0]-route.crop[2])/2;
    if(route.id==='highway')route.followWidth=220;
}
const layouts={schemaVersion:1,status:'visual-layout-approved-hud-awaiting-playtest',baseline:'70507613a4232c7f66e82d97d5caa8c5e732dc6a',
    map:'map-overhead.png',sourceSha256:source.sourceSha256,projection:source.projection,
    coordinates:'UV in [0,1], origin top-left, u right, v down; shared complete-map projection.',
    progression:{basis:'clamp(sim.t / CoffeeGame.routes.levels[sim.level][1], 0, 1)',
        interpolation:'Find the cumulativeProgress interval; linearly interpolate its adjacent UV points.',
        note:'Presentation-only journey progress. Never interpret model units as gameplay metres. No dependence on motion preference, scenery scroll or RNG.'},
    note:'Approved individual layouts; consecutive campaign endpoints are disconnected and preserved. Not surveyed geography or event/turn predictions.',transitions,routes};
fs.writeFileSync(path.join(assets,'route-layouts.json'),JSON.stringify(layouts,null,2)+'\n');
fs.writeFileSync(path.join(root,'js/minimap-data.js'),`// Generated by tools/build-minimap-previews.mjs; classic script for file://.\n(function(game){'use strict';game.minimapData=${JSON.stringify({width:W,height:H,map:'assets/minimap/map-overhead.png',routes})};})(window.CoffeeGame);\n`);
fs.writeFileSync(path.join(out,'route-connectivity.json'),JSON.stringify({continuous:false,transitions,endpointsModified:false},null,2)+'\n');

const bitmap=fs.readFileSync(path.join(assets,'map-overhead.png')).toString('base64');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const pixels=route=>route.points.map(p=>[p[0]*W,p[1]*H]);
function overlay(route,labels=false){const ps=pixels(route),a=ps[0],z=ps.at(-1),color=route.color;
    // Route 01's destination and Route 04's start share a connector. Give the
    // overview one combined label instead of placing two labels on each other.
    const sharedStart=labels&&route.campaignIndex===3,sharedDestination=labels&&route.campaignIndex===0;
    return `<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#251d16" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
${sharedStart?'':`<circle cx="${a[0]}" cy="${a[1]}" r="9" fill="#272018" stroke="${color}" stroke-width="3"/>
<circle cx="${a[0]}" cy="${a[1]}" r="3" fill="${color}"/>`}
<path d="M ${z[0]} ${z[1]-11} l 11 11 -11 11 -11 -11 Z" fill="${color}" stroke="#272018" stroke-width="2.5"/>
${sharedDestination?`<circle cx="${z[0]}" cy="${z[1]}" r="5" fill="${routes[3].color}" stroke="#272018" stroke-width="1.5"/>`:''}
${labels?[[a,sharedStart?'':'S'+(route.campaignIndex+1)],[z,sharedDestination?'D1 / S4':'D'+(route.campaignIndex+1)]].filter(([,t])=>t).map(([p,t])=>`<text x="${p[0]+18}" y="${p[1]+7}" fill="${color}" stroke="#272018" stroke-width="3" paint-order="stroke" font-family="Georgia,serif" font-size="24">${t}</text>`).join(''):''}`;
}
function svg(selected,crop,labels=false){return `<svg xmlns="http://www.w3.org/2000/svg" width="${crop[2]}" height="${crop[3]}" viewBox="${crop.join(' ')}" role="img" aria-label="${esc(selected.length===1?selected[0].name:'Complete road network with all four proposed routes')}">
<image href="data:image/png;base64,${bitmap}" width="${W}" height="${H}"/>
${selected.map(r=>overlay(r,labels)).join('\n')}</svg>`;}
fs.writeFileSync(path.join(out,'complete-map.svg'),svg(routes,[0,0,W,H],true));
const crops=[];
for(const route of routes){const ps=pixels(route),lo=[0,1].map(k=>Math.min(...ps.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...ps.map(p=>p[k])));
    const crop=route.crop;crops.push(crop);
    // Preview is cropped; stored UV coordinates always refer to the full map.
    const preview=svg([route],crop);
    fs.writeFileSync(path.join(out,route.id+'.svg'),preview);
}
const card=(route,i)=>`<article id="route-${i+1}" style="--accent:${route.color}"><div class="eyebrow">ROUTE 0${i+1} / DRAFT LAYOUT</div><h2>${route.name}</h2><p>${route.description}</p><div class="map"><img src="${route.id}.svg" alt="Highlighted ${route.name} path, circular start and diamond destination"/></div><div class="legend"><span>◉ ${route.start.label}</span><span>◆ ${route.destination.label}</span></div><p class="small">${route.routeDurationSeconds} s journey · checked road corridor · no building intersections</p><div class="scrub"><label>Journey progress <input type="range" min="0" max="1000" value="0" data-route="${i}"></label><output>0% · 0.0 / ${route.routeDurationSeconds} s</output></div><p class="small coords">Start UV ${route.start.uv.map(v=>v.toFixed(4)).join(', ')} · Destination UV ${route.destination.uv.map(v=>v.toFixed(4)).join(', ')}</p></article>`;
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Don't Spill the Coffee! — Minimap route review</title><style>
*{box-sizing:border-box}body{margin:0;background:#211c17;color:#ead9bb;font:16px/1.55 Georgia,serif}main{max-width:1440px;margin:auto;padding:40px 32px}header{border-bottom:1px solid #6f5b41;padding-bottom:24px;margin-bottom:28px}.eyebrow{font:12px/1.5 monospace;letter-spacing:.18em;color:#c5a777}h1{font-weight:400;font-size:38px;line-height:1.15;margin:12px 0}h2{font-size:26px;font-weight:400;margin:8px 0}p{color:#c5b498;margin:8px 0 16px}a{color:#e4be70}nav{display:flex;gap:20px;flex-wrap:wrap}.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px}article,.overview{background:#2a241d;border:1px solid #6f5b41;padding:24px}article{border-top:3px solid var(--accent)}.overview{margin-bottom:28px}.overview-layout{display:grid;grid-template-columns:minmax(320px,680px) 1fr;gap:32px}.map{background:#30291f;position:relative;border:1px solid #564735;display:grid;place-items:center;height:520px}.map img{width:100%;height:100%;object-fit:contain;min-height:0}.overview .map{height:850px}.legend{display:flex;gap:18px;flex-wrap:wrap;color:var(--accent,#ddc18d);font-size:13px;margin-top:14px}.small{font-size:12px;color:#bba889}.key{padding:14px 0;border-bottom:1px solid #564735}.key b{font-weight:400}.swatch{display:inline-block;width:26px;height:3px;margin-right:10px;vertical-align:middle}.scrub{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;font-size:13px}.scrub label{display:flex;align-items:center;gap:10px}input{accent-color:var(--accent);max-width:160px}.marker{position:absolute;width:11px;height:11px;border:2px solid #f6e4c3;background:#33251a;border-radius:50%;box-shadow:0 0 0 2px #241b14;pointer-events:none;transform:translate(-50%,-50%)}.coords{margin-bottom:0}footer{padding-top:30px;font-size:13px;color:#bba889}@media(max-width:760px){main{padding:24px 12px}.grid,.overview-layout{grid-template-columns:1fr}.overview .map{height:650px}.map{height:500px}h1{font-size:29px}article,.overview{padding:16px}}
</style><main><header><div class="eyebrow">DON'T SPILL THE COFFEE! / MAP PREPARATION</div><h1>Four roads to a coffee delivery.</h1><p>Existing Blender city · warm, muted export · proposed route layouts for visual approval</p><nav><a href="#complete">Complete map</a>${routes.map((r,i)=>`<a href="#route-${i+1}">0${i+1} ${r.name}</a>`).join('')}</nav></header><section class="overview" id="complete"><div class="eyebrow">COMPLETE NETWORK / ORIGINAL GEOMETRY</div><h2>The full map</h2><div class="overview-layout"><div class="map"><img src="complete-map.svg" alt="Complete map with four highlighted routes and labeled starts and destinations"></div><aside><p>All road meshes and surrounding buildings are retained. Route lines follow existing road surfaces; the roundabout island and building footprints are excluded.</p>${routes.map((r,i)=>`<div class="key"><span class="swatch" style="background:${r.color}"></span><b>0${i+1} ${r.name}</b><p class="small">${r.description}</p></div>`).join('')}<div class="legend"><span>◉ Start / S</span><span>◆ Destination / D</span></div><p class="small">Endpoint labels are proposals for this review. The model contains no surveyed campus or street names.</p><p class="small">Use each route's slider to inspect a marker at normalized journey progress. The slider represents simulation time divided by route duration. It is a preview only.</p><p><a href="../../assets/minimap/map-overhead.png">Unmarked full-resolution map</a></p></aside></div></section><div class="grid">${routes.map(card).join('')}</div><footer>Draft layouts awaiting manual approval. No HUD integration or gameplay changes. Original Blender source preserved. Coordinates use a common top-left UV projection; model units are not gameplay metres.</footer></main><script>
const routes=${JSON.stringify(routes)},crops=${JSON.stringify(crops)};
function at(route,p){let i=1;while(i<route.cumulativeProgress.length-1&&route.cumulativeProgress[i]<p)i++;const a=route.cumulativeProgress[i-1],b=route.cumulativeProgress[i],u=(p-a)/(b-a);return route.points[i-1].map((v,k)=>v+(route.points[i][k]-v)*u)}
function update(input){const i=+input.dataset.route,r=routes[i],p=input.value/1000,article=input.closest('article'),map=article.querySelector('.map'),crop=crops[i],uv=at(r,p);let marker=map.querySelector('.marker');if(!marker){marker=document.createElement('span');marker.className='marker';map.append(marker)}const scale=Math.min(map.clientWidth/crop[2],map.clientHeight/crop[3]);marker.style.left=((map.clientWidth-crop[2]*scale)/2+(uv[0]*1200-crop[0])*scale)+'px';marker.style.top=((map.clientHeight-crop[3]*scale)/2+(uv[1]*1600-crop[1])*scale)+'px';article.querySelector('output').textContent=Math.round(p*100)+'% · '+(p*r.routeDurationSeconds).toFixed(1)+' / '+r.routeDurationSeconds+' s'}
document.querySelectorAll('input').forEach(input=>{input.addEventListener('input',()=>update(input));update(input)});addEventListener('resize',()=>document.querySelectorAll('input').forEach(update));
</script></html>`;
fs.writeFileSync(path.join(out,'index.html'),html);
const imageHash=crypto.createHash('sha256').update(Buffer.from(bitmap,'base64')).digest('hex');
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({sourceSha256:source.sourceSha256,mapSha256:imageHash,previews:['complete-map.svg',...routes.map(r=>r.id+'.svg')],checks},null,2)+'\n');
console.log(JSON.stringify({gallery:path.relative(root,path.join(out,'index.html')),routes:checks.map(({id,centerSamples,corridorSamples,offRoad,blocked})=>({id,centerSamples,corridorSamples,offRoad,blocked}))},null,2));
