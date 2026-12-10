// Presentation only. Reuse the HUD atlas, advances, uppercase and shadow;
// keep the original heading text available to screen readers and as a fallback.
(function (game) {
    'use strict';
    const title = document.getElementById('storyTitle');
    const words = document.getElementById('storyTitleText');
    const canvas = document.getElementById('storyTitleBitmap');
    const image = game.assets.images.font;
    let pending = false, lastLayout = '', observedWidth = -1;
    const cache = new Map();

    function draw() {
        if (!window.getComputedStyle || !title.getBoundingClientRect) return;
        const ratio = window.devicePixelRatio || 1;
        // Whole device pixels keep fractional layout rounding out of the key.
        const pixels = Math.floor(title.getBoundingClientRect().width * ratio);
        const width = pixels / ratio;
        if (!width) return;
        function fallback() { canvas.hidden = true; title.setAttribute('data-bitmap', 'false'); lastLayout = ''; }
        if (!game.assets.ready(image)) { fallback(); return; }
        // The atlas contains a curly apostrophe, including for DON'T and IT'S.
        const text = words.textContent.toUpperCase().replaceAll("'", '’');
        if ([...text].some(ch => !game.assets.glyphs[ch])) { fallback(); return; }
        const context = canvas.getContext('2d');
        if (!context) { fallback(); return; }
        const style = getComputedStyle(title), padding = 6;
        const available = Math.max(1, width - padding * 2);
        const tokens = text.split(/\s+/).filter(Boolean);
        const longest = Math.max(1, ...tokens.map(word => game.render.textWidth(word, 1)));
        const size = Math.min(parseFloat(style.fontSize), available / longest);
        const key = [text, width, size, ratio, style.textAlign].join('|');
        if (key === lastLayout) return;
        const lines = [];
        for (const word of tokens) {
            const candidate = lines.length ? lines[lines.length - 1] + ' ' + word : word;
            if (lines.length && game.render.textWidth(candidate, size) <= available) lines[lines.length - 1] = candidate;
            else lines.push(word);
        }
        // Atlas cells include transparent space below the visible uppercase ink.
        // A 1.2-em row leaves the original tall letters and shadow room to breathe.
        const row = size * 1.2, height = Math.ceil(lines.length * row + padding * 2);
        let bitmap = cache.get(key);
        if (!bitmap) {
            bitmap = document.createElement('canvas');
            bitmap.width = pixels; bitmap.height = Math.ceil(height * ratio);
            const ink = bitmap.getContext('2d');
            if (!ink) { fallback(); return; }
            ink.scale(ratio, ratio);
            const centered = style.textAlign === 'center';
            lines.forEach((line, index) => game.render.text(line, centered ? width / 2 : padding,
                padding + index * row, size, undefined, centered ? 'center' : 'left', ink));
            // Bound memory when a window is resized repeatedly.
            if (cache.size >= 16) cache.delete(cache.keys().next().value);
            cache.set(key, bitmap);
        }
        // Publish a complete bitmap in one task. Never clear a visible heading
        // and defer its replacement to a later frame or resize its canvas twice.
        if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
        if (canvas.height !== bitmap.height) canvas.height = bitmap.height;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0);
        canvas.style.height = height + 'px';
        canvas.hidden = false; title.setAttribute('data-bitmap', 'true');
        lastLayout = key;
    }
    function schedule() {
        if (pending) return;
        pending = true; requestAnimationFrame(() => { pending = false; draw(); });
    }
    game.storyHeading = {
        set(text) {
            if (words.textContent !== text) { words.textContent = text; lastLayout = ''; }
            draw();
        },
        refresh: draw
    };
    image.addEventListener?.('load', schedule);
    window.addEventListener('resize', schedule);
    // Observe the width-constrained parent, never the canvas-driven h2 height.
    if (window.ResizeObserver) new ResizeObserver(entries => {
        const width = entries[0].contentRect.width;
        if (width !== observedWidth) { observedWidth = width; schedule(); }
    }).observe(title.parentElement);
    let resolution;
    function watchResolution() {
        resolution?.removeEventListener?.('change', resolutionChanged);
        resolution = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
        resolution.addEventListener?.('change', resolutionChanged, { once: true });
    }
    function resolutionChanged() { watchResolution(); schedule(); }
    watchResolution();
})(window.CoffeeGame);
