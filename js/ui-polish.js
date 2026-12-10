// Presentation only: one timing vocabulary, guarded transitions and quiet cup taps.
(function (game) {
    'use strict';
    const sim = game.state, html = document.documentElement;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timing = Object.freeze({ press: 120, exit: 160, enter: 220, easing: 'cubic-bezier(.22,.61,.36,1)' });
    const locks = new Set(), animations = new Set(), voices = new Set();
    let lastCue = -Infinity, lastKind, cueCount = 0, output, outputContext;
    const reduced = () => sim.motion !== 0 || preference.matches;
    const busy = () => locks.size > 0;
    function lock() {
        const token = {};
        locks.add(token); html.dataset.uiTransition = 'true';
        game.ui?.clearInputs();
        return () => {
            locks.delete(token);
            html.dataset.uiTransition = String(busy());
        };
    }
    function animate(node, frames, duration) {
        if (reduced() || !node.animate) return null;
        const animation = node.animate(frames, { duration, easing: timing.easing, fill: 'both' });
        animations.add(animation);
        animation.finished.catch(() => {}).finally(() => { animations.delete(animation); animation.cancel(); });
        return animation;
    }
    async function wait(animation) { if (animation) await animation.finished.catch(() => {}); }
    function entrance(node) {
        const animation = animate(node, [{ opacity: 0 }, { opacity: 1 }], timing.enter);
        if (animation) {
            const unlock = lock();
            animation.finished.catch(() => {}).finally(unlock);
        }
        return animation;
    }
    async function swap(node, commit, leaving = false) {
        if (busy()) return false;
        const unlock = lock();
        try {
            if (!node.hidden) await wait(animate(node, [{ opacity: 1 }, { opacity: 0 }], timing.exit));
            commit();
            if (!leaving) await wait(animate(node, [{ opacity: 0 }, { opacity: 1 }], timing.enter));
        } finally { unlock(); }
        return true;
    }
    function menuInert(value) {
        document.getElementById('canvaMenu').inert = value;
        document.querySelectorAll('#cafe > .menu-hit').forEach(button => { button.inert = value; });
    }
    function silence() {
        if (outputContext && output) {
            output.gain.cancelScheduledValues(outputContext.currentTime);
            output.gain.setValueAtTime(0, outputContext.currentTime);
        }
        for (const voice of voices) { try { voice.stop(); } catch {} }
        voices.clear();
    }
    function cue(kind, gesture = false) {
        if (sim.muted || document.hidden || !document.hasFocus()) { silence(); return; }
        const now = performance.now();
        if ((now - lastCue < 70 && (kind === 'select' || lastKind === 'press')) || voices.size >= 6) return;
        // Hover never opens an audio device. All tones share the existing context,
        // but use a separate quiet bus; no gameplay or audio RNG is consumed.
        if (gesture) game.audio.unlock();
        const ctx = game.audio.context;
        if (!ctx) return;
        if (ctx.state !== 'running') {
            if (gesture) ctx.resume().then(() => cue(kind)).catch(() => {});
            return;
        }
        if (outputContext !== ctx) {
            outputContext = ctx; output = ctx.createGain(); output.connect(ctx.destination);
        }
        output.gain.setValueAtTime(1, ctx.currentTime);
        lastCue = now; lastKind = kind; cueCount++;
        const select = kind === 'select', start = ctx.currentTime;
        for (const [frequency, volume] of select ? [[480, .008]] : [[820, .017], [1230, .006]]) {
            const tone = ctx.createOscillator(), gain = ctx.createGain();
            tone.type = 'sine'; tone.frequency.setValueAtTime(frequency, start);
            tone.frequency.exponentialRampToValueAtTime(frequency * .92, start + .08);
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(volume, start + .004);
            gain.gain.exponentialRampToValueAtTime(.0001, start + .09);
            tone.connect(gain); gain.connect(output); voices.add(tone);
            tone.onended = () => { voices.delete(tone); tone.disconnect(); gain.disconnect(); };
            tone.start(start); tone.stop(start + .1);
        }
    }
    function syncMotion() {
        html.dataset.uiReduced = String(reduced());
        if (reduced()) for (const animation of animations) animation.cancel();
    }
    function blocked() {
        const story = game.story?.status;
        return busy() || game.arrival?.active || story?.closing || story?.transitioning;
    }
    function guard(event) {
        if (!blocked()) return;
        event.preventDefault(); event.stopImmediatePropagation(); game.ui?.clearInputs();
    }
    for (const type of ['click', 'pointerdown', 'keydown']) window.addEventListener(type, guard, true);
    const lastClicks = new WeakMap();
    window.addEventListener('click', event => {
        const button = event.target.closest?.('button');
        if (!button || !event.isTrusted) return;
        const now = performance.now(), last = lastClicks.get(button) ?? -Infinity;
        lastClicks.set(button, now);
        if (now - last < timing.press) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    const interfaceButton = target => target.closest?.('#cafe button, #storyScene button, #pauseMenu button, #gameHud button, #actions button');
    document.addEventListener('click', event => {
        if (!event.isTrusted || !interfaceButton(event.target)) return;
        if (sim.muted) silence(); else cue('press', true);
    });
    document.addEventListener('pointerover', event => {
        const button = interfaceButton(event.target);
        if (event.pointerType !== 'mouse' || blocked() || !button || button.disabled || button.contains(event.relatedTarget)) return;
        cue('select');
    });
    document.addEventListener('focusin', event => {
        if (!blocked() && interfaceButton(event.target)) cue('select');
    });
    window.addEventListener('blur', silence);
    document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
    if (preference.addEventListener) preference.addEventListener('change', syncMotion);
    else preference.addListener?.(syncMotion);
    for (const name of ['press', 'exit', 'enter']) html.style.setProperty('--ui-' + name, timing[name] + 'ms');
    html.style.setProperty('--ui-ease', timing.easing);
    game.uiPolish = { timing, reduced, entrance, swap, menuInert, syncMotion, silence,
        feedback() { cue('press', true); },
        get busy() { return busy(); }, get soundStatus() { return { cues: cueCount, voices: voices.size }; } };
    syncMotion();
})(window.CoffeeGame);
