# Measurements

`npm run measure` against a production build, Chromium, median of 5 runs per cell.

Every pattern consumes the same `ask()` stream with the same latency profile, so any difference
here is a difference between interfaces and not between backends. Timings come from a
MutationObserver on the answer area, timestamped in the following animation frame — the earliest
moment a change could have been on screen. Nothing here times the JavaScript; a state update the
browser never paints is not feedback.

The **slow** profile is a frontier model with thinking enabled: 2.2 s to first token, then 34
tokens/s. Floor 4,259 ms.

| pattern | first feedback | first content | completion | longest dead | shift |
| --- | --- | --- | --- | --- | --- |
| spinner | 1 ms | 4430 ms | 4430 ms | 4429 ms | 0 px |
| skeleton | 1 ms | 4424 ms | 4424 ms | 4424 ms | 0 px |
| stream | 1 ms | 2320 ms | 4463 ms | **2320 ms** | 0 px |
| skeleton-stream | 1 ms | 2315 ms | 4465 ms | **2314 ms** | 0 px |
| skeleton-wrong | 1 ms | 4417 ms | 4417 ms | 4416 ms | **97 px** |
| optimistic | 1 ms | **1 ms** | 4432 ms | 4431 ms | 0 px |
| prefetch | 1 ms | 3843 ms | **3843 ms** | 3843 ms | 0 px |

The **quick** profile — a small fast model, 420 ms to first token, 90 tokens/s, floor 1,076 ms:

| pattern | first feedback | first content | completion | longest dead | shift |
| --- | --- | --- | --- | --- | --- |
| spinner | 1 ms | 1131 ms | 1131 ms | 1130 ms | 0 px |
| skeleton | 1 ms | 1123 ms | 1123 ms | 1122 ms | 0 px |
| stream | 1 ms | 444 ms | 1124 ms | 443 ms | 0 px |
| skeleton-stream | 1 ms | 442 ms | 1126 ms | 441 ms | 0 px |
| skeleton-wrong | 1 ms | 1116 ms | 1116 ms | 1115 ms | 97 px |
| optimistic | 1 ms | 1 ms | 1134 ms | 1133 ms | 0 px |
| prefetch | 1 ms | 1 ms | 529 ms | 528 ms | 0 px |

And **instant** — a classifier or a cache hit, 90 ms, floor 101 ms. At this scale every pattern
is within 40 ms of every other, which is the useful finding: below about 200 ms none of this
matters and a spinner that flashes for one frame is worse than no spinner at all.

Full JSON in [`docs/measurements.json`](../docs/measurements.json).

---

## What the numbers say

**Time to first feedback does not discriminate.** All seven patterns hit 1 ms, including the
plain spinner. Every one of them shows *something* in the first frame. This is the metric my
portfolio card leads with — "time-to-first-feedback beats time-to-completion for perceived speed"
— and on this evidence it is a floor to clear rather than a lever to pull. The interesting
differences are all downstream of the first frame.

**Streaming halves dead time and makes completion slightly worse.** 4429 ms → 2320 ms of dead
time; 4430 ms → 4463 ms to complete. Roughly 35 ms of rendering overhead spread over 78 visible
updates. Worth it, and worth knowing it is not free.

**Skeleton and spinner are objectively identical.** 4424 ms versus 4430 ms of dead time. Every
column matches. Whether one *feels* better is exactly the question this project cannot answer.

**A wrongly-sized skeleton is the only strictly harmful pattern here.** Identical timings, plus a
97 px collapse when the content arrives. "Add a skeleton" is not the advice; "add a skeleton the
right size" is.

**Optimistic UI moves first content by 4.4 seconds and moves nothing else.** Dead time stays at
4431 ms — after the guess appears, the screen sits still until the real answer lands. It converts
*nothing on screen* into *possibly-wrong something on screen*. That is a real trade and not a
free win.

**Prefetch saves exactly the head start.** 4430 → 3843 ms, having started 600 ms early: 587 ms,
which is the head start to within noise. It is the only pattern that changes real completion
time, and it does so by doing the work sooner, not faster — including the work that is thrown
away when nobody clicks.

**Nothing beats the floor.** Six of seven finish within noise of the backend's own duration.
Interface work redistributes a wait; it does not remove one.

---

## The measurement was wrong first

The first run reported `spinner` completing in **2 ms** against a backend with a 4.4 second floor.

The recorder was being disconnected after a single `requestAnimationFrame` following the last
`setState`, and React had not committed the DOM yet — so the final mutation was never observed.
Streaming patterns looked fine, because they paint dozens of times and the last missing frame
changed nothing; the non-streaming patterns lost the only paint that mattered.

It was caught because 2 ms is absurd. A version of the same bug that shaved one frame off every
row instead of collapsing three would have been believed. The fix is to wait until the answer
text is actually in the DOM, then one more frame.

---

## What is not measured here

**Perceived speed.** That needs participants. `/perceived` is a working two-alternative
forced-choice harness — blind, order-randomised, Wilson interval, roughly 30 trials per pair to
resolve — and it contains zero data, because it has not been run on anyone.

**A real backend.** The latency is simulated on purpose: a real API varies by hundreds of
milliseconds between calls, which is larger than most of the differences under test. Measuring
against one would mostly measure the network. The profiles are shaped from the OpenRouter runs in
the neighbouring projects in this folder.

**Slow devices.** Everything here is an Apple-silicon laptop. The rendering overhead that makes
streaming's completion 35 ms worse would be larger on a phone, and streaming's advantage might
narrow.
