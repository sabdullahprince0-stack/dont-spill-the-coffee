// Canvas scenery, cup geometry, liquid, droplets and raster HUD lettering.
(function (game) {
    'use strict';
    const sim = game.state;
    const { CW, CH, clamp } = game.config;
    const $ = id => document.getElementById(id), c = $('c'), x = c.getContext('2d');
    // Presentation only: never write these values back into the physical model.
    const scenery = { scroll: 0, bump: 0, driveGain: 1, scrollRate: 0, pan: 0, sway: 0 };
    function resetScenery() {
        scenery.scroll = scenery.bump = 0;
        scenery.driveGain = 1;
        scenery.scrollRate = 0;
        scenery.pan = scenery.sway = 0;
    }
    function updateScenery(dt) {
        if (sim.state !== 'play' || dt <= 0)
            return;
        // Short events produce small physical velocity changes. Emphasize their
        // driving condition visually, only once the warning interval has ended.
        const active = sim.event && sim.t >= sim.event.start && sim.t < sim.event.start + sim.event.dur;
        const kind = active ? sim.event.kind : '';
        const gain = kind === 'FULL THROTTLE!' ? 1.9 : kind === 'BRAKE!' ? .45 : 1;
        scenery.driveGain += (gain - scenery.driveGain) * (1 - Math.exp(-dt * (gain === 1 ? 6 : 10)));
        // Keep accumulating phase; never multiply the existing displacement by
        // the gain. Cap presentation speed at ~78 px/s Gentle, ~28 px/s Minimal
        // (the window renderer applies another .58 factor). Still remains zero.
        scenery.scrollRate = Math.min(32, Math.max(0, sim.speed) * scenery.driveGain) * [4.2, 1.5, 0][sim.motion];
        scenery.scroll += scenery.scrollRate * dt;
        const limit = [1.25, .35, 0][sim.motion];
        const target = clamp(sim.ay * [.18, .045, 0][sim.motion], -limit, limit);
        scenery.bump = clamp(scenery.bump + (target - scenery.bump) * (1 - Math.exp(-12 * dt)), -limit, limit);
        // Left yaw moves the world right. Freeze the current view in Still mode;
        // do not feed either visual offset back into acceleration or sloshing.
        if (sim.motion !== 2) {
            const motionScale = [1, .35][sim.motion];
            const pan = clamp(-sim.yawRate * 70, -14, 14) * motionScale;
            const sway = clamp(-sim.ax * .002, -.006, .006) * motionScale;
            scenery.pan += (pan - scenery.pan) * (1 - Math.exp(-7 * dt));
            scenery.sway += (sway - scenery.sway) * (1 - Math.exp(-7 * dt));
        }
    }
    const cavity = [[.211, .181], [.23, .137], [.276, .108], [.34, .091], [.42, .079], [.50, .079], [.58, .088], [.64, .107], [.683, .138], [.706, .171], [.705, .195], [.684, .224], [.646, .248], [.59, .270], [.52, .286], [.456, .290], [.39, .284], [.33, .271], [.28, .251], [.242, .225], [.218, .202]];
    const spriteW = 460, spriteH = 460 * 1312 / 1199, originX = -210, originY = -245;
    function text(s, a, b, size = 18, color = '#ebdab9', align = 'left') {
        s = String(s).toUpperCase();
        let scale = size / 64;
        let width = [...s].reduce((n, ch) => n + (game.assets.glyphs[ch]?.[4] || 18) * scale, 0);
        let left = align === 'right' ? a - width : align === 'center' ? a - width / 2 : a;
        if (!game.assets.ready(game.assets.images.font)) {
            x.fillStyle = color;
            x.font = `${size}px Georgia`;
            x.textAlign = align;
            x.fillText(s, a, b + size * .8);
            return;
        }
        x.save();
        x.shadowColor = '#1c120c';
        x.shadowBlur = 5;
        x.shadowOffsetY = 2;
        for (const ch of s) {
            let g = game.assets.glyphs[ch];
            if (g) {
                if (ch !== ' ')
                    x.drawImage(game.assets.images.font, g[0], g[1], g[2], g[3], left - 4 * scale, b - 5 * scale, g[2] * scale, g[3] * scale);
                left += g[4] * scale;
            }
            else
                left += 18 * scale;
        }
        x.restore();
    }
    function cupPoint(u, v) {
        const a = originX + u * spriteW;
        const b = (originY + v * spriteH) * (1 + .12 * Math.sin(sim.tiltZ));
        const y = 350 - 18 * Math.sin(sim.tiltZ) + Math.sin(sim.t * 23) * sim.ay * [1, .55, 0][sim.motion];
        return [450 + a * Math.cos(sim.tiltX) - b * Math.sin(sim.tiltX), y + a * Math.sin(sim.tiltX) + b * Math.cos(sim.tiltX)];
    }
    function drawStreet() {
        let im = game.routes.imageFor('street');
        if (!game.assets.ready(im))
            return;
        // Use the original renderer (including its tint) while the PNG is unavailable.
        if (game.routes.art[sim.level].panorama && im === game.routes.art[sim.level].street) {
            drawPanorama(im);
            return;
        }
        let ht = 294, wd = ht * im.width / im.height;
        for (let side = 0; side < 2; side++) {
            x.save();
            x.beginPath();
            x.rect(side * 450, 0, 450, CH);
            x.clip();
            let delta = (scenery.scroll * .58 * (side ? 1 : -1) + scenery.pan + (side ? wd * .43 : wd * .15)) % wd;
            let pos = ((delta % wd) + wd) % wd - wd;
            for (let i = 0; i < 3; i++)
                x.drawImage(im, pos + i * wd, 93, wd, ht);
            x.restore();
        }
        // Slight dusk tint keeps the windows in the same palette.
        x.fillStyle = game.routes.art[sim.level].tint;
        x.fillRect(0, 0, CW, CH);
    }
    let panoramaImage, panoramaTile, panoramaPattern;
    function drawPanorama(im) {
        if (panoramaImage !== im) {
            // The supplied edges are different. Blend only a narrow end/head overlap
            // once in memory; keep the source file, colors and uniform scale intact.
            const overlap = Math.round(im.naturalHeight * .16);
            const period = im.naturalWidth - overlap;
            panoramaTile = document.createElement('canvas');
            panoramaTile.width = period;
            panoramaTile.height = im.naturalHeight;
            const tile = panoramaTile.getContext('2d');
            tile.drawImage(im, overlap, 0, period, im.naturalHeight, 0, 0, period, im.naturalHeight);
            const head = document.createElement('canvas');
            head.width = overlap;
            head.height = im.naturalHeight;
            const blend = head.getContext('2d');
            blend.drawImage(im, 0, 0);
            blend.globalCompositeOperation = 'destination-in';
            const fade = blend.createLinearGradient(0, 0, overlap, 0);
            fade.addColorStop(0, 'rgba(0,0,0,0)');
            fade.addColorStop(1, 'rgba(0,0,0,1)');
            blend.fillStyle = fade;
            blend.fillRect(0, 0, overlap, im.naturalHeight);
            tile.drawImage(head, period - overlap, 0);
            panoramaPattern = x.createPattern(panoramaTile, 'repeat-x');
            panoramaImage = im;
        }
        const scale = 294 / im.naturalHeight;
        const width = panoramaTile.width * scale;
        for (let side = 0; side < 2; side++) {
            x.save();
            x.beginPath();
            x.rect(side * 450, 0, 450, CH);
            x.clip();
            // Same directions, pixel speed and scale; raise this artwork's lower
            // skyline so the storefronts and curb sit naturally above the sill.
            const delta = scenery.scroll * .58 * (side ? 1 : -1) + scenery.pan + width * (side ? .43 : .15);
            const pos = ((delta % width) + width) % width - width;
            x.translate(pos, 40);
            x.scale(scale, scale);
            x.fillStyle = panoramaPattern;
            // A repeating pattern avoids subpixel gaps between separate drawImage tiles.
            x.fillRect(-pos / scale, 0, CW / scale, im.naturalHeight);
            x.restore();
        }
    }
    function drawCup() {
        let cup = game.routes.imageFor('cup');
        if (!game.assets.ready(cup))
            return;
        x.save();
        x.translate(450, 350 - 18 * Math.sin(sim.tiltZ) + Math.sin(sim.t * 23) * sim.ay * [1, .55, 0][sim.motion]);
        x.rotate(sim.tiltX);
        // A restrained affine pitch keeps the approved hand/cup sprite and the
        // liquid mask together. This is a 2D projection, not new character art.
        x.scale(1, 1 + .12 * Math.sin(sim.tiltZ));
        x.drawImage(cup, originX, originY, spriteW, spriteH);
        if (sim.amount > .001) {
            x.save();
            x.translate(originX, originY);
            x.scale(spriteW, spriteH);
            x.beginPath();
            cavity.forEach(([u, v], i) => i ? x.lineTo(u, v) : x.moveTo(u, v));
            x.closePath();
            x.clip();
            game.render.drawLiquid();
            x.restore();
        }
        x.restore();
    }
    // All values here are presentation geometry. Never change cupPoint(), the
    // simulation slopes, liquid amount or particle trajectories to exaggerate it.
    function liquidGeometry() {
        const sx = Math.tan(sim.sloshX), sz = Math.tan(sim.sloshZ);
        const magnitude = Math.hypot(sx, sz);
        const nx = magnitude > .00001 ? sx / magnitude : 0;
        const nz = magnitude > .00001 ? sz / magnitude : 0;
        const fill = clamp(sim.amount, 0, 1), strength = Math.tanh(magnitude * 2);
        const wave = .52 * strength;
        const newest = sim.drops[sim.drops.length - 1], wet = newest && dropDepth.get(newest);
        const aligned = !wet || nx * wet.nx + nz * wet.nz > .8;
        const spilling = sim.lastSpill > 0 && sim.t - sim.lastSpill < .16 && sim.drops.length > 0 && aligned;
        let depth = 1 - game.config.fill0 * fill;
        if (spilling) depth = Math.min(depth, wave);
        // Intersect a tilted plane with the tapered inner wall. These projected
        // top/bottom sections fit the painted cavity; they are not new physics.
        // In particular the far wall is deeper in view than the near inner lip.
        function surface(px, pz) {
            const rise = wave * (nx * px + nz * pz);
            const d = clamp((depth - rise) / (1 - .28 * rise), .003, .98);
            return [.458 + (.244 - .096 * d) * px,
                .184 + .028 * d - (.103 - .091 * d) * pz];
        }
        function point(angle, fraction = 1) {
            return surface(Math.cos(angle) * fraction, Math.sin(angle) * fraction);
        }
        function bodyPoint(angle) {
            const front = Math.max(0, -Math.sin(angle));
            // The near inner wall occludes the lower volume. A small dry strip
            // is exposed there when the wave retreats toward the windshield.
            return [.458 + .244 * Math.cos(angle),
                .184 - .103 * Math.sin(angle) - .015 * Math.max(0, nz) * strength * front * front];
        }
        return { nx, nz, fill, strength, depth, spilling, point, surface, bodyPoint };
    }
    function liquidPath(geometry, fraction = 1, body = false) {
        x.beginPath();
        const count = body ? 48 : 96;
        for (let i = 0; i <= count; i++) {
            const angle = i / 96 * Math.PI * 2;
            const p = geometry.point(angle, fraction);
            i ? x.lineTo(...p) : x.moveTo(...p);
        }
        if (body) {
            // Continue the mass underneath the far contact line all the way to
            // the occluding front wall, rather than extruding a floating puck.
            const right = geometry.point(0), left = geometry.point(Math.PI);
            x.quadraticCurveTo(.20, left[1] + .025, .18, .34);
            x.lineTo(.74, .34);
            x.quadraticCurveTo(.72, right[1] + .025, ...right);
        }
        x.closePath();
    }
    function drawLiquid() {
        const g = liquidGeometry();
        // The existing cavity clip protects the painted rim, cup and hand.
        // Body first: leave the dry inner wall visible above the contact line.
        x.save();
        x.beginPath();
        for (let i = 0; i <= 96; i++) {
            const p = g.bodyPoint(i / 96 * Math.PI * 2);
            i ? x.lineTo(...p) : x.moveTo(...p);
        }
        x.closePath(); x.clip();
        liquidPath(g, 1, true);
        const body = x.createLinearGradient(0, .12, 0, .29);
        body.addColorStop(0, '#2d1b11');
        body.addColorStop(.65, '#29190f');
        body.addColorStop(1, '#20130d');
        x.fillStyle = body; x.fill();
        x.restore();

        x.save();
        liquidPath(g); x.clip();
        const back = g.surface(0, .8), front = g.surface(0, -.8);
        const surface = x.createLinearGradient(back[0], back[1], front[0] + .0001, front[1]);
        surface.addColorStop(0, '#4d3020');
        surface.addColorStop(.45, '#392116');
        surface.addColorStop(1, '#29190f');
        x.fillStyle = surface; x.fillRect(.20, .07, .52, .24);
        // The source texture supplies brush grain, not a high-contrast oval
        // pasted over the opening. Map it through the projected liquid plane.
        if (game.assets.ready(game.assets.images.liquid)) {
            const c = g.surface(0, 0), a = g.surface(.6, 0), b = g.surface(0, .6);
            x.save();
            x.transform((a[0] - c[0]) / .6, (a[1] - c[1]) / .6,
                (b[0] - c[0]) / .6, (b[1] - c[1]) / .6, c[0], c[1]);
            x.globalAlpha = .13;
            x.drawImage(game.assets.images.liquid, -1, -1, 2, 2);
            x.restore();
        }
        // Broad soft reflection, following the plane, with a dark foreground
        // transition into the body. No bright perimeter that outlines a disk.
        const shine = x.createLinearGradient(.458 - g.nx * .20, .12 + g.nz * .06,
            .458 + g.nx * .20 + .001, .28 - g.nz * .06);
        shine.addColorStop(0, 'rgba(190,140,85,.10)');
        shine.addColorStop(.45, 'rgba(143,92,51,.04)');
        shine.addColorStop(1, 'rgba(8,5,3,.28)');
        x.fillStyle = shine; x.fillRect(.20, .07, .52, .24);

        const movement = Math.min(1, Math.hypot(sim.sloshVX, sim.sloshVZ));
        const phase = sim.motion === 2 ? 0 : sim.t * 2;
        for (let wave = 0; wave < 3; wave++) {
            const position = -.38 + wave * .33 + Math.sin(phase - wave) * .025 * movement;
            const span = Math.sqrt(1 - position * position) * .72;
            x.beginPath();
            for (let i = 0; i <= 24; i++) {
                const along = -span + span * i / 12;
                const bend = position + .035 * Math.cos(along * 3);
                const px = g.nx * bend - g.nz * along, pz = g.nz * bend + g.nx * along;
                const p = g.surface(px, pz);
                i ? x.lineTo(...p) : x.moveTo(...p);
            }
            x.strokeStyle = wave % 2 ? '#bd905f' : '#805333';
            x.lineWidth = .001;
            x.globalAlpha = g.strength * (.07 + movement * .11) * [1, .7, .55][sim.motion];
            x.stroke();
        }
        x.restore();
        // A dark contact shadow and broken high-side meniscus join the surface
        // to the original inner wall. Avoid drawing a complete luminous ellipse.
        const crest = Math.atan2(g.nz, g.nx);
        for (let i = 0; i < 80; i++) {
            const a = i / 80 * Math.PI * 2;
            const raised = Math.max(0, Math.cos(a - crest));
            x.beginPath(); x.moveTo(...g.point(a)); x.lineTo(...g.point(a + Math.PI / 40));
            if (Math.sin(a) >= 0) {
                x.strokeStyle = '#130c08'; x.lineWidth = .0015; x.globalAlpha = .18; x.stroke();
            }
            if (raised > .6 && i % 5 !== 0 && Math.sin(a) > -.3) {
                x.strokeStyle = '#a67847'; x.lineWidth = .0015;
                x.globalAlpha = .12 + .20 * g.strength; x.stroke();
            }
        }
        if (g.spilling) {
            x.beginPath();
            for (let i = 0; i <= 18; i++) {
                const a = crest - .18 + i / 18 * .36;
                const p = [.458 + .244 * .994 * Math.cos(a), .184 - .103 * .994 * Math.sin(a)];
                i ? x.lineTo(...p) : x.moveTo(...p);
            }
            x.strokeStyle = '#664025'; x.lineWidth = .006; x.globalAlpha = .9; x.stroke();
        }
        x.globalAlpha = 1;
    }
    function drawSloshGuide() {
        const guide = game.counterbalance, keys = guide.keys;
        if (!guide.enabled || !keys || sim.state !== 'play') return;
        // Follow the cup without rotating the keys. The guide shows the INPUT,
        // not the direction coffee travels. Short taps, never a hold instruction.
        const rim = cupPoint(.706, .184), cx = clamp(rim[0] + 68, 190, CW - 110);
        const cy = clamp(rim[1] + 30, 180, CH - 120);
        x.save();
        const label = keys.split('').join(' + ');
        const width = keys.length > 1 ? 126 : 104;
        const anticipating = guide.phase === 'anticipation';
        x.globalAlpha = anticipating ? .42 : .95;
        x.fillStyle = 'rgba(31,21,14,.78)';
        x.fillRect(cx - width / 2, cy - 8, width, 54);
        x.strokeStyle = '#9c805c'; x.lineWidth = 1;
        x.beginPath(); x.moveTo(cx - width / 2 + 5, cy + 45);
        x.quadraticCurveTo(cx, cy + 43, cx + width / 2 - 5, cy + 45); x.stroke();
        text(label, cx, cy - 1, 28, undefined, 'center');
        text(anticipating ? 'PREPARE ONLY' : 'TAP TO BALANCE', cx, cy + 29, 11, undefined, 'center');
        x.restore();
    }
    const dropDepth = new WeakMap();
    function drawDrops(farSide) {
        for (const d of sim.drops) {
            if (!dropDepth.has(d)) {
                const sx = Math.tan(sim.sloshX), sz = Math.tan(sim.sloshZ), norm = Math.hypot(sx, sz) || 1;
                dropDepth.set(d, { far: sim.sloshZ > .06, nx: sx / norm, nz: sz / norm });
            }
            if (dropDepth.get(d).far !== farSide) continue;
            x.save(); x.translate(d.x,d.y); x.rotate(Math.atan2(d.vy,d.vx)+Math.PI/2);
            x.globalAlpha = Math.min(1,d.life*2);
            x.fillStyle = '#49291a'; x.beginPath(); x.ellipse(0,0,3*(d.size||1),6*(d.size||1),0,0,7); x.fill();
            x.strokeStyle='#ba8652'; x.lineWidth=.8; x.beginPath(); x.moveTo(-1,-4); x.lineTo(-2,0); x.stroke(); x.restore();
        }
    }
    function draw() {
        x.clearRect(0, 0, CW, CH);
        x.fillStyle = '#211b17';
        x.fillRect(0, 0, CW, CH);
        x.save();
        // Give the exterior its own damped bump response, with no camera shake
        // added on top. The interior and cup retain their original motion.
        x.translate(CW / 2, CH / 2 + (sim.motion === 2 ? 0 : scenery.bump));
        x.scale(1.017, 1.017);
        x.translate(-CW / 2, -CH / 2);
        game.render.drawStreet();
        x.restore();
        x.save();
        let j = Math.sin(sim.t * 31) * sim.ay * [.13, .035, 0][sim.motion];
        x.translate(CW / 2, CH / 2 + j);
        x.rotate(scenery.sway);
        x.scale(1.017, 1.017);
        x.translate(-CW / 2, -CH / 2);
        let interior = game.routes.imageFor('interior');
        if (game.assets.ready(interior))
            x.drawImage(interior, 0, 0, CW, CH);
        x.restore();
        drawDrops(true);
        game.render.drawCup();
        drawDrops(false);
        let top = x.createLinearGradient(0, 0, 0, 105);
        top.addColorStop(0, 'rgba(18,13,10,.65)');
        top.addColorStop(1, 'rgba(18,13,10,0)');
        x.fillStyle = top;
        x.fillRect(0, 0, CW, 105);
        let bottom = x.createLinearGradient(0, CH - 95, 0, CH);
        bottom.addColorStop(0, 'rgba(18,13,10,0)');
        bottom.addColorStop(1, 'rgba(18,13,10,.65)');
        x.fillStyle = bottom;
        x.fillRect(0, CH - 95, CW, 95);
        game.render.text(`ROUTE 0${sim.level + 1}`, 25, 23, 23);
        game.render.text(game.routes.levels[sim.level][0], 25, 51, 16);
        game.render.text('COFFEE LEFT', 875, 22, 19, undefined, 'right');
        game.render.text(`${Math.round(sim.amount * 100)}%`, 875, 48, 43, undefined, 'right');
        x.strokeStyle = '#d2b78c';
        x.lineWidth = 1.5;
        x.globalAlpha = .4;
        x.beginPath();
        x.moveTo(776, 100);
        x.quadraticCurveTo(827, 98, 875, 100);
        x.stroke();
        x.globalAlpha = 1;
        x.beginPath();
        x.moveTo(776, 100);
        x.lineTo(776 + 99 * sim.amount, 100);
        x.stroke();
        if (sim.event && sim.t < sim.event.start + sim.event.dur) {
            let warning = sim.t < sim.event.start;
            let s = warning ? 'INCOMING: ' + sim.event.kind : sim.event.kind;
            game.render.text(s, 450, 70, warning ? 18 : 31, undefined, 'center');
        }
        if (sim.turn && sim.t < sim.turn.start + sim.turn.dur) {
            const warning = sim.t < sim.turn.start;
            game.render.text((warning ? 'INCOMING: ' : '') + sim.turn.kind, 450, 105, warning ? 14 : 20, undefined, 'center');
        }
        if (sim.bumpEvent && sim.t < sim.bumpEvent.start + sim.bumpEvent.dur)
            game.render.text(sim.t < sim.bumpEvent.start ? 'INCOMING: POTHOLE!' : 'POTHOLE!', 450, 132, 14, undefined, 'center');
        game.render.text(`${Math.round(sim.speed * 3.6)} KM/H`, 25, CH - 78, 30);
        game.render.text(`LONG ${sim.az.toFixed(1)} M/S²`, 25, CH - 46, 13);
        game.render.text(`LAT ${sim.ax.toFixed(1)} M/S²`, 25, CH - 27, 13);
        const lateral = Math.abs(sim.sloshX) < .05 ? '' : sim.sloshX > 0 ? 'RIGHT' : 'LEFT';
        const longitudinal = Math.abs(sim.sloshZ) < .05 ? '' : sim.sloshZ > 0 ? 'FORWARD' : 'BACK';
        game.render.text('COFFEE: ' + ([lateral, longitudinal].filter(Boolean).join(' / ') || 'CENTER'), 450, CH - 39, 12, undefined, 'center');
        game.render.text('TO CAMPUS', 875, CH - 78, 18, undefined, 'right');
        game.render.text(`${Math.max(0, Math.ceil(game.routes.levels[sim.level][1] - sim.t))} S LEFT`, 875, CH - 53, 26, undefined, 'right');
        let progress = clamp(sim.t / game.routes.levels[sim.level][1], 0, 1);
        x.strokeStyle = '#e0c6a0';
        x.lineWidth = 1.3;
        x.globalAlpha = .25;
        x.beginPath();
        x.moveTo(25, CH - 14);
        x.lineTo(875, CH - 14);
        x.stroke();
        x.globalAlpha = 1;
        x.beginPath();
        x.moveTo(25, CH - 14);
        x.lineTo(25 + 850 * progress, CH - 14);
        x.stroke();
        drawSloshGuide();
        $('route').textContent = `Route ${sim.level + 1}/${game.routes.levels.length} · ${game.routes.levels[sim.level][0]}`;
        $('coffee').textContent = `Coffee ${Math.round(sim.amount * 100)}%`;
        $('accel').textContent = `Lateral ${sim.ax.toFixed(1)} m/s² · Longitudinal ${sim.az.toFixed(1)} m/s²`;
        $('distance').textContent = `Distance ${Math.round(sim.dist)} m`;
    }
    game.render = {
        // Retain the old toggle API for the review tools; preference lives in
        // the read-only coach, outside the simulation state.
        get sloshGuide() { return game.counterbalance.enabled; },
        set sloshGuide(value) { game.counterbalance.setEnabled(value); },
        liquidGeometry,
        drawLiquid,
        drawSloshGuide,
        scenery,
        resetScenery,
        updateScenery,
        text,
        cupPoint,
        drawStreet,
        drawCup,
        draw
    };
})(window.CoffeeGame);
