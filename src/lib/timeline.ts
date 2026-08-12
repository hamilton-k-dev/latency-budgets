"use client";

/**
 * Instrumentation.
 *
 * The temptation is to time the code: mark when the request starts, mark when
 * the state updates, subtract. That measures the program, not the interface. A
 * setState that lands in a frame the browser never paints is not feedback, and
 * the user does not experience it.
 *
 * So this watches the DOM instead. A MutationObserver fires on every change to
 * the result area, and each batch is timestamped in the following animation
 * frame — the first moment the change could have been on screen. The metrics
 * below are computed from those timestamps and from nothing else, which is why
 * they apply equally to a pattern implemented in React and one implemented in
 * hand-written DOM.
 */

export interface Paint {
  /** Milliseconds since the action started. */
  at: number;
  /** Visible characters in the watched area at that moment. */
  chars: number;
  /** Height of the watched area, for detecting layout shift. */
  height: number;
}

export interface Metrics {
  /** Time to first feedback: the first visible change of any kind. */
  ttff: number;
  /** Time to first *content*: the first visible change that carries an answer. */
  ttfc: number;
  /** Time to completion: the last visible change. */
  ttc: number;
  /** The longest stretch with nothing changing on screen. */
  deadMs: number;
  /** Number of separate visible updates. */
  paints: number;
  /** Largest downward jump in the answer area's height, in pixels. */
  shiftPx: number;
}

const EMPTY: Metrics = { ttff: 0, ttfc: 0, ttc: 0, deadMs: 0, paints: 0, shiftPx: 0 };

export class Recorder {
  private observer: MutationObserver | null = null;
  private startedAt = 0;
  private scheduled = false;
  paints: Paint[] = [];
  /** Set when the pattern first shows text that is part of the real answer. */
  firstContentAt: number | null = null;

  start(target: HTMLElement): void {
    this.stop();
    this.paints = [];
    this.firstContentAt = null;
    this.startedAt = performance.now();

    const capture = () => {
      this.scheduled = false;
      const at = performance.now() - this.startedAt;
      const text = target.innerText ?? "";
      const chars = text.trim().length;
      this.paints.push({ at, chars, height: target.getBoundingClientRect().height });
      // "Content" means characters of the answer, not a spinner or a skeleton;
      // patterns tag their real output with data-content.
      if (this.firstContentAt === null && target.querySelector("[data-content]")) {
        const content = (target.querySelector("[data-content]") as HTMLElement).innerText;
        if (content.trim().length > 0) this.firstContentAt = at;
      }
    };

    this.observer = new MutationObserver(() => {
      if (this.scheduled) return;
      this.scheduled = true;
      // The next frame is the earliest this change could be on screen.
      requestAnimationFrame(capture);
    });
    this.observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  metrics(): Metrics {
    if (this.paints.length === 0) return EMPTY;
    const first = this.paints[0]!;
    const last = this.paints[this.paints.length - 1]!;

    let dead = first.at; // the wait before anything happened counts
    let shift = 0;
    for (let i = 1; i < this.paints.length; i += 1) {
      dead = Math.max(dead, this.paints[i]!.at - this.paints[i - 1]!.at);
      // Only shrinking counts as a shift here: growing text pushes nothing
      // above it, but a skeleton collapsing to shorter content does.
      const drop = this.paints[i - 1]!.height - this.paints[i]!.height;
      if (drop > shift) shift = drop;
    }

    return {
      ttff: first.at,
      ttfc: this.firstContentAt ?? last.at,
      ttc: last.at,
      deadMs: dead,
      paints: this.paints.length,
      shiftPx: Math.round(shift),
    };
  }
}
