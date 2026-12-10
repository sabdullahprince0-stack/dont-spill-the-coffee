// Environmental presentation only. Read scenery displacement; never integrate
// vehicle motion, consume gameplay randomness, or change coffee/guide state.
(function (game) {
    'use strict';
    const sim = game.state, clamp = game.config.clamp;
    const preference = 'coffee-environmental-lighting-v01';
    let enabled = true;
    try { enabled = localStorage.getItem(preference) !== 'off'; } catch {}
    // Late-afternoon warmth keeps the Neighborhood's existing dusk painting.
    // Final Delivery retains its blue nighttime campus and warm campus lamps.
    const profiles = Object.freeze([
        { name: 'Late afternoon', ambient: [.98, .93, .86], sun: .09, shade: .22,
            spacing: 1120, width: 650, power: .14, colors: [[255, 213, 151]], canopy: true, seed: 17 },
        { name: 'Blue-hour city', ambient: [.83, .87, .96], sun: .025, shade: .18,
            spacing: 980, width: 580, power: .13, colors: [[255, 216, 164], [174, 201, 237]], seed: 43 },
        { name: 'Night highway', ambient: [.65, .73, .87], sun: .015, shade: .06,
            spacing: 1260, width: 620, power: .32, colors: [[255, 198, 127]], seed: 89 },
        { name: 'Campus at night', ambient: [.74, .81, .93], sun: .025, shade: .10,
            spacing: 1080, width: 680, power: .24, colors: [[255, 218, 166], [207, 222, 242]], seed: 131 }
    ]);
    // Stateless spatial variation: irregular positions, widths and intensities
    // never repeat at panorama seams and never touch either game's RNG stream.
    function noise(cell, seed) {
        let n = Math.imul(cell ^ seed, 374761393);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    function field(distance, profile, shadow = false) {
        const spacing = profile.spacing * (shadow ? 1.17 : 1), cell = Math.floor(distance / spacing), result = [];
        for (let i = cell - 2; i <= cell + 2; i++) {
            const variation = noise(i, profile.seed + (shadow ? 503 : 0));
            if (shadow && variation < .18) continue;
            const x = distance - (i * spacing + (variation - .5) * spacing * .32) + 180;
            const width = profile.width * (shadow ? 1.3 : 1) * (.85 + noise(i, profile.seed + 11) * .4);
            if (x < -width || x > 1100 + width) continue;
            const source = { x, width, power: (shadow ? profile.shade : profile.power) * (.75 + variation * .25),
                color: profile.colors[Math.floor(noise(i, profile.seed + 23) * profile.colors.length)] };
            if (shadow && profile.canopy && variation > .5) {
                // Broad overlapping canopy lobes, not sharp repeated leaf stamps.
                for (const side of [-1, 1]) result.push({ ...source, x: x + side * width * .21,
                    width: width * .52, power: source.power * .62 });
            } else result.push(source);
        }
        return result;
    }
    function sampleAt(distance, level = sim.level, motion = sim.motion) {
        const profile = profiles[level], strength = [1, .32, 0][motion];
        return { key: level + ':' + motion + ':' + distance, distance, profile, strength,
            beams: strength ? field(distance, profile) : [], shadows: strength ? field(distance, profile, true) : [] };
    }
    let cached;
    function sample() {
        if (!enabled) return null;
        // Four logical pixels are below the soft penumbra's contrast threshold.
        // Cache the shared description, rather than rerasterizing static cups
        // and the cabin at every 120 Hz simulation tick. Still is ambient only.
        const distance = sim.motion === 2 ? 0 : Math.floor(game.render.scenery.scroll * .58 / 4) * 4;
        const key = sim.level + ':' + sim.motion + ':' + distance;
        if (cached?.key !== key) cached = sampleAt(distance);
        return cached;
    }
    function weight(source, x, y) {
        const d = Math.abs(x + (y - 200) * .22 - source.x) / (source.width * .5);
        return d < 1 ? (1 + Math.cos(d * Math.PI)) * .5 : 0;
    }
    function cupColor(color, position, normal, material, light) {
        const length = Math.hypot(...normal) || 1, n = normal.map(v => v / length);
        const { profile, strength } = light;
        const shade = light.shadows.reduce((v, source) => v + weight(source, position[0], position[1]) * source.power, 0) * strength;
        const sun = profile.sun * Math.max(0, -.55 * n[0] + .72 * n[1] - .42 * n[2]);
        // Coffee keeps its dark depth/crest cues; this is a restrained material
        // highlight, never a white overlay or a replacement liquid surface.
        const coffee = material === 3;
        const factor = profile.ambient.map((v, i) => (coffee ? .58 + v * .42 : v) + sun * [1, .88, .68][i] - shade * (coffee ? .18 : .36));
        for (const source of light.beams) {
            const power = weight(source, position[0], position[1]) * source.power * strength;
            const dx = (source.x - position[0]) / 600, length = Math.hypot(dx, .8, -.5);
            const diffuse = Math.max(0, (n[0] * dx + n[1] * .8 - n[2] * .5) / length);
            for (let i = 0; i < 3; i++) factor[i] += power * source.color[i] / 255 * (.25 + diffuse * .9);
        }
        return color.map((value, i) => value * clamp(factor[i], .45, 1.25));
    }
    const layer = document.createElement('canvas'); layer.width = 900; layer.height = 506;
    const context = layer.getContext('2d');
    // Only the very soft illumination field is small. Painted cabin pixels and
    // the final alpha mask keep their full resolution and crisp window edges.
    const fieldLayer = document.createElement('canvas'); fieldLayer.width = 225; fieldLayer.height = 127;
    const fieldContext = fieldLayer.getContext('2d');
    const ambientLayers = new WeakMap();
    let paintedKey = '', paintedImage;
    function ambientLayer(image, base, profile) {
        let cached = ambientLayers.get(image);
        if (cached?.profile !== profile) {
            const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 506;
            const p = canvas.getContext('2d'); p.drawImage(base, 0, 0);
            p.globalCompositeOperation = 'multiply';
            p.fillStyle = `rgb(${profile.ambient.map(v => Math.round(v * 255)).join(',')})`; p.fillRect(0, 0, 900, 506);
            p.globalCompositeOperation = 'screen';
            const sun = p.createLinearGradient(0, 60, 0, 506);
            sun.addColorStop(0, `rgba(248,212,161,${profile.sun * .45})`);
            sun.addColorStop(1, `rgba(248,212,161,${profile.sun})`);
            p.fillStyle = sun; p.fillRect(0, 0, 900, 506);
            p.globalCompositeOperation = 'destination-in'; p.drawImage(base, 0, 0);
            cached = { canvas, profile }; ambientLayers.set(image, cached);
        }
        return cached.canvas;
    }
    function band(source, shadow, strength) {
        const c = fieldContext, width = source.width, x = source.x;
        c.save(); c.transform(1, 0, -.22, 1, 44, 0);
        const gradient = c.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
        const rgb = shadow ? [40, 49, 63] : source.color;
        for (const t of [0, .15, .35, .5, .65, .85, 1]) {
            const alpha = (1 - Math.cos(t * Math.PI * 2)) * .5 * source.power * strength;
            gradient.addColorStop(t, `rgba(${rgb.join(',')},${alpha})`);
        }
        c.fillStyle = gradient; c.fillRect(x - width / 2, 0, width, 506); c.restore();
    }
    function drawCabin(c, image) {
        const light = sample(), base = game.sideInterior.layerFor(image);
        if (!base) return;
        if (!light) { game.sideInterior.drawLayer(c, base); return; }
        if (paintedImage !== image || paintedKey !== light.key) {
            const p = context;
            p.clearRect(0, 0, 900, 506); p.globalCompositeOperation = 'source-over';
            p.drawImage(ambientLayer(image, base, light.profile), 0, 0);
            // Rasterize soft bands cheaply, then apply the combined field once
            // through the native-resolution cabin alpha. Original paint stays
            // sharp, with no low-resolution window mask or per-frame readback.
            const f = fieldContext;
            f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, 225, 127);
            f.setTransform(225 / 900, 0, 0, 127 / 506, 0, 0);
            for (const shadow of light.shadows) band(shadow, true, light.strength);
            for (const beam of light.beams) band(beam, false, light.strength);
            // The current cabin's alpha is the material mask. Window holes stay
            // untouched, also with future replacement artwork/layer renderers.
            p.globalCompositeOperation = 'source-atop'; p.drawImage(fieldLayer, 0, 0, 900, 506);
            p.globalCompositeOperation = 'source-over';
            paintedImage = image; paintedKey = light.key;
        }
        game.sideInterior.drawLayer(c, layer);
    }
    function syncControl() {
        const button = document.getElementById('environmentLighting');
        button.textContent = 'Lighting: ' + (enabled ? 'on' : 'off');
        button.setAttribute('aria-pressed', String(enabled));
        button.setAttribute('aria-label', 'Environmental Lighting: ' + (enabled ? 'on' : 'off') + '. Toggle environmental lighting');
    }
    function setEnabled(value) {
        enabled = !!value; cached = null; paintedKey = '';
        try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
        syncControl();
    }
    game.lighting = { profiles, sample, sampleAt, cupColor, drawCabin, setEnabled,
        get enabled() { return enabled; }, get status() { return { enabled, key: sample()?.key || 'off', layerSize: [900, 506] }; } };
    document.getElementById('environmentLighting').onclick = () => setEnabled(!enabled);
    syncControl();
})(window.CoffeeGame);
