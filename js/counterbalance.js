// Read-only coaching: forecast known road forces and compare brief cup taps.
(function (game) {
    'use strict';
    const sim = game.state;
    const { G, clamp } = game.config;
    const directions = [{ x: 0, z: 0, keys: '' }];
    for (const z of [-1, 0, 1]) for (const x of [-1, 0, 1]) {
        if (x || z) directions.push({ x, z, keys: (z > 0 ? 'W' : z < 0 ? 'S' : '') + (x > 0 ? 'D' : x < 0 ? 'A' : '') });
    }
    let enabled = true;
    try { enabled = localStorage.getItem('coffee-counterbalance-v01') !== 'off'; } catch {}
    let clock = 0, pending = '', pendingTime = 0, recommendation = '', active = false;
    let preview = '', previewPending = '', previewTime = 0;

    // Mirror only the already scheduled force envelopes in physics.step(). Never
    // call newEvent/newTurn or sample their random streams to invent future events.
    function advanceDriving(p, dt) {
        p.t += dt;
        let target = 0;
        p.ay = 0;
        const e = p.event;
        if (e && p.t >= e.start && p.t < e.start + e.dur) {
            const u = (p.t - e.start) / e.dur;
            const envelope = Math.min(1, u * 11, (1 - u) * 11);
            if (e.kind === 'POTHOLE!' || e.kind === 'ROUGH ROAD!') {
                p.ay = Math.sin(u * Math.PI * 4) * game.routes.levels[p.level][3] * 3.15 * envelope;
                target = e.force * .25 * envelope;
            } else target = e.force * envelope;
        }
        const bump = p.bumpEvent;
        if (bump && p.t >= bump.start && p.t < bump.start + bump.dur) {
            const u = (p.t - bump.start) / bump.dur;
            p.ay = Math.sin(u * Math.PI * 4) * game.routes.levels[p.level][3] * 3.15 * Math.min(1, u * 11, (1 - u) * 11);
        }
        p.az += (target - p.az) * Math.min(1, dt * 10);
        p.speed = clamp(p.speed + p.az * dt, 3, 23);
        let curvature = 0;
        const turn = p.turn;
        if (turn && p.t >= turn.start && p.t < turn.start + turn.dur) {
            const u = (p.t - turn.start) / turn.dur;
            curvature = turn.direction * turn.intensity / turn.radius * Math.sin(Math.PI * u) ** 2;
        }
        p.ax = p.speed * p.speed * curvature;
    }
    // A 150 ms tap then release, normally over 450 ms. All writes are to local
    // copies. The static-force option is retained for isolated angular checks.
    function predict(source, direction, { scheduled = true, steps = 54 } = {}) {
        const p = { ...source };
        const q = [source.sloshX, source.sloshZ], v = [source.sloshVX, source.sloshVZ];
        const tilt = [source.tiltX, source.tiltZ], tv = [source.tiltVX, source.tiltVZ];
        let hold = source.hold, lastX = source.lastDirX, lastZ = source.lastDirZ, cost = 0;
        const dt = 1 / 120;
        for (let step = 0; step < steps; step++) {
            if (scheduled) advanceDriving(p, dt);
            const dx = step < 18 ? direction.x : 0, dz = step < 18 ? direction.z : 0;
            if (dx !== lastX || dz !== lastZ) hold = 0;
            lastX = dx; lastZ = dz;
            hold = dx || dz ? hold + dt : 0;
            const lean = .73 + .32 * clamp((hold - .42) / .50, 0, 1);
            const length = Math.hypot(dx, dz) || 1;
            for (let axis = 0; axis < 2; axis++) {
                tv[axis] += (19 * ((axis ? dz : dx) / length * lean - tilt[axis]) - 7.5 * tv[axis]) * dt;
                tilt[axis] += tv[axis] * dt;
                const acceleration = axis ? p.az : p.ax;
                const equilibrium = clamp(tilt[axis] + Math.atan2(-acceleration * 1.22, Math.max(2, G + p.ay)), -1.15, 1.15);
                v[axis] += (28 * (equilibrium - q[axis]) - 3.2 * v[axis] + 1.1 * tv[axis]) * dt;
                q[axis] += v[axis] * dt;
            }
            const magnitude = Math.hypot(...q);
            if (magnitude > 1.25) {
                const nx = q[0] / magnitude, nz = q[1] / magnitude;
                q[0] = nx * 1.25; q[1] = nz * 1.25;
                const outward = Math.max(0, v[0] * nx + v[1] * nz);
                v[0] -= outward * nx; v[1] -= outward * nz;
            }
            // Oscillation energy proxy, not joules: displacement and velocity
            // both matter. A returning wave can need the opposite tap from a
            // rising wave at the same displacement. Favor settling after release.
            cost += (q[0] ** 2 + q[1] ** 2 + (v[0] ** 2 + v[1] ** 2) / 28) / steps;
            const splash = Math.abs(p.ay) * 3.2 + Math.hypot(...v) * 4;
            const capacity = game.physics.rimCapacity(Math.tan(q[0]), Math.tan(q[1]), splash);
            const overflow = Math.max(0, game.config.H * game.config.fill0 * p.amount - capacity);
            p.amount -= Math.min(p.amount, overflow * .0042 * dt);
        }
        cost += q[0] ** 2 + q[1] ** 2 + (v[0] ** 2 + v[1] ** 2) / 28;
        Object.assign(p, { sloshX: q[0], sloshZ: q[1], sloshVX: v[0], sloshVZ: v[1],
            tiltX: tilt[0], tiltZ: tilt[1], tiltVX: tv[0], tiltVZ: tv[1], hold, lastDirX: lastX, lastDirZ: lastZ });
        return { cost, q, v, tilt, tv, loss: source.amount - p.amount, state: p };
    }
    function evaluate(source = sim, forecastOptions) {
        const options = directions.map(direction => {
            const result = predict(source, direction, forecastOptions);
            return { ...direction, cost: result.cost, loss: result.loss };
        });
        const neutral = options[0].cost;
        const neutralLoss = options[0].loss;
        const best = options.reduce((a, b) => b.loss <= neutralLoss + 1e-9 && b.cost < a.cost ? b : a);
        return { best, neutral, neutralLoss, options };
    }
    function movement(s) {
        return Math.hypot(s.sloshX, s.sloshZ) + .15 * Math.hypot(s.sloshVX, s.sloshVZ);
    }
    function anticipate() {
        // Aim for ~600 ms visible notice after confirmation. Late-route/chained
        // events can be scheduled less than 500 ms ahead; never alter their timing.
        const upcoming = [sim.event, sim.turn, sim.bumpEvent].filter(e => e &&
            e.start + e.dur > sim.t && e.start <= sim.t + .70 &&
            e.start < game.routes.levels[sim.level][1]);
        if (!upcoming.length) return '';
        const waiting = upcoming.filter(e => e.start > sim.t);
        const start = waiting.length ? Math.min(...waiting.map(e => e.start)) : sim.t;
        // Project release until shortly after force onset, then ask which tap
        // will help THAT liquid/cup state. Key signs are never mapped to labels.
        for (let after = .30; after <= .501; after += .05) {
            const delay = Math.max(.10, start - sim.t + after);
            const future = predict(sim, directions[0], { steps: Math.round(delay * 120) }).state;
            if (future.t >= game.routes.levels[sim.level][1] || movement(future) < .075) continue;
            const { best, neutral } = evaluate(future);
            if (best.cost < neutral * .95) return best.keys;
        }
        return '';
    }
    function reset() {
        clock = pendingTime = 0;
        pending = recommendation = '';
        active = false;
        preview = previewPending = ''; previewTime = 0;
    }
    function setEnabled(value) {
        enabled = !!value;
        reset();
        try { localStorage.setItem('coffee-counterbalance-v01', enabled ? 'on' : 'off'); } catch {}
    }
    function update(dt) {
        if (!enabled || sim.state !== 'play' || dt <= 0) return;
        clock += dt;
        if (clock + 1e-9 < .05) return;
        const elapsed = clock;
        clock = 0;
        // Schmitt deadband: quieter exit threshold than entry threshold.
        active = movement(sim) > (active ? .04 : .075);
        const { best, neutral, neutralLoss, options } = active ? evaluate() : { best: { keys: '', cost: 0 }, neutral: 0, options: [] };
        const current = options.find(d => d.keys === recommendation);
        // Keep a useful current cue through small changes in candidate ranking.
        // Clear an obsolete cue immediately; never latch a harmful direction.
        if (recommendation && current && current.loss <= neutralLoss + 1e-9 &&
            current.cost < neutral * .98 && current.cost <= best.cost + neutral * .04) {
            pending = ''; pendingTime = 0; preview = previewPending = ''; previewTime = 0; return;
        }
        recommendation = '';
        const next = best.cost < neutral * .95 ? best.keys : '';
        if (pending !== next) { pending = next; pendingTime = 0; }
        pendingTime += elapsed;
        // A matching preview has already been stable long enough to recognize;
        // light it promptly once the present-state safety/benefit gate passes.
        if (pendingTime + 1e-9 >= .10 || (next && preview === next)) recommendation = next;
        if (recommendation) { preview = previewPending = ''; previewTime = 0; return; }
        const futureKeys = anticipate();
        if (futureKeys !== previewPending) { previewPending = futureKeys; previewTime = 0; }
        previewTime += elapsed;
        if (!futureKeys || preview !== futureKeys) preview = '';
        if (previewTime + 1e-9 >= .10) preview = futureKeys;
    }
    game.counterbalance = {
        get enabled() { return enabled; },
        get recommendation() { return recommendation; },
        get preview() { return preview; },
        get phase() { return recommendation ? 'active' : preview ? 'anticipation' : 'hidden'; },
        get keys() { return recommendation || preview; },
        setEnabled, reset, update, predict, evaluate, directions
    };
})(window.CoffeeGame);
