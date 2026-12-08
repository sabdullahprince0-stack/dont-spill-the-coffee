// Read-only coaching: forecast scheduled forces, useful inputs and target angles.
(function (game) {
    'use strict';
    const sim = game.state;
    const { G, clamp } = game.config;
    const directions = [{ x: 0, z: 0, keys: '' }];
    for (const z of [-1, 0, 1]) for (const x of [-1, 0, 1]) {
        if (x || z) directions.push({ x, z, keys: (z > 0 ? 'W' : z < 0 ? 'S' : '') + (x > 0 ? 'D' : x < 0 ? 'A' : '') });
    }
    const modes = ['beginner', 'standard', 'immersive'];
    let mode = 'beginner', lastMode = 'beginner';
    try {
        const saved = localStorage.getItem('coffee-assistance-v01');
        mode = modes.includes(saved) ? saved : localStorage.getItem('coffee-counterbalance-v01') === 'off' ? 'immersive' : 'beginner';
        if (mode !== 'immersive') lastMode = mode;
    } catch {}
    const enabled = () => mode !== 'immersive';
    const target = { x: 0, z: 0 }, rawTarget = { x: 0, z: 0 };
    let previewTarget = { x: 0, z: 0 }, opacity = 0;
    // Presentation tolerances, in radians. Never used by the physical model.
    const settings = Object.freeze({ momentumLimit: .020, momentumTime: .25,
        smoothTime: .075, deadEnter: .014, deadExit: .006,
        tolerance: .105, combinedTolerance: .14, exitTolerance: .14, exitCombined: .18 });
    const momentum = { x: 0, z: 0 };
    let recommendation = '', tracking = false, aligned = true;
    let directionX = 0, directionZ = 0, balance;
    let preview = '', forecast = null, handoff = null;
    let warningId = '', warningKeys = '', warningStart = 0;

    // Mirror only the already scheduled force envelopes in physics.step(). Never
    // call newEvent/newTurn or sample their random streams to invent future events.
    function advanceDriving(p, dt) {
        p.t += dt;
        if (game.physics.updateVehicle) { game.physics.updateVehicle(p, dt); return; }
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
    // A 150 ms adjustment then release/hold, normally over 450 ms. This remains
    // a diagnostic forecast; the visible current target follows equilibrium.
    function predict(source, direction, { scheduled = true, steps = 54 } = {}) {
        const p = { ...source };
        const q = [source.sloshX, source.sloshZ], v = [source.sloshVX, source.sloshVZ];
        const tilt = [source.tiltX, source.tiltZ], tv = [source.tiltVX, source.tiltVZ];
        let hold = source.hold, lastX = source.lastDirX, lastZ = source.lastDirZ, cost = 0;
        const dt = 1 / 120;
        for (let step = 0; step < steps; step++) {
            if (scheduled) advanceDriving(p, dt);
            const dx = step < 18 ? direction.x : 0, dz = step < 18 ? direction.z : 0;
            game.cupControls.advance(p, dt, { x: dx, z: dz });
            hold = p.hold; lastX = p.lastDirX; lastZ = p.lastDirZ;
            for (let axis = 0; axis < 2; axis++) {
                tilt[axis] = p[axis ? 'tiltZ' : 'tiltX'];
                tv[axis] = p[axis ? 'tiltVZ' : 'tiltVX'];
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
        const options = viewDirections().map(direction => {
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
    function bound(result, limit = game.cupControls.limit) {
        const length = Math.hypot(result.x, result.z);
        if (length > limit) { result.x *= limit / length; result.z *= limit / length; }
        return result;
    }
    function equilibrium(source = sim) {
        const gy = Math.max(2, G + source.ay);
        // At these angles the existing liquid equation has zero equilibrium
        // displacement. Liquid waves and player angular velocity cannot move it.
        return bound({ x: Math.atan2(source.ax * 1.22, gy), z: Math.atan2(source.az * 1.22, gy) });
    }
    function momentumHint(source = sim) {
        const base = equilibrium(source);
        // Small damping hint, not a second physical model. Cap its COMBINED
        // magnitude; quiet forces receive at most half a degree of correction.
        return bound({ x: .04 * source.sloshX - .012 * source.sloshVX,
            z: .04 * source.sloshZ - .012 * source.sloshVZ },
            Math.hypot(base.x, base.z) < .035 ? .009 : settings.momentumLimit);
    }
    function angleTarget(source = sim) {
        const base = equilibrium(source), hint = momentumHint(source);
        return bound({ x: base.x + hint.x, z: base.z + hint.z });
    }
    function feedback(source = sim, desired = angleTarget(source), tolerance = settings.tolerance, combined = settings.combinedTolerance) {
        const a = [source.tiltX, source.tiltZ], b = [desired.x, desired.z];
        const error = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (a.every((v,i) => Math.abs(v-b[i]) <= tolerance) && error <= combined)
            return { kind: 'balanced', label: 'ALIGNED', shape: 'match', color: '#a8d5a2', error };
        const wrong = a.some((value, i) => Math.abs(b[i]) > tolerance && value * b[i] < -.012);
        if (wrong) return { kind: 'wrong', label: 'WRONG WAY', shape: 'cross', color: '#ef9b95', error };
        const length = Math.hypot(...b);
        const projection = length ? (a[0] * b[0] + a[1] * b[1]) / length : Math.hypot(...a);
        if (a.some((value,i) => Math.abs(value)>Math.abs(b[i])+tolerance) ||
            projection > length + tolerance || Math.hypot(...a) > length + tolerance)
            return { kind: 'over', label: 'EASE BACK', shape: 'inward', color: '#edb17c', error };
        return { kind: 'under', label: 'MORE TILT', shape: 'outward', color: '#ead780', error };
    }
    function updateAngle(dt) {
        const base = equilibrium(), hint = momentumHint();
        for (const axis of ['x','z']) momentum[axis] += (hint[axis]-momentum[axis]) * (1-Math.exp(-dt/settings.momentumTime));
        bound(momentum,Math.hypot(base.x,base.z)<.035?.009:settings.momentumLimit);
        Object.assign(rawTarget, bound({ x: base.x + momentum.x, z: base.z + momentum.z }));
        const error = Math.hypot(rawTarget.x-target.x,rawTarget.z-target.z);
        if (error > settings.deadEnter) tracking = true;
        else if (error < settings.deadExit) tracking = false;
        if (tracking) {
            const ease = 1 - Math.exp(-dt / settings.smoothTime);
            target.x += (rawTarget.x - target.x) * ease;
            target.z += (rawTarget.z - target.z) * ease;
        }
        balance = feedback(sim,target,aligned?settings.exitTolerance:settings.tolerance,
            aligned?settings.exitCombined:settings.combinedTolerance);
        aligned = balance.kind === 'balanced';
        const needed = movement(sim) > .04 || Math.hypot(sim.tiltX, sim.tiltZ, rawTarget.x, rawTarget.z) > .065;
        opacity += ((needed || preview ? 1 : 0) - opacity) * (1 - Math.exp(-dt / (needed || preview ? .06 : .4)));
    }
    function syncPreparation() {
        if (!enabled() || sim.state !== 'play') return;
        const scheduled = [sim.event, ...game.turns.warnings(sim), sim.bumpEvent].filter(Boolean);
        if (handoff && sim.t-handoff.start >= .20) handoff = null;
        if (warningStart && !scheduled.some(e => e.start===warningStart && e.start>sim.t)) {
            // At onset crossfade the old preparation outline out; the solid
            // target keeps following real forces, never a premature future pose.
            if (preview && scheduled.some(e => e.start===warningStart) && sim.t>=warningStart)
                handoff={target:{...previewTarget},start:sim.t};
            warningId=warningKeys=preview='';warningStart=0;forecast=null;
        }
        // Use the same already-revealed schedules as the incoming HUD warning.
        // No eligibility cutoff, confirmation delay or invented random events.
        const waiting = scheduled.filter(e => e.start > sim.t && e.start < game.routes.levels[sim.level][1])
            .sort((a,b) => a.start-b.start);
        if (!waiting.length) { warningId=warningKeys=preview='';warningStart=0;forecast=null;return; }
        // Closely spaced warnings describe one overlapping force phase. Show
        // its combined pose immediately, rather than delaying the second cue
        // until the first force starts. The solid target still handles each
        // actual force entry. Separate, non-overlapping phases stay sequential.
        const group=[waiting[0]];let groupEnd=waiting[0].start+waiting[0].dur;
        for(const event of waiting.slice(1)){
            if(event.start>=groupEnd)break;
            group.push(event);groupEnd=Math.max(groupEnd,event.start+event.dur);
        }
        const phaseStart=group[group.length-1].start;
        const id = JSON.stringify({start:phaseStart,event:sim.event,turn:group.filter(e=>e.turnPhase).map(e=>e.id),bump:sim.bumpEvent});
        if (id !== warningId) {
            warningId=id;warningStart=phaseStart;
            // A consistent early-force reference, on the real 120 Hz grid.
            // Integrate every known overlapping event/turn; liquid never enters
            // this preparation target. Cache until its schedule changes.
            const phase=group.find(e=>e.turnPhase);
            const reference=phase?Math.max(phaseStart,Math.min(phaseStart+.25,phase.sampleAt)):phaseStart+.25;
            const future={...sim},end=Math.min(reference,game.routes.levels[sim.level][1]-.001);
            const steps=Math.max(1,Math.ceil((end-sim.t)*120-1e-9));
            for(let i=0;i<steps;i++)advanceDriving(future,1/120);
            previewTarget=equilibrium(future);
            const travel=Math.hypot(previewTarget.x-sim.tiltX,previewTarget.z-sim.tiltZ)/game.cupControls.rate;
            forecast={sampleAt:future.t,start:warningStart,firstStart:waiting[0].start,shownAt:sim.t,lead:warningStart-sim.t,
                turnPhaseIds:group.filter(e=>e.turnPhase).map(e=>e.id),
                combined:Math.abs(previewTarget.x)>.015&&Math.abs(previewTarget.z)>.015,
                travelSeconds:travel,reactionSeconds:.25,requiredSeconds:travel+.25};
        }
        warningKeys=game.perspective.keysFor(previewTarget);
        preview=warningKeys || 'CENTER';
        handoff=null; // One preparation pose, even during chains/overlaps.
    }
    function reset() {
        target.x = target.z = rawTarget.x = rawTarget.z = opacity = 0;
        previewTarget = { x: 0, z: 0 };
        recommendation = '';
        momentum.x=momentum.z=0;tracking=false;aligned=true;directionX=directionZ=0;
        balance=feedback(sim,{x:0,z:0});warningId=warningKeys='';warningStart=0;
        preview = '';forecast=handoff=null;
    }
    function setEnabled(value) {
        setMode(value ? lastMode : 'immersive');
    }
    function setMode(value) {
        if (!modes.includes(value)) return;
        mode = value;
        if (mode !== 'immersive') lastMode = mode;
        reset();
        try {
            localStorage.setItem('coffee-assistance-v01', mode);
            localStorage.setItem('coffee-counterbalance-v01', enabled() ? 'on' : 'off');
        } catch {}
    }
    function update(dt) {
        if (!enabled() || sim.state !== 'play' || dt <= 0) return;
        syncPreparation();
        updateAngle(dt);
        // Current arrows point toward the SAME stable ghost, never toward a
        // competing short-horizon wave correction. Hysteresis quiets key flicker.
        const direction = (error,previous) => error>.06?1:error<-.06?-1:
            previous===1&&error>.035?1:previous===-1&&error<-.035?-1:0;
        directionX=aligned?0:direction(target.x-sim.tiltX,directionX);
        directionZ=aligned?0:direction(target.z-sim.tiltZ,directionZ);
        recommendation=game.perspective.keysFor({x:directionX,z:directionZ});
    }
    // Forecasts and target angles stay in vehicle space. Only the candidate
    // controls/key labels are expressed in the current passenger camera basis.
    function viewDirections() {
        return directions.map(d => ({...game.perspective.toVehicle(d.x,d.z),keys:d.keys}));
    }
    game.counterbalance = {
        get enabled() { return enabled(); },
        get mode() { return mode; },
        modes, setMode, angleTarget, equilibrium, feedback, settings,
        get balance() { return balance || feedback(sim,target); },
        get target() { return target; },
        get rawTarget() { return rawTarget; },
        get previewTarget() { return previewTarget; },
        get forecast() { return forecast; },
        get preparation() {
            if(preview)return{target:previewTarget,opacity:1,stage:'prepare',keys:warningKeys};
            if(handoff)return{target:handoff.target,opacity:Math.max(0,1-(sim.t-handoff.start)/.20)**2,stage:'handoff',keys:''};
            return null;
        },
        get opacity() { return opacity; },
        get recommendation() { return game.perspective.keysFor({x:directionX,z:directionZ}); },
        get preview() { return preview; },
        get phase() { return this.recommendation ? 'active' : preview ? 'anticipation' : 'hidden'; },
        get keys() { return this.recommendation || preview; },
        setEnabled, reset, update, syncPreparation, predict, evaluate,
        get directions() { return viewDirections(); }
    };
})(window.CoffeeGame);
