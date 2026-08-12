"use client";

/**
 * The five interfaces, over one backend.
 *
 * Each pattern consumes the same `ask()` stream with the same profile, so the
 * work being waited on is identical in every case. Only the interface differs.
 * That is the whole experimental design: if a metric moves, the interface moved
 * it.
 */

import { useCallback, useRef, useState } from "react";
import { ask, ANSWER, type LatencyProfile } from "./backend.ts";
import { Recorder, type Metrics } from "./timeline.ts";

export const PATTERNS = [
  "spinner",
  "skeleton",
  "stream",
  "skeleton-stream",
  "skeleton-wrong",
  "optimistic",
  "prefetch",
] as const;

export type PatternName = (typeof PATTERNS)[number];

export const DESCRIPTIONS: Record<PatternName, string> = {
  spinner: "Baseline. A spinner, then the whole answer at once.",
  skeleton: "Intent skeleton: the shape of the answer immediately, filled in at the end.",
  stream: "Token streaming: nothing until the first token, then text as it arrives.",
  "skeleton-stream": "Skeleton immediately, streamed into as tokens arrive.",
  "skeleton-wrong":
    "The same skeleton, sized by guesswork instead of by the answer. Identical timings, and a jump.",
  optimistic: "Show the likely answer instantly, reconcile when the real one lands.",
  prefetch: "Start the request on intent (hover), so the click has nothing to wait for.",
};

/**
 * The guess shown by the optimistic pattern.
 *
 * In a real product this is a cache hit, a local model, or the most common
 * answer for this shape of question. What matters for the measurement is that
 * it appears instantly and is *wrong in part*, so the reconciliation cost is
 * real and shows up in the layout-shift column.
 */
const GUESS =
  "The slowdown is in the report builder. Every row triggers its own query, so " +
  "the report spends most of its time waiting on the database.";

export interface RunState {
  phase: "idle" | "waiting" | "streaming" | "done";
  text: string;
  /** True while the displayed text is a guess rather than the real answer. */
  speculative: boolean;
  skeleton: boolean;
  /** Draw the skeleton at a size that does not match the answer. */
  skeletonWrong?: boolean;
}

const IDLE: RunState = { phase: "idle", text: "", speculative: false, skeleton: false };

/**
 * Wait until the answer is actually in the DOM.
 *
 * A single `requestAnimationFrame` after the last `setState` is not enough, and
 * getting this wrong is silent: React had not committed yet, the observer was
 * disconnected before the final mutation, and the non-streaming patterns
 * reported a 2 ms completion against a backend with a 4.4 second floor. The
 * numbers looked absurd, which is the only reason it was caught — a subtler
 * version of the same bug would have shaved a frame off every row instead.
 */
function settled(target: HTMLElement, tail: string, timeoutMs = 2000): Promise<void> {
  return new Promise((resolve) => {
    const deadline = performance.now() + timeoutMs;
    const check = () => {
      if ((target.innerText ?? "").includes(tail) || performance.now() > deadline) {
        // One more frame, so the mutation that satisfied the check has been
        // timestamped by the recorder before we stop it.
        requestAnimationFrame(() => resolve());
        return;
      }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
}

/** The last few words of the answer — cheap to look for, unique enough. */
const TAIL = ANSWER.slice(-24);

export function usePattern(profile: LatencyProfile) {
  const [state, setState] = useState<RunState>(IDLE);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const recorder = useRef(new Recorder());
  const abort = useRef<AbortController | null>(null);

  /** For the prefetch pattern: tokens already collected before the click. */
  const prefetched = useRef<{ text: string; done: boolean; run: Promise<void> } | null>(null);
  const prefetchStats = useRef({ started: 0, used: 0 });

  const consume = useCallback(
    async (
      stream: AsyncIterable<string>,
      onToken: (text: string) => void,
      onDone: (text: string) => void,
    ) => {
      let text = "";
      for await (const token of stream) {
        text += token;
        onToken(text);
      }
      onDone(text);
    },
    [],
  );

  /** Begin the request early, on hover. Only the prefetch pattern calls this. */
  const prefetch = useCallback(() => {
    if (prefetched.current) return;
    prefetchStats.current.started += 1;
    const controller = new AbortController();
    const { tokens } = ask(profile, controller.signal);
    const entry = { text: "", done: false, run: Promise.resolve() };
    entry.run = consume(
      tokens,
      (text) => { entry.text = text; },
      (text) => { entry.text = text; entry.done = true; },
    ).catch(() => {});
    prefetched.current = entry;
  }, [consume, profile]);

  const run = useCallback(
    async (pattern: PatternName, target: HTMLElement) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;

      recorder.current.start(target);
      setMetrics(null);

      // The initial state each pattern shows the instant the action is taken.
      // This is the only line that separates most of these patterns.
      const opening: RunState =
        pattern === "skeleton" || pattern === "skeleton-stream" || pattern === "skeleton-wrong"
          ? {
              phase: "waiting",
              text: "",
              speculative: false,
              skeleton: true,
              skeletonWrong: pattern === "skeleton-wrong",
            }
          : pattern === "optimistic"
            ? { phase: "waiting", text: GUESS, speculative: true, skeleton: false }
            : { phase: "waiting", text: "", speculative: false, skeleton: false };

      if (pattern === "prefetch") {
        const entry = prefetched.current;
        if (entry) {
          prefetchStats.current.used += 1;
          // Whatever arrived before the click is already available; show it now.
          setState({ phase: entry.done ? "done" : "streaming", text: entry.text, speculative: false, skeleton: false });
          if (!entry.done) {
            await entry.run;
            setState({ phase: "done", text: entry.text, speculative: false, skeleton: false });
          }
          prefetched.current = null;
          await settled(target, TAIL);
          recorder.current.stop();
          setMetrics(recorder.current.metrics());
          return;
        }
        // No prefetch happened — a click with no hover, which is the case the
        // pattern's average has to include.
      }

      setState(opening);

      const { tokens } = ask(profile, controller.signal);
      const streams = pattern === "stream" || pattern === "skeleton-stream" || pattern === "prefetch";

      try {
        await consume(
          tokens,
          (text) => {
            if (streams) {
              setState({ phase: "streaming", text, speculative: false, skeleton: false });
            }
            // The non-streaming patterns deliberately show nothing here. That
            // is what makes them non-streaming.
          },
          (text) => {
            setState({ phase: "done", text, speculative: false, skeleton: false });
          },
        );
      } catch {
        return;
      }

      await settled(target, TAIL);
      recorder.current.stop();
      setMetrics(recorder.current.metrics());
    },
    [consume, profile],
  );

  const reset = useCallback(() => {
    abort.current?.abort();
    recorder.current.stop();
    setState(IDLE);
    setMetrics(null);
    prefetched.current = null;
  }, []);

  return {
    state,
    metrics,
    run,
    prefetch,
    reset,
    answer: ANSWER,
    prefetchStats: prefetchStats.current,
  };
}
