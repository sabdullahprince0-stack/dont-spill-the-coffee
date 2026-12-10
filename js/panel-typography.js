// Menu presentation only. Reuse the bundled Hogfish atlas without loading a
// font file or changing any existing action, label, value or saved preference.
(function (game) {
    'use strict';
    if (!window.MutationObserver || !window.getComputedStyle) return;
    const $ = id => document.getElementById(id), font = game.assets.images.font;
    const cafe = $('cafe-dialog'), pause = $('pauseMenu'), result = $('panel'), story = $('storyScene');
    const controls = [$('gameHud'), $('touchDeck')], monitor = $('physicsMonitor'), touchMenu = $('canvaTouchActions');
    const roots = [cafe, pause, result, story, ...controls, monitor, touchMenu], decorated = new WeakMap();
    let pending = false;

    function words(text, kind) {
        const fragment = document.createDocumentFragment();
        // Numerals and punctuation retain the original readable font. Word
        // boundaries remain native wrap opportunities, including on mobile.
        for (const part of text.split(/([A-Za-z]+)/)) {
            if (!/^[A-Za-z]+$/.test(part)) { fragment.append(document.createTextNode(part)); continue; }
            const run = document.createElement('span'), source = document.createElement('span');
            run.className = 'panel-hogfish'; run.dataset.kind = kind;
            source.className = 'panel-letter-source'; source.textContent = part;
            const canvas = document.createElement('canvas');
            canvas.setAttribute('aria-hidden', 'true'); canvas.hidden = true;
            run.append(source, canvas); fragment.append(run);
        }
        return fragment;
    }
    function label(element, kind = 'action') {
        const text = element.textContent;
        // Existing UI handlers may replace textContent with the same string
        // when reopening a panel or cycling a setting. Rebuild lost lettering.
        if (decorated.get(element) === kind + ':' + text && element.querySelector('.panel-hogfish')) return;
        element.replaceChildren(words(text, kind)); decorated.set(element, kind + ':' + text);
    }
    function credits(element) {
        const text = element.textContent;
        if (decorated.get(element) === 'credits:' + text && element.querySelector('.panel-hogfish')) return;
        const fragment = document.createDocumentFragment(), lines = text.split('\n');
        lines.forEach((line, index) => {
            const developer = 'Sole game developer: ', colon = line.indexOf(':');
            if (line.startsWith(developer)) {
                fragment.append(words(developer, 'credit-heading'), words(line.slice(developer.length), 'developer'));
            } else if (line === "Don't Spill the Coffee!") fragment.append(words(line, 'credit-heading'));
            else if (/^(Main-menu design|Custom Route 04 paintings|Typography|Jeepney ambience):/.test(line)) {
                fragment.append(words(line.slice(0, colon + 1), 'credit-heading'), document.createTextNode(line.slice(colon + 1)));
            } else fragment.append(document.createTextNode(line));
            if (index < lines.length - 1) fragment.append(document.createTextNode('\n'));
        });
        element.replaceChildren(fragment); decorated.set(element, 'credits:' + text);
    }
    function paint(run) {
        if (!run.getClientRects().length) return;
        const canvas = run.lastElementChild;
        if (!game.assets.ready(font)) { run.dataset.ready = 'false'; canvas.hidden = true; delete canvas.dataset.layout; return; }
        const text = run.firstElementChild.textContent.toUpperCase(), style = getComputedStyle(run);
        const size = parseFloat(style.fontSize), ratio = window.devicePixelRatio || 1, scale = size / 64;
        const key = [text, size, style.color, ratio].join('|');
        if (canvas.dataset.layout === key) return;
        // Atlas uppercase ink occupies rows 5..77. Reserve rows 0..80 and
        // side bearings as well, so tall Q/Y strokes never touch a crop edge.
        const width = game.render.textWidth(text, size) + 4 * scale + 2, height = 80 * scale + 2;
        const context = canvas.getContext('2d');
        if (!context) return;
        canvas.width = Math.ceil(width * ratio); canvas.height = Math.ceil(height * ratio);
        canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
        context.scale(ratio, ratio);
        let left = 1 - 3 * scale;
        for (const letter of text) {
            const glyph = game.assets.glyphs[letter];
            context.drawImage(font, glyph[0], glyph[1], glyph[2], glyph[3], left, 1, glyph[2] * scale, glyph[3] * scale);
            left += glyph[4] * scale;
        }
        // Keep the existing panel foreground color, including disabled buttons.
        context.globalCompositeOperation = 'source-in'; context.fillStyle = style.color;
        context.fillRect(0, 0, width, height);
        canvas.dataset.layout = key; canvas.hidden = false; run.dataset.ready = 'true';
    }
    function refresh() {
        pending = false;
        for (const heading of document.querySelectorAll('.sensitivity-title')) label(heading, 'heading');
        if (!cafe.hidden) {
            const title = $('menuTitle').textContent;
            label($('menuTitle'), 'heading');
            for (const button of cafe.querySelectorAll('button')) label(button);
            if (title === 'Credits') credits($('menuDesc'));
        }
        if (!pause.hidden) {
            label($('pauseTitle'), 'heading');
            for (const heading of $('pauseSettings').querySelectorAll('h3')) label(heading, 'heading');
            for (const button of pause.querySelectorAll('button')) label(button);
        }
        if (!$('game').hidden) {
            for (const root of controls) for (const button of root.querySelectorAll('button')) label(button, root === $('gameHud') ? 'compact-action' : 'action');
            if (!result.hidden) {
                label($('pt'), 'heading');
                for (const button of $('actions').querySelectorAll('button')) label(button);
            }
            if (!monitor.hidden) label(monitor.querySelector('h2'), 'heading');
        }
        if (!story.hidden) {
            // The approved chapter/title renderer already draws storyTitle.
            // Only its surrounding labels/actions need the shared treatment.
            for (const id of ['storyLabel', 'storySpeaker', 'storyContact']) label($(id), 'heading');
            for (const button of story.querySelectorAll('button')) label(button);
        }
        if (!touchMenu.hidden) for (const button of touchMenu.querySelectorAll('button')) label(button);
        for (const root of roots) if (root.getClientRects().length) for (const run of root.querySelectorAll('.panel-hogfish')) paint(run);
    }
    function schedule() {
        if (!pending) { pending = true; requestAnimationFrame(refresh); }
    }
    const observer = new MutationObserver(schedule);
    for (const root of [cafe, pause, result, ...controls, touchMenu]) observer.observe(root, { subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['hidden','data-selected'] });
    // Do not observe typewriter dialogue or rapidly refreshed monitor values.
    for (const node of [story, monitor]) observer.observe(node, { attributes:true, attributeFilter:['hidden'] });
    for (const node of [story.querySelector('.story-top-actions'), story.querySelector('.story-buttons'), $('storyLabel'), $('storySpeaker'), $('storyContact')]) observer.observe(node, { subtree:true, childList:true, characterData:true });
    font.addEventListener('load', schedule); font.addEventListener('error', schedule);
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    game.panelTypography = { refresh };
    schedule();
})(window.CoffeeGame);
