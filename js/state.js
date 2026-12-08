// Shared mutable state and non-destructive migration to the four-route campaign.
(function (game) {
    'use strict';
    game.state = {
        save: {
            unlocked: 0,
            best: []
        },
        level: 0,
        state: 'menu',
        t: 0,
        amount: 1,
        tiltX: 0,
        tiltZ: 0,
        tiltVX: 0,
        tiltVZ: 0,
        sloshX: 0,
        sloshZ: 0,
        sloshVX: 0,
        sloshVZ: 0,
        ax: 0,
        ay: 0,
        az: 0,
        speed: 0,
        dist: 0,
        event: null,
        bumpEvent: null,
        turn: null,
        nextTurn: 4,
        turnRandomState: 1,
        curvature: 0,
        turnRadius: 0,
        yawRate: 0,
        next: 0,
        keys: {},
        drops: [],
        shake: 0,
        muted: false,
        lastSpill: 0,
        scroll: 0,
        visualSpeed: 0,
        chain: null,
        brakeRecoveryUntil: 0,
        hold: 0,
        lastDirX: 0,
        lastDirZ: 0,
        motion: 0,
        monitorOn: false,
        monitorClock: 0,
        cafeTrigger: null
    };
    const sim = game.state;
    const { motionModes } = game.config;
    const progressKey = 'coffee-delivery-v04';
    const sources = game.config.campaignSources;
    function readProgress(key) {
        try {
            const value = JSON.parse(localStorage.getItem(key));
            return value && typeof value === 'object' && !Array.isArray(value) &&
                (Number.isFinite(value.unlocked) || Array.isArray(value.best)) ? value : null;
        }
        catch {
            return null;
        }
    }
    function normalize(value, count) {
        return {
            unlocked: Number.isFinite(value.unlocked) ? game.config.clamp(Math.trunc(value.unlocked), 0, count - 1) : 0,
            best: Array.isArray(value.best) ? Array.from(value.best.slice(0, count), v =>
                Number.isFinite(v) && v >= 0 && v <= 1 ? v : null) : []
        };
    }
    // Keep storage errors harmless, including browsers that restrict file:// storage.
    game.persistProgress = function () {
        try {
            localStorage.setItem(progressKey, JSON.stringify(sim.save));
        }
        catch {
        }
    };
    const current = readProgress(progressKey);
    if (current) sim.save = normalize(current, sources.length);
    else {
        const previous = readProgress('coffee-delivery-v03');
        const legacy = previous ? null : readProgress('coffee-delivery-v1');
        if (previous || legacy) {
            // v1 only carried unlocks into v03; its scores were not compatible.
            const old = normalize(previous || { unlocked: legacy.unlocked }, 6);
            // An unlocked removed route advances to the next retained route.
            const next = sources.findIndex(source => source >= old.unlocked);
            sim.save = {
                unlocked: next < 0 ? sources.length - 1 : next,
                best: sources.map(source => old.best[source] ?? null)
            };
            // The old keys remain untouched as a backup and for the six-route build.
            game.persistProgress();
        }
    }
    try {
        let m = localStorage.getItem('coffee-motion-v03');
        if (m !== null && motionModes.includes(m))
            sim.motion = motionModes.indexOf(m);
        else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            sim.motion = 2;
    }
    catch {
    }
    try {
        sim.muted = localStorage.getItem('coffee-sound-v04') === 'off';
    }
    catch {
    }
    function hasProgress() {
        return sim.save.unlocked > 0 || sim.save.best.some(v => v != null);
    }
    game.hasProgress = hasProgress;
})(window.CoffeeGame);
