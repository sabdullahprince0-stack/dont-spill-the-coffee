// Canvas scenery, 3D cup composition, accessible guidance and raster HUD lettering.
(function (game) {
    'use strict';
    const sim = game.state;
    const { CW, CH, clamp } = game.config;
    const $ = id => document.getElementById(id), c = $('c'), x = c.getContext('2d');
    // Presentation only: never write these values back into the physical model.
    const speedPresentation = Object.freeze({ initialRate: 60, minimumRate: 16.8,
        maximumRate: 240, acceleration: 1.1, braking: .7 });
    const scenery = { scroll: 0, bump: 0, scrollRate: 0, pan: 0, sway: 0,
        distance: 0, velocity: speedPresentation.initialRate };
    function travelRate() {
        // Gentle-equivalent canvas px/s, shared with audio even in Still mode.
        // This exaggerated presentation velocity is never a physical measurement.
        return sim.speed > 0 ? scenery.velocity : 0;
    }
    function resetScenery() {
        game.immersion.reset();
        scenery.scroll = scenery.bump = 0;
        scenery.distance = sim.dist;
        scenery.scrollRate = 0;
        scenery.velocity = speedPresentation.initialRate;
        scenery.pan = scenery.sway = 0;
        game.deliveryScenery.reset();
    }
    function updateScenery(dt) {
        game.immersion.update(dt);
        if (dt <= 0)
            return;
        // physics.step already integrates distance at 120 Hz. Consume that
        // displacement once; never reintegrate speed or scale the old phase.
        // Include the last physical step before an ending freezes the scene.
        const travelled = Math.max(0, sim.dist - scenery.distance);
        if (sim.state !== 'play' && !((sim.state === 'end' || sim.state === 'arrival') && travelled > 0)) return;
        const comfort = [1, 1.5 / 4.2, 0][sim.motion];
        // Integrate the existing, smoothed longitudinal acceleration at 120 Hz.
        // Event endings/warnings/turns never supply a new cruise speed. Residual
        // acceleration settles naturally; braking alone sheds accumulated speed.
        // The bounds are readability limits, independent of the SI vehicle clamp
        // and brake eligibility. No extra velocity smoother or event multiplier.
        const braking = sim.az < 0;
        const response = braking ? speedPresentation.braking : speedPresentation.acceleration;
        const remaining = braking ? scenery.velocity - speedPresentation.minimumRate :
            speedPresentation.maximumRate - scenery.velocity;
        // Taper acceleration near the bounds, so repeated throttle still builds
        // speed without hitting a hard plateau on the first ordinary event.
        const change = remaining * -Math.expm1(-Math.abs(sim.az) * response * dt);
        scenery.velocity = clamp(scenery.velocity + (braking ? -change : change),
            speedPresentation.minimumRate, speedPresentation.maximumRate);
        // Consume NEW distance once; never rescale the accumulated texture phase.
        // .58 is the existing panorama phase factor. Still consumes hidden travel
        // while retaining velocity so changing comfort modes cannot cause catch-up.
        scenery.scrollRate = travelRate() * comfort / .58;
        scenery.scroll += sim.speed > 0 ? travelled / sim.speed * scenery.scrollRate : 0;
        scenery.distance = sim.dist;
        game.deliveryScenery.update(scenery);
        if (sim.state !== 'play') return;
        const limit = [1.25, .35, 0][sim.motion];
        const target = clamp(sim.ay * [.18, .045, 0][sim.motion], -limit, limit);
        scenery.bump = clamp(scenery.bump + (target - scenery.bump) * (1 - Math.exp(-12 * dt)), -limit, limit);
        // Left yaw moves the world right. Freeze the current view in Still mode;
        // do not feed either visual offset back into acceleration or sloshing.
        if (sim.motion !== 2) {
            const motionScale = [1, .35][sim.motion];
            const pan = clamp(-sim.yawRate * 70, -14, 14) * motionScale;
            const viewAcceleration = game.perspective.toView(sim.ax, sim.az);
            const sway = clamp(-viewAcceleration.x * .002, -.006, .006) * motionScale;
            scenery.pan += (pan - scenery.pan) * (1 - Math.exp(-7 * dt));
            scenery.sway += (sway - scenery.sway) * (1 - Math.exp(-7 * dt));
        }
    }
    const spriteW = 460, spriteH = 460 * 1312 / 1199, originX = -210, originY = -245;
    function textWidth(s, size = 18) {
        return [...String(s).toUpperCase()].reduce((n, ch) => n + (game.assets.glyphs[ch]?.[4] || 18) * size / 64, 0);
    }
    // Story headings share these exact glyph placements on their own canvas.
    // Existing HUD callers keep the gameplay context and all original defaults.
    function text(s, a, b, size = 18, color = '#ebdab9', align = 'left', context = x) {
        const x = context;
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
    // Legacy spawn coordinates remain authoritative for particle physics only.
    // The 3D adapter maps them to its rim without changing their trajectories.
    function cupPoint(u, v) {
        const a = originX + u * spriteW;
        const b = (originY + v * spriteH) * (1 + .12 * Math.sin(sim.tiltZ));
        const y = 350 - 18 * Math.sin(sim.tiltZ) + Math.sin(sim.t * 23) * sim.ay * [1, .55, 0][sim.motion];
        return [450 + a * Math.cos(sim.tiltX) - b * Math.sin(sim.tiltX), y + a * Math.sin(sim.tiltX) + b * Math.cos(sim.tiltX)];
    }
    function drawStreet() {
        if (game.deliveryScenery.draw(x, scenery, (im, height, top, scroll) => {
            const layers = prepareStreet(im), width = layers.tile.width * height / im.naturalHeight;
            paintStreetLayer(layers.pattern, im, width, width * .15 + scroll * .58, top, height);
        }, prepareStreet)) return;
        let im = game.routes.imageFor('street');
        if (!game.assets.ready(im))
            return;
        drawSideStreet(im);
    }
    const streetLayers = new WeakMap();
    function prepareStreet(im, roadParallax = false) {
        let layers = streetLayers.get(im);
        if (!layers) {
            // The supplied edges are different. Blend only a narrow end/head overlap
            // once in memory; keep the source file, colors and uniform scale intact.
            const overlap = Math.round(im.naturalHeight * .16);
            const period = im.naturalWidth - overlap;
            const panoramaTile = document.createElement('canvas');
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
            layers = { tile: panoramaTile, pattern: x.createPattern(panoramaTile, 'repeat-x') };
            streetLayers.set(im, layers);
        }
        if (roadParallax && !layers.roadReady) {
            // Only the two inspected custom panoramas have an unobstructed road
            // below 89.5% height. Blend within that asphalt, below every building
            // and curb, so signs/poles never split into independently moving rows.
            const road = document.createElement('canvas');
            road.width = layers.tile.width; road.height = layers.tile.height;
            const r = road.getContext('2d');
            r.drawImage(layers.tile, 0, 0);
            r.globalCompositeOperation = 'destination-in';
            const fade = r.createLinearGradient(0, road.height * .895, 0, road.height * .915);
            fade.addColorStop(0, 'rgba(0,0,0,0)');fade.addColorStop(1, 'rgba(0,0,0,1)');
            r.fillStyle = fade;r.fillRect(0, 0, road.width, road.height);
            layers.road = x.createPattern(road, 'repeat-x');
            layers.roadReady = true;
        }
        return layers;
    }
    function paintStreetLayer(pattern, im, width, phase, top, height = 294) {
        const scale = height / im.naturalHeight;
        const pos = ((phase % width) + width) % width - width;
        x.save();x.translate(pos, top);x.scale(scale, scale);
        x.fillStyle = pattern;
        x.fillRect(-pos / scale, 0, CW / scale, im.naturalHeight);
        x.restore();
    }
    function drawSideStreet(im) {
        const custom = game.routes.art[sim.level].panorama && im === game.routes.art[sim.level].street;
        const layers = prepareStreet(im, custom);
        const width = layers.tile.width * 294 / im.naturalHeight;
        const travel = scenery.scroll * .58;
        const origin = width * .15, top = custom ? 40 : 93;
        // Front is left: positive distance moves the whole scene right. Yaw is
        // represented by passenger sway; adding yaw pan here could reverse the
        // panorama at low speed. The cabin never receives either texture phase.
        paintStreetLayer(layers.pattern, im, width, origin + travel, top);
        if (custom) paintStreetLayer(layers.road, im, width, origin + travel * 1.035, top);
        else {
            x.fillStyle = game.routes.art[sim.level].tint;
            x.fillRect(0, 0, CW, CH);
        }
    }
    function drawCup() { game.cup3dBridge.drawCup(x); }
    function drawSloshGuide() {
        const guide = game.counterbalance, playing = sim.state === 'play';
        guide.syncPreparation();
        const feedback = $('balanceFeedback'), warning = $('predictiveWarning');
        const preparation=guide.preparation;
        const view = game.perspective.toView;
        const upcoming = guide.enabled && playing && preparation?.stage==='prepare';
        warning.hidden = !upcoming;
        if (upcoming) {
            const keys=preparation.keys?preparation.keys.split('').join(' + '):'UPRIGHT';
            const degrees=value=>Math.round(value*180/Math.PI);
            const target=view(preparation.target.x,preparation.target.z);
            const message = 'PREPARE ONLY'+(guide.forecast?.combined?' (BOTH)':'')+': ' + keys + ' · Side '+degrees(target.x)+'° / Away '+degrees(target.z)+
                '° · Wait for force; follow current target.';
            if (warning.textContent !== message) warning.textContent = message;
        }
        // Preparation is visible on the very first warning frame, independent
        // of the settled-coffee fade. It never changes current alignment cues.
        if(guide.mode==='beginner' && guide.enabled && playing && preparation?.opacity>0)
            game.cup3dBridge.drawGhost(x,preparation.target,'#b9c9e6',true,preparation.opacity);
        const visible = guide.enabled && playing && guide.opacity > .025;
        feedback.hidden = !visible;
        if (!visible) return;
        const result = guide.balance, desired = guide.target;
        const actualView=view(sim.tiltX,sim.tiltZ), desiredView=view(desired.x,desired.z);
        const degrees = value => Math.round(value * 180 / Math.PI);
        feedback.textContent = result.label + ' · Dot = your angle; diamond = current target · Side ' +
            degrees(actualView.x) + '/' + degrees(desiredView.x) + '° · Away '+
            degrees(actualView.z) + '/' + degrees(desiredView.z) + '°';
        feedback.style && (feedback.style.color = result.color);
        feedback.style && (feedback.style.opacity = guide.opacity);
        if (guide.mode === 'beginner') game.cup3dBridge.drawGhost(x, desired, result.color, false, guide.opacity);
        // Keep the compact panel still. The ghost alone follows the cup's shared
        // projection/pivot/bump; neither is transformed by cabin movement twice.
        const cx = 714, cy = 260, width = 174;
        x.save();x.globalAlpha = guide.opacity * .94;
        x.fillStyle = 'rgba(31,21,14,.78)';x.fillRect(cx-width/2,cy-8,width,100);
        text(result.label,cx,cy,20,undefined,'center');
        const keys=guide.recommendation.split('').join(' + ');
        text(keys || (result.kind === 'balanced' ? 'HOLD ANGLE' : 'MATCH ANGLE'),cx,cy+26,keys?26:16,undefined,'center');
        for (const [row,actual,required] of [[0,actualView.x,desiredView.x],[1,actualView.z,desiredView.z]]) {
            const y=cy+65+row*18,left=cx-36;
            text(row?'F/B':'L/R',left-10,y-7,12,undefined,'right');
            x.strokeStyle='#bca88e';x.lineWidth=1.5;x.beginPath();x.moveTo(left,y);x.lineTo(left+100,y);x.stroke();
            const targetX=left+50+required/game.cupControls.limit*48,actualX=left+50+actual/game.cupControls.limit*48;
            x.strokeStyle=result.color;x.lineWidth=2.5;
            x.beginPath();x.moveTo(targetX,y-5);x.lineTo(targetX+5,y);x.lineTo(targetX,y+5);x.lineTo(targetX-5,y);x.closePath();x.stroke();
            x.fillStyle='#f6e9d2';x.beginPath();x.arc(actualX,y,3,0,Math.PI*2);x.fill();
        }
        x.restore();
    }
    function drawDrops(farSide) { game.cup3dBridge.drawDrops(x,farSide); }
    function draw() {
        // Cutscenes and the menu own presentation; keep the hidden 3D view cached.
        if (sim.state === 'story' || $('game').hidden) return;
        if (game.arrival?.status.phase === 'results') return;
        x.clearRect(0, 0, CW, CH);
        x.fillStyle = '#211b17';
        x.fillRect(0, 0, CW, CH);
        x.save();
        // Bounded passenger motion affects only the view through/inside the cabin.
        const settling = game.arrival?.active;
        const strength = settling ? game.arrival.settleScale : 1;
        const originalCamera = game.immersion.camera;
        const camera = sim.motion === 2 ? { x: 0, y: 0, roll: 0 } : {
            x: originalCamera.x * strength, y: originalCamera.y * strength, roll: originalCamera.roll * strength };
        x.translate(CW / 2 + camera.x, CH / 2 + camera.y + (sim.motion === 2 ? 0 : scenery.bump * strength));
        x.rotate(camera.roll);
        x.scale(1.017, 1.017);
        x.translate(-CW / 2, -CH / 2);
        game.render.drawStreet();
        x.restore();
        x.save();
        let j = Math.sin(sim.t * 31) * sim.ay * [.13, .035, 0][sim.motion] * strength;
        x.translate(CW / 2 + camera.x, CH / 2 + j + camera.y);
        x.rotate((sim.motion === 2 ? 0 : scenery.sway * strength) + camera.roll);
        x.scale(1.017, 1.017);
        x.translate(-CW / 2, -CH / 2);
        let interior = game.routes.imageFor('interior');
        if (game.assets.ready(interior)) {
            game.lighting.drawCabin(x,interior);
        }
        x.restore();
        if (!settling) drawDrops(true);
        game.render.drawCup();
        if (!settling) drawDrops(false);
        // The arrival camera owns this clean cabin shot. Leave every physical
        // value/event intact while omitting HUD, warnings, ghosts and minimap.
        if (settling) return;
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
        {
            game.render.text('FRONT',25,144,12);
            x.strokeStyle='#d2b78c';x.lineWidth=1.5;
            x.beginPath();x.moveTo(56,165);x.lineTo(25,165);x.lineTo(32,160);x.moveTo(25,165);x.lineTo(32,170);x.stroke();
        }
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
        const wave=game.perspective.toView(sim.sloshX,sim.sloshZ);
        const lateral = Math.abs(wave.x) < .05 ? '' : wave.x > 0 ? 'RIGHT' : 'LEFT';
        const longitudinal = Math.abs(wave.z) < .05 ? '' : wave.z > 0 ? 'AWAY' : 'TOWARD YOU';
        game.render.text('COFFEE: ' + ([lateral, longitudinal].filter(Boolean).join(' / ') || 'CENTER'), 450, CH - 39, 12, undefined, 'center');
        game.render.text(sim.level === 3 ? 'TO CAMPUS' : 'NEXT STOP', 875, CH - 78, 18, undefined, 'right');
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
        game.minimap.draw();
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
        drawSloshGuide,
        scenery,
        speedPresentation,
        travelRate,
        resetScenery,
        updateScenery,
        text,
        textWidth,
        cupPoint,
        drawStreet,
        drawCup,
        draw
    };
})(window.CoffeeGame);
