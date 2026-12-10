// Read-only PNG sampling for opaque spatial seam cuts. Node built-ins only.
// Original RGB paintings are never rewritten. The small color atlas lets the
// same cut finder work offline without reading a file://-tainted canvas.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
function readPNG(file) {
    const bytes=fs.readFileSync(file),width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20),chunks=[];
    assert.equal(bytes[24],8);assert.equal(bytes[25],2,'finished painting is RGB');assert.equal(bytes[28],0);
    for(let at=8;at<bytes.length;){const n=bytes.readUInt32BE(at);if(bytes.toString('ascii',at+4,at+8)==='IDAT')chunks.push(bytes.subarray(at+8,at+8+n));at+=n+12;}
    const raw=inflateSync(Buffer.concat(chunks)),stride=width*3,pixels=Buffer.alloc(stride*height);
    function paeth(a,b,c){const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c;}
    for(let y=0;y<height;y++){
        const filter=raw[y*(stride+1)];assert.ok(filter<=4);
        for(let x=0;x<stride;x++){
            const at=y*stride+x,a=x>=3?pixels[at-3]:0,b=y?pixels[at-stride]:0,c=y&&x>=3?pixels[at-stride-3]:0;
            const predict=[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter];pixels[at]=(raw[y*(stride+1)+1+x]+predict)&255;
        }
    }
    return {width,height,pixels,sha256:createHash('sha256').update(bytes).digest('hex')};
}
const loop=readPNG('assets/route04-loop.png'),arrival=readPNG('assets/route04-arrival.png');
const step=8,overlap=Math.round(loop.height*.16),period=loop.width-overlap,edge=128,rows=Math.ceil(loop.height/step);
function pixel(im,x,y){const at=(y*im.width+x)*3;return Array.from(im.pixels.subarray(at,at+3));}
function commercial(x,y){
    const a=pixel(loop,x+overlap,y);
    if(x<period-overlap)return a;
    const u=(x-(period-overlap))/overlap,b=pixel(loop,x-(period-overlap),y);
    return a.map((v,i)=>v*(1-u)+b[i]*u);
}
function atlas(width,sample){
    const columns=Math.ceil(width/step),data=Buffer.alloc(columns*rows*2);
    for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
        const sum=[0,0,0];let count=0;
        for(let py=y*step;py<Math.min((y+1)*step,loop.height);py++)for(let px=x*step;px<Math.min((x+1)*step,width);px++){
            const rgb=sample(px,py);for(let k=0;k<3;k++)sum[k]+=rgb[k];count++;
        }
        const rgb=sum.map(v=>Math.round(v/count)),value=((rgb[0]>>3)<<11)|((rgb[1]>>2)<<5)|(rgb[2]>>3);
        data.writeUInt16LE(value,(y*columns+x)*2);
    }
    return {columns,data:data.toString('base64')};
}
const result={step,rows,period,edge,loopWidth:loop.width,arrivalWidth:arrival.width,height:arrival.height,
    hashes:{loop:loop.sha256,arrival:arrival.sha256},
    commercial:atlas(period,commercial),left:atlas(edge,(x,y)=>pixel(arrival,x,y)),
    right:atlas(edge,(x,y)=>pixel(arrival,arrival.width-edge+x,y))};
fs.writeFileSync('assets/route04-seams.js','// Generated color atlas for opaque scenery cuts; originals remain unchanged.\nwindow.CoffeeGame.deliverySeamData = '+JSON.stringify(result)+';\n');
console.log('Prepared offline seam atlas:',fs.statSync('assets/route04-seams.js').size,'bytes; original PNGs unchanged.');
