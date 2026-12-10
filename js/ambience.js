// Licensed stereo field recordings. Encoded classic scripts work over file://,
// unlike fetching local audio. A failed/unsupported decoder keeps the synth bed.
(function (game) {
    'use strict';
    game.createAmbience = function (ctx, bus) {
        const tracks = [];
        let state = 'fallback', moving = 0;
        const clips = game.audioClips;
        if (clips && window.atob && ctx.decodeAudioData) {
            state = 'loading';
            const decode = id => new Promise((resolve, reject) => {
                const binary = window.atob(clips[id]);
                const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
                // Callbacks also support older WebKit's decodeAudioData API.
                const pending = ctx.decodeAudioData(bytes.buffer, resolve, reject);
                // Modern browsers return a Promise even with callbacks supplied.
                // Handle its rejection too, so a bad/unsupported clip stays quiet.
                if (pending && pending.catch) pending.catch(reject);
            });
            Promise.all(['stopped-ambience', 'moving-ambience'].map(decode)).then(buffers => {
                buffers.forEach(buffer => {
                    const source = ctx.createBufferSource(), gain = ctx.createGain();
                    source.buffer = buffer;
                    source.loop = true; // circular crossfades are baked into the pack
                    gain.gain.value = 0;
                    // No mono conversion or panner: retain the original XY stereo.
                    source.connect(gain);
                    gain.connect(bus);
                    tracks.push({ source, gain });
                });
                const start = ctx.currentTime + .02;
                tracks.forEach(track => track.source.start(start));
                state = 'ready';
            }).catch(() => {
                tracks.forEach(track => { track.source.disconnect(); track.gain.disconnect(); });
                tracks.length = 0;
                state = 'fallback';
            });
        }
        return {
            update(speed) {
                moving = game.config.clamp(Math.max(0, speed) / 14, 0, 1);
                if (state !== 'ready') return;
                // Equal-power blend, with headroom for road peaks and cup SFX.
                // Stationary recording is ~9 dB quieter than the moving bed.
                const gains = [Math.cos(moving * Math.PI / 2) * 1.5,
                    Math.sin(moving * Math.PI / 2) * .52];
                tracks.forEach((track, i) => track.gain.gain.setTargetAtTime(gains[i], ctx.currentTime, .22));
            },
            get status() { return { state, moving, loops: tracks.length,
                channels: tracks.map(track => track.source.buffer.numberOfChannels),
                durations: tracks.map(track => track.source.buffer.duration),
                gains: tracks.map(track => track.gain.gain.value) }; }
        };
    };
})(window.CoffeeGame);
