// Extra real-pixel checks for the finished paintings; used by the Route 04
// browser review. All generated frames stay outside production assets.
import assert from 'node:assert/strict';

export async function reviewFinishedFraming(evaluate, capture, saveFrame) {
    const clearance=[];
    for (const style of ['clean','retro']) {
        const measured=await evaluate(`(()=>{
            const g=CoffeeGame,s=g.state;g.main.start(3);g.cup3dBridge.setStyle('${style}');s.motion=0;s.t=55;
            g.deliveryScenery.update(g.render.scenery);
            const f=g.deliveryScenery.frame(g.render.scenery),a=g.routes.art[3].delivery,scale=f.height/a.height;
            // Actual lettering, including the MATINA CAMPUS second line.
            const r={left:f.x+618*scale,right:f.x+1086*scale,top:f.top+573*scale,bottom:f.top+625*scale};
            const c=document.createElement('canvas');c.width=900;c.height=506;const x=c.getContext('2d',{willReadFrequently:true});
            x.drawImage(g.sideInterior.layerFor(g.routes.imageFor('interior')),0,0);
            const cabin=x.getImageData(0,0,900,506).data,cases=[];
            // Conservative extremes of the EXISTING camera, scenery bump and
            // cabin sway. Projection overscan is the production 1.017 scale.
            for(const side of [-1,1])for(const vertical of [-1,1]){
                const cameraX=side*1.1,cameraY=vertical*2.5,roll=side*.0015;
                const matrix=(y,rotation)=>new DOMMatrix().translate(450+cameraX,253+y).rotate(rotation*180/Math.PI).scale(1.017).translate(-450,-253);
                const world=matrix(cameraY+vertical*1.25,roll),inside=matrix(cameraY-vertical*.86,roll-side*.006).inverse();
                const corners=[[r.left,r.top],[r.right,r.top],[r.right,r.bottom],[r.left,r.bottom]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(world));
                const box={left:Math.floor(Math.min(...corners.map(p=>p.x)))-1,right:Math.ceil(Math.max(...corners.map(p=>p.x)))+1,
                    top:Math.floor(Math.min(...corners.map(p=>p.y)))-1,bottom:Math.ceil(Math.max(...corners.map(p=>p.y)))+1};
                let pillars=0;
                for(let py=Math.floor(r.top);py<=r.bottom;py++)for(let px=Math.floor(r.left);px<=r.right;px++){
                    const p=new DOMPoint(px,py).matrixTransform(world).matrixTransform(inside),ix=Math.round(p.x),iy=Math.round(p.y);
                    if(ix<0||ix>=900||iy<0||iy>=506||cabin[(iy*900+ix)*4+3]>64)pillars++;
                }
                cases.push({...box,pillars});
            }
            let cupPixels=0,poses=0,worst=null;
            for(const radius of [0,.35,.7,1.05])for(let angle=0;angle<(radius?32:1);angle++){
                s.tiltX=radius*Math.cos(angle*Math.PI/16);s.tiltZ=radius*Math.sin(angle*Math.PI/16);s.ay=0;
                x.clearRect(0,0,900,506);g.cup3dBridge.drawCup(x);
                // Each cup is rendered once. Its existing bump is a vertical
                // translation, so test +/-6.615 pixels against this alpha mask.
                const pixels=x.getImageData(0,0,900,506).data;
                for(const bump of [-6.615,0,6.615])for(const box of cases){
                    let overlap=0;
                    for(let py=box.top;py<=box.bottom;py++)for(let px=box.left;px<=box.right;px++){
                        const iy=Math.round(py-bump);if(iy>=0&&iy<506&&pixels[(iy*900+px)*4+3]>20)overlap++;
                    }
                    if(overlap>cupPixels){cupPixels=overlap;worst={radius,angle,bump};}
                }
                poses++;
            }
            s.tiltX=0;s.tiltZ=-.7;s.ay=0;s.t=55;s.motion=0;g.counterbalance.update(1/120);g.render.draw();
            return{style:'${style}',poses,tests:poses*3*cases.length,pillars:Math.max(...cases.map(c=>c.pillars)),cupPixels,worst,sign:f.signage,lettering:r};
        })()`);
        assert.equal(measured.pillars,0,style+' lettering clears window pillars at camera/sway extremes');
        assert.equal(measured.cupPixels,0,style+' lettering clears cup across sampled tilt/bump extremes');
        clearance.push(measured);await capture('sign-clearance-'+style);
    }
    const sequence=[],motion=[];
    for (const rate of [16.8,120,240]) {
        await evaluate(`CoffeeGame.main.start(3);CoffeeGame.state.motion=0;CoffeeGame.render.scenery.velocity=${rate};CoffeeGame.render.scenery.scroll=1300;CoffeeGame.state.t=43;CoffeeGame.deliveryScenery.update(CoffeeGame.render.scenery)`);
        const frames=await evaluate(`(()=>{
            const g=CoffeeGame,s=g.state,c=document.getElementById('c'),x=c.getContext('2d',{willReadFrequently:true}),frames=[];
            let previous=-Infinity,maxStep=0,transparent=0,previousPixels=null,maxMeanChange=0,previousRoad=null,maxDrift=0;
            for(let i=0;i<=180;i++){
                s.t=43+i/15;g.render.scenery.scroll=1300+${rate}*(s.t-43)/.58;g.deliveryScenery.update(g.render.scenery);
                const f=g.deliveryScenery.frame(g.render.scenery);if(i){maxStep=Math.max(maxStep,f.x-previous);maxDrift=Math.max(maxDrift,Math.abs((f.roadTravel-previousRoad)-(f.x-previous)));}previous=f.x;previousRoad=f.roadTravel;
                x.clearRect(0,0,900,506);g.render.drawStreet();const pixels=x.getImageData(0,0,900,334).data;
                let change=0;for(let at=0;at<pixels.length;at+=4){if(pixels[at+3]!==255)transparent++;if(previousPixels)for(let k=0;k<3;k++)change+=Math.abs(pixels[at+k]-previousPixels[at+k]);}
                if(previousPixels)maxMeanChange=Math.max(maxMeanChange,change/(900*334*3));previousPixels=pixels;
                if(${rate}===120){g.render.draw();frames.push({time:s.t,x:f.x,picture:c.toDataURL('image/jpeg',.78)});}
            }
            const final=g.deliveryScenery.frame(g.render.scenery);return{rate:${rate},transparent,maxStep,maxMeanChange,maxDrift,final,frames};
        })()`);
        assert.equal(frames.transparent,0,'no exposed gaps in any transition frame at '+rate+' px/s');
        assert.ok(frames.maxStep<18,'bounded continuous rightward travel at '+rate+' px/s');
        assert.ok(frames.maxDrift<1e-9,'zero relative drift at road joins');
        assert.ok(Math.abs(frames.final.gate-735)<1e-9,'one held terminal gate');
        if(rate===120)for(let i=0;i<frames.frames.length;i++){
            const f=frames.frames[i],name='approach-'+String(i).padStart(3,'0')+'.jpg';
            saveFrame(name,f.picture.split(',')[1]);sequence.push({file:name,time:f.time});
        }
        motion.push({rate,transparent:frames.transparent,maxStep:frames.maxStep,maxMeanChange:frames.maxMeanChange,maxDrift:frames.maxDrift});
    }
    return {clearance,motion,sequence};
}
