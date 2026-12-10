// Route geometry -> deterministic maneuver programs. No rendering, storage or RNG.
(function (game) {
    'use strict';
    const data=game.minimapData, clamp=game.config.clamp, dt=1/120;
    // Existing roundabout landmark in the shared image projection, not metres.
    const roundaboutCenter=[.5920848653961457,.48105688218411163],roundaboutRadius=35;
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const forecasts=new WeakMap();
    function kernel(node,t) {
        const u=clamp((t-node.start)/(node.end-node.start),0,1);
        return {angle:node.angle*(u-Math.sin(2*Math.PI*u)/(2*Math.PI)),
            rate:t>node.start&&t<node.end?node.angle*(1-Math.cos(2*Math.PI*u))/(node.end-node.start):0};
    }
    function rate(program,t){let result=0;for(const n of program.nodes)if(t>n.start&&t<n.end){
        const u=(t-n.start)/(n.end-n.start);result+=n.angle*(1-Math.cos(2*Math.PI*u))/(n.end-n.start);}
        return result;}
    function compile(route,level) {
        const duration=game.routes.levels[level][1],segments=[],nodes=[];
        for(let i=1;i<route.points.length;i++){
            const a=route.points[i-1],b=route.points[i],dx=(b[0]-a[0])*data.width,dy=(b[1]-a[1])*data.height;
            if(Math.hypot(dx,dy)<=.25)continue;
            const angle=Math.atan2(dy,dx)+Math.PI/2,last=segments.at(-1);
            // Coalesce nearly straight export edges before measuring turns.
            // This preserves the endpoints without inventing tiny counterturns.
            if(last&&Math.abs(wrap(angle-last.angle))<2*Math.PI/180){
                const first=route.points[last.from];last.i=i;last.end=route.cumulativeProgress[i]*duration;
                last.angle=Math.atan2((b[1]-first[1])*data.height,(b[0]-first[0])*data.width)+Math.PI/2;
            }else segments.push({i,from:i-1,angle,start:route.cumulativeProgress[i-1]*duration,end:route.cumulativeProgress[i]*duration});
        }
        for(let i=1;i<segments.length;i++){
            const a=segments[i-1],b=segments[i],angle=wrap(b.angle-a.angle),center=(a.end+b.start)/2;
            if(Math.abs(angle)<.001)continue;
            const arc=Math.abs(angle)<Math.PI/4;
            // Rounded road arcs form one continuous profile, not a pulse per
            // polygon. Corner windows are local; roundabout entry/exit are brief.
            const point=route.points[b.from];
            const roundabout=Math.hypot((point[0]-roundaboutCenter[0])*data.width,(point[1]-roundaboutCenter[1])*data.height)<=roundaboutRadius;
            const half=roundabout?.65:arc?Math.max(.9,Math.min(1.5,(a.end-a.start+b.end-b.start)*.6)):1.1;
            nodes.push({center,angle,start:Math.max(.9,center-half),end:Math.min(duration-.3,center+half),arc,roundabout});
        }
        const programs=[];
        for(const node of nodes){const last=programs.at(-1);
            if(last&&node.start<=last.end+.12){last.nodes.push(node);last.end=Math.max(last.end,node.end);}
            else programs.push({start:node.start,end:node.end,nodes:[node]});}
        const useful=programs.filter(p=>p.nodes.reduce((sum,n)=>sum+Math.abs(n.angle),0)>.12);
        useful.forEach((p,i)=>{
            p.id=route.id+'-'+i;p.type=p.nodes.some(n=>n.roundabout)?'roundabout':p.nodes.every(n=>n.arc)?'bend':'corner';
            p.peak=0;for(let t=p.start;t<=p.end;t+=dt/2)p.peak=Math.max(p.peak,Math.abs(rate(p,t)));
        });
        if(level===2)for(const [i,start]of [6.5,17,28.5,40].entries())useful.push({id:'highway-lane-'+i,type:'lane',start,end:start+5.2,
            outward:i%2===0,direction:i%2===0?-1:1,nodes:[]});
        return {initial:segments[0]?.angle||0,nodes,programs:useful};
    }
    const plans=data.routes.map(compile);
    function reset(s){
        s.turnPrograms=plans[s.level].programs.map(p=>({id:p.id,revealed:false,radius:0}));
        s.laneTarget=0;s.turnSense=0;s.turnSenseId='';s.turn=null;s.nextTurn=plans[s.level].programs[0]?plans[s.level].programs[0].start-lead(s.level):Infinity;
        forecasts.delete(s);
    }
    function lead(level){return [1.15,1.65,1.65,1.8][level];}
    function zStep(p){
        p.t+=dt;let target=0;const e=p.event;
        if(e&&p.t>=e.start&&p.t<e.start+e.dur){const u=(p.t-e.start)/e.dur,envelope=Math.min(1,u*11,(1-u)*11);
            target=e.force*envelope*((e.kind==='POTHOLE!'||e.kind==='ROUGH ROAD!')?.25:1);}
        p.az+=(target-p.az)*Math.min(1,dt*10);p.speed=clamp(p.speed+p.az*dt,3,23);
    }
    function update(s){
        const config=game.routes.turns[s.level],templates=plans[s.level].programs;
        templates.forEach((p,i)=>{
            const event=s.turnPrograms[i];if(event.revealed||s.t<p.start-lead(s.level))return;
            const future={...s};let maximum=s.speed;
            for(let t=s.t;t<p.end;t+=dt){zStep(future);maximum=Math.max(maximum,future.speed);}
            if(p.end-p.start>5&&p.type!=='lane')maximum=23;
            event.radius=Math.max((config.radius[0]+config.radius[1])/2,maximum*maximum*config.intensity/config.maxA);
            event.start=p.start;event.end=p.end;event.revealed=true;
            if(p.type==='lane'){
                const budget=s.speed*s.speed*config.intensity/event.radius;
                event.duration=clamp(Math.sqrt(5.773503*3/Math.max(.1,budget)),3,5.2);
                event.from=s.laneTarget;
                const distance=Math.min(3,budget*event.duration*event.duration/5.773503);
                event.to=p.outward?-distance:0;event.delta=event.to-event.from;
                event.end=event.start+event.duration;s.laneTarget=event.to;
            }
            game.audio.warning();
        });
        const next=templates.find((p,i)=>!s.turnPrograms[i].revealed);s.nextTurn=next?next.start-lead(s.level):Infinity;
        forecasts.delete(s);
    }
    function lane(event,s){
        const u=clamp((s.t-event.start)/event.duration,0,1),d=event.delta,D=event.duration;
        const q=u*u*u*(10+u*(-15+6*u));
        const velocity=d*30*u*u*(1-u)*(1-u)/D;
        const acceleration=d*60*u*(1-u)*(1-2*u)/(D*D);
        const speed=Math.max(3,s.speed),side=clamp(velocity/speed,-.9,.9);
        const speedRate=s.speed<=3&&s.az<0||s.speed>=23&&s.az>0?0:s.az;
        // x(t) is a smooth lateral path in metres. v is path speed; sin(theta)
        // = x'/v and theta' includes tangential acceleration during braking.
        const yaw=(acceleration/speed-velocity*speedRate/(speed*speed))/Math.sqrt(1-side*side);
        return {offset:event.from+d*q,heading:Math.asin(side),curvature:yaw/speed};
    }
    function sample(s){
        let curvature=0,offset=0,heading=0,active=null;
        const templates=plans[s.level].programs;
        for(let i=0;i<templates.length;i++){
            const p=templates[i],e=s.turnPrograms?.[i];if(!e?.revealed)continue;
            if(p.type==='lane'){
                if(s.t>=e.end)offset=e.to;
                else if(s.t>=e.start){const a=lane(e,s);curvature=a.curvature;offset=a.offset;heading=a.heading;active=p;}
            }else if(s.t>=p.start&&s.t<p.end){
                curvature=game.routes.turns[s.level].intensity/e.radius*rate(p,s.t)/p.peak;active=p;
            }
        }
        return {curvature,offset,heading,active};
    }
    function curvature(s){
        // Legacy force tapes remain replayable; production always has programs.
        if(!s.turnPrograms){const e=s.turn;if(!e||s.t<e.start||s.t>=e.start+e.dur)return 0;
            const u=(s.t-e.start)/e.dur;
            return e.direction*e.intensity/e.radius*Math.sin(Math.PI*u)**2;}
        return sample(s).curvature;
    }
    function label(program,sign){
        const direction=sign<0?'LEFT':'RIGHT';
        if(program.type==='lane')return sign===program.direction?(program.outward?'LANE CHANGE ':'RETURN LANE ')+direction+'!':'STRAIGHTEN '+direction+'!';
        return (program.type==='roundabout'?'ROUNDABOUT: ':'')+direction+' TURN!';
    }
    function observe(s){
        const a=sample(s),id=a.active?.id||'';
        if(id!==s.turnSenseId){s.turnSenseId=id;s.turnSense=0;}
        if(Math.abs(s.ax)>.12)s.turnSense=Math.sign(s.curvature);
    }
    function warnings(s){
        const cached=forecasts.get(s);
        if(cached&&cached.t===s.t&&cached.speed===s.speed&&cached.az===s.az&&cached.event===s.event)return cached.result;
        const future={...s},initial=sample(s),sign=(k,v)=>Math.abs(k*v*v)<.12?0:Math.sign(k);
        const initialDirection=initial.active?(initial.active.type==='lane'?initial.active.direction:Math.sign(rate(initial.active,initial.active.start+.01))):0;
        let previous=sign(initial.curvature,s.speed)||s.turnSense||initialDirection,candidate=null,reference=null;
        const horizon=s.t+lead(s.level),finish=horizon+.3;
        const next=plans[s.level].programs.find((p,i)=>s.turnPrograms?.[i]?.revealed&&p.start>s.t&&p.start<=horizon);
        if(!initial.active&&!next){forecasts.set(s,{t:s.t,speed:s.speed,az:s.az,event:s.event,result:[]});return [];}
        if(next){const direction=next.type==='lane'?next.direction:Math.sign(rate(next,next.start+.01));
            const kind=next.type==='lane'?(next.outward?'LANE LEFT THEN RIGHT!':'RETURN RIGHT THEN LEFT!'):label(next,direction);
            candidate={id:next.id+':start',start:Math.ceil(next.start*120)/120,kind,direction,dur:.25,turnPhase:true};}
        for(let t=s.t;t<finish;t+=dt){
            zStep(future);const a=sample(future),current=sign(a.curvature,future.speed);
            if((!candidate||future.t<candidate.start-dt/2)&&current&&current!==previous&&future.t<=horizon&&a.active){
                candidate={id:a.active.id+':'+Math.round(future.t*120)+':'+current,start:Math.round(future.t*120)/120,kind:label(a.active,current),direction:current,
                    dur:.25,turnPhase:true};
            }
            if(candidate&&future.t>=candidate.start-1e-7){
                if(current&&current!==candidate.direction){candidate.dur=Math.min(candidate.dur,future.t-candidate.start);break;}
                if(!reference||Math.abs(a.curvature)>Math.abs(reference.curvature))reference={t:future.t,curvature:a.curvature};
                if(future.t>=candidate.start+.25)break;
            }
            previous=current||previous;
        }
        const result=candidate?[{...candidate,sampleAt:reference?Math.round(reference.t*120)/120:candidate.start+dt}]:[];
        forecasts.set(s,{t:s.t,speed:s.speed,az:s.az,event:s.event,result});return result;
    }
    function visible(s){
        const a=sample(s),sign=Math.sign(a.curvature);
        if(a.active&&Math.abs(a.curvature)>1e-10){const event=s.turnPrograms.find(e=>e.id===a.active.id);
            return {id:a.active.id,kind:label(a.active,sign),direction:sign,start:event.start,dur:event.end-event.start,mapped:true};}
        return warnings(s)[0]||null;
    }
    function headingAt(route,p){
        const plan=plans[route.campaignIndex],t=p*game.routes.levels[route.campaignIndex][1];
        return wrap(plan.initial+plan.nodes.reduce((a,n)=>a+kernel(n,t).angle,0));
    }
    game.turns={plans,reset,update,sample,curvature,warnings,visible,headingAt,lead,observe};
})(window.CoffeeGame);
