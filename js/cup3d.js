// Reusable presentation-only 3D cup, adapted from the standalone Cup Lab.
// No input, timers, randomness, forces or spill integration live in this module.
(function (game) {
    'use strict';
    function makeModel(clean = false) {
        // Shorter body/inner well and a stronger rolled lip are visual proportions.
        // They never replace the authoritative W/H, capacity or spill model.
        const N = clean ? 48 : 12, YB = -.80, YT = .96, H = YT - YB, RB = .49, RT = .72, IB = .45, IT = .66, BY = -.52;
        const GRIP = .25, ELEV = 42 * Math.PI / 180, SCALE = 166, WIDTH = clean ? 900 : 450, HEIGHT = clean ? 506 : 253;
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const lerp = (a, b, t) => a + (b - a) * t;
        const ring = (r, y) => Array.from({ length: N }, (_, i) => {
            const a = (i + .5) * Math.PI * 2 / N;
            return [r * Math.cos(a), y, r * Math.sin(a)];
        });
        const rings = { ot: ring(RT, YT), ob: ring(RB, YB), it: ring(IT, YT), ib: ring(IB, BY),
            lip: ring(RT + .036, YT + .04), lipInner: ring(IT - .022, YT + .04) };
        // World X is right, Y up, Z forward (toward the windshield), as in physics.
        // Positive roll leans right; positive pitch leans forward. Angles are radians.
        function rotate(p, roll, pitch) {
            const y = p[1] * Math.cos(pitch) - p[2] * Math.sin(pitch);
            const z = p[1] * Math.sin(pitch) + p[2] * Math.cos(pitch);
            return [p[0] * Math.cos(roll) + y * Math.sin(roll), -p[0] * Math.sin(roll) + y * Math.cos(roll), z];
        }
        function camera(p) {
            return [p[0], p[1] * Math.cos(ELEV) + p[2] * Math.sin(ELEV), p[1] * Math.sin(ELEV) - p[2] * Math.cos(ELEV)];
        }
        function project(p, roll = 0, pitch = 0, bump = 0) {
            const c = camera(rotate([p[0], p[1] + GRIP, p[2]], roll, pitch));
            return [450 + c[0] * SCALE, 350 + bump - c[1] * SCALE, c[2]];
        }
        // Cup Lab's frustum/plane intersection and volume-height solve are geometry
        // only here. Amount and both slosh angles always come from the real engine.
        const samples = [];
        let capacity = 0;
        for (let ix = -10; ix < 10; ix++) for (let iz = -10; iz < 10; iz++) {
            const x = (ix + .5) * IT / 10, z = (iz + .5) * IT / 10, r = Math.hypot(x, z);
            if (r >= IT) continue;
            const bottom = BY + (YT - BY) * Math.max(0, (r - IB) / (IT - IB));
            samples.push([x, z, bottom]); capacity += YT - bottom;
        }
        function planeHeight(fill, sx, sz) {
            let lo = BY - IT * Math.hypot(sx, sz), hi = YT + IT * Math.hypot(sx, sz);
            for (let i = 0; i < 13; i++) {
                const mid = (lo + hi) / 2;
                const volume = samples.reduce((sum, q) => sum + clamp(mid + sx * q[0] + sz * q[1] - q[2], 0, YT - q[2]), 0) / capacity;
                if (volume < fill) lo = mid; else hi = mid;
            }
            return (lo + hi) / 2;
        }
        function displayFill(amount, fill0 = .87) {
            // A linear, monotonic display mapping: a full delivery is closer to the
            // lip, while an empty cup stays empty and low amounts still look low.
            return clamp(amount, 0, 1) * Math.min(.94, fill0 + .045);
        }
        function liquidPolygon(amount, sloshX, sloshZ, fill0 = .87) {
            if (amount <= .001) return [];
            const sx = Math.tan(sloshX), sz = Math.tan(sloshZ), h = planeHeight(displayFill(amount, fill0), sx, sz), points = [];
            const f = p => p[1] - h - sx * p[0] - sz * p[2];
            function edge(a, b) {
                const fa = f(a), fb = f(b);
                if (fa * fb < 0 || Math.abs(fa) < 1e-9) {
                    const t = Math.abs(fa - fb) < 1e-9 ? 0 : fa / (fa - fb);
                    const p = a.map((v, k) => lerp(v, b[k], t));
                    if (!points.some(q => Math.hypot(...q.map((v, k) => v - p[k])) < 1e-7)) points.push(p);
                }
            }
            for (let i = 0; i < N; i++) {
                const j = (i + 1) % N;
                edge(rings.it[i], rings.it[j]); edge(rings.ib[i], rings.ib[j]); edge(rings.ib[i], rings.it[i]);
            }
            const center = points.reduce((sum, p) => sum.map((v, k) => v + p[k] / points.length), [0, 0, 0]);
            points.sort((a, b) => Math.atan2(a[2] - center[2], a[0] - center[0]) - Math.atan2(b[2] - center[2], b[0] - center[0]));
            return points;
        }
        // Four 64px tiles: worn paper, kraft sleeve/stamp, inner wall, coffee.
        // Integer noise is deterministic and never touches the gameplay RNG.
        function makeAtlas() {
            const pixels = new Uint8Array(256 * 64 * 4);
            const letters = { K: ['101','110','100','110','101'], A: ['010','101','111','101','101'], P: ['110','101','110','100','100'], E: ['111','100','110','100','111'] };
            for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
                const tile = x >> 6, u = x & 63, grain = ((Math.imul(u + 17, y + 131) ^ Math.imul(u ^ y, 97)) >>> 0) % 7 - 3;
                let rgb = [[208,179,136], [105,65,37], [136,100,64], [65,31,19]][tile];
                if (tile === 1) {
                    const cup = y >= 25 && y < 39 && u >= 25 + Math.floor((y - 25) / 5) && u <= 39 - Math.floor((y - 25) / 5);
                    const steam = y >= 14 && y < 22 && (u === 28 + (y % 4 > 1 ? 1 : 0) || u === 34 + (y % 4 > 1 ? 1 : 0));
                    const word = 'KAPE', col = Math.floor((u - 22) / 5), row = y - 44, bit = (u - 22) % 5;
                    const ink = col >= 0 && col < 4 && row >= 0 && row < 5 && bit >= 0 && bit < 3 && letters[word[col]][row][bit] === '1';
                    if (cup || steam || ink) rgb = [222,188,134];
                }
                const at = (y * 256 + x) * 4;
                for (let c = 0; c < 3; c++) pixels[at + c] = clamp(rgb[c] + grain * (tile === 3 ? 1 : 2) + (y % 9 === 0 ? -3 : 0), 0, 255);
                pixels[at + 3] = 255;
            }
            return pixels;
        }
        // A warm matte finish and a small cafe emblem keep Clean beside the
        // painted cabin. Procedural pixels need no downloads, fonts or new RNG.
        function makeCleanAtlas() {
            const pixels=new Uint8Array(256*64*4);
            for(let y=0;y<64;y++)for(let x=0;x<256;x++){
                const tile=x>>6,u=x&63,grain=(((Math.imul(u+17,y+131)^Math.imul(u^y,97))>>>0)%7-3)*.24;
                let rgb=[[238,224,200],[154,109,75],[164,131,94],[73,35,21]][tile];
                if(tile===1){
                    const radius=Math.hypot(u-32,(y-29)*.92),badge=Math.max(0,Math.min(1,12.8-radius));
                    rgb=rgb.map((v,i)=>v*(1-badge)+[232,216,183][i]*badge);
                    const cup=y>=27&&y<=36&&Math.abs(u-32)<7-(y-27)*.23;
                    const steam=y>=18&&y<25&&(Math.abs(u-(29+Math.sin(y*.7)))<.8||Math.abs(u-(35+Math.sin(y*.7)))<.8);
                    if(cup||steam)rgb=[119,77,48];
                    if(y<2||y>61)rgb=rgb.map(v=>v*.89);
                }
                if(tile===3){const glow=Math.exp(-(((u-24)/15)**2+((y-17)/7)**2));rgb=rgb.map((v,i)=>v+glow*[25,18,11][i]);}
                const p=(y*256+x)*4;for(let c=0;c<3;c++)pixels[p+c]=clamp(rgb[c]+grain,0,255);pixels[p+3]=255;
            }
            return pixels;
        }
        const atlas = clean ? makeCleanAtlas() : makeAtlas();
        function mesh(frame, pixelScale = clean ? 1 : 2) {
            const data = [], shade = (normal, base = .83) => {
                const n = rotate(normal, frame.roll, frame.pitch);
                const light = base + .16 * (-n[0] * .6 + n[1] * .55 - n[2] * .45);
                return [light, light * .98, light * .94];
            };
            function add(p, color, uv, material) {
                const c = project(p, frame.roll, frame.pitch, frame.bump || 0);
                // Low-resolution, stable vertex snapping; no wobble or new motion.
                if (clean && (material === 0 || material === 1)) {
                    const radius = Math.hypot(p[0],p[2]) || 1;
                    color = shade([p[0]/radius,.12,p[2]/radius],.96);
                }
                if (frame.lighting) {
                    const radius = Math.hypot(p[0],p[2]) || 1;
                    const normal = material === 3 ? [-Math.tan(frame.sloshX), 1, -Math.tan(frame.sloshZ)] :
                        material === 0 && p[1] > YT ? [0, 1, 0] :
                        [p[0]/radius * (material === 2 ? -1 : 1), .12, p[2]/radius * (material === 2 ? -1 : 1)];
                    color = game.lighting.cupColor(color, c, rotate(normal, frame.roll, frame.pitch), material, frame.lighting);
                }
                data.push(clean ? c[0]/pixelScale : Math.round(c[0]/pixelScale),
                    clean ? c[1]/pixelScale : Math.round(c[1]/pixelScale),c[2],...color,uv[0],uv[1],material);
            }
            function tri(a, b, c, color, material, ua = [0,0], ub = [0,1], uc = [1,1]) {
                add(a, color, ua, material); add(b, color, ub, material); add(c, color, uc, material);
            }
            function quad(a, b, c, d, color, material, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
                tri(a,b,c,color,material,[u0,v0],[u0,v1],[u1,v1]); tri(a,c,d,color,material,[u0,v0],[u1,v1],[u1,v0]);
            }
            for (let i = 0; i < N; i++) {
                const j = (i + 1) % N, angle = (i + 1) * Math.PI * 2 / N;
                const color = shade([Math.cos(angle), .12, Math.sin(angle)]), u0 = (i + .5) / N - .25, u1 = u0 + 1 / N;
                quad(rings.ot[i],rings.ob[i],rings.ob[j],rings.ot[j],color,0,u0,u1);
                quad(rings.it[j],rings.ib[j],rings.ib[i],rings.it[i],shade([-.4*Math.cos(angle),.1,-.4*Math.sin(angle)],.69),2,u1,u0);
                quad(rings.lip[i],rings.ot[i],rings.ot[j],rings.lip[j],color,0,u0,u1);
                quad(rings.lipInner[i],rings.lip[i],rings.lip[j],rings.lipInner[j],shade([0,1,0],.99),0,u0,u1);
                quad(rings.it[i],rings.lipInner[i],rings.lipInner[j],rings.it[j],color,2,u0,u1);
                tri([0,BY,0],rings.ib[j],rings.ib[i],[.60,.57,.52],2);
                const sleeve = y => RB + (RT - RB) * (y - YB) / H + .006;
                const p = (y, a) => [sleeve(y)*Math.cos(a),y,sleeve(y)*Math.sin(a)];
                const a = (i+.5)*Math.PI*2/N, b = (i+1.5)*Math.PI*2/N;
                // A single front-panel stamp avoids stretching a square pixel icon
                // around the entire circumference of the sleeve.
                const front = clean && i>=N*2/3 && i<N*5/6;
                quad(p(.02,a),p(-.64,a),p(-.64,b),p(.02,b),color,1,
                    clean ? (front?(i-N*2/3)/(N/6):.005) : i===8?0:.02,
                    clean ? (front?(i+1-N*2/3)/(N/6):.01) : i===8?1:.03);
            }
            const polygon = liquidPolygon(frame.amount, frame.sloshX, frame.sloshZ, frame.fill0);
            const danger = clamp(frame.danger || 0, 0, 1);
            const sx = Math.tan(frame.sloshX), sz = Math.tan(frame.sloshZ), slope = Math.hypot(sx, sz);
            const nx = slope > .0001 ? sx / slope : 0, nz = slope > .0001 ? sz / slope : 1;
            // Inner-wall meniscus: attached to the actual surface intersection,
            // with a slightly taller warm crest as physical rim clearance runs out.
            const climb = p => {
                const y = Math.min(YT, p[1] + .022 + danger * .040);
                const oldRadius = IB + (IT - IB) * (p[1] - BY) / (YT - BY);
                const radius = IB + (IT - IB) * (y - BY) / (YT - BY);
                return [p[0] * radius / oldRadius * .999, y, p[2] * radius / oldRadius * .999];
            };
            if (polygon.length >= 3) {
                const center = polygon.reduce((sum,p)=>sum.map((v,k)=>v+p[k]/polygon.length),[0,0,0]);
                for (let i = 0; i < polygon.length; i++) {
                    const a=polygon[i],b=polygon[(i+1)%polygon.length];
                    const uv=p=>[p[0]/(IT*2)+.5,p[2]/(IT*2)+.5];
                    tri(center,a,b,[.95,.94,.90],3,uv(center),uv(a),uv(b));
                    if (a[1] > BY + .06 && b[1] > BY + .06) {
                        const alignment = ((a[0]+b[0])*nx + (a[2]+b[2])*nz) / (2*IT);
                        const crest = Math.max(0, alignment) * danger;
                        quad(a,climb(a),climb(b),b,[1.10+crest*.65,1.06+crest*.48,.96+crest*.24],3,.22,.26,.25,.3);
                    }
                }
            }
            // A restrained coffee-colored lip contact cue, localized to the crest.
            // The little exterior runnel appears only after the engine emits a spill.
            if (danger > .02 && frame.amount > .001) {
                const contactEdge=ring(frame.spilling?RT+.03:IT+.008+danger*.02,YT+.042);
                for (let i=0;i<N;i++) {
                    const angle=(i+1)*Math.PI*2/N;
                    if (Math.cos(angle)*nx+Math.sin(angle)*nz < .88) continue;
                    const j=(i+1)%N;
                    quad(rings.lipInner[i],contactEdge[i],contactEdge[j],rings.lipInner[j],
                        [1.3+danger*.8,1.2+danger*.55,1.05+danger*.25],3,.2,.3,.2,.3);
                }
                if (frame.spilling) {
                    const theta=Math.atan2(nz,nx), point=(a,y,r)=>[Math.cos(a)*r,y,Math.sin(a)*r];
                    const a=theta-.035,b=theta+.035;
                    quad(point(a,YT+.042,RT+.03),point(a,YT-.14,RT-.008),point(b,YT-.14,RT-.008),point(b,YT+.042,RT+.03),
                        [1.2,1.08,.94],3,.2,.3,.2,.3);
                }
            }
            return new Float32Array(data);
        }
        function create({ software = false } = {}) {
            let canvas = document.createElement('canvas'), gl, ctx, buffer, program, texture;
            let backend = 'unavailable', lost = false, image, depth, last = '', vertices;
            let pixelScale = clean ? 1 : 2;
            canvas.width = WIDTH; canvas.height = HEIGHT;
            function softwareRenderer() {
                canvas = document.createElement('canvas'); canvas.width=450;canvas.height=253;pixelScale=2;
                ctx = canvas.getContext('2d'); image = ctx && ctx.createImageData(canvas.width,canvas.height);
                if (!image || !image.data) { backend='unavailable';return; }
                depth = new Float32Array(canvas.width*canvas.height); backend='software';
            }
            if (!software) try {
                gl = canvas.getContext('webgl',{antialias:clean,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
                if (!gl) throw Error('No WebGL');
                function shader(type,source) {
                    const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
                    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Shader unavailable');return s;
                }
                program=gl.createProgram();
                gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec3 c;attribute vec3 t;varying vec3 color;varying vec3 uv;void main(){gl_Position=vec4(p.x/'+(WIDTH/2).toFixed(1)+'-1.0,1.0-p.y/'+(HEIGHT/2).toFixed(1)+',-p.z/12.0,1.0);color=c;uv=t;}'));
                gl.attachShader(program,shader(gl.FRAGMENT_SHADER,clean ? 'precision mediump float;varying vec3 color;varying vec3 uv;uniform sampler2D tex;void main(){vec2 at=vec2((floor(uv.z+0.5)*64.0+clamp(fract(uv.x),0.008,0.992)*63.0+0.5)/256.0,(clamp(uv.y,0.008,0.992)*63.0+0.5)/64.0);gl_FragColor=vec4(clamp(texture2D(tex,at).rgb*color,0.0,1.0),1.0);}' : 'precision mediump float;varying vec3 color;varying vec3 uv;uniform sampler2D tex;void main(){vec2 at=vec2((floor(uv.z+0.5)*64.0+floor(fract(uv.x)*64.0)+0.5)/256.0,(floor(clamp(uv.y,0.0,0.999)*64.0)+0.5)/64.0);vec3 rgb=texture2D(tex,at).rgb*color;float d=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.0)/255.0;gl_FragColor=vec4(floor(clamp(rgb+d,0.0,1.0)*31.0+0.5)/31.0,1.0);}'));
                gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Program unavailable');gl.useProgram(program);
                buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
                for (const [name,offset] of [['p',0],['c',12],['t',24]]) {const a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,offset);}
                texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,64,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
                gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,clean?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,clean?gl.LINEAR:gl.NEAREST);
                gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
                gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);backend='webgl';
                canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;});
            } catch { softwareRenderer(); }
            else softwareRenderer();
            function raster(data) {
                const WIDTH=canvas.width,HEIGHT=canvas.height;
                image.data.fill(0);depth.fill(-Infinity);
                const stride=9;
                for(let i=0;i<data.length;i+=stride*3){
                    const a=data.subarray(i,i+stride),b=data.subarray(i+stride,i+stride*2),c=data.subarray(i+stride*2,i+stride*3);
                    const area=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(area)<1e-6)continue;
                    const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(WIDTH-1,Math.ceil(Math.max(a[0],b[0],c[0])));
                    const minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(HEIGHT-1,Math.ceil(Math.max(a[1],b[1],c[1])));
                    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
                        const u=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/area;
                        const v=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/area,w=1-u-v;
                        if(u<0||v<0||w<0)continue;
                        const z=u*a[2]+v*b[2]+w*c[2],at=y*WIDTH+x;if(z<depth[at])continue;depth[at]=z;
                        const tx=u*a[6]+v*b[6]+w*c[6],ty=clamp(u*a[7]+v*b[7]+w*c[7],0,.999);
                        const pixel=(Math.floor(ty*64)*256+Math.floor(a[8])*64+Math.floor(((tx%1+1)%1)*64))*4;
                        for(let k=0;k<3;k++){const value=clamp(atlas[pixel+k]*(u*a[k+3]+v*b[k+3]+w*c[k+3])+(clean?0:(x+y)%2),0,255);image.data[at*4+k]=clean?value:Math.round(value/255*31)*255/31;}
                        image.data[at*4+3]=255;
                    }
                }
                ctx.putImageData(image,0,0);
            }
            return {
                draw(frame) {
                    if (lost) { softwareRenderer();lost=false;last=''; }
                    if(backend==='unavailable')return null;
                    const key=[frame.roll,frame.pitch,frame.sloshX,frame.sloshZ,frame.amount,frame.bump,frame.fill0,frame.danger,frame.spilling,frame.lighting?.key].join(',');
                    if(key!==last){vertices=mesh(frame,pixelScale);last=key;
                        if(backend==='webgl'){gl.viewport(0,0,WIDTH,HEIGHT);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,vertices.length/9);}
                        else raster(vertices);
                    }
                    return canvas;
                },
                get canvas(){return canvas;},
                get status(){return{backend,faces:N,resolution:[canvas.width,canvas.height],triangles:vertices?vertices.length/27:0};},
                dispose(){if(gl&&!lost){gl.deleteBuffer(buffer);gl.deleteTexture(texture);gl.deleteProgram(program);}backend='unavailable';}
            };
        }
        return { style:clean?'clean':'retro', create, project, rotate, camera, liquidPolygon, planeHeight, displayFill, mesh,
            geometry:{ sides:N,top:YT,bottom:BY,bodyBottom:YB,outerTop:RT,outerBottom:RB,innerTop:IT,innerBottom:IB,grip:GRIP,scale:SCALE,elevation:ELEV,rings } };
    }
    game.cup3d = makeModel(false);
    game.cup3dClean = makeModel(true);
})(window.CoffeeGame);
