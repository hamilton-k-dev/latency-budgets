"use client";

/**
 * The part I cannot measure for you.
 *
 * Everything on the main page is objective: when the DOM changed, how long the
 * screen sat still. None of it is perceived speed. Perceived speed is a claim
 * about people, and the only honest way to get it is to put two interfaces in
 * front of someone, over identical backend latency, and ask which felt faster.
 *
 * This is that instrument. It is a two-alternative forced choice: you see A,
 * then B, in random order, and pick one. Randomised order because whichever you
 * see second benefits from knowing what is coming, and blind labels because
 * "streaming" sounds faster than "spinner" before anything has been rendered.
 *
 * It ships with no data in it. I have not run it on participants, so this
 * project has no perceived-speed result — only the means to get one.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Answer } from "@/components/Answer";
import { PROFILES } from "@/lib/backend";
import { PATTERNS, usePattern, type PatternName } from "@/lib/usePattern";

interface Trial {
  first: PatternName;
  second: PatternName;
  chose: PatternName;
  at: number;
}

const STORE = "latency-budgets.trials";

/** Wilson interval — 7 of 10 and 700 of 1000 are not the same claim. */
function wilson(successes: number, total: number, z = 1.96): [number, number] {
  if (total === 0) return [0, 1];
  const p = successes / total;
  const d = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / d;
  const spread = (z / d) * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  return [Math.max(0, centre - spread), Math.min(1, centre + spread)];
}

export default function PerceivedPage() {
  const [left, setLeft] = useState<PatternName>("spinner");
  const [right, setRight] = useState<PatternName>("skeleton-stream");
  const [showing, setShowing] = useState<"idle" | "a" | "gap" | "b" | "choose">("idle");
  const [order, setOrder] = useState<[PatternName, PatternName]>(["spinner", "skeleton-stream"]);
  const [trials, setTrials] = useState<Trial[]>([]);

  const profile = PROFILES.slow;
  const api = usePattern(profile);
  const areaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) setTrials(JSON.parse(raw) as Trial[]);
    } catch { /* first visit */ }
  }, []);

  const persist = useCallback((next: Trial[]) => {
    setTrials(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private mode */ }
  }, []);

  const runTrial = useCallback(async () => {
    if (!areaRef.current) return;
    // Coin flip: whichever runs second would otherwise always be the one you
    // already know the answer to.
    const flip = Math.random() < 0.5;
    const pair: [PatternName, PatternName] = flip ? [left, right] : [right, left];
    setOrder(pair);

    setShowing("a");
    await api.run(pair[0], areaRef.current);
    setShowing("gap");
    api.reset();
    await new Promise((r) => setTimeout(r, 900));

    setShowing("b");
    await api.run(pair[1], areaRef.current);
    setShowing("choose");
  }, [api, left, right]);

  const choose = useCallback(
    (which: 0 | 1) => {
      persist([...trials, { first: order[0], second: order[1], chose: order[which], at: Date.now() }]);
      setShowing("idle");
      api.reset();
    },
    [api, order, persist, trials],
  );

  const forPair = trials.filter(
    (t) => (t.first === left && t.second === right) || (t.first === right && t.second === left),
  );
  const rightWins = forPair.filter((t) => t.chose === right).length;
  const [lo, hi] = wilson(rightWins, forPair.length);

  return (
    <main className="shell">
      <header>
        <h1>Which felt faster?</h1>
        <p>
          Both run against the same backend, with the same total latency. Any difference you feel
          is the interface. {" "}
          <a href="/">Back to the measurements</a>
        </p>
      </header>

      <section className="controls">
        <div className="group">
          <h2>Compare</h2>
          <div className="chips">
            {PATTERNS.map((name) => (
              <button key={`l${name}`} type="button"
                className={name === left ? "chip on" : "chip"}
                onClick={() => setLeft(name)} disabled={showing !== "idle"}>
                {name}
              </button>
            ))}
          </div>
          <p className="note">against</p>
          <div className="chips">
            {PATTERNS.map((name) => (
              <button key={`r${name}`} type="button"
                className={name === right ? "chip on" : "chip"}
                onClick={() => setRight(name)} disabled={showing !== "idle"}>
                {name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="stage">
        <div className="question">
          <span>
            {showing === "idle" && "Ready."}
            {showing === "a" && "First"}
            {showing === "gap" && "…"}
            {showing === "b" && "Second"}
            {showing === "choose" && "Which felt faster?"}
          </span>
          {showing === "idle" && (
            <button type="button" className="ask" onClick={runTrial} disabled={left === right}>
              Run a trial
            </button>
          )}
        </div>

        <div className="area" ref={areaRef}>
          <Answer state={api.state} />
        </div>

        {showing === "choose" && (
          <div className="choice">
            <button type="button" onClick={() => choose(0)}>The first one</button>
            <button type="button" onClick={() => choose(1)}>The second one</button>
          </div>
        )}
      </section>

      <section className="tally">
        <h2>Your answers</h2>
        {forPair.length === 0 ? (
          <p className="note">No trials yet for this pair.</p>
        ) : (
          <>
            <p>
              <b>{right}</b> chosen {rightWins} of {forPair.length} times —{" "}
              {(100 * (rightWins / forPair.length)).toFixed(0)}%{" "}
              <em>[{(lo * 100).toFixed(0)}% – {(hi * 100).toFixed(0)}%]</em>
            </p>
            <p className="note">
              {lo > 0.5 || hi < 0.5
                ? "The interval excludes 50%: on your answers, one of these does feel faster."
                : "The interval still contains 50%, so this is not yet distinguishable from guessing. Around 30 trials per pair is where that usually changes."}
            </p>
          </>
        )}
        {trials.length > 0 && (
          <button type="button" className="chip" onClick={() => persist([])}>
            clear {trials.length} trials
          </button>
        )}
      </section>
    </main>
  );
}
