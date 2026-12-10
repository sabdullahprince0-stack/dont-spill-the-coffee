// Derive only menu-control textures from the supplied Canva export. Preserve
// its exact raster lettering; never rewrite either original menu painting.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {inflateSync,deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const file='assets/main-menu.png',input=fs.readFileSync(file),W=input.readUInt32BE(16),H=input.readUInt32BE(20),channels=input[25]===6?4:3;
assert.equal(W,1920);assert.equal(H,1080);assert.equal(input[24],8);assert.ok([2,6].includes(input[25]));assert.equal(input[28],0);
const chunks=[];for(let at=8;at<input.length;){const n=input.readUInt32BE(at);if(input.toString('ascii',at+4,at+8)==='IDAT')chunks.push(input.subarray(at+8,at+8+n));at+=n+12;}
const raw=inflateSync(Buffer.concat(chunks)),stride=W*channels,pixels=Buffer.alloc(stride*H);
function paeth(a,b,c){const p=a+b-c,A=Math.abs(p-a),B=Math.abs(p-b),C=Math.abs(p-c);return A<=B&&A<=C?a:B<=C?b:c;}
for(let y=0;y<H;y++){const filter=raw[y*(stride+1)];assert.ok(filter<=4);for(let x=0;x<stride;x++){
 const at=y*stride+x,a=x>=channels?pixels[at-channels]:0,b=y?pixels[at-stride]:0,c=y&&x>=channels?pixels[at-stride-channels]:0;
 pixels[at]=(raw[y*(stride+1)+1+x]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;
}}
const pixel=(x,y)=>Array.from(pixels.subarray((y*W+x)*channels,(y*W+x)*channels+3));
const box={x:80,y:538,w:592,h:354},tops=[538,630,714,798],cell=94,hist=new Map();
for(let y=box.y;y<box.y+box.h;y++)for(let x=box.x;x<box.x+box.w;x++){
 const p=pixel(x,y);if(p[0]>210&&p[1]>190&&p[2]>140){const key=p.join(',');hist.set(key,(hist.get(key)||0)+1);}
}
const cream=[...hist].sort((a,b)=>b[1]-a[1])[0][0].split(',').map(Number);
const masks=tops.map(top=>{
 const core=new Uint8Array(box.w*cell),mask=new Uint8Array(core.length);
 for(let y=0;y<cell;y++)for(let x=0;x<box.w;x++){const p=pixel(box.x+x,top+y);if(p[0]>200&&p[1]>175&&p[2]>130)core[y*box.w+x]=1;}
 for(let y=0;y<cell;y++)for(let x=0;x<box.w;x++)if(core[y*box.w+x])for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(x+dx>=0&&x+dx<box.w&&y+dy>=0&&y+dy<cell)mask[(y+dy)*box.w+x+dx]=1;
 return mask;
});
function backdrop(row,x,y){
 if(row===0){const a=pixel(box.x+x,551),b=pixel(box.x+x,619),t=Math.max(0,Math.min(1,(tops[row]+y-551)/68));return a.map((v,k)=>v+(b[k]-v)*t);}
 let left=x,right=x;while(left>0&&masks[row][y*box.w+left])left--;while(right<box.w-1&&masks[row][y*box.w+right])right++;
 const a=pixel(box.x+left,tops[row]+y),b=pixel(box.x+right,tops[row]+y),t=(x-left)/Math.max(1,right-left);return a.map((v,k)=>v+(b[k]-v)*t);
}
const surface=Buffer.alloc(box.w*box.h*4),selection=Buffer.alloc(box.w*cell*4),labels=Buffer.alloc(box.w*cell*4*4);
function put(target,width,x,y,rgb,alpha=255){const at=(y*width+x)*4;for(let k=0;k<3;k++)target[at+k]=Math.round(rgb[k]);target[at+3]=alpha;}
for(let y=0;y<box.h;y++)for(let x=0;x<box.w;x++){
 let p=pixel(box.x+x,box.y+y);
 if(y<cell){const a=pixel(box.x+x,520),b=pixel(box.x+x,645),t=(box.y+y-520)/125;p=a.map((v,k)=>v+(b[k]-v)*t);}
 for(let row=1;row<4;row++){const sy=box.y+y-tops[row];if(sy>=0&&sy<cell&&masks[row][sy*box.w+x])p=backdrop(row,x,sy);}
 put(surface,box.w,x,y,p);
}
for(let row=0;row<4;row++)for(let y=0;y<cell;y++)for(let x=0;x<box.w;x++){
 const p=pixel(box.x+x,tops[row]+y),b=backdrop(row,x,y);
 let alpha=0;if(masks[row][y*box.w+x]){const numerator=p.reduce((n,v,k)=>n+(v-b[k])*(cream[k]-b[k]),0),denominator=cream.reduce((n,v,k)=>n+(v-b[k])**2,0);alpha=Math.max(0,Math.min(1,numerator/Math.max(1,denominator)));}
 put(labels,box.w,x,row*cell+y,cream,Math.round(alpha*255));
 if(row===0)put(selection,box.w,x,y,masks[0][y*box.w+x]?b:p);
}
function crc(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function chunk(type,data){const name=Buffer.from(type),result=Buffer.alloc(data.length+12);result.writeUInt32BE(data.length);name.copy(result,4);data.copy(result,8);result.writeUInt32BE(crc(Buffer.concat([name,data])),data.length+8);return result;}
function write(name,width,height,data){const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;const scan=Buffer.alloc((width*4+1)*height);for(let y=0;y<height;y++)data.copy(scan,y*(width*4+1)+1,y*width*4,(y+1)*width*4);fs.writeFileSync('assets/'+name,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))]));}
write('menu-surface.png',box.w,box.h,surface);write('menu-selection.png',box.w,cell,selection);write('menu-labels.png',box.w,cell*4,labels);
fs.mkdirSync('.local-review/canva-menu',{recursive:true});fs.writeFileSync('.local-review/canva-menu/source.json',JSON.stringify({source:file,sha256:createHash('sha256').update(input).digest('hex'),width:W,height:H,box,tops,cell,cream},null,2));
console.log('Prepared original-font control overlays; source PNG unchanged. Cream:',cream);
