// Passenger camera response, in canvas pixels/radians, never model units.
// Only the cabin moves here. The cup/guide share a separate camera-basis adapter.
(function (game) {
    'use strict';
    const sim = game.state, clamp = game.config.clamp;
    const camera = { x: 0, y: 0, roll: 0 };
    let surge = 0, lateral = 0, suspension = 0, suspensionV = 0, roll = 0, enginePhase = 0;
    function reset() {
        surge = lateral = suspension = suspensionV = roll = enginePhase = 0;
        camera.x = camera.y = camera.roll = 0;
    }
    function update(dt) {
        if (sim.motion === 2) { reset(); return; }
        if (sim.state !== 'play' || dt <= 0) return;
        const scale = [1, .25][sim.motion];
        const acceleration = game.perspective.toView(sim.ax, sim.az);
        const ease = 1 - Math.exp(-dt * 5);
        surge += (clamp(-acceleration.z * .18, -1.25, 1.25) - surge) * ease;
        lateral += (clamp(-acceleration.x * .15, -1.1, 1.1) - lateral) * ease;
        roll += (clamp(-acceleration.x * .0003, -.0015, .0015) - roll) * ease;
        // Damped suspension responds to the existing pothole/rough-road signal.
        // Integrate only here; its energy has no influence on the coffee model.
        const target = clamp(sim.ay * .17, -1.1, 1.1);
        suspensionV += (100 * (target - suspension) - 13 * suspensionV) * dt;
        suspension = clamp(suspension + suspensionV * dt, -1.3, 1.3);
        enginePhase = (enginePhase + (40 + sim.speed * .45) * dt) % (Math.PI * 2);
        const vibration = Math.sin(enginePhase) * (.07 + Math.min(23, sim.speed) * .003);
        camera.x = lateral * scale;
        camera.y = clamp(surge + suspension + vibration, -2.5, 2.5) * scale;
        camera.roll = roll * scale;
    }
    game.immersion = { reset, update, camera };
})(window.CoffeeGame);
