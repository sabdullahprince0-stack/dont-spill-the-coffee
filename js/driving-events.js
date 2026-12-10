// Speed-aware event selection only. Never integrates liquid or invents a second
// vehicle model: the read-only projection mirrors the existing 120 Hz Z update.
(function (game) {
    'use strict';
    const limits = Object.freeze({ entrySpeed: 7, exitSpeed: 4.5, recovery: 1, tail: .35 });
    let lastDecision = null;
    function project(source, event) {
        const dt = 1 / 120, finish = event.start + event.dur;
        // newEvent runs after the clock advances but BEFORE this tick's vehicle
        // integration. Include that pending update, especially residual braking.
        let t = source.t - dt, speed = source.speed, az = source.az;
        let entry = null, exit = null, minimum = speed;
        const steps = Math.max(0, Math.ceil((finish + limits.tail - t) / dt));
        for (let i = 0; i < steps; i++) {
            t += dt;
            let target = 0;
            if (t >= event.start && t < finish) {
                const u = (t - event.start) / event.dur;
                target = event.force * Math.min(1, u * 11, (1 - u) * 11);
            }
            az += (target - az) * Math.min(1, dt * 10);
            speed = game.config.clamp(speed + az * dt, 3, 23);
            if (entry === null && t >= event.start) entry = speed;
            if (exit === null && t >= finish) exit = speed;
            minimum = Math.min(minimum, speed);
        }
        return { entry: entry ?? speed, exit: exit ?? speed, minimum, speed, az, t };
    }
    function review(source, candidate) {
        const forecast = project(source, candidate);
        const recoveryUntil = source.brakeRecoveryUntil || 0;
        const reason = source.speed < limits.entrySpeed ? 'low-speed' :
            candidate.start < recoveryUntil ? 'recovering' :
            forecast.entry < limits.entrySpeed ? 'low-onset-speed' :
            forecast.minimum < limits.exitSpeed ? 'insufficient-speed-to-shed' : null;
        return { allowed: !reason, reason, forecast, recoveryUntil };
    }
    function select(source, candidate) {
        const check = candidate.kind === 'BRAKE!' ? review(source, candidate) : null;
        const selected = check && !check.allowed ?
            { ...candidate, kind: 'FULL THROTTLE!', force: Math.abs(candidate.force) } : candidate;
        if (selected.kind === 'BRAKE!') source.brakeRecoveryUntil = selected.start + selected.dur + limits.recovery;
        // Keep rejected candidates private. HUD/ghost/audio see ONLY the selected
        // event, once; no rerolls, extra warning or fake braking preparation.
        lastDecision = { at: source.t, currentSpeed: source.speed, requested: candidate.kind,
            selected: selected.kind, reason: check?.reason || null, forecast: check?.forecast || null,
            previousRecoveryUntil: check?.recoveryUntil || 0 };
        return selected;
    }
    function reset(source) { source.brakeRecoveryUntil = 0; lastDecision = null; }
    game.drivingEvents = { limits, project, review, select, reset, get lastDecision() { return lastDecision; } };
})(window.CoffeeGame);
