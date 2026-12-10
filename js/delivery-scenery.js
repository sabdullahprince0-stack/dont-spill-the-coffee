// Route 04 keeps one continuous road during play. The separate arrival scene
// reveals the original campus only after the physical delivery has finished.
(function (game) {
    'use strict';
    const sim = game.state, art = game.routes.art[3].delivery;
    let selected = false;
    function ready() {
        return ['loop', 'arrival'].every(part => game.assets.ready(art[part]) &&
            art[part].naturalWidth > art.seamPixels * 4 && art[part].naturalHeight === art.height);
    }
    function reset() { selected = sim.level === 3 && ready(); }
    function draw(context, scenery, loop) {
        if (sim.level !== 3 || !selected || !ready()) return false;
        // Retain the approved scale, bottom anchor and accumulated loop phase.
        // Never splice unrelated architecture or power lines into this painting.
        const scroll = scenery.scroll + (game.arrival?.roadTravel || 0) / .58;
        loop(art.loop, art.displayHeight, 334 - art.displayHeight, scroll);
        return true;
    }
    function backgroundFor(scene) {
        if (scene.route !== 3 || !ready()) return null;
        if (scene.kind === 'chapter') return art.loop.src;
        if (scene.kind === 'ending' && selected) return art.arrival.src;
        return null;
    }
    game.deliveryScenery = { reset, draw, ready, backgroundFor,
        // Preserve the read-only adapter API for callers inspecting the road.
        update() {}, frame(scenery) { return { active: selected && ready(), scroll: scenery.scroll, phase: 'loop' }; } };
})(window.CoffeeGame);
