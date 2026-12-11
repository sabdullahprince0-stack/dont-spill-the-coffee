// Local media elements work under file:// without fetching or decoding local files.
(function (game) {
    'use strict';
    const tracks = [
        'massobeats - gingersweet (freetouse.com).mp3',
        'tatamusic-classical-violin-strings-music-409393.mp3',
        'pineapplemusic-new-vision-classical-171297.mp3',
        'nickpanek-flamenco-meets-classical-252486.mp3',
        'alex-morgan-flamenco-fire-537445.mp3',
        'Dagored - Still We Rise (freetouse.com).mp3'
    ];
    const key = 'coffee-bgm-volume-v1', fadeSeconds = 1.2;
    let volume = 35, current = null, unlocked = false, focused = true;
    let duckUntil = 0, lastUpdate = performance.now();
    const voices = new Set();
    try {
        const saved = localStorage.getItem(key);
        if (saved !== null && Number.isFinite(Number(saved))) volume = Math.max(0, Math.min(100, Number(saved)));
    } catch { /* Storage may be unavailable under file://. */ }
    function play(voice) {
        if (!unlocked || voice.pending || voice.blocked || voice.failed || !voice.media.paused) return;
        voice.pending = true;
        try {
            Promise.resolve(voice.media.play()).catch(error => {
                // Autoplay denial is retryable at the next user gesture.
                if (error.name === 'NotAllowedError') voice.blocked = true;
                else if (error.name !== 'AbortError') voice.failed = true;
            }).finally(() => {
                voice.pending = false;
                if (!voices.has(voice) || suspended()) voice.media.pause();
            });
        } catch { voice.pending = false; voice.failed = true; }
    }
    function suspended() {
        return !focused || document.hidden || game.state.state === 'pause';
    }
    function scene(index, restart = false) {
        if (current?.index === index && !restart) return;
        // Keep at most the outgoing and incoming tracks, even on rapid retries.
        for (const voice of voices) if (voice !== current || voice.index === index) dispose(voice);
        if (current) current.target = 0;
        const media = new Audio();
        media.preload = 'none'; media.loop = true; media.volume = 0;
        media.src = 'assets/audio/jeepney/' + encodeURIComponent(tracks[index]);
        const voice = { index, media, gain: 0, target: 1, pending: false, failed: false };
        media.addEventListener('error', () => { voice.failed = true; media.pause(); });
        voices.add(voice); current = voice;
        if (!suspended()) play(voice);
    }
    function dispose(voice) {
        voice.media.pause(); voice.media.removeAttribute('src'); voice.media.load(); voices.delete(voice);
    }
    function update(dt) {
        // Music fades follow wall time, independent of the physics frame cap.
        const now = performance.now();
        dt = Math.max(0, (now - lastUpdate) / 1000); lastUpdate = now;
        const paused = suspended();
        for (const voice of voices) {
            if (paused) { voice.media.pause(); continue; }
            voice.gain += Math.sign(voice.target - voice.gain) * Math.min(Math.abs(voice.target - voice.gain), Math.max(0, dt) / fadeSeconds);
            if (!voice.target && voice.gain === 0) { dispose(voice); continue; }
            // Conservative headroom for warning/SFX transients; volume is independent
            // of the existing Sound preference, which remains a master mute.
            const level = game.state.state === 'play' ? .22 : .32;
            voice.media.volume = voice.gain * volume / 100 * level * (performance.now() < duckUntil ? .3 : 1);
            if (game.state.muted || volume === 0) voice.media.volume = 0;
            play(voice);
        }
    }
    function syncControls() {
        for (const prefix of ['menu', 'pause']) {
            const slider = document.getElementById(prefix + 'BgmVolume');
            slider.value = String(volume);
            slider.setAttribute('aria-valuetext', volume === 0 ? 'Muted' : volume + ' percent');
            document.getElementById(prefix + 'BgmValue').value = volume + '%';
        }
    }
    function setVolume(value) {
        if (!Number.isFinite(Number(value))) return;
        volume = Math.max(0, Math.min(100, Number(value)));
        try { localStorage.setItem(key, String(volume)); } catch { }
        syncControls(); update(0);
    }
    function unlock() {
        unlocked = true;
        for (const voice of voices) voice.blocked = false;
        update(0);
    }
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    window.addEventListener('blur', () => { focused = false; update(0); });
    window.addEventListener('focus', () => { focused = true; update(0); });
    document.addEventListener('visibilitychange', () => update(0));
    game.music = { scene, update, setVolume, syncControls,
        duck() { duckUntil = performance.now() + 1600; },
        get status() { return { volume, scene: current?.index, suspended: suspended(), voices: [...voices].map(v => ({ index: v.index, paused: v.media.paused, time: v.media.currentTime, volume: v.media.volume, failed: v.failed })) }; }
    };
})(window.CoffeeGame);
