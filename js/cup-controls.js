// Cup orientation only. The real simulation and guidance share this integrator.
(function (game) {
    'use strict';
    const sim = game.state;
    // 60% faster than the approved 48 degrees/s retention controls. Keyboard,
    // touch and forecasts all use this same rate; the combined limit stays put.
    const rate = 76.8 * Math.PI / 180, limit = 1.05;
    const centerTime = .18 / 1.6;
    function advance(p, dt, input) {
        const dx = input.x, dz = input.z, length = Math.hypot(dx, dz) || 1;
        if (dt <= 0) return;
        const oldX = p.tiltX, oldZ = p.tiltZ;
        p.hold = 0; p.lastDirX = dx; p.lastDirZ = dz;
        if (dx || dz) {
            delete p.centering;
            p.tiltX += dx / length * rate * dt;
            p.tiltZ += dz / length * rate * dt;
        } else if (p.centering) {
            const distance = Math.hypot(oldX, oldZ);
            // Speed up the whole upright return, including its exponential tail.
            // Keep real angular motion so the existing liquid still reacts.
            const travel = Math.min(rate * dt, distance * (1 - Math.exp(-dt / centerTime)));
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
    game.cupControls = { get mode() { return 'retention'; }, rate, limit, advance, update, center };
})(window.CoffeeGame);
