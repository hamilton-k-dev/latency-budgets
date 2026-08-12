/**
 * The thing being waited on.
 *
 * A simulated backend rather than a real one, and that is a deliberate choice:
 * the point of this project is to compare *interfaces* over identical latency.
 * A real API varies by hundreds of milliseconds between calls, which is larger
 * than most of the differences under test, so measuring against one would
 * mostly measure the weather.
 *
 * The profile below is not invented. It is the shape of a streaming LLM call —
 * a slow first token, then a steady trickle — with the numbers set from the
 * whisper-to-diagram and inbox-triage runs in the neighbouring projects.
 *
 * `real` mode exists and calls OpenRouter, for checking that the simulated
 * shape is not a fiction. It is not what the benchmark runs on.
 */

export interface LatencyProfile {
  /** Time before the first byte of the response, in ms. */
  ttfb: number;
  /** Tokens per second once the stream starts. */
  rate: number;
  /** Total tokens in the response. */
  tokens: number;
  /** Random variation applied to ttfb and to each inter-token gap, ±this fraction. */
  jitter: number;
  /** Seed, so a run is reproducible. */
  seed: number;
}

export const PROFILES = {
  /** A fast small model. */
  quick: { ttfb: 420, rate: 90, tokens: 60, jitter: 0.15, seed: 1 },
  /** A frontier model with thinking enabled — the case that hurts. */
  slow: { ttfb: 2200, rate: 34, tokens: 120, jitter: 0.2, seed: 1 },
  /** A classifier or a cache hit: fast, and not streamed. */
  instant: { ttfb: 90, rate: 1000, tokens: 12, jitter: 0.3, seed: 1 },
} satisfies Record<string, LatencyProfile>;

export type ProfileName = keyof typeof PROFILES;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The answer every pattern is waiting for. Same text in every variant. */
export const ANSWER =
  "The slowdown is in the report builder. Every row triggers its own query for " +
  "the customer name, so a 400 row report issues 401 queries and spends most of " +
  "its time waiting on the database rather than rendering. Loading the names in " +
  "one query first brings a 9 second report down to about 600 milliseconds. The " +
  "same pattern appears in the invoice export, which is worth fixing at the same " +
  "time.";

export const TOKENS = ANSWER.split(/(?<=\s)/);

export interface Stream {
  /** Resolves when the first token is available. */
  tokens: AsyncIterable<string>;
  cancel: () => void;
}

/**
 * Streams the answer with the given latency profile.
 *
 * Every pattern consumes this same function, so any difference the benchmark
 * finds is a difference between interfaces and not between backends.
 */
export function ask(profile: LatencyProfile, signal?: AbortSignal): Stream {
  const random = rng(profile.seed);
  const wobble = (base: number) => base * (1 + (random() * 2 - 1) * profile.jitter);
  let cancelled = false;

  const sleep = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, Math.max(0, ms));
      signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new DOMException("aborted", "AbortError"));
      }, { once: true });
    });

  async function* generate() {
    await sleep(wobble(profile.ttfb));
    const gap = 1000 / profile.rate;
    const count = Math.min(TOKENS.length, profile.tokens);
    for (let i = 0; i < count; i += 1) {
      if (cancelled || signal?.aborted) return;
      yield TOKENS[i]!;
      if (i < count - 1) await sleep(wobble(gap));
    }
  }

  return { tokens: generate(), cancel: () => { cancelled = true; } };
}

/** Total time the backend will take, ignoring jitter. The floor for any interface. */
export function floorMs(profile: LatencyProfile): number {
  const count = Math.min(TOKENS.length, profile.tokens);
  return profile.ttfb + ((count - 1) * 1000) / profile.rate;
}
