"use client";

/**
 * What the user sees. Every pattern renders through this one component, so the
 * only difference between variants is the state it is handed — not the markup,
 * the fonts or the box it sits in.
 */

import type { RunState } from "@/lib/usePattern";

export function Answer({ state }: { state: RunState }) {
  if (state.phase === "idle") {
    return <p className="placeholder">Ask a question to start.</p>;
  }

  if (state.skeleton && state.text === "") {
    // The intent skeleton: the shape of the answer, at the size it will be.
    // Sized from the real answer, so that filling it in moves nothing.
    //
    // `skeletonWrong` is the same component sized by guesswork — twice as many
    // lines. Every timing metric comes out identical, and the answer area
    // collapses when the content arrives. It exists to show that "add a
    // skeleton" is not the advice; "add a skeleton the right size" is.
    const lines = state.skeletonWrong
      ? [100, 98, 96, 99, 94, 97, 92, 95, 90, 93, 88, 44]
      : [100, 96, 99, 92, 88, 42];
    return (
      <div className="skeleton" aria-busy="true" aria-label="Answer loading">
        {lines.map((width, index) => (
          <span key={index} style={{ width: `${width}%` }} />
        ))}
      </div>
    );
  }

  if (state.text === "") {
    return (
      <div className="spinner" aria-busy="true" aria-label="Thinking">
        <i />
        <em>Thinking…</em>
      </div>
    );
  }

  return (
    <p className={state.speculative ? "answer speculative" : "answer"} data-content>
      {state.text}
      {state.phase === "streaming" && <span className="caret" />}
      {state.speculative && <small>likely answer — confirming…</small>}
    </p>
  );
}
