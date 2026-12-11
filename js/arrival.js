// Route 04's post-delivery camera. This clock and its road/camera offsets are
// presentation values only: never integrate or change the finalized simulation.
(function (game) {
    'use strict';
    const sim = game.state, $ = id => document.getElementById(id);
    const root = $('arrivalScene'), view = $('arrivalView'), frame = $('arrivalFrame');
    const title = $('arrivalTitle'), bitmap = $('arrivalTitleBitmap'), veil = $('arrivalVeil');
    const art = game.routes.art[3].delivery;
    const timing = Object.freeze({ settle: .9, dip: .3, reveal: .45, hold: 3.5, out: .25 });
    const revealAt = timing.settle + timing.dip, holdAt = revealAt + timing.reveal;
    const resultsAt = holdAt + timing.hold + timing.out;
    const clamp = game.config.clamp, smooth = u => (u = clamp(u, 0, 1)) * u * (3 - 2 * u);
    // As with story scenes, start ready. hasFocus() can still be false while a
    // local file is loading, without a later window-focus event to clear it.
    let active = false, elapsed = 0, complete, rate = 0, roots = [], focused = true;
    let phase = 'idle', final = null;
    const reduced = () => game.uiPolish.reduced();
    function paintTitle() {
        if (root.hidden) return;
        const ratio = window.devicePixelRatio || 1, width = frame.clientWidth;
        if (!width) return;
        const text = 'DESTINATION REACHED', size = Math.min(64, width * .86 / game.render.textWidth(text, 1));
        const height = Math.ceil(size * 1.35 + 12), ink = bitmap.getContext('2d');
        bitmap.width = Math.ceil(width * ratio); bitmap.height = Math.ceil(height * ratio);
        bitmap.style.height = height + 'px'; ink.scale(ratio, ratio);
        game.render.text(text, width / 2, 6, size, '#f0dcb8', 'center', ink);
    }
    function present() {
        veil.style.opacity = String(smooth((elapsed - timing.settle) / timing.dip));
        view.style.opacity = String(smooth((elapsed - revealAt) / timing.reveal));
        const zoom = reduced() ? 1 : .985 + .015 * smooth((elapsed - revealAt) / (timing.reveal + timing.hold));
        frame.style.transform = `translate(-50%,-50%) scale(${zoom})`;
        title.style.opacity = String(1 - smooth((elapsed - holdAt - timing.hold) / timing.out));
        phase = elapsed < timing.settle ? 'settle' : elapsed < revealAt ? 'dip' : elapsed < holdAt ? 'reveal' : elapsed < holdAt + timing.hold ? 'hold' : 'results-transition';
        root.dataset.phase = phase;
    }
    function restoreInputs() {
        for (const [node, inert] of roots) node.inert = inert;
        roots = [];
    }
    function begin(onComplete) {
        if (active || sim.level !== 3 || sim.t < game.routes.levels[3][1] || !game.deliveryScenery.ready()) return false;
        // endings.finish has already calculated/persisted the original result.
        // Capture numbers for inspection; no scene phase ever recalculates them.
        final = Object.freeze({ time: sim.t, amount: sim.amount, distance: sim.dist,
            grade: game.endings.grade(sim.amount), campaign: game.endings.campaignScore(), save: JSON.stringify(sim.save) });
        active = true; elapsed = 0; complete = onComplete; sim.state = 'arrival';
        rate = game.render.travelRate();
        roots = [$('playSurface'), $('gameHud'), $('physicsMonitor')].map(node => [node, node.inert]);
        for (const [node] of roots) node.inert = true;
        game.ui.clearInputs();
        $('balanceFeedback').hidden = $('predictiveWarning').hidden = true;
        $('game').dataset.arrival = 'cinematic';
        $('arrivalPainting').src = art.arrival.src;
        root.hidden = false; root.inert = false; root.removeAttribute('aria-hidden');
        present(); paintTitle(); root.focus({ preventScroll: true });
        return true;
    }
    function update(dt) {
        if (!active || !focused || document.hidden) return;
        elapsed += Math.max(0, dt); present();
        if (elapsed >= revealAt) game.music.scene(5);
        if (elapsed < resultsAt) return;
        active = false; phase = 'results'; root.dataset.phase = phase;
        sim.state = 'end'; restoreInputs(); game.ui.clearInputs();
        $('game').dataset.arrival = 'results';
        root.inert = true; root.setAttribute('aria-hidden', 'true');
        const callback = complete; complete = null; callback?.();
        game.uiPolish.entrance($('panel'));
        $('actions').firstElementChild?.focus({ preventScroll: true });
    }
    function cancel() {
        active = false; complete = null; elapsed = 0; rate = 0; final = null; phase = 'idle';
        restoreInputs(); root.hidden = true; root.inert = false; root.removeAttribute('aria-hidden');
        delete $('game').dataset.arrival;
    }
    window.addEventListener('blur', () => { focused = false; });
    window.addEventListener('focus', () => { focused = true; });
    window.addEventListener('resize', paintTitle);
    game.assets.images.font.addEventListener('load', paintTitle);
    game.arrival = { begin, update, cancel, timing,
        get active() { return active; }, get visible() { return !root.hidden; },
        get settleScale() { return active && !reduced() ? Math.pow(1 - clamp(elapsed / timing.settle, 0, 1), 3) : 0; },
        get roadTravel() { return active && !reduced() ? rate * timing.settle * (1 - Math.pow(1 - clamp(elapsed / timing.settle, 0, 1), 4)) / 4 : 0; },
        get status() { return { active, phase, elapsed, revealAt, holdAt, resultsAt, reduced: reduced(), final }; }
    };
})(window.CoffeeGame);
