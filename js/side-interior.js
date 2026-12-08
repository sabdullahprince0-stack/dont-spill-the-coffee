// Experimental view built ONLY from the existing route interior. Unproject the
// painted right-hand wall/bench into a broad opposite wall; keep its alpha holes,
// worn metal, red upholstery and brushwork. No generated/replacement artwork.
(function (game) {
    'use strict';
    const cache = new WeakMap();
    // Source coordinates refer to the approved composition at 900 x 506.
    // Corners run top-left, top-right, bottom-right, bottom-left.
    const wall = [[647, 162], [900, 91], [900, 312], [647, 272]];
    const bench = [[647, 272], [900, 312], [900, 506], [647, 415]];
    function projection(q) {
        const [p0,p1,p2,p3] = q;
        const dx1=p1[0]-p2[0], dx2=p3[0]-p2[0], dx3=p0[0]-p1[0]+p2[0]-p3[0];
        const dy1=p1[1]-p2[1], dy2=p3[1]-p2[1], dy3=p0[1]-p1[1]+p2[1]-p3[1];
        const determinant=dx1*dy2-dx2*dy1;
        const g=(dx3*dy2-dx2*dy3)/determinant, h=(dx1*dy3-dx3*dy1)/determinant;
        return (u,v) => {
            const d=1+g*u+h*v;
            return [((p1[0]-p0[0]+g*p1[0])*u+(p3[0]-p0[0]+h*p3[0])*v+p0[0])/d,
                ((p1[1]-p0[1]+g*p1[1])*u+(p3[1]-p0[1]+h*p3[1])*v+p0[1])/d];
        };
    }
    function triangle(c, image, source, target) {
        const [[sx,sy],[s1x,s1y],[s2x,s2y]]=source;
        const [[tx,ty],[t1x,t1y],[t2x,t2y]]=target;
        const a=s1x-sx, b=s1y-sy, d=s2x-sx, e=s2y-sy, det=a*e-b*d;
        const A=((t1x-tx)*e-(t2x-tx)*b)/det, C=((t2x-tx)*a-(t1x-tx)*d)/det;
        const B=((t1y-ty)*e-(t2y-ty)*b)/det, D=((t2y-ty)*a-(t1y-ty)*d)/det;
        c.save();c.beginPath();c.moveTo(tx,ty);c.lineTo(t1x,t1y);c.lineTo(t2x,t2y);c.closePath();c.clip();
        c.setTransform(A,B,C,D,tx-A*sx-C*sy,ty-B*sx-D*sy);c.drawImage(image,0,0);c.restore();
    }
    function panel(c, image, quad, top, height) {
        const project=projection(quad), cols=24, rows=8;
        const sample=(u,v)=>{const p=project(u,v);return[p[0]*image.naturalWidth/900,p[1]*image.naturalHeight/506];};
        for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
            const u=x/cols,v=y/rows,U=(x+1)/cols,V=(y+1)/rows;
            const s=[sample(u,v),sample(U,v),sample(U,V),sample(u,V)];
            const t=[[u*900,top+v*height],[U*900,top+v*height],[U*900,top+V*height],[u*900,top+V*height]];
            triangle(c,image,[s[0],s[1],s[2]],[t[0],t[1],t[2]]);
            triangle(c,image,[s[0],s[2],s[3]],[t[0],t[2],t[3]]);
        }
    }
    function layerFor(image) {
        if (!game.assets.ready(image)) return;
        let layer=cache.get(image);
        if (!layer) {
            layer=document.createElement('canvas');layer.width=900;layer.height=506;
            const p=layer.getContext('2d');
            // The original roof and lamp sit above the reprojected wall.
            p.drawImage(image,0,0,image.naturalWidth,image.naturalHeight*162/506,0,0,900,74);
            panel(p,image,wall,74,263);
            panel(p,image,bench,337,169);
            // The 162-high roof crop includes the forward view's sloping window
            // holes. Back ONLY its 74px ceiling band with opaque ceiling paint
            // at the original logical scale, after building the approved frame.
            // Destination-over leaves existing opaque paint and windows below
            // y=74 intact; it never resamples/replaces the wall or bench.
            p.globalCompositeOperation='destination-over';
            p.drawImage(image,0,0,image.naturalWidth,image.naturalHeight*74/506,0,0,900,74);
            p.globalCompositeOperation='source-over';
            cache.set(image,layer);
        }
        return layer;
    }
    function drawLayer(c, layer) {
        // Existing camera overscan is smaller than the combined vertical sway
        // and corner rotation. Bleed real roof paint above the cached canvas,
        // without zooming/cropping the windows or changing the cabin motion.
        // Lit and unlit callers use the same pixels; no flat-colored edge bar.
        // Mirror the top paint with 12px of bleed and a 2px interior overlap.
        // Overlap prevents a fractional-alpha hairline when the two image
        // edges rotate across pixels; the normal cabin paints over it.
        c.save();c.translate(0,2);c.scale(1,-1);
        c.drawImage(layer,0,0,900,14,0,0,900,14);
        c.restore();
        c.drawImage(layer,0,0,900,506);
    }
    function draw(c, image) {
        const layer = layerFor(image);
        if (layer) drawLayer(c,layer);
    }
    game.sideInterior = { draw, layerFor, drawLayer };
})(window.CoffeeGame);
