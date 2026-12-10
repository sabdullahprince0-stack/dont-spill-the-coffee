// Presentation-only scenes. Gameplay begins only after the scene queue closes.
(function (game) {
    'use strict';
    const sim = game.state, data = game.storyData, $ = id => document.getElementById(id);
    const root = $('storyScene');
    let queue = [], sceneIndex = 0, lineIndex = 0, visible = 0, glyphs = [], textNode;
    let active = false, focused = true, closing = -1, complete = null, previousState, trigger, roots = [];
    let instant = false, chatter = false, lastChat = -Infinity, expires = 0, chatCount = 0;
    const seen = new Set();
    let endingScene = false, transition = -1, followMessages = true;
    let entranceAnimation, narrationAnimation;
    try { instant = localStorage.getItem('coffee-story-text-v01') === 'instant';
        chatter = localStorage.getItem('coffee-passenger-dialogue-v01') === 'on'; } catch {}
    const reduced = () => sim.motion !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function save(key, value) { try { localStorage.setItem(key, value); } catch {} }
    function showImage(id, image) {
        $(id).hidden = !image;
        // Empty slots have no src: no broken portraits or invented character art.
        if (image) { $(id).src = image.src; $(id).alt = image.alt || ''; }
    }
    function renderText() {
        const thread = $('storyMessages');
        textNode.textContent = glyphs.slice(0, Math.floor(visible)).join('');
        if (followMessages) thread.scrollTop = thread.scrollHeight;
        const revealed = visible >= glyphs.length, last = lineIndex === queue[sceneIndex].lines.length - 1;
        const nextScene = queue[sceneIndex + 1];
        $('storyNext').textContent = !revealed ? 'Reveal text' : !last ? 'Next' : nextScene ? nextScene.kind === 'chapter' ? 'Next chapter' : 'Continue' : endingScene ? 'Delivery summary' : 'Start driving';
    }
    function showLine() {
        narrationAnimation?.cancel();
        const scene = queue[sceneIndex], line = scene.lines[lineIndex];
        $('storySpeaker').textContent = line.speaker;
        $('storyBeat').textContent = `${lineIndex + 1} / ${scene.lines.length}`;
        root.setAttribute('data-voice', line.speaker === 'Narrator' ? 'narrator' : line.speaker.includes('internally') ? 'thought' : 'spoken');
        if (scene.kind === 'phone') {
            const bubble = document.createElement('article');
            const previous = scene.lines[lineIndex - 1], next = scene.lines[lineIndex + 1];
            const joined = previous && !!previous.outgoing === !!line.outgoing;
            const continues = next && !!next.outgoing === !!line.outgoing;
            bubble.className = 'story-message' + (line.outgoing ? ' story-message-out' : '') + (joined ? ' story-message-joined' : '') + (continues ? ' story-message-continues' : '');
            const words = document.createElement('p'), accessible = document.createElement('p');
            words.setAttribute('aria-hidden', 'true'); accessible.className = 'story-sr-only'; accessible.textContent = line.speaker + ': ' + line.text;
            bubble.append(words, accessible); $('storyMessages').append(bubble); textNode = words;
            followMessages = true;
        } else { textNode = $('storyText'); }
        glyphs = Array.from(line.text); visible = instant || reduced() ? glyphs.length : 0;
        $('storyAnnouncement').textContent = line.speaker + ': ' + line.text;
        renderText();
        // Scroll the conversation only, leaving focus and the page in place.
        $('storyMessages').scrollTop = $('storyMessages').scrollHeight;
        if (scene.kind === 'narration' && lineIndex > 0 && !reduced()) narrationAnimation = game.uiPolish.entrance(textNode);
    }
    function showScene() {
        entranceAnimation?.cancel();
        const scene = queue[sceneIndex]; lineIndex = 0; transition = -1;
        root.setAttribute('data-transition', 'false');
        root.setAttribute('data-kind', scene.kind);
        root.setAttribute('data-cafe-background', String(scene.background === data.opening.background));
        $('storyLabel').textContent = scene.label;
        game.storyHeading.set(scene.title);
        $('storyCaption').textContent = scene.caption || '';
        $('storyContact').textContent = scene.contact || 'Crush';
        $('storyBackground').hidden = false;
        const background = scene.background || game.deliveryScenery.backgroundFor(scene) || game.routes.art[scene.route ?? 3].street.src;
        if ($('storyBackground').getAttribute?.('src') !== background) $('storyBackground').src = background;
        $('storyMessages').replaceChildren();
        showImage('storyPortraitLeft', scene.portraitLeft);
        showImage('storyPortraitRight', scene.portraitRight);
        showImage('storyIllustration', scene.illustration);
        root.setAttribute('data-reduced', String(reduced()));
        root.scrollTop = 0;
        if (!reduced()) entranceAnimation = game.uiPolish.entrance($('storyShell'));
        showLine();
    }
    function open(scenes, onComplete, purpose = 'drive') {
        if (active || !scenes.length) return false;
        queue = scenes; sceneIndex = 0; complete = onComplete;
        endingScene = purpose === 'ending';
        previousState = sim.state; trigger = document.activeElement; closing = transition = -1;
        active = true; sim.state = 'story'; game.ui.clearInputs();
        roots = [$('game'), $('cafe')].map(node => [node, node.inert]);
        for (const [node] of roots) node.inert = true;
        root.setAttribute('data-purpose', purpose); root.setAttribute('data-closing', 'false');
        $('storySkip').textContent = purpose === 'ending' ? 'Skip to summary' : 'Skip to driving';
        root.hidden = false; showScene(); game.uiPolish.entrance(root); $('storyNext').focus({ preventScroll: true });
        return true;
    }
    function close(runCallback = true) {
        if (!active) return;
        entranceAnimation?.cancel(); narrationAnimation?.cancel();
        const callback = complete; complete = null; active = false; closing = transition = -1;
        root.hidden = true;
        for (const [node, inert] of roots) node.inert = inert;
        sim.state = previousState; game.ui.clearInputs();
        if (runCallback) callback?.();
        else if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }
    function skip() {
        if (!active || closing >= 0) return;
        entranceAnimation?.cancel();
        transition = -1; root.setAttribute('data-transition', 'false');
        closing = reduced() ? 0 : game.uiPolish.timing.exit / 1000;
        root.setAttribute('data-closing', 'true');
        if (!closing) close();
    }
    function advance() {
        if (!active || closing >= 0 || transition >= 0) return;
        if (visible < glyphs.length) { visible = glyphs.length; renderText(); return; }
        if (++lineIndex < queue[sceneIndex].lines.length) showLine();
        else if (sceneIndex + 1 < queue.length) {
            entranceAnimation?.cancel();
            // Use the scene clock so blur freezes the fade just like typewriter text.
            lineIndex--; transition = reduced() ? 0 : game.uiPolish.timing.exit / 1000;
            root.setAttribute('data-transition', 'true');
            if (!transition) { sceneIndex++; showScene(); }
        }
        else { lineIndex--; skip(); }
    }
    function enterRoute(level, opening = false) {
        if (!Number.isInteger(level) || level < 0 || level >= game.routes.levels.length || level > sim.save.unlocked) return false;
        return open([...(opening ? [data.opening, data.narration, data.titleCard] : []), data.chapters[level]], () => {
            game.main.start(level); game.render.draw();
            game.uiPolish.entrance($('game'));
            $('c').tabIndex = -1; $('c').focus({ preventScroll: true });
        });
    }
    function ending(grade, title, dialogue) {
        const script = data.endings[grade];
        if (!script) return;
        // The existing ending system alone chooses the grade and approved quotes.
        open([{ id: 'ending-' + grade, kind: 'ending', route: 3, label: 'At the campus gate · Grade ' + grade,
            title, caption: 'A coffee, a commute, and one last conversation.',
            portraitLeft: script.portraitLeft, portraitRight: script.portraitRight, illustration: script.illustration,
            lines: [script.before, ...dialogue.split('\n').map(text => ({ speaker: 'Your crush', text })), script.after] }], () => {
                $('actions').firstElementChild?.focus({ preventScroll: true });
            }, 'ending');
    }
    function handleKey(e) {
        if (!active) return false;
        const key = e.key.toLowerCase();
        if (key === 'tab') {
            const buttons = [...root.querySelectorAll('button')].filter(b => !b.disabled && !b.hidden);
            const first = buttons[0], last = buttons.at(-1);
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        } else if (key === 'escape') { e.preventDefault(); if (!e.repeat) { game.uiPolish.feedback(); skip(); } }
        else if (key === 'enter' || key === ' ') {
            if (!['storySkip', 'storyMenu', 'storyTextMode'].includes(e.target?.id)) {
                e.preventDefault(); if (!e.repeat) { game.uiPolish.feedback(); advance(); }
            }
        } else if (['r', 'p', 'i', 'a', 'd', 'w', 's', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) e.preventDefault();
        return true;
    }
    function routeStarted() {
        lastChat = -Infinity; expires = chatCount = 0; seen.clear();
        $('passengerText').textContent = ''; $('passengerDialogue').hidden = !chatter;
    }
    function updateChatter() {
        const playing = sim.state === 'play';
        $('passengerDialogue').hidden = !chatter || !playing;
        if (!chatter || !playing) return;
        if (sim.t >= expires) $('passengerText').textContent = '';
        if (sim.t < 4 || sim.t - lastChat < 13 || chatCount >= 3) return;
        // Read events only. No scheduling, warning changes, RNG or audio calls.
        const event = [sim.event, sim.bumpEvent, sim.turn].find(e => e && sim.t >= e.start && sim.t < e.start + e.dur && !seen.has(e.kind + ':' + e.start));
        if (!event) return;
        const kind = /LANE|STRAIGHTEN|RETURN/.test(event.kind) ? 'lane' : /TURN/.test(event.kind) ? 'turn' : /BRAKE/.test(event.kind) ? 'brake' : /POTHOLE|ROUGH/.test(event.kind) ? 'bump' : /THROTTLE/.test(event.kind) ? 'throttle' : null;
        if (!kind) return;
        seen.add(event.kind + ':' + event.start);
        $('passengerText').textContent = data.passenger[kind][chatCount % data.passenger[kind].length];
        lastChat = sim.t; expires = sim.t + 6; chatCount++;
    }
    function update(dt) {
        if (active && focused && !document.hidden) {
            if (closing >= 0) { closing -= Math.max(0, dt); if (closing <= 0) close(); }
            else if (transition >= 0) { transition -= Math.max(0, dt); if (transition <= 0) { sceneIndex++; showScene(); } }
            else if (visible < glyphs.length) { visible = Math.min(glyphs.length, visible + Math.max(0, dt) * 38); renderText(); }
        }
        updateChatter();
    }
    $('storyNext').onclick = advance; $('storySkip').onclick = skip;
    $('storyMessages').onscroll = () => {
        const thread = $('storyMessages');
        followMessages = thread.scrollTop + thread.clientHeight >= thread.scrollHeight - 16;
    };
    for (const id of ['storyBackground', 'storyPortraitLeft', 'storyPortraitRight', 'storyIllustration'])
        $(id).onerror = () => { $(id).hidden = true; };
    $('storyMenu').onclick = () => { close(false); game.ui.showCafe(); };
    $('storyTextMode').onclick = () => {
        instant = !instant; save('coffee-story-text-v01', instant ? 'instant' : 'typewriter');
        $('storyTextMode').textContent = 'Text: ' + (instant ? 'instant' : 'typewriter');
        $('storyTextMode').setAttribute('aria-pressed', String(instant));
        if (instant && active && closing < 0) { visible = glyphs.length; renderText(); }
    };
    $('storyTextMode').textContent = 'Text: ' + (instant ? 'instant' : 'typewriter');
    $('storyTextMode').setAttribute('aria-pressed', String(instant));
    game.story = { open, advance, skip, enterRoute, ending, handleKey, update, routeStarted, cancel() { close(false); },
        focusChanged(value) { focused = value; },
        get active() { return active; }, get passengerEnabled() { return chatter; },
        togglePassenger() { chatter = !chatter; save('coffee-passenger-dialogue-v01', chatter ? 'on' : 'off');
            $('passengerDialogue').hidden = !chatter || sim.state !== 'play'; $('passengerText').textContent = ''; },
        get status() { return { active, scene: active ? queue[sceneIndex]?.id : null, line: lineIndex,
            revealed: visible >= glyphs.length, closing: closing >= 0, transitioning: transition >= 0, passenger: chatter, chatCount }; }
    };
})(window.CoffeeGame);
