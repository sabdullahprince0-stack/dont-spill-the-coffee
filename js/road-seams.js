// Minimum-color-error solid cuts: no panorama opacity, dissolves or recoloring.
// Only edge pixels are selected; the gate and overpass remain original paint.
(function (game) {
    'use strict';
    const data=game.deliverySeamData;
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    function decode(text) {
        const bytes=[];let bits=0,value=0;
        for(const ch of text){const n=alphabet.indexOf(ch);if(n<0)break;value=(value<<6)|n;bits+=6;if(bits>=8){bits-=8;bytes.push((value>>bits)&255);}}
        const colors=new Uint16Array(bytes.length/2);
        for(let i=0;i<colors.length;i++)colors[i]=bytes[i*2]|(bytes[i*2+1]<<8);
        return colors;
    }
    const road=decode(data.commercial.data),left=decode(data.left.data),right=decode(data.right.data);
    const mod=(x,n)=>((x%n)+n)%n;
    function path(side,phaseSource) {
        const edge=side==='left'?left:right,columns=data.left.columns,start=side==='left'?0:data.arrivalWidth-data.edge;
        const history=new Int16Array(data.rows*columns);let previous=new Float64Array(columns);
        for(let y=0;y<data.rows;y++){
            const next=new Float64Array(columns);
            for(let x=0;x<columns;x++){
                const sx=start+x*data.step+data.step/2;
                const rx=Math.min(data.commercial.columns-1,Math.floor(mod(sx-data.arrivalWidth-phaseSource,data.period)/data.step));
                const a=edge[y*columns+x],b=road[y*data.commercial.columns+rx];
                const dr=(a>>11)-(b>>11),dg=((a>>5)&63)-((b>>5)&63),db=(a&31)-(b&31);
                const cost=dr*dr+dg*dg*.25+db*db+Math.abs(x-columns/2)*.04;
                let best=x;
                if(y){for(let n=Math.max(0,x-1);n<=Math.min(columns-1,x+1);n++)if(previous[n]<previous[best])best=n;}
                next[x]=cost+(y?previous[best]:0);history[y*columns+x]=best;
            }
            previous=next;
        }
        let x=0;for(let n=1;n<columns;n++)if(previous[n]<previous[x])x=n;
        const points=[];
        for(let y=data.rows-1;y>=0;y--){points[y]=start+x*data.step+data.step/2;x=history[y*columns+x];}
        return points;
    }
    game.roadSeams={path,step:data.step};
})(window.CoffeeGame);
