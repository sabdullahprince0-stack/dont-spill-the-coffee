// Read-only journey HUD. The fixed-step route clock remains authoritative.
(function (game) {
    'use strict';
    const sim=game.state, data=game.minimapData, $=id=>document.getElementById(id);
    const dock=$('minimap'), canvas=$('minimapCanvas'), context=canvas.getContext('2d');
    const preference='coffee-minimap-v01';
    const media=window.matchMedia('(max-width:800px), (max-height:650px)');
    const image=new Image();image.decoding='async';image.src=data.map;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    let enabled=true, textKey='', lastFrame=null, mobile=media.matches;
    try { enabled=localStorage.getItem(preference)!=='off'; } catch {}

    // Interpolate arc length in the shared image projection. Never integrate
    // scenery velocity, yaw or a second clock, and never write into sim.
    function positionAt(route,progress) {
        const p=clamp(progress,0,1),fractions=route.cumulativeProgress;
        let index=1;while(index<fractions.length-1&&fractions[index]<p)index++;
        const part=(p-fractions[index-1])/(fractions[index]-fractions[index-1]);
        return {uv:route.points[index-1].map((v,k)=>v+(route.points[index][k]-v)*part),index};
    }
    function headingAt(route,progress) { return game.turns.headingAt(route,progress); }
    function viewFor(route,point,width,height) {
        const crop=route.crop.slice(),aspect=width/height;
        if(route.followWidth) {
            // A closer, fixed-orientation view makes the long highway useful
            // at HUD size. It pans continuously; no zoom animation or snapping.
            const w=route.followWidth,h=Math.min(w/aspect,crop[3]);
            const center=clamp(point[1]*data.height-h*.16,crop[1]+h/2,crop[1]+crop[3]-h/2);
            return [point[0]*data.width-w/2,center-h/2,w,h];
        }
        if(crop[2]/crop[3]<aspect){const w=crop[3]*aspect;crop[0]-=(w-crop[2])/2;crop[2]=w;}
        else {const h=crop[2]/aspect;crop[1]-=(h-crop[3])/2;crop[3]=h;}
        return crop;
    }
    function layout() {
        mobile=media.matches;
        $(mobile?'minimapMobile':'minimapDesktop').append(dock);
        $('minimapDesktop').hidden=!enabled||mobile;
        $('minimapMobile').hidden=!enabled||!mobile;
    }
    function syncControl() {
        const button=$('minimapToggle');
        button.textContent='Minimap: '+(enabled?'on':'off');
        button.setAttribute('aria-pressed',String(enabled));
        button.setAttribute('aria-label','Minimap: '+(enabled?'on':'off')+'. Toggle journey map');
        dock.hidden=!enabled;
        layout();
    }
    function setEnabled(value) {
        enabled=!!value;
        try { localStorage.setItem(preference,enabled?'on':'off'); } catch {}
        syncControl();draw();
    }
    function draw() {
        if(!enabled||sim.state==='menu'||!context)return;
        const route=data.routes[sim.level];if(!route)return;
        const progress=clamp(sim.t/game.routes.levels[sim.level][1],0,1);
        const marker=positionAt(route,progress),width=canvas.clientWidth||132,height=canvas.clientHeight||96;
        const ratio=Math.min(2,window.devicePixelRatio||1);
        const pixelWidth=Math.round(width*ratio),pixelHeight=Math.round(height*ratio);
        if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight;}
        const c=context,view=viewFor(route,marker.uv,width,height),travel=game.turns.sample(sim);
        const baseUv=marker.uv.slice();
        if(sim.level===2){
            // Keep the camera on the road centre. Only the icon shifts, within
            // the available road width after allowing for its rotated outline.
            const a=travel.heading,cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a));
            const halfInk=Math.max(4*cos+7*sin,6*cos+6*sin)+.5;
            const room=Math.max(0,Math.min(2.5,13.2-halfInk*view[2]/width));
            marker.uv[0]+=travel.offset/3*room/data.width;
        }
        const project=uv=>[(uv[0]*data.width-view[0])/view[2]*width,(uv[1]*data.height-view[1])/view[3]*height];
        c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,width,height);
        c.fillStyle='#352d22';c.fillRect(0,0,width,height);
        const ready=image.complete&&image.naturalWidth>0;
        if(ready)c.drawImage(image,view[0],view[1],view[2],view[3],0,0,width,height);
        c.lineJoin='round';c.lineCap='round';
        function pathToCurrent(completed) {
            c.beginPath();const first=project(route.points[0]);c.moveTo(first[0],first[1]);
            const end=completed?marker.index:route.points.length;
            for(let i=1;i<end;i++){const p=project(route.points[i]);c.lineTo(p[0],p[1]);}
            if(completed){const p=project(marker.uv);c.lineTo(p[0],p[1]);}
        }
        // The outline and fixed screen-pixel widths keep narrow roads legible.
        c.setLineDash([]);pathToCurrent(false);c.strokeStyle='#21190f';c.lineWidth=5;c.stroke();
        c.setLineDash([4,3]);c.strokeStyle='#d8bd96';c.lineWidth=2.4;c.stroke();
        c.setLineDash([]);pathToCurrent(true);c.strokeStyle='#fff0cf';c.lineWidth=3.2;c.stroke();
        const start=project(route.start.uv),destination=project(route.destination.uv);
        c.beginPath();c.arc(start[0],start[1],2.5,0,Math.PI*2);c.strokeStyle='#c7ab84';c.lineWidth=1.3;c.stroke();
        // A hollow diamond is always the stop. Highway's offscreen destination
        // stays at the edge as a directional indicator, rather than a fake pin.
        const offscreen=destination.some((v,k)=>v<0||v>(k?height:width));
        const stop=offscreen?destination.map((v,k)=>clamp(v,12,(k?height:width)-12)):destination;
        c.save();c.translate(stop[0],stop[1]);c.fillStyle='#35271b';c.strokeStyle='#f0d5aa';c.lineWidth=1.7;
        c.beginPath();c.moveTo(0,-5);c.lineTo(5,0);c.lineTo(0,5);c.lineTo(-5,0);c.closePath();c.fill();c.stroke();
        if(offscreen){c.beginPath();const direction=destination[1]<0?-1:1;c.moveTo(-3,direction*7);c.lineTo(0,direction*10);c.lineTo(3,direction*7);c.stroke();}
        c.restore();
        // Rotate only the jeepney, about its unchanged position. The map, route
        // strokes and destination retain their existing projection/orientation.
        const jeep=project(marker.uv),heading=headingAt(route,progress)+(sim.level===2?travel.heading:0);
        c.save();c.translate(jeep[0],jeep[1]);c.rotate(heading);
        c.fillStyle='#21180f';c.beginPath();c.arc(0,0,8,0,Math.PI*2);c.fill();
        c.fillStyle='#b89668';for(const y of [-4,3]){c.fillRect(-6,y,3,3);c.fillRect(3,y,3,3);}
        c.fillStyle='#fff0cf';c.fillRect(-4,-7,8,14);
        c.fillStyle='#382a1c';c.fillRect(-2.5,-4.5,5,3);c.fillRect(-2.5,2,5,3);
        c.fillStyle='#cfac76';c.fillRect(-2,-7,4,1.5);c.restore();
        const percent=Math.floor(progress*100+1e-8),key=sim.level+':'+percent;
        if(key!==textKey){
            $('minimapRoute').textContent=route.name;
            $('minimapDone').textContent=percent+'% done';
            $('minimapLeft').textContent=(100-percent)+'% left';
            dock.setAttribute('aria-label',route.name+' journey map: '+percent+' percent completed, '+(100-percent)+' percent remaining. Jeepney marks your position; diamond marks the stop.');
            textKey=key;
        }
        lastFrame={route:sim.level,progress,uv:marker.uv.slice(),view:view.slice(),jeep,destination:stop,
            destinationOffscreen:offscreen,ready,mobile,width,height,heading,baseUv,laneOffset:travel.offset};
    }
    game.minimap={draw,setEnabled,positionAt,headingAt,viewFor,get enabled(){return enabled;},
        get artworkReady(){return image.complete&&image.naturalWidth>0;},get status(){return lastFrame;}};
    $('minimapToggle').onclick=()=>setEnabled(!enabled);
    media.addEventListener?.('change',layout);
    syncControl();
})(window.CoffeeGame);
