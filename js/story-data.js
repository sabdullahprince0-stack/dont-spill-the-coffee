// Editable script only. No physics, random numbers, save changes or new artwork.
(function (game) {
    'use strict';
    const line = (speaker, text, extra = {}) => ({ speaker, text, ...extra });
    game.storyData = {
        opening: {
            id: 'opening', kind: 'phone', title: 'One small promise', label: 'Before the first ride',
            background: 'assets/menu.jpg', contact: 'Crush',
            caption: 'It started with a message.',
            lines: [
                line('Crush', 'heyyy, naa naka sa school?'),
                line('You', 'wala pa, padulong pa ko haha', { outgoing: true }),
                line('Crush', 'kapoya uy, wala pa jud ko naka coffee'),
                line('You', 'want me to get you one?', { outgoing: true }),
                line('Crush', 'hala sure ka??'),
                line('You', 'of course, libre nako', { outgoing: true }),
                line('Crush', 'halaaa thank youuu'),
                line('Crush', 'wait tika sa gate ha'),
                line('You', 'sige sige, see youu', { outgoing: true }),
                line('Crush', 'ampinggg ♡')
            ]
        },
        narration: {
            id: 'opening-narration', kind: 'narration', title: 'On the way', label: 'Before the ride',
            background: 'assets/menu.jpg',
            lines: [
                line('Narrator', 'She told me to take care.'),
                line('Narrator', 'Unfortunately, she forgot to tell the jeepney driver.')
            ]
        },
        titleCard: {
            id: 'game-title', kind: 'title', title: "Don't Spill the Coffee!", label: 'A campus coffee story',
            background: 'assets/menu.jpg',
            lines: [line('Narrator', 'One coffee. Four chapters. A little courage.')]
        },
        chapters: [
            { id: 'chapter-1', kind: 'chapter', route: 0, label: 'Chapter 01 · The Neighborhood', title: 'A very simple favor',
                caption: 'One coffee. Four chapters. A little courage.',
                lines: [
                    line('Narrator', 'One coffee for your crush. One jeepney toward campus. You’ve survived group projects. This should be easier.'),
                    line('Fellow passenger', 'Bayad po! Pass the fare, please. The coffee can keep its seat.'),
                    line('You, internally', 'Kaya ra. I can do this. The cup is the only one shaking.')
                ] },
            { id: 'chapter-2', kind: 'chapter', route: 1, label: 'Chapter 02 · City Traffic', title: 'Traffic has other plans',
                caption: 'The city has entered the conversation.',
                lines: [
                    line('Narrator', 'Somewhere beyond this traffic, someone is waiting for coffee. Every brake light seems personally invested in the suspense.'),
                    line('Fellow passenger', 'Palihog ko’g tunol sa plete. Pass the fare for me, please!'),
                    line('You, internally', 'The fare reached the driver. My confidence is still three vehicles behind.')
                ] },
            { id: 'chapter-3', kind: 'chapter', route: 2, label: 'Chapter 03 · Highway Madness', title: 'Overtake your overthinking',
                caption: 'Less traffic. More reasons to hold on.',
                lines: [
                    line('Driver', 'Kupot lang. Hold on. We’ll pass when it’s clear.'),
                    line('Narrator', 'The road opens. The jeepney finds another lane. Your coffee would like to request a transfer.'),
                    line('You, internally', 'I prepared a greeting. I did not prepare for cup aerodynamics.')
                ] },
            { id: 'chapter-4', kind: 'chapter', route: 3, label: 'Chapter 04 · The Final Delivery', title: 'The courage at the gate',
                caption: 'Almost there. Try remembering how words work.',
                lines: [
                    line('Narrator', 'The campus lights are finally in sight. Apparently, the scary part is still saying hi.'),
                    line('Your crush · message', 'I’m by the gate. No rush. Amping!'),
                    line('You, internally', 'No grand speech. Just hand over the coffee. And maybe remember to breathe.')
                ] }
        ],
        // Canonical titles/quoted dialogue come from endings.js, never duplicated here.
        endings: {
            S: { before: line('Narrator', 'At the campus gate, you offer the coffee. For once, your hands find a reason to shake that has nothing to do with the road.'),
                after: line('You, internally', 'Coffee together. That definitely means there’s a next time. The return trip can wait.') },
            A: { before: line('Narrator', 'The cup has survived. Your carefully rehearsed greeting has not. Luckily, your crush notices the coffee first.'),
                after: line('You, internally', 'Sweet. They said sweet. Stay calm. There are no potholes here.') },
            B: { before: line('Narrator', 'You arrive with a coffee and a very detailed explanation of jeepney suspension. Only one of those was requested.'),
                after: line('Narrator', 'You both laugh. The delivery was imperfect. The conversation is a pretty good start.') },
            C: { before: line('Narrator', 'At the gate, you present the cup with the confidence of someone submitting a group project at 11:59.'),
                after: line('You, internally', 'Bro. Okay. At least I passed the delivery. The emotional damage is for another subject.') }
        },
        passenger: {
            throttle: ['Fellow passenger: Hinay-hinay, boss. The coffee has no seat belt.', 'You, internally: This is why I don’t make promises before caffeine.'],
            brake: ['Fellow passenger: Para po! The coffee also has somewhere to get off.', 'You, internally: My greeting just became a silent prayer.'],
            bump: ['Fellow passenger: Free coffee mixing. Very efficient.', 'You, internally: That pothole has excellent comic timing.'],
            turn: ['Fellow passenger: The jeepney knows the way. Your coffee is still deciding.', 'You, internally: Campus, please. With the coffee still inside the cup.'],
            lane: ['Fellow passenger: Passing lane. Deep breaths.', 'You, internally: Change lanes, not coffee orders.']
        }
    };
})(window.CoffeeGame);
