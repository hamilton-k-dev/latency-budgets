"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Answer } from "@/components/Answer";
import { PROFILES, floorMs, type ProfileName } from "@/lib/backend";
import { DESCRIPTIONS, PATTERNS, usePattern, type PatternName } from "@/lib/usePattern";

export default function Page() {
  const [profileName, setProfileName] = useState<ProfileName>("slow");
  const [pattern, setPattern] = useState<PatternName>("spinner");
  const profile = PROFILES[profileName];
  const api = usePattern(profile);
  const areaRef = useRef<HTMLDivElement>(null);

  const start = useCallback(() => {
    if (areaRef.current) void api.run(pattern, areaRef.current);
  }, [api, pattern]);

  // The benchmark drives the page through this rather than through clicks, so
  // that it can measure a variant without a pointer being involved.
  useEffect(() => {
    (window as unknown as { __lab: unknown }).__lab = {
      run: (name: PatternName) => areaRef.current && api.run(name, areaRef.current),
      prefetch: () => api.prefetch(),
      reset: () => api.reset(),
      setProfile: setProfileName,
      metrics: () => api.metrics,
      state: () => api.state,
    };
  }, [api]);

  return (
    <main className="shell">
      <header>
        <h1>Latency Budgets</h1>
        <p>
          Seven interfaces over one backend. The work being waited on is identical in every
          variant — only what the screen does while waiting changes.
        </p>
      </header>

      <section className="controls">
        <div className="group">
          <h2>Backend</h2>
          <div className="chips">
            {(Object.keys(PROFILES) as ProfileName[]).map((name) => (
              <button
                key={name}
                type="button"
                className={name === profileName ? "chip on" : "chip"}
                onClick={() => { setProfileName(name); api.reset(); }}
              >
                {name}
                <em>{Math.round(floorMs(PROFILES[name]))} ms</em>
              </button>
            ))}
          </div>
          <p className="note">
            The floor: what the backend costs regardless of interface. No pattern here beats it
            except by starting earlier.
          </p>
        </div>

        <div className="group">
          <h2>Pattern</h2>
          <div className="chips">
            {PATTERNS.map((name) => (
              <button
                key={name}
                type="button"
                className={name === pattern ? "chip on" : "chip"}
                onClick={() => { setPattern(name); api.reset(); }}
              >
                {name}
              </button>
            ))}
          </div>
          <p className="note">{DESCRIPTIONS[pattern]}</p>
        </div>
      </section>

      <section className="stage">
        <div className="question">
          <span>Why is the monthly report slow?</span>
          <button
            type="button"
            className="ask"
            onClick={start}
            onPointerEnter={() => pattern === "prefetch" && api.prefetch()}
            onFocus={() => pattern === "prefetch" && api.prefetch()}
          >
            Ask
          </button>
        </div>

        <div className="area" ref={areaRef}>
          <Answer state={api.state} />
        </div>
      </section>

      {api.metrics && (
        <section className="metrics">
          {[
            ["first feedback", api.metrics.ttff, "anything changes on screen"],
            ["first content", api.metrics.ttfc, "the first words of the answer"],
            ["completion", api.metrics.ttc, "the last visible change"],
            ["longest dead time", api.metrics.deadMs, "the worst stretch with nothing happening"],
          ].map(([label, value, hint]) => (
            <div key={label as string}>
              <b>{Math.round(value as number)} ms</b>
              <span>{label as string}</span>
              <em>{hint as string}</em>
            </div>
          ))}
          <div>
            <b>{api.metrics.shiftPx} px</b>
            <span>layout shift</span>
            <em>largest collapse of the answer area</em>
          </div>
        </section>
      )}

      <footer>
        <p>
          These are objective measurements of the interface. Whether an interface <i>feels</i>{" "}
          faster is a question about people, and this page cannot answer it — see{" "}
          <a href="/perceived">the perception test</a>.
        </p>
      </footer>
    </main>
  );
}
