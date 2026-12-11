// Menus, route buttons, monitor, preferences and keyboard/pointer wiring.
(function (game) {
    'use strict';
    const sim = game.state;
    const { G, motionModes, clamp } = game.config;
    const $ = id => document.getElementById(id);
    const heldKeys = new Map(), pointers = new Map();
    let inputOrder = 0;
    const inputBindings = { a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
        w: 'forward', arrowup: 'forward', s: 'backward', arrowdown: 'backward' };
    function clearInputs() {
        heldKeys.clear(); pointers.clear(); sim.keys = {};
        inputOrder = 0;
        delete sim.centering;
    }
    function syncInputs() {
        const held = [...heldKeys.values(), ...pointers.values()];
        for (const [negative, positive] of [['left', 'right'], ['backward', 'forward']]) {
            let latest = null;
            for (const input of held) {
                if ((input.direction === negative || input.direction === positive) && (!latest || input.order > latest.order)) latest = input;
            }
            // Rolling from one direction into its opposite must reverse on the
            // next step, even while the old key/finger is still held. Releasing
            // the newest press returns control to any older press still held.
            sim.keys[negative] = latest?.direction === negative;
            sim.keys[positive] = latest?.direction === positive;
        }
    }
    function panel(title, desc, buttons) {
        $('endingScores').hidden = true;
        $('pt').textContent = title;
        $('pd').textContent = desc;
        $('actions').replaceChildren();
        for (let [label, fn] of buttons) {
            let b = document.createElement('button');
            b.textContent = label;
            b.onclick = fn;
            $('actions').append(b);
        }
        $('panel').hidden = false;
    }
    function appendRouteButtons(container) {
        game.routes.levels.forEach((l, i) => {
            let b = document.createElement('button');
            b.textContent = `${i + 1}. ${l[0]}${sim.save.best[i] != null ? ' · ' + game.endings.grade(sim.save.best[i]) : ''}`;
            b.disabled = i > sim.save.unlocked;
            b.className = i === sim.level ? 'active' : '';
            b.onclick = () => game.story.enterRoute(i);
            container.append(b);
        });
    }
    function routes() {
        $('routes').replaceChildren();
        appendRouteButtons($('routes'));
    }
    function pause() {
        game.presentation.togglePause();
    }
    function updatePhysics() {
        if (!sim.monitorOn)
            return;
        const gy = Math.max(2, G + sim.ay), gx = -sim.ax * 1.22, gz = -sim.az * 1.22, deg = 180 / Math.PI;
        const values = {
            pv: sim.speed.toFixed(2),
            pax: sim.ax.toFixed(2),
            paz: sim.az.toFixed(2),
            pay: sim.ay.toFixed(2),
            pdist: sim.dist.toFixed(1),
            ptheta: (sim.tiltX * deg).toFixed(1),
            pthetaZ: (sim.tiltZ * deg).toFixed(1),
            pslosh: (sim.sloshX * deg).toFixed(1),
            psloshZ: (sim.sloshZ * deg).toFixed(1),
            pradius: sim.turnRadius ? sim.turnRadius.toFixed(1) : '—',
            pyaw: sim.yawRate.toFixed(3),
            pg: Math.hypot(gx, gy, gz).toFixed(2),
            pangle: (Math.atan2(Math.hypot(gx, gz), gy) * deg).toFixed(1),
            pke: (.5 * sim.speed * sim.speed).toFixed(2),
            pcoffee: (sim.amount * 100).toFixed(1)
        };
        for (const [id, value] of Object.entries(values))
            $(id).textContent = value;
    }
    function togglePhysics() {
        sim.monitorOn = !sim.monitorOn;
        $('physicsMonitor').hidden = !sim.monitorOn;
        $('physicsToggle').textContent = 'Physics: ' + (sim.monitorOn ? 'on' : 'off');
        $('physicsToggle').setAttribute('aria-expanded', String(sim.monitorOn));
        game.ui.updatePhysics();
    }
    function updateMotion() {
        $('motion').textContent = 'Motion: ' + motionModes[sim.motion];
        game.uiPolish.syncMotion();
        try {
            localStorage.setItem('coffee-motion-v03', motionModes[sim.motion]);
        }
        catch {
        }
    }
    function updateSound() {
        game.music.update(0);
        if (sim.muted) game.uiPolish.silence();
        $('mute').textContent = 'Sound: ' + (sim.muted ? 'off' : 'on');
        $('mute').setAttribute('aria-pressed', String(!sim.muted));
        try {
            localStorage.setItem('coffee-sound-v04', sim.muted ? 'off' : 'on');
        }
        catch {
        }
    }
    function updateSensitivity() {
        const controls = game.cupControls;
        for (const prefix of ['menu', 'pause']) {
            const slider = $(prefix + 'CupSensitivity');
            slider.value = String(controls.sensitivity);
            slider.setAttribute('aria-valuetext', controls.sensitivity + ' percent');
            const output = $(prefix + 'SensitivityValue'), text = controls.sensitivity + '%';
            if (output.value !== text) output.value = text;
            $(prefix + 'SensitivityReset').disabled = controls.sensitivity === controls.sensitivitySettings.default;
        }
    }
    function cafeControls() {
        return [...$('cafe-dialog').querySelectorAll('button,input')].filter(control => !control.disabled && !control.closest('[hidden]'));
    }
    function closeCafeDialog() {
        game.uiPolish.swap($('cafe-dialog'), () => {
            $('cafe-dialog').hidden = true;
            game.uiPolish.menuInert(false);
            if (sim.cafeTrigger?.isConnected) sim.cafeTrigger.focus({ preventScroll: true });
        }, true);
    }
    function cafePanel(title, desc, buttons, build) {
        const refresh = !$('cafe-dialog').hidden && $('menuTitle').textContent === title;
        const activeControl = document.activeElement;
        const selected = [...$('menuActions').children].indexOf(document.activeElement);
        const scroll = $('cafe-dialog').querySelector('.sheet').scrollTop;
        if ($('cafe-dialog').hidden)
            sim.cafeTrigger = document.activeElement;
        const commit = () => {
            $('menuTitle').textContent = title;
            $('menuDesc').textContent = desc;
            $('menuSensitivity').hidden = title !== 'Settings';
            $('menuBgmSetting').hidden = title !== 'Settings';
            $('menuActions').replaceChildren();
            $('menuActions').className = '';
            for (const [label, fn] of buttons) {
                const b = document.createElement('button');
                b.textContent = label;
                b.onclick = fn;
                $('menuActions').append(b);
            }
            build?.($('menuActions'));
            $('cafe-dialog').hidden = false;
            game.uiPolish.menuInert(true);
            const available = cafeControls();
            const focus = refresh && activeControl?.closest?.('#menuSensitivity') ? activeControl : refresh ? $('menuActions').children[selected] : available[0];
            (focus || available[0])?.focus({ preventScroll: true });
            if (refresh) $('cafe-dialog').querySelector('.sheet').scrollTop = scroll;
        };
        // A setting change keeps its button/focus position instead of replaying
        // the panel entrance and moving keyboard focus to the first option.
        if (refresh) commit();
        else game.uiPolish.swap($('cafe-dialog'), commit);
    }
    function showCafe() {
        game.arrival.cancel();
        const returning = sim.state !== 'menu';
        game.story.cancel();
        sim.state = 'menu';
        game.music.scene(0);
        game.presentation.leave();
        clearInputs();
        $('game').hidden = true;
        $('panel').hidden = true;
        $('cafe').hidden = false;
        $('cafe-dialog').hidden = true;
        game.uiPolish.menuInert(false);
        $('menuContinue').disabled = !game.hasProgress();
        $('menuStart').focus({
            preventScroll: true
        });
        $('menuStart').blur();
        game.menuSkin?.show();
        if (returning) game.uiPolish.entrance($('cafe'));
    }
    function cafeRoutes() {
        game.ui.cafePanel('Route select', 'Choose an unlocked chapter. Routes unlock after a successful delivery. Starting or replaying a route keeps your saved best results.', [], actions => {
            actions.className = 'menu-route-actions';
            if (game.hasProgress()) {
                const resume = document.createElement('button');
                resume.textContent = 'Continue journey'; resume.className = 'menu-route-wide';
                resume.onclick = () => $('menuContinue').click(); actions.append(resume);
            }
            appendRouteButtons(actions);
            const back = document.createElement('button');
            back.textContent = 'Back'; back.className = 'menu-route-wide'; back.onclick = game.ui.closeCafeDialog; actions.append(back);
        });
    }
    function updateGuide() {
        $('sloshGuide').textContent = 'Assistance: ' + game.counterbalance.mode;
        $('sloshGuide').setAttribute('aria-label', 'Assistance: ' + game.counterbalance.mode + '. Change assistance mode');
        $('sloshGuide').setAttribute('aria-pressed', String(game.counterbalance.enabled));
    }
    function cafeSettings() {
        game.ui.cafePanel('Settings', 'Cup Style changes appearance only. Assistance is independent of camera motion. Beginner: a solid current ghost, a dashed preparation ghost at incoming warnings, and alignment feedback. Standard: preparation angles and compact feedback. Immersive: no balance indicators. Prepare for the dashed cup, but keep matching the solid cup until the force begins. Dot = your angle; diamond = current target. Colors also use text and shapes. Assistance never moves the cup for you.', [[`Motion: ${motionModes[sim.motion]}`, () => {
                    sim.motion = (sim.motion + 1) % motionModes.length;
                    game.ui.updateMotion();
                    game.ui.cafeSettings();
                }
            ], [`Sound: ${sim.muted ? 'off' : 'on'}`, () => {
                    sim.muted = !sim.muted;
                    game.ui.updateSound();
                    if (!sim.muted)
                        game.audio.unlock();
                    game.ui.cafeSettings();
                }
            ], [`Assistance: ${game.counterbalance.mode}`, () => {
                    cycleAssistance();
                    updateGuide();
                    game.ui.cafeSettings();
                }
            ], [`Cup Style: ${game.cup3dBridge.style==='retro'?'Retro 3D':'Clean 3D'}`, () => {
                    game.cup3dBridge.toggleStyle();
                    game.ui.cafeSettings();
                }
            ], [`Environmental Lighting: ${game.lighting.enabled ? 'on' : 'off'}`, () => {
                    game.lighting.setEnabled(!game.lighting.enabled);
                    game.ui.cafeSettings();
                }
            ], [`Minimap: ${game.minimap.enabled ? 'on' : 'off'}`, () => {
                    game.minimap.setEnabled(!game.minimap.enabled);
                    game.ui.cafeSettings();
                }
            ], [`Passenger dialogue: ${game.story.passengerEnabled ? 'on' : 'off'}`, () => {
                    game.story.togglePassenger();
                    game.ui.cafeSettings();
                }
            ], ['Back', game.ui.closeCafeDialog]]);
    }
    function cycleAssistance() {
        const guide = game.counterbalance;
        guide.setMode(guide.modes[(guide.modes.indexOf(guide.mode) + 1) % guide.modes.length]);
        updateGuide();
    }
    function cafeReturn() {
        if (sim.state === 'end') {
            game.ui.showCafe();
            return;
        }
        game.ui.panel('RETURN TO MAIN MENU?', 'Your completed routes and best grades are saved. This unfinished delivery will restart.', [['Main menu', game.ui.showCafe], ['Resume', () => {
                    sim.state = 'play';
                    clearInputs();
                    $('panel').hidden = true;
                }
            ]]);
    }
    function bindControls() {
        for (const prefix of ['menu', 'pause']) {
            const slider = $(prefix + 'BgmVolume');
            slider.oninput = () => game.music.setVolume(slider.valueAsNumber);
        }
        game.music.syncControls();
        for (const prefix of ['menu', 'pause']) {
            const slider = $(prefix + 'CupSensitivity');
            slider.oninput = () => game.cupControls.setSensitivity(slider.valueAsNumber);
            $(prefix + 'SensitivityReset').onclick = () => {
                game.cupControls.resetSensitivity();
                slider.focus({ preventScroll: true });
            };
        }
        updateSensitivity();
        game.perspective.updateUI();
        $('centerCup').onclick = game.cupControls.center;
        $('sloshGuide').onclick = () => {
            cycleAssistance();
        };
        updateGuide();
        $('physicsToggle').onclick = game.ui.togglePhysics;
        window.addEventListener('keydown', e => {
            if (game.presentation.handleKey(e)) return;
            if (game.story.handleKey(e)) return;
            let k = e.key.toLowerCase();
            if (sim.state === 'menu') {
                if (k === 'escape' && !$('cafe-dialog').hidden)
                    game.ui.closeCafeDialog();
                return;
            }
            const buttonSpace = k === ' ' && e.target?.closest?.('button');
            if (sim.state === 'play' && !buttonSpace && ['a', 'd', 'w', 's', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k))
                e.preventDefault();
            if (inputBindings[k] && sim.state === 'play') {
                // Key repeat is not a fresh press and cannot steal priority.
                if (!heldKeys.has(k)) heldKeys.set(k, { direction: inputBindings[k], order: ++inputOrder });
                syncInputs();
            }
            if (!e.repeat && k === ' ' && sim.state === 'play' && !buttonSpace) game.cupControls.center();
            if (!e.repeat && k === 'r' && sim.state !== 'menu')
                game.main.start(sim.level);
            if (!e.repeat && k === 'p')
                game.ui.pause();
            if (!e.repeat && k === 'i')
                game.ui.togglePhysics();
        });
        window.addEventListener('keyup', e => {
            if (game.story.active) return;
            let k = e.key.toLowerCase();
            if (inputBindings[k]) { heldKeys.delete(k); syncInputs(); }
        });
        window.addEventListener('blur', () => {
            game.story.focusChanged(false);
            clearInputs();
            if (sim.state === 'play')
                game.ui.pause();
        });
        window.addEventListener('focus', () => game.story.focusChanged(true));
        for (let [id, k] of [['left', 'left'], ['right', 'right'], ['forward', 'forward'], ['backward', 'backward']]) {
            let b = $(id);
            b.onpointerdown = e => {
                e.preventDefault();
                if (sim.state !== 'play') return;
                b.setPointerCapture(e.pointerId);
                pointers.set(e.pointerId, { direction: k, order: ++inputOrder });
                syncInputs();
            };
            b.onpointerup = b.onpointercancel = b.onlostpointercapture = e => {
                pointers.delete(e.pointerId);
                syncInputs();
            };
        }
        $('motion').onclick = () => {
            sim.motion = (sim.motion + 1) % motionModes.length;
            game.ui.updateMotion();
        };
        $('mute').onclick = () => {
            sim.muted = !sim.muted;
            game.ui.updateSound();
            if (!sim.muted)
                game.audio.unlock();
        };
        $('menuStart').onclick = () => game.ui.cafePanel('One coffee. One crush.', 'Get the coffee to campus with at least 40% remaining. ' +
            'Hold WASD or arrows to adjust the cup; release to keep its angle. Opposite inputs correct it. Space or Center cup smoothly returns upright.' +
            ' The front is to your left: use A/D for throttle/braking and W/S for turns. Four routes await.\nStarting at Route 1 does not erase your records.', [['Begin journey', () => game.story.enterRoute(0, true)], ['Back', game.ui.closeCafeDialog]]);
        $('menuContinue').onclick = () => {
            if (game.endings.campaignScore() === null) {
                game.story.enterRoute(clamp(sim.save.unlocked, 0, game.routes.levels.length - 1));
                return;
            }
            game.ui.cafePanel('Journey complete', `Overall delivery: ${game.endings.percent(game.endings.campaignScore())} · Grade ${game.endings.grade(game.endings.campaignScore())}. Replay any route to improve your ending.`, [['View ending', () => {
                        game.main.start(game.routes.levels.length - 1);
                        game.endings.showEnding();
                    }
                ], ['Continue journey', () => game.story.enterRoute(game.routes.levels.length - 1)], ['Back', game.ui.closeCafeDialog]]);
        };
        $('menuSettings').onclick = game.ui.cafeSettings;
        $('menuCredits').onclick = () => game.ui.cafePanel('Credits', "Don't Spill the Coffee!\nSole game developer: Prince Mikael O. Sabdullah\nGame design, programming, visual direction, environment art and physics implementation.\nMain-menu design: supplied Canva export.\nCustom Route 04 paintings: project-provided artwork.\nArtwork and programming include AI assistance.\nTypography: existing rasterized Hogfish DEMO lettering (license pending).\n\nJeepney ambience: 250802_084244_PH_Jeepney_sounds by kevp888 (Kevin Luce), Freesound.\nhttps://freesound.org/people/kevp888/sounds/832290/\nCC BY 4.0: https://creativecommons.org/licenses/by/4.0/\nChanges: excerpts, resampling, filtering, gain adjustment, circular crossfades and Ogg encoding. No endorsement implied.\n\nSoundtrack (local preview; rights pending):\nMenu: massobeats - gingersweet (Free To Use)\nRoute 01: tatamusic - Classical Violin Strings Music\nRoute 02: pineapplemusic - New Vision Classical\nRoute 03: nickpanek - Flamenco Meets Classical\nRoute 04: alex-morgan - Flamenco Fire\nCampus / endings: Dagored - Still We Rise (Free To Use)\nLicensing review: docs/soundtrack.md\n\nMade for the love of coffee, physics and the Filipino commute.", [['Back', game.ui.closeCafeDialog]]);
        $('menuBack').onclick = () => {
            game.presentation.confirmMainMenu();
        };
        $('cafe-dialog').addEventListener('keydown', e => {
            if (e.key !== 'Tab')
                return;
            const bs = cafeControls();
            if (!bs.length)
                return;
            if (e.shiftKey && document.activeElement === bs[0]) {
                e.preventDefault();
                bs.at(-1).focus();
            }
            else if (!e.shiftKey && document.activeElement === bs.at(-1)) {
                e.preventDefault();
                bs[0].focus();
            }
        });
    }
    game.ui = {
        clearInputs,
        panel,
        routes,
        pause,
        updatePhysics,
        togglePhysics,
        updateMotion,
        updateSound,
        updateSensitivity,
        closeCafeDialog,
        cafePanel,
        showCafe,
        cafeSettings,
        cafeRoutes,
        cafeReturn,
        bindControls
    };
})(window.CoffeeGame);
