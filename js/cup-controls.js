// Cup orientation only. The real simulation and guidance share this integrator.
(function (game) {
    'use strict';
    const sim = game.state;
    const sensitivitySettings = Object.freeze({ baseline: 76.8, min: 50, max: 250, step: 10, default: 150 });
    const sensitivityKey = 'coffee-cup-sensitivity-v01';
    let sensitivity = sensitivitySettings.default;
    try {
        const saved = localStorage.getItem(sensitivityKey), value = saved === null || saved.trim() === '' ? NaN : Number(saved);
        if (Number.isFinite(value) && value >= 50 && value <= 250 && value % 10 === 0) sensitivity = value;
    } catch {} // Missing, invalid or blocked settings keep the existing 150% feel.
    function saveSensitivity() {
        try { localStorage.setItem(sensitivityKey, String(sensitivity)); } catch {}
    }
    function setSensitivity(value) {
        const next = Number.isFinite(value) ? Math.max(50, Math.min(250, Math.round(value / 10) * 10)) : sensitivitySettings.default;
        if (next !== sensitivity) { sensitivity = next; saveSensitivity(); }
        game.ui?.updateSensitivity?.();
    }
    // Add this preference without rewriting any existing settings/progress keys.
    saveSensitivity();
    const rate = () => (sensitivitySettings.baseline * sensitivity / 100) * Math.PI / 180;
    const limit = 1.05, centerRate = 115.2 * Math.PI / 180;
    // Keep the explicit Center cup action's gentle finish near upright.
    const centerTime = .18 / 1.6;
    function advance(p, dt, input) {
        const dx = input.x, dz = input.z, length = Math.hypot(dx, dz) || 1;
        if (dt <= 0) return;
        const oldX = p.tiltX, oldZ = p.tiltZ;
        p.hold = 0; p.lastDirX = dx; p.lastDirZ = dz;
        if (dx || dz) {
            delete p.centering;
            const speed = rate();
            p.tiltX += dx / length * speed * dt;
            p.tiltZ += dz / length * speed * dt;
        } else if (p.centering) {
            const distance = Math.hypot(oldX, oldZ);
            // Speed up the whole upright return, including its exponential tail.
            // Keep real angular motion so the existing liquid still reacts.
            const travel = Math.min(centerRate * dt, distance * (1 - Math.exp(-dt / centerTime)));
            const scale = distance > 0 ? Math.max(0, 1 - travel / distance) : 0;
            p.tiltX *= scale; p.tiltZ *= scale;
            if (Math.hypot(p.tiltX, p.tiltZ) < .0001) {
                p.tiltX = p.tiltZ = 0;
                delete p.centering;
            }
        }
        const magnitude = Math.hypot(p.tiltX, p.tiltZ);
        if (magnitude > limit) { p.tiltX *= limit / magnitude; p.tiltZ *= limit / magnitude; }
        // The liquid sees the actual angular motion, including release and reset.
        p.tiltVX = (p.tiltX - oldX) / dt;
        p.tiltVZ = (p.tiltZ - oldZ) / dt;
    }
    function update(p, dt) {
        const viewX = (p.keys.right ? 1 : 0) - (p.keys.left ? 1 : 0);
        const viewZ = (p.keys.forward ? 1 : 0) - (p.keys.backward ? 1 : 0);
        advance(p, dt, game.perspective.toVehicle(viewX, viewZ));
    }
    function center() {
        if (sim.state !== 'play') return;
        game.ui.clearInputs();
        sim.centering = true;
    }
    game.cupControls = { get mode() { return 'retention'; }, get rate() { return rate(); },
        get sensitivity() { return sensitivity; }, sensitivitySettings, setSensitivity,
        resetSensitivity() { setSensitivity(sensitivitySettings.default); }, limit, advance, update, center };
})(window.CoffeeGame);
