// Handless 3D presentation. Physics, controls and cupPoint stay untouched.
(function (game) {
    'use strict';
    const sim = game.state, $ = id => document.getElementById(id);
    const query = window.location?.search || '';
    let renderer, failed = false, style = 'clean';
    const styleKey = 'coffee-cup-style-v01';
    try {
        const saved = localStorage.getItem(styleKey);
        if (['clean', 'retro'].includes(saved)) style = saved;
    } catch {} // File storage may be blocked; Clean remains usable.
    const renderers = new Map(); // At most two contexts, including repeated comparisons.
    const software = /cupBackend=software/.test(query), drops = new WeakMap();
    const model = () => style === 'clean' ? game.cup3dClean : game.cup3d;
    function ensure() {
        if (!renderer && !failed) {
            try { renderer = model().create({ software }); }
            catch { failed = true; }
            if(renderer)renderers.set(style,renderer);
            if (renderer?.status.backend === 'unavailable') failed = true;
        }
        return renderer;
    }
    function active() { const value=ensure();return !failed && !!value && value.status.backend !== 'unavailable'; }
    function unavailable() {
        const status = $('cupViewStatus');
        status.textContent = 'The cup could not be drawn. Try reloading or opening this game in Chrome or Edge.';
        if (sim.state === 'play') game.ui.pause();
    }
    function frame() {
        const tilt=game.perspective.toView(sim.tiltX,sim.tiltZ);
        const slosh=game.perspective.toView(sim.sloshX,sim.sloshZ);
        const sx=Math.tan(sim.sloshX),sz=Math.tan(sim.sloshZ);
        const splash=Math.abs(sim.ay)*3.2+Math.hypot(sim.sloshVX,sim.sloshVZ)*4;
        const clearance=game.physics.rimCapacity(sx,sz,splash)-game.config.H*game.config.fill0*sim.amount;
        return { roll: tilt.x, pitch: tilt.z, sloshX: slosh.x, sloshZ: slosh.z,
            amount: sim.amount, fill0: game.config.fill0, lighting: game.lighting.sample(),
            clearance, danger:Math.max(0,Math.min(1,1-clearance/16)),
            spilling:sim.lastSpill>0&&sim.t-sim.lastSpill<.16&&sim.drops.length>0,
            bump: Math.sin(sim.t * 23) * sim.ay * [1,.55,0][sim.motion] };
    }
    function drawCup(c) {
        if(!active()){unavailable();return false;}
        try {
            const cup=renderer.draw(frame());
            if(!cup)throw Error('Renderer unavailable');
            c.save();c.imageSmoothingEnabled=style==='clean';c.drawImage(cup,0,0,900,506);c.restore();
            return true;
        } catch { failed=true;unavailable();return false; }
    }
    const ghostCanvas=document.createElement('canvas');ghostCanvas.width=450;ghostCanvas.height=253;
    const ghostContext=ghostCanvas.getContext('2d');
    function drawGhost(c,angle,color,upcoming,alpha) {
        if(!active())return false;
        angle=game.perspective.toView(angle.x,angle.z);
        const f=frame(),geometry=model().geometry,g=ghostContext,scale=style==='clean'?1:2;
        const width=900/scale,height=506/scale;
        if(ghostCanvas.width!==width){ghostCanvas.width=width;ghostCanvas.height=height;}
        g.clearRect(0,0,width,height);g.save();g.globalAlpha=alpha*(upcoming?.60:.70);
        g.setLineDash(upcoming?[8/scale,6/scale]:[]);g.lineJoin=style==='clean'?'round':'miter';g.lineCap=style==='clean'?'round':'square';
        // Same pivot, pitch/roll, camera and bump as the cup. The 450px canvas
        // already supplies the retro pixel grid; avoid another rounding jump.
        const project=p=>model().project(p,angle.x,angle.z,f.bump).map(v=>v/scale);
        function lines() {
            g.beginPath();
            for(const ring of [geometry.rings.lip,geometry.rings.ob]){
                ring.forEach((p,i)=>{const q=project(p);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);});g.closePath();
            }
            for(const i of [0,geometry.sides/4,geometry.sides/2,geometry.sides*3/4]){const a=project(geometry.rings.ob[i]),b=project(geometry.rings.lip[i]);g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);}
        }
        lines();g.strokeStyle='#24170e';g.lineWidth=6/scale;g.stroke();
        lines();g.strokeStyle=color;g.lineWidth=3/scale;g.stroke();g.restore();
        c.save();c.imageSmoothingEnabled=style==='clean';c.drawImage(ghostCanvas,0,0,900,506);c.restore();return true;
    }
    function drawDrops(c,farSide) {
        if(!active())return false;
        for(const d of sim.drops){
            if(!drops.has(d)){
                const sx=Math.tan(sim.sloshX),sz=Math.tan(sim.sloshZ),length=Math.hypot(sx,sz);
                const nx=length>.0001?sx/length:0,nz=length>.0001?sz/length:1,radius=game.cup3d.geometry.outerTop+.018;
                const direction=game.perspective.toView(nx,nz),f=frame();
                const lip=model().project([radius*direction.x,model().geometry.top+.025,
                    radius*direction.z],f.roll,f.pitch,f.bump);
                // Keep authoritative particle state/RNG untouched. In side view
                // project the ejection direction onto the rotated visible rim.
                // If original lateral velocity is zero its random multiplier
                // cannot be recovered; use its midpoint for presentation only.
                const speed=Math.abs(nx)>.0001?d.vx/nx:110;
                drops.set(d,{lip, vx:direction.x*speed, vy:d.vy+nz*60-direction.z*60, far:direction.z>.06});
            }
            const mapped=drops.get(d);if(mapped.far!==farSide)continue;
            const age=1-d.life;
            const px=mapped.lip[0]+mapped.vx*age;
            const py=mapped.lip[1]+mapped.vy*age+250*age*age;
            const x=Math.round(px/2)*2,y=Math.round(py/2)*2,r=3.2*(d.size||1);
            c.save();c.translate(x,y);c.globalAlpha=Math.min(1,d.life*2);
            c.rotate((1-d.life)*3);
            for(const [points,color] of [[[[0,-r*1.4],[r,0],[0,r*1.5],[-r,0]],'#49291a'],
                [[[0,-r*1.4],[r,0],[0,r*.4],[-r,0]],'#9c6234'],[[[0,r*.4],[r,0],[0,r*1.5]],'#653719']]){
                c.fillStyle=color;c.beginPath();points.forEach(([px,py],i)=>i?c.lineTo(px,py):c.moveTo(px,py));c.closePath();c.fill();
            }
            c.restore();
        }
        return true;
    }
    function updateStyle() {
        $('cupStyle').textContent='Cup Style: '+(style==='retro'?'Retro 3D':'Clean 3D');
        $('cupStyle').setAttribute('aria-pressed',String(style==='clean'));
    }
    function setStyle(value) {
        if(!['retro','clean'].includes(value)||value===style)return;
        style=value;renderer=renderers.get(style);failed=renderer?.status.backend==='unavailable';
        try { localStorage.setItem(styleKey, style); } catch {}
        $('cupViewStatus').textContent='';updateStyle();
    }
    game.cup3dBridge={ get active(){return active();},get renderer(){return ensure();},get model(){return model();},
        get style(){return style;},setStyle,toggleStyle(){setStyle(style==='retro'?'clean':'retro');},drawCup,drawGhost,drawDrops,frame,
        get status(){return{mode:'3d',style,active:active(),failed,renderer:renderer?.status||null};} };
    $('cupStyle').onclick=game.cup3dBridge.toggleStyle;updateStyle();
})(window.CoffeeGame);
