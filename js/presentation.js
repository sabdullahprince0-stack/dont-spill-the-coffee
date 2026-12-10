// Viewport, fullscreen and pause UI only. The model/canvas stays 900 x 506.
(function (game) {
    'use strict';
    const sim = game.state, $ = id => document.getElementById(id);
    const root = $('game'), surface = $('playSurface'), hud = $('gameHud');
    let page = 'home', lastViewport = '', controls = window.matchMedia('(pointer: coarse)').matches;
    let fitPending = false;
    const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
    const fullscreenRequest = () => document.documentElement?.requestFullscreen || document.documentElement?.webkitRequestFullscreen;
    function syncFullscreen() {
        const active = !!fullscreenElement(), available = !!fullscreenRequest() && document.fullscreenEnabled !== false;
        for (const id of ['gameFullscreen', 'pauseFullscreen']) {
            $(id).textContent = active ? 'Exit Fullscreen' : available ? 'Fullscreen' : 'Fullscreen unavailable';
            $(id).disabled = !active && !available;
            $(id).setAttribute('aria-pressed', String(active));
        }
    }
    function viewportKey() {
        return [window.innerWidth, window.innerHeight, window.devicePixelRatio,
            window.visualViewport?.width, window.visualViewport?.height].join(':');
    }
    function fit() {
        if (!window.getComputedStyle || root.hidden) return;
        const portrait = window.innerHeight > window.innerWidth;
        root.setAttribute('data-layout', portrait ? 'portrait' : controls && window.innerHeight < 600 ? 'touch-landscape' : 'wide');
        root.setAttribute('data-controls', String(controls));
        const box = $('viewportBox'), stage = $('gameStage');
        const width = Math.min(box.clientWidth, box.clientHeight * game.config.CW / game.config.CH);
        const height = width * game.config.CH / game.config.CW;
        stage.style.width = width + 'px'; stage.style.height = height + 'px';
        stage.style.setProperty('--hud-scale', width / game.config.CW);
        const a = stage.getBoundingClientRect(), b = surface.getBoundingClientRect();
        for (const [name, value] of Object.entries({ left: a.left - b.left, top: a.top - b.top, width, height }))
            surface.style.setProperty('--stage-' + name, value + 'px');
    }
    function scheduleFit() {
        if (fitPending) return;
        fitPending = true; requestAnimationFrame(() => { fitPending = false; fit(); });
    }
    function showPage(value = 'home') {
        page = value;
        $('pauseHome').hidden = page !== 'home';
        $('pauseSettings').hidden = page !== 'settings';
        $('pauseConfirm').hidden = page !== 'confirm';
        $('pauseTitle').textContent = page === 'settings' ? 'Settings' : page === 'confirm' ? 'Return to main menu?' : 'Paused';
        $('pauseDescription').textContent = page === 'confirm'
            ? 'Completed routes and best grades are saved. This unfinished delivery will restart.' : 'Your coffee can wait.';
        $('passengerToggle').textContent = 'Passenger dialogue: ' + (game.story.passengerEnabled ? 'on' : 'off');
        $('passengerToggle').setAttribute('aria-pressed', String(game.story.passengerEnabled));
        $('pauseHelp').textContent = $('controlHelp').textContent + '. Escape opens the pause menu.';
        $(page === 'settings' ? 'pauseCupSensitivity' : page === 'confirm' ? 'pauseConfirmNo' : 'pauseResume').focus({ preventScroll: true });
    }
    function pause(reason) {
        if (sim.state !== 'play' && sim.state !== 'pause') return;
        sim.state = 'pause'; game.ui.clearInputs();
        surface.inert = hud.inert = true;
        $('pauseMenu').hidden = false;
        showPage();
        if (reason) $('pauseDescription').textContent = reason;
    }
    function dismiss() {
        $('pauseMenu').hidden = true;
        surface.inert = hud.inert = false;
    }
    function resume() {
        if (sim.state !== 'pause') return;
        game.ui.clearInputs(); game.main.resetFrameClock();
        dismiss(); sim.state = 'play';
        $('c').tabIndex = -1; $('c').focus({ preventScroll: true });
    }
    function togglePause() { if (sim.state === 'play') pause(); else if (sim.state === 'pause') resume(); }
    async function toggleFullscreen() {
        pause('Fullscreen changes are paused. Resume when you are ready.');
        try {
            if (fullscreenElement()) {
                const exit = document.exitFullscreen || document.webkitExitFullscreen;
                await exit.call(document);
            } else {
                const request = fullscreenRequest();
                if (!request || document.fullscreenEnabled === false) throw Error('Unavailable');
                // Called directly by the button; never request native fullscreen automatically.
                await request.call(document.documentElement);
            }
            $('fullscreenStatus').textContent = '';
        } catch {
            $('fullscreenStatus').textContent = 'Fullscreen is unavailable here. Immersive view is still active.';
        }
        syncFullscreen(); fit();
    }
    function resized() {
        const key = viewportKey();
        if (key !== lastViewport) {
            lastViewport = key;
            if (sim.state === 'play') pause('The view changed. Resume when you are ready.');
        }
        fit(); scheduleFit();
    }
    function fullscreenChanged() {
        if (sim.state === 'play') pause('Fullscreen changed. Resume when you are ready.');
        syncFullscreen(); resized();
    }
    function enter() {
        dismiss(); lastViewport = viewportKey();
        root.setAttribute('data-controls', String(controls));
        fit(); syncFullscreen();
    }
    function leave() {
        dismiss();
        if (fullscreenElement()) {
            const exit = document.exitFullscreen || document.webkitExitFullscreen;
            try { exit?.call(document)?.catch?.(() => {}); } catch {}
        }
    }
    function toggleControls() {
        if (sim.state === 'play') pause();
        controls = !controls;
        root.setAttribute('data-controls', String(controls));
        for (const id of ['gameControls', 'pauseControls']) $(id).setAttribute('aria-pressed', String(controls));
        $('pauseControls').textContent = 'On-screen controls: ' + (controls ? 'on' : 'off');
        fit();
    }
    function handleKey(e) {
        if (e.key.toLowerCase() === 'escape' && sim.state !== 'menu') {
            // Browser Escape may be consumed entirely by fullscreen exit. Its
            // fullscreenchange event also pauses; Escape never resumes a route.
            if (game.story.active) return !!fullscreenElement();
            if (!fullscreenElement()) e.preventDefault();
            if (!e.repeat) {
                if (sim.state === 'play') pause();
                else if (sim.state === 'pause') showPage();
            }
            return true;
        }
        if (sim.state === 'pause' && e.key.toLowerCase() === 'tab') {
            const buttons = [...$('pauseMenu').querySelectorAll('button,input')].filter(b => !b.disabled && (b.getClientRects ? b.getClientRects().length : !b.hidden));
            const first = buttons[0], last = buttons.at(-1);
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
            return true;
        }
        return false;
    }
    $('gamePause').onclick = () => pause(); $('pauseResume').onclick = resume;
    $('pauseRestart').onclick = () => game.main.start(sim.level);
    $('pauseSettingsOpen').onclick = () => showPage('settings');
    $('pauseSettingsBack').onclick = () => showPage();
    $('pauseConfirmYes').onclick = () => game.ui.showCafe();
    $('pauseConfirmNo').onclick = () => showPage();
    $('gameFullscreen').onclick = $('pauseFullscreen').onclick = toggleFullscreen;
    $('gameControls').onclick = $('pauseControls').onclick = toggleControls;
    $('passengerToggle').onclick = () => { game.story.togglePassenger(); showPage('settings'); };
    window.addEventListener('resize', resized);
    window.addEventListener('orientationchange', resized);
    window.visualViewport?.addEventListener('resize', resized);
    document.addEventListener?.('fullscreenchange', fullscreenChanged);
    document.addEventListener?.('webkitfullscreenchange', fullscreenChanged);
    document.addEventListener?.('visibilitychange', () => { if (document.hidden && sim.state === 'play') pause(); });
    game.presentation = { enter, leave, fit, pause, resume, togglePause, toggleFullscreen, handleKey,
        confirmMainMenu() { pause(); showPage('confirm'); },
        get status() { return { controls, page, fullscreen: !!fullscreenElement(), paused: sim.state === 'pause' }; } };
    root.setAttribute('data-controls', String(controls));
    $('gameControls').setAttribute('aria-pressed', String(controls));
    $('pauseControls').setAttribute('aria-pressed', String(controls));
    $('pauseControls').textContent = 'On-screen controls: ' + (controls ? 'on' : 'off');
    syncFullscreen();
})(window.CoffeeGame);
