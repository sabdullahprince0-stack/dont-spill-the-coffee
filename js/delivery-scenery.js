// Route 04 presentation only: an endless commercial road, then ONE campus.
// Read journey time and the existing rendered speed; never change either.
(function (game) {
    'use strict';
    const sim = game.state, { CW, clamp } = game.config;
    const art = game.routes.art[3].delivery;
    // Hold the completed view briefly BEFORE the unchanged result/ending flow.
    const settleSeconds = .25;
    let selected = false, entryRate = null, entryTravel = null, terminalScroll = null, roadLayer = null;
    const smooth = u => u * u * (3 - 2 * u);
    function ready() {
        return ['loop', 'arrival'].every(part => game.assets.ready(art[part]) &&
            art[part].naturalWidth > art.seamPixels * 4 && art[part].naturalHeight === art.height);
    }
    function reset() {
        // Lock the choice per attempt: late decoding never replaces a moving
        // street mid-route. Reload/retry after installing the finished pair.
        selected = sim.level === 3 && ready();
        entryRate = entryTravel = terminalScroll = null; roadLayer = null;
    }
    function update(scenery) {
        const start = game.routes.levels[3][1] - art.arrivalSeconds;
        if (selected && entryRate === null && sim.t >= start) {
            entryRate = scenery.velocity * [1, 1.5 / 4.2, 0][sim.motion];
            // Interpolate the crossing inside the last 120 Hz step. The phase
            // at t=43 is identical on both sides of the handoff.
            const overstep = Math.min(1 / 120, Math.max(0, sim.t - start));
            entryTravel = scenery.scroll * .58 - entryRate * overstep;
        }
        if (selected && terminalScroll === null && sim.t >= game.routes.levels[3][1] - settleSeconds)
            terminalScroll = scenery.scroll;
    }
    function frame(scenery) {
        const duration = game.routes.levels[3][1], start = duration - art.arrivalSeconds;
        const travelSeconds = art.arrivalSeconds - settleSeconds;
        const u = clamp((sim.t - start) / travelSeconds, 0, 1);
        // The SAME uniform half-scale for both finished paintings, for the whole
        // route. Anchor the street bottom; crop surplus sky instead of changing
        // scale at the transition. The sign sits high in the open right window,
        // clear of cup tilt and pillars without changing either foreground.
        const height = art.displayHeight, top = 334 - height, scale = height / art.height;
        const width = art.arrival.naturalWidth * scale;
        const endX = CW * art.gateScreenX - width * art.gateX, distance = width + endX;
        // Cubic Hermite path: enter at the existing persistent speed, finish
        // stationary before the result. m<=3 proves monotonic motion, with no overshoot.
        // After the handoff ALL road pieces use this one displacement. There is
        // no independent commercial layer sliding behind a transparent campus.
        const m = clamp((entryRate ?? scenery.velocity) * travelSeconds / distance, 0, 3);
        const progress = smooth(u) + m * u * (1 - u) * (1 - u);
        const displacement = distance * progress, x = -width + displacement;
        return { active: selected && ready(), start, completeAt: duration - settleSeconds, u, width, height, top, x, endX,
            alpha: 1, gate: x + width * art.gateX,
            signage: { left: x + art.sign.left * scale, top: top + art.sign.top * scale,
                right: x + art.sign.right * scale, bottom: top + art.sign.bottom * scale },
            roadTravel: (entryTravel ?? scenery.scroll * .58) + displacement,
            entryRate, terminalScroll, progress };
    }
    function prepareRoad(view, prepareStreet) {
        if (roadLayer) return roadLayer;
        const scale = view.height / art.height, tile = prepareStreet(art.loop).tile;
        const phaseSource = tile.width * .15 + entryTravel / scale;
        // Integer-align the cached commercial pixels. Keep the fractional
        // phase in the strip's placement, avoiding an extra resampling jump
        // when changing from the live loop to the finite strip at t=43.
        const padding = Math.ceil(Math.max(0, view.endX) / scale) + 32;
        const leftPad = Math.ceil(padding + phaseSource + art.arrival.naturalWidth) - phaseSource - art.arrival.naturalWidth;
        const rightPad = Math.ceil(CW / scale) + 32;
        const layer = document.createElement('canvas');
        layer.width = Math.ceil(leftPad + art.arrival.naturalWidth + rightPad); layer.height = art.height;
        const ink = layer.getContext('2d');
        const offset = ((Math.round(phaseSource + art.arrival.naturalWidth + leftPad) % tile.width) + tile.width) % tile.width;
        ink.save(); ink.translate(offset, 0); ink.fillStyle = ink.createPattern(tile, 'repeat-x');
        ink.fillRect(-offset, 0, layer.width, layer.height); ink.restore();
        // Solid spatial cuts follow low-contrast edge details. The color atlas
        // works on file:// too. No alpha ramps, fading, recoloring or stretching.
        const left = game.roadSeams.path('left', phaseSource), right = game.roadSeams.path('right', phaseSource);
        const step = game.roadSeams.step;
        ink.save(); ink.beginPath(); ink.moveTo(leftPad + left[0], 0);
        ink.lineTo(leftPad + right[0], 0);
        for (let row = 1; row < right.length; row++) ink.lineTo(leftPad + right[row], row * step);
        ink.lineTo(leftPad + right[right.length - 1], art.height);
        ink.lineTo(leftPad + left[left.length - 1], art.height);
        for (let row = left.length - 1; row >= 0; row--) ink.lineTo(leftPad + left[row], row * step);
        ink.closePath(); ink.clip(); ink.drawImage(art.arrival, leftPad, 0); ink.restore();
        roadLayer = { canvas: layer, leftPad };
        return roadLayer;
    }
    function draw(context, scenery, loop, prepareStreet) {
        if (sim.level !== 3 || !selected || !ready()) return false;
        const view = frame(scenery);
        if (sim.t <= view.start) { loop(art.loop, view.height, view.top, scenery.scroll); return true; }
        const road = prepareRoad(view, prepareStreet), scale = view.height / art.height;
        // One opaque strip, one campus, one velocity. The campus is never a
        // repeating texture and its final position is reached before results.
        context.drawImage(road.canvas, view.x - road.leftPad * scale, view.top,
            road.canvas.width * scale, view.height);
        return true;
    }
    function backgroundFor(scene) {
        if (scene.route !== 3) return null;
        // Do not reveal the gate in Chapter 04. Retain the SAME campus painting
        // when the existing View ending action opens; text/grades stay untouched.
        if (scene.kind === 'chapter' && ready()) return art.loop.src;
        if (scene.kind === 'ending' && selected && ready()) return art.arrival.src;
        return null;
    }
    game.deliveryScenery = { reset, update, draw, ready, frame, backgroundFor };
})(window.CoffeeGame);
