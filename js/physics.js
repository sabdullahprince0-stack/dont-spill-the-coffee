// X: right, Y: up, Z: forward. Fixed-step vehicle and circular-cup model.
(function (game) {
    'use strict';
    const sim = game.state;
    const { G, W, H, fill0, clamp } = game.config;
    // Disk quadrature: integrate liquid height across circular chords. Weights
    // sum to one, so capacity is a mean height (model units, not SI metres).
    const disk = Array.from({ length: 64 }, (_, i) => {
        const u = -1 + (i + .5) / 32;
        return { u, weight: Math.sqrt(1 - u * u) };
    });
    const diskWeight = disk.reduce((sum, p) => sum + p.weight, 0);
    function rimCapacity(slopeX, slopeZ, splash = 0) {
        const rise = W / 2 * Math.hypot(slopeX, slopeZ);
        const rim = Math.max(0, H - splash);
        // Highest point anywhere on the circular rim is center + R*|slope|.
        // At spill onset it touches the rim. Clip the bottom for deep tilts.
        if (2 * rise <= rim) return rim - rise;
        const center = rim - rise;
        return disk.reduce((sum, p) => sum + clamp(center + rise * p.u, 0, H) * p.weight, 0) / diskWeight;
    }
    function turnRandom() {
        sim.turnRandomState = (Math.imul(sim.turnRandomState, 1664525) + 1013904223) >>> 0;
        return sim.turnRandomState / 4294967296;
    }
    function newTurn() {
        const route = game.routes.turns[sim.level];
        const difficulty = game.routes.sourceIndices[sim.level];
        const between = range => range[0] + turnRandom() * (range[1] - range[0]);
        const direction = turnRandom() < .5 ? -1 : 1;
        const radius = Math.max(between(route.radius), sim.speed * sim.speed * route.intensity / route.maxA);
        sim.turn = {
            kind: direction < 0 ? 'LEFT TURN!' : 'RIGHT TURN!', direction,
            start: sim.t + Math.max(.4, .7 - difficulty * .04),
            dur: between(route.duration), radius, intensity: route.intensity
        };
        sim.nextTurn = sim.turn.start + sim.turn.dur + between(route.gap);
        game.audio.warning();
    }
    function updateCoffee(dt) {
        let dx = (sim.keys.right ? 1 : 0) - (sim.keys.left ? 1 : 0);
        let dz = (sim.keys.forward ? 1 : 0) - (sim.keys.backward ? 1 : 0);
        if (dx !== sim.lastDirX || dz !== sim.lastDirZ) {
            sim.hold = 0;
            sim.lastDirX = dx; sim.lastDirZ = dz;
        }
        if (dx || dz) sim.hold += dt; else sim.hold = 0;
        const inputLength = Math.hypot(dx, dz) || 1;
        // A diagonal uses the same total lean as a cardinal input. Holding a
        // direction retains the sustained-tilt risk from the approved baseline.
        const lean = .73 + .32 * clamp((sim.hold - .42) / .50, 0, 1);
        for (const axis of ['X', 'Z']) {
            const direction = axis === 'X' ? dx : dz;
            const tilt = 'tilt' + axis, velocity = 'tiltV' + axis;
            sim[velocity] += (19 * (direction / inputLength * lean - sim[tilt]) - 7.5 * sim[velocity]) * dt;
            sim[tilt] += sim[velocity] * dt;
        }
        const gy = Math.max(2, G + sim.ay);
        // A positive slosh angle means liquid rises/displaces toward +X or +Z.
        // Inertial force is opposite acceleration. Lean toward the acceleration
        // to balance it: tilt + atan2(-a,g), independently on each cup axis.
        for (const [axis, acceleration] of [['X', sim.ax], ['Z', sim.az]]) {
            const angle = 'slosh' + axis, velocity = 'sloshV' + axis;
            const equilibrium = clamp(sim['tilt' + axis] + Math.atan2(-acceleration * 1.22, gy), -1.15, 1.15);
            sim[velocity] += (28 * (equilibrium - sim[angle]) - 3.2 * sim[velocity] + 1.1 * sim['tiltV' + axis]) * dt;
            sim[angle] += sim[velocity] * dt;
        }
        const magnitude = Math.hypot(sim.sloshX, sim.sloshZ);
        if (magnitude > 1.25) {
            const nx = sim.sloshX / magnitude, nz = sim.sloshZ / magnitude;
            sim.sloshX = nx * 1.25; sim.sloshZ = nz * 1.25;
            const outward = Math.max(0, sim.sloshVX * nx + sim.sloshVZ * nz);
            sim.sloshVX -= outward * nx; sim.sloshVZ -= outward * nz;
        }
        const sx = Math.tan(sim.sloshX), sz = Math.tan(sim.sloshZ);
        const slope = Math.hypot(sx, sz);
        const splash = Math.abs(sim.ay) * 3.2 + Math.hypot(sim.sloshVX, sim.sloshVZ) * 4;
        const overflow = Math.max(0, H * fill0 * sim.amount - rimCapacity(sx, sz, splash));
        if (overflow > 0 && sim.amount > 0) {
            sim.amount -= Math.min(sim.amount, overflow * .0042 * dt);
            if (sim.t - sim.lastSpill > .075) {
                sim.lastSpill = sim.t;
                const ux = slope > .0001 ? sx / slope : 0;
                const uz = slope > .0001 ? sz / slope : 1;
                const lip = game.render.cupPoint(.458 + .244 * ux, .184 - .103 * uz);
                const deep = clamp((Math.hypot(sim.tiltX, sim.tiltZ) - .78) / .20, 0, 1);
                sim.drops.push({ x: lip[0], y: lip[1],
                    vx: ux * (60 + Math.random() * 100),
                    vy: -80 - Math.random() * 120 - uz * 60, life: 1,
                    size: (1 + deep * Math.min(1, overflow / 30) * .85) * (1 - uz * .2)
                });
                game.audio.spill(ux);
            }
        }
    }
    function newEvent() {
        // Campaign position changes; the retained route's original tuning does not.
        const difficulty = game.routes.sourceIndices[sim.level];
        let l = game.routes.levels[sim.level], r = Math.random(), chained = sim.chain !== null;
        let kind = chained ? sim.chain : (r < .36 ? 'BRAKE!' : r < .72 ? 'FULL THROTTLE!' : r < .92 ? 'POTHOLE!' : 'ROUGH ROAD!');
        sim.chain = null;
        let bump = kind === 'POTHOLE!' || kind === 'ROUGH ROAD!', sign = kind === 'BRAKE!' ? -1 : 1;
        let warn = Math.max(.28, .72 - difficulty * .075);
        if (chained)
            warn = Math.max(.2, warn * .7);
        sim.event = {
            kind,
            start: sim.t + warn,
            dur: bump ? (kind === 'ROUGH ROAD!' ? 1.0 : .72) : .8 + Math.random() * 1.05,
            force: sign * l[2] * (.8 + Math.random() * .28) * 1.2
        };
        let gap = .55 + Math.random() * Math.max(.35, 1.3 - difficulty * .18);
        if (!chained && difficulty >= 1 && Math.random() < .14 + difficulty * .11) {
            sim.chain = bump ? (Math.random() < .5 ? 'BRAKE!' : 'FULL THROTTLE!') : (Math.random() < .6 ? 'POTHOLE!' : kind === 'BRAKE!' ? 'FULL THROTTLE!' : 'BRAKE!');
            gap = .06 + Math.random() * .16;
        }
        sim.next = sim.event.start + sim.event.dur + gap;
        game.audio.warning();
    }
    function step(dt) {
        if (sim.state !== 'play') return;
        sim.t += dt;
        if (sim.t >= sim.next) game.physics.newEvent();
        if (sim.t >= sim.nextTurn) game.physics.newTurn();
        let target = 0;
        sim.ay = 0;
        if (sim.event && sim.t >= sim.event.start && sim.t < sim.event.start + sim.event.dur) {
            const u = (sim.t - sim.event.start) / sim.event.dur;
            const envelope = Math.min(1, u * 11, (1 - u) * 11);
            if (sim.event.kind === 'POTHOLE!' || sim.event.kind === 'ROUGH ROAD!') {
                sim.ay = Math.sin(u * Math.PI * 4) * game.routes.levels[sim.level][3] * 3.15 * envelope;
                target = sim.event.force * .25 * envelope;
            } else target = sim.event.force * envelope;
        }
        // An independent road pulse can overlap throttle/braking and a turn.
        // Replace the vertical road signal instead of doubling camera/road shake.
        if (sim.bumpEvent && sim.t >= sim.bumpEvent.start && sim.t < sim.bumpEvent.start + sim.bumpEvent.dur) {
            const u = (sim.t - sim.bumpEvent.start) / sim.bumpEvent.dur;
            sim.ay = Math.sin(u * Math.PI * 4) * game.routes.levels[sim.level][3] * 3.15 * Math.min(1, u * 11, (1 - u) * 11);
        }
        // Existing longitudinal driving model, now correctly assigned to Z.
        sim.az += (target - sim.az) * Math.min(1, dt * 10);
        sim.speed = clamp(sim.speed + sim.az * dt, 3, 23);
        sim.dist += sim.speed * dt;
        sim.visualSpeed += (sim.speed - sim.visualSpeed) * (1 - Math.exp(-dt * 2.3));
        sim.scroll += sim.visualSpeed * dt * [4.2, 1.5, 0][sim.motion];
        sim.curvature = 0;
        if (sim.turn && sim.t >= sim.turn.start && sim.t < sim.turn.start + sim.turn.dur) {
            const u = (sim.t - sim.turn.start) / sim.turn.dur;
            // Squared-sine entry/exit has zero value and derivative at either boundary.
            sim.curvature = sim.turn.direction * sim.turn.intensity / sim.turn.radius * Math.sin(Math.PI * u) ** 2;
        }
        sim.ax = sim.speed * sim.speed * sim.curvature;
        sim.yawRate = sim.speed * sim.curvature;
        sim.turnRadius = sim.curvature ? 1 / Math.abs(sim.curvature) : 0;
        game.physics.updateCoffee(dt);
        for (const d of sim.drops) {
            d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 500 * dt; d.life -= dt;
        }
        sim.drops = sim.drops.filter(d => d.life > 0);
        if (sim.amount <= .001 || sim.t >= game.routes.levels[sim.level][1]) game.endings.finish();
    }
    game.physics = { newEvent, newTurn, updateCoffee, rimCapacity, step };
})(window.CoffeeGame);
