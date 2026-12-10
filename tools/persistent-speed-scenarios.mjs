// Shared review fixtures. Only event scheduling is controlled; the root's
// vehicle, coffee, retained controls, guidance and painting all run normally.
export const checkpoint = '.local-review/checkpoints/before-persistent-travel';
export const output = '.local-review/persistent-travel';
const throttle = start => ({ kind: 'FULL THROTTLE!', start, dur: 1.4, force: 3.4 });
const brake = start => ({ kind: 'BRAKE!', start, dur: 1.4, force: -3.4 });
export const scenarios = [
    { id: 'throttle-cruise-brake', label: 'Throttle → Cruise → Brake', seconds: 9,
        events: [throttle(1), brake(5)] },
    { id: 'throttle-cruise-throttle', label: 'Throttle → Cruise → Throttle', seconds: 9,
        events: [throttle(1), throttle(5)] },
    { id: 'brake-cruise-throttle', label: 'Brake → Cruise → Throttle', seconds: 9,
        events: [{ ...brake(1), force: -2, dur: .9 }, throttle(5)] },
    { id: 'throttle-turn-cruise', label: 'Throttle → Turn → Cruise', seconds: 9,
        events: [throttle(1)], turn: { start: 3.2, dur: 2, direction: 1, intensity: .65, radius: 70 } },
    { id: 'repeated-throttle', label: 'Repeated throttle, pothole, cruise', seconds: 15,
        events: [1, 3, 5, 7, 9].map(t => ({ ...throttle(t), dur: .8 })).concat(
            { kind: 'POTHOLE!', start: 11, dur: .72, force: 3.4 }) }
];

// Kept self-contained so the exact same driver can run in Chrome and the VM.
export function makeSequence(game, spec, level = 0) {
    const dt = 1 / 120;
    game.main.start(level);
    const s = game.state;
    s.next = s.nextTurn = Infinity;
    s.turn = spec.turn ? { ...spec.turn } : null;
    let index = 0;
    s.event = { ...spec.events[0] };
    function step() {
        if (index + 1 < spec.events.length && s.t + dt >= spec.events[index + 1].start - .4)
            s.event = { ...spec.events[++index] };
        const target = game.counterbalance.equilibrium();
        const v = game.perspective.toView(target.x - s.tiltX, target.z - s.tiltZ);
        s.keys = { left: v.x < -.009, right: v.x > .009, forward: v.z > .009, backward: v.z < -.009 };
        game.physics.step(dt);
        game.render.updateScenery(dt);
        game.counterbalance.update(dt);
    }
    function phase() {
        if (s.event && s.t >= s.event.start && s.t < s.event.start + s.event.dur) return s.event.kind;
        if (s.turn && s.t >= s.turn.start && s.t < s.turn.start + s.turn.dur) return 'TURN';
        return 'CRUISE';
    }
    return { step, phase };
}
