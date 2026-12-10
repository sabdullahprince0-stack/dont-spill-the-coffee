// Approved route order, difficulty parameters, artwork and lighting.
(function (game) {
    'use strict';
    const sim = game.state;
    const neighborhood = new Image();
    neighborhood.src = 'assets/route01-custom.png';
    const levels = [['The Neighborhood', 32, 2.8, 0.45], ['City Traffic', 38, 4.2, .7], ['Highway Madness', 48, 7, 1.0], ['The Final Delivery', 55, 8.2, 2.1]];
    // Gap is measured after a turn ends. Radii are metres; maxA selects a wider
    // entry radius at high speed, not a clamp on the actual v²/r acceleration.
    const turns = [
        { first: 4, gap: [5.5, 8], duration: [2.2, 3], radius: [75, 120], intensity: 1, maxA: 1.8 },
        { first: 3.5, gap: [4.5, 7], duration: [2.1, 3], radius: [60, 100], intensity: 1, maxA: 2.5 },
        { first: 5, gap: [8, 12], duration: [2.5, 3.5], radius: [140, 220], intensity: .9, maxA: 2.8 },
        { first: 2.5, gap: [2.5, 4.5], duration: [2.1, 3.1], radius: [40, 70], intensity: 1, maxA: 4.2 }
    ];
    const routeArt = [{
            street: neighborhood,
            panorama: true,
            interior: game.assets.images.interior,
            cup: game.assets.images.cup,
            tint: 'rgba(36,22,26,.18)'
        }];
    // Asset suffixes keep their original IDs; removed-route files stay in assets/.
    for (const i of game.config.campaignSources.slice(1).map(source => source + 1)) {
        let art = {};
        for (const [key, file] of Object.entries({
            street: `street-${i}.jpg`,
            interior: `interior-${i}.webp`,
            cup: `hand-empty-${i}.webp`
        })) {
            let im = new Image();
            im.src = 'assets/' + file;
            art[key] = im;
        }
        art.tint = ['rgba(20,24,42,.13)', 'rgba(92,70,38,.035)', 'rgba(40,60,72,.09)', 'rgba(10,18,36,.16)', 'rgba(28,20,34,.12)'][i - 2];
        if (i === 2 || i === 5) {
            // Reuse Route 01's untinted, uniformly scaled panorama and blended loop.
            // Keep each route's original street and tint while its PNG is unavailable.
            art.fallbackStreet = art.street;
            art.street = new Image();
            art.street.src = i === 2 ? 'assets/route02-custom.png' : 'assets/route03-custom.png';
            art.panorama = true;
        }
        routeArt.push(art);
    }
    // Optional matching paintings. Keep street-6.jpg authoritative as the visual
    // fallback until BOTH PNGs decode. Equal source height keeps building/road
    // scale consistent across the finished paintings' different widths.
    const delivery = { width: 2172, height: 1024, arrivalSeconds: 12,
        // Measured sign center/bounds in the original 1827 x 1024 arrival PNG.
        // Uniform half-scale puts its lettering above the full cup tilt range.
        gateX: 829 / 1827, gateScreenX: 735 / 900, displayHeight: 512,
        sign: { left: 522, top: 566, right: 1136, bottom: 640 }, seamPixels: 128 };
    for (const part of ['loop', 'arrival']) {
        delivery[part] = new Image();
        delivery[part].src = 'assets/route04-' + part + '.png';
    }
    routeArt[3].delivery = delivery;
    function routeImage(key) {
        const art = game.routes.art[sim.level];
        let im = art[key];
        if (key === 'street' && !game.assets.ready(im) && art.fallbackStreet && game.assets.ready(art.fallbackStreet))
            return art.fallbackStreet;
        return game.assets.ready(im) ? im : game.assets.images[key];
    }
    game.routes = {
        levels,
        sourceIndices: game.config.campaignSources,
        turns,
        art: routeArt,
        imageFor: routeImage
    };
})(window.CoffeeGame);
