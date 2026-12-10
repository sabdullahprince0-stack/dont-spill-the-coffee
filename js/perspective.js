// Permanent passenger camera basis, not a second physical model. State stays in vehicle
// coordinates: X right, Y up, Z toward the driver. On the left bench looking
// across the cabin, the front is screen-left: view X = -vehicle Z, view Z = X.
(function (game) {
    'use strict';
    function toView(x, z) { return { x: -z, z: x }; }
    function toVehicle(x, z) { return { x: z, z: -x }; }
    function keysFor(vector, threshold = .015) {
        const v = toView(vector.x, vector.z);
        return (v.z > threshold ? 'W' : v.z < -threshold ? 'S' : '') +
            (v.x > threshold ? 'D' : v.x < -threshold ? 'A' : '');
    }
    function updateUI() {
        const $ = id => document.getElementById(id);
        $('c').setAttribute('aria-label', 'Coffee cup from the left passenger bench facing the opposite windows; jeepney front to your left');
        $('controlHelp').textContent = 'Front is left. A/D: throttle/braking; W/S: turns. ' +
            'Hold WASD / arrows to adjust; release to hold the angle. Space / Center cup: upright. R retry · P pause · I monitor';
        $('forward').setAttribute('aria-label', 'Tilt cup away toward opposite bench: W or up arrow');
        $('backward').setAttribute('aria-label', 'Tilt cup toward you: S or down arrow');
    }
    // The comparison build saved no perspective key. Stale preferences from any
    // other build are ignored and left intact for recovery. No progress rewrite
    // or storage access is needed; Forward can never be restored by old settings.
    game.perspective = Object.freeze({ mode: 'side', side: true, toView, toVehicle, keysFor, updateUI });
})(window.CoffeeGame);
