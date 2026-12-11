// Initialization, route reset and the original requestAnimationFrame accumulator.
(function (game) {
    'use strict';
    const sim = game.state;
    const $ = id => document.getElementById(id);
    function start(i) {
        game.arrival.cancel();
        game.story.cancel();
        $('cafe').hidden = true;
        $('cafe-dialog').hidden = true;
        $('game').hidden = false;
        sim.level = i;
        sim.t = 0;
        sim.amount = 1;
        sim.tiltX = sim.tiltZ = sim.tiltVX = sim.tiltVZ = 0;
        sim.sloshX = sim.sloshZ = sim.sloshVX = sim.sloshVZ = 0;
        sim.ax = sim.ay = sim.az = sim.dist = sim.scroll = 0;
        sim.curvature = sim.turnRadius = sim.yawRate = 0;
        sim.turn = null;
        sim.nextTurn = game.routes.turns[i].first;
        sim.turnRandomState = (Math.random() * 4294967296) >>> 0 || 1;
        sim.speed = 8;
        sim.visualSpeed = 0;
        sim.hold = sim.lastDirX = sim.lastDirZ = 0;
        sim.chain = null;
        sim.event = null;
        sim.bumpEvent = null;
        game.drivingEvents.reset(sim);
        sim.next = 2;
        sim.drops = [];
        sim.lastSpill = 0;
        game.turns.reset(sim);
        game.render.resetScenery();
        game.counterbalance.reset();
        game.story.routeStarted();
        sim.state = 'play';
        game.music.scene(i + 1, true);
        game.ui.clearInputs();
        $('panel').hidden = true;
        game.ui.routes();
        game.audio.reset();
        game.audio.unlock();
        resetFrameClock();
        game.presentation.enter();
    }
    let last = performance.now(), acc = 0;
    // Discard paused wall time, never change the fixed-step gameplay integrator.
    function resetFrameClock() { last = performance.now(); acc = 0; }
    function loop(now) {
        let dt = Math.min(.05, (now - last) / 1000);
        last = now;
        acc += dt;
        while (acc >= 1 / 120) {
            game.physics.step(1 / 120);
            game.render.updateScenery(1 / 120);
            game.counterbalance.update(1 / 120);
            acc -= 1 / 120;
        }
        game.audio.update(dt);
        game.music.update(dt);
        game.arrival.update(dt);
        game.render.draw();
        game.story.update(dt);
        sim.monitorClock += dt;
        if (sim.monitorClock >= .1) {
            sim.monitorClock = 0;
            game.ui.updatePhysics();
        }
        requestAnimationFrame(loop);
    }
    game.main = {
        start,
        resetFrameClock
    };
    game.ui.bindControls();
    game.ui.updateMotion();
    game.ui.updateSound();
    game.ui.routes();
    game.ui.showCafe();
    requestAnimationFrame(loop);
})(window.CoffeeGame);
