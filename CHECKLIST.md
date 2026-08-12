# The latency budget checklist

For any interface that waits on something slow — a model, a search, an upload.
Each line is backed by a measurement in [`bench/RESULTS.md`](bench/RESULTS.md).

---

### 1. Budget dead time, not total time

The number users experience is not how long the operation took. It is **the longest stretch where
the screen did not change**. A four-second wait broken into fifteen visible steps and a
four-second wait behind a spinner are the same duration and not the same experience.

Measure the gap between consecutive visible changes. That is the number to put a budget on.

> Streaming does not make the operation faster — completion went from 4430 ms to 4463 ms, very
> slightly *worse*. It cuts the longest dead stretch from 4429 ms to 2320 ms.

### 2. Show something in the first frame — but do not stop there

Every pattern measured here reaches first feedback in **1 ms**, including the plain spinner.
Time-to-first-feedback does not distinguish good interfaces from bad ones; it only catches the
ones that show nothing at all.

Treat it as a floor to clear, not a metric to optimise.

### 3. A skeleton is not automatically better than a spinner

Objectively they are the same: 4424 ms of dead time against 4430 ms. Every timing metric matches.

Whether a skeleton *feels* better is a claim about people, and it is not settled by anything in
this repository. Use one because it communicates the shape of what is coming, not because you
expect it to measure faster.

### 4. If you use a skeleton, size it from the real thing

A skeleton sized by guesswork produces **identical timings and a 97 px jump** when the content
arrives. Same numbers, worse experience — the one case in this whole set where a pattern is
strictly harmful.

Size it from a real response. If you cannot, use a spinner.

### 5. Optimistic UI buys first content, not a shorter wait

Showing a likely answer immediately moves time-to-first-content from 4430 ms to **1 ms** — by far
the largest single change measured here.

It does not shorten the wait: dead time stays at 4431 ms, because after the guess appears nothing
changes until the real answer lands. You are trading *nothing on screen* for *possibly-wrong
something on screen*, and taking on the cost of correcting it. Worth it when the guess is usually
right and cheap to correct; a liability when it is neither.

### 6. Prefetching saves exactly the head start you gave it — and nothing more

Starting on hover, 600 ms before the click, cut completion from 4430 ms to 3843 ms. That is
587 ms — the head start, to within measurement noise.

So the design question is not "should we prefetch" but "how much warning does the interaction
actually give us". A hover on a desktop button gives a few hundred milliseconds. A tap gives
none. Prefetching also does work that is discarded when the user does not click, and that cost is
real for both your server and their battery.

### 7. Nothing beats the floor

Six of the seven patterns complete within noise of the backend's own duration. The only one that
finishes earlier is the one that started earlier.

Interface work redistributes a wait; it does not remove one. If the operation is slow, the
interface is not where the fix is — but it is where the difference between *slow* and *broken*
is decided.

---

## The budget, as numbers

For a 4-second operation, targets that follow from the above:

| | target | why |
| --- | --- | --- |
| first feedback | < 100 ms | below the threshold where an action feels connected to its result |
| first content | < 1 s, or instantly if you can guess | the gap between "working" and "working on *your* thing" |
| longest dead stretch | < 1 s | the number that actually gets experienced |
| layout shift after loading | 0 px | the only strictly-harmful thing measured here |
| completion | the backend's floor | anything more is interface overhead; anything less means you started early |

## What this checklist does not tell you

It contains no perceived-speed result, because measuring perception requires participants and
this project has none. `/perceived` is a working two-alternative forced-choice harness — blind,
order-randomised, with a confidence interval — and it ships with zero trials in it.

Every "feels faster" claim you have read about these patterns, including in my own portfolio
copy, is either from someone else's study or from nobody's.
