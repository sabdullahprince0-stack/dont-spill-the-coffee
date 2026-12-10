# A campus coffee story

Approved presentation script for `feat/story-mode`, based on presentation checkpoint
`002764b93990f001ef074cb54be20d40be8232c1`. Editable narrative source:
`js/story-data.js`. Characters remain unnamed and unillustrated for now.
There are no dialogue choices that change results or romance scores.

## Opening — One small promise

Phone conversation; existing café artwork behind the interface.

**Crush:** heyyy, naa naka sa school?

**You:** wala pa, padulong pa ko haha

**Crush:** kapoya uy, wala pa jud ko naka coffee

**You:** want me to get you one?

**Crush:** hala sure ka??

**You:** of course, libre nako

**Crush:** halaaa thank youuu

**Crush:** wait tika sa gate ha

**You:** sige sige, see youu

**Crush:** ampinggg ♡

Fade to narration, revealed as two separate beats:

“She told me to take care.”

“Unfortunately, she forgot to tell the jeepney driver.”

Then the title card: **Don't Spill the Coffee!**

One coffee. Four chapters. A little courage.

Continue to Chapter 01. Reveal, instant text and skip controls remain available
throughout; no beat auto-advances while the player is reading.

## Chapter 01 · The Neighborhood — A very simple favor

One coffee. Four chapters. A little courage.

**Narrator:** One coffee for your crush. One jeepney toward campus. You’ve survived group projects. This should be easier.

**Fellow passenger:** Bayad po! Pass the fare, please. The coffee can keep its seat.

**You, internally:** Kaya ra. I can do this. The cup is the only one shaking.

## Chapter 02 · City Traffic — Traffic has other plans

The city has entered the conversation.

**Narrator:** Somewhere beyond this traffic, someone is waiting for coffee. Every brake light seems personally invested in the suspense.

**Fellow passenger:** Palihog ko’g tunol sa plete. Pass the fare for me, please!

**You, internally:** The fare reached the driver. My confidence is still three vehicles behind.

## Chapter 03 · Highway Madness — Overtake your overthinking

Less traffic. More reasons to hold on.

**Driver:** Kupot lang. Hold on. We’ll pass when it’s clear.

**Narrator:** The road opens. The jeepney finds another lane. Your coffee would like to request a transfer.

**You, internally:** I prepared a greeting. I did not prepare for cup aerodynamics.

## Chapter 04 · The Final Delivery — The courage at the gate

Almost there. Try remembering how words work.

**Narrator:** The campus lights are finally in sight. Apparently, the scary part is still saying hi.

**Your crush · message:** I’m by the gate. No rush. Amping!

**You, internally:** No grand speech. Just hand over the coffee. And maybe remember to breathe.

## Campaign endings

All four successful route records must be at least 40%. The existing average
of best successful deliveries selects the scene. Canonical quoted lines and
titles below are read from `js/endings.js`, unchanged. Failure remains the
existing retry panel; it never becomes a completed-campaign romantic ending.

### S — THE PERFECT DELIVERY

**Narrator:** At the campus gate, you offer the coffee. For once, your hands find a reason to shake that has nothing to do with the road.

**Your crush (approved dialogue):** “You really came all this way for me?”

**Your crush (approved dialogue):** “Next time, let’s get coffee together.”

**You, internally:** Coffee together. That definitely means there’s a next time. The return trip can wait.

### A — A LITTLE CLOSER

**Narrator:** The cup has survived. Your carefully rehearsed greeting has not. Luckily, your crush notices the coffee first.

**Your crush (approved dialogue):** “You actually remembered my order!”

**Your crush (approved dialogue):** “You’re really sweet, you know that?”

**You, internally:** Sweet. They said sweet. Stay calm. There are no potholes here.

### B — IT’S THE THOUGHT THAT COUNTS

**Narrator:** You arrive with a coffee and a very detailed explanation of jeepney suspension. Only one of those was requested.

**Your crush (approved dialogue):** “What happened to this?”

**Your crush (approved dialogue):** “Haha, it’s okay. Thank you for thinking of me.”

**Narrator:** You both laugh. The delivery was imperfect. The conversation is a pretty good start.

### C — THE FRIENDZONE

**Narrator:** At the gate, you present the cup with the confidence of someone submitting a group project at 11:59.

**Your crush (approved dialogue):** “Did you drink half of it on the way here?”

**Your crush (approved dialogue):** “Thanks, bro.”

**You, internally:** Bro. Okay. At least I passed the delivery. The emotional damage is for another subject.

## Optional passenger lines

Off by default. Non-interactive captions below the controls/map, with a
13-second simulation-time cooldown, six-second display and three-caption
maximum per route. No voice-over or event changes.

### throttle

- Fellow passenger: Hinay-hinay, boss. The coffee has no seat belt.
- You, internally: This is why I don’t make promises before caffeine.

### brake

- Fellow passenger: Para po! The coffee also has somewhere to get off.
- You, internally: My greeting just became a silent prayer.

### bump

- Fellow passenger: Free coffee mixing. Very efficient.
- You, internally: That pothole has excellent comic timing.

### turn

- Fellow passenger: The jeepney knows the way. Your coffee is still deciding.
- You, internally: Campus, please. With the coffee still inside the cup.

### lane

- Fellow passenger: Passing lane. Deep breaths.
- You, internally: Change lanes, not coffee orders.

## Language and performance notes

- **Amping**: take care. **Kaya ra**: manageable / I can do this.
- **Kupot lang**: hold on. **Hinay-hinay**: take it slowly / gently.
- **Palihog ko’g tunol sa plete**: please pass my fare.
- **Bayad po / Para po** are familiar polite Filipino fare/stop calls.
- English context carries the meaning so understanding Bisaya is optional.
- Allow warm pauses and self-deprecating humor; avoid exaggerated accents.
- This is a text-only script draft for manual review, without recorded voices,
  generated people or final character identities.
