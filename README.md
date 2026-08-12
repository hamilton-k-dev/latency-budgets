# ⏱️ Latency Budgets

Seven interfaces over one backend, measured. The work being waited on is identical in every
variant — only what the screen does while waiting changes.

<img src="docs/lab-light.png" alt="The lab" width="100%" />

The deliverable is [**CHECKLIST.md**](CHECKLIST.md): a reusable latency budget for AI interfaces,
every line of it backed by a number in [`bench/RESULTS.md`](bench/RESULTS.md).

---

## 🎯 Three findings, and the first one deflates the premise

Against the slow profile — a frontier model with thinking on, 4.3 s floor:

| pattern | first feedback | first content | completion | longest dead | shift |
| --- | --- | --- | --- | --- | --- |
| spinner | 1 ms | 4430 ms | 4430 ms | 4429 ms | 0 px |
| skeleton | 1 ms | 4424 ms | 4424 ms | 4424 ms | 0 px |
| stream | 1 ms | 2320 ms | 4463 ms | **2320 ms** | 0 px |
| skeleton-stream | 1 ms | 2315 ms | 4465 ms | **2314 ms** | 0 px |
| skeleton-wrong | 1 ms | 4417 ms | 4417 ms | 4416 ms | **97 px** |
| optimistic | 1 ms | **1 ms** | 4432 ms | 4431 ms | 0 px |
| prefetch | 1 ms | 3843 ms | **3843 ms** | 3843 ms | 0 px |

**Time to first feedback does not discriminate.** All seven reach it in 1 ms, spinner included.
My portfolio card says *"time-to-first-feedback beats time-to-completion for perceived speed"* —
and on this evidence it is a floor everyone already clears, not a lever. The metric that separates
these interfaces is **the longest stretch where nothing changes**, which is a different number and
the one worth budgeting.

**A skeleton and a spinner are objectively identical.** 4424 ms of dead time against 4430 ms.
Every column matches. Any advantage a skeleton has is perceptual — which is precisely what this
project cannot measure (see below).

**A wrongly-sized skeleton is the only strictly harmful pattern in the set.** Same timings to the
millisecond, plus a 97 px collapse when the content lands. "Add a skeleton" is not the advice.

<img src="docs/skeleton-wrong.png" alt="A skeleton sized by guesswork" width="100%" />

---

## ⚖️ The honest part

The card on my portfolio promises to *"measure how each pattern shifts perceived speed"*.
**This project does not measure perceived speed, and nothing here should be read as if it did.**

Perception is a claim about people. Everything above is a claim about the DOM: when it changed,
how long it sat still. Those are the quantities that perception research says drive the feeling,
but the feeling itself needs participants.

So `/perceived` is the instrument, shipped empty:

<img src="docs/perceived.png" alt="The perception test" width="100%" />

Two-alternative forced choice. Same backend latency on both sides. Order randomised on a coin
flip, because whichever runs second benefits from you already knowing the answer. Labels hidden
during the trial, because "streaming" sounds faster than "spinner" before anything is rendered.
Wilson interval on the tally, so it tells you when you have run enough trials rather than letting
7-out-of-10 look like a result.

It contains **zero trials**. I have not run it on anyone, so this project has no perceived-speed
finding — only the means to get one.

---

## 🔬 How the measuring works

The tempting approach is to time the code: mark when the request starts, mark when state updates,
subtract. That measures the program, not the interface. A `setState` that lands in a frame the
browser never paints is not feedback.

So [`src/lib/timeline.ts`](src/lib/timeline.ts) watches the DOM instead. A `MutationObserver`
fires on every change to the answer area, and each batch is timestamped in the following animation
frame — the earliest moment that change could have been on screen. Every metric is computed from
those timestamps and nothing else, which is why they would apply equally to a variant written
without React.

The backend is simulated, on purpose. A real API varies by hundreds of milliseconds between calls,
which is larger than most of the differences under test — measuring against one would mostly
measure the network. The profiles are shaped from the OpenRouter runs in the neighbouring projects
in this folder.

```
src/lib/backend.ts    # one stream, three latency profiles, seeded jitter
src/lib/timeline.ts   # the recorder: visible changes, not state changes
src/lib/usePattern.ts # the seven interfaces, all consuming that one stream
src/components/Answer.tsx  # every variant renders through this, so markup is not a variable
bench/measure.mjs     # Playwright: 7 patterns × 3 profiles × 5 runs
```

---

## 🐛 The measurement was wrong first

The first run reported `spinner` completing in **2 ms** against a backend with a 4.4 second floor.

The recorder was disconnected one `requestAnimationFrame` after the last `setState`, and React had
not committed the DOM yet — so the final mutation was never observed. Streaming patterns looked
fine, because they paint dozens of times and one missing frame at the end changes nothing. The
non-streaming patterns lost the only paint that mattered.

It was caught because 2 ms is absurd. A version of the same bug that shaved a single frame off
every row, instead of collapsing three of them to nothing, would have been believed and published.

---

## 🚀 Running it

```bash
npm install
npm run dev                     # http://localhost:3000
npm run build && npm start      # then:
npm run measure http://localhost:3151 5
npm run shots
```

No API keys, no backend, no network calls of any kind.

---

## ⚠️ Known limitations

- **No perceived-speed data.** The harness exists; it has been run on nobody.
- **Simulated latency.** Deliberate, and it means these numbers describe the interface under a
  well-behaved backend. A backend that stalls mid-stream would change the ranking.
- **One device class.** An Apple-silicon laptop. Streaming's 35 ms of rendering overhead would be
  larger on a phone, and its advantage correspondingly narrower.
- **One answer, one shape.** A single paragraph of prose. Tables, code blocks and images all reflow
  differently, and the layout-shift column would look very different for them.
- **Prefetch's waste is not measured.** The hit rate of speculative work — how often it is started
  and never used — is the number that decides whether it is worth it, and it depends entirely on
  your users, not on this page.
- **`/perceived` stores trials in localStorage.** Fine for one person; a real study needs
  collection, and consent.

---

## 📄 License

MIT
