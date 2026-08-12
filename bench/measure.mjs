/**
 * Runs every pattern against every backend profile, in a real browser.
 *
 *   node bench/measure.mjs [url] [runs]
 *
 * The numbers come from the page's own MutationObserver recorder, which
 * timestamps visible changes in the frame after they happen. Nothing here times
 * the JavaScript; a state update the browser never paints is not feedback.
 *
 * Each cell is the median of `runs` repetitions, because the simulated backend
 * carries jitter on purpose — an interface that only wins on a quiet run has
 * not won.
 */

import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://localhost:3151").replace(/\/$/, "");
const runs = Number(process.argv[3] ?? 5);

const PATTERNS = [
  "spinner", "skeleton", "stream", "skeleton-stream", "skeleton-wrong", "optimistic", "prefetch",
];
const PROFILES = ["instant", "quick", "slow"];

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const browser = await chromium.launch({ headless: process.env.HEADLESS !== "0" });
const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
page.on("pageerror", (e) => console.error("  uncaught:", e.message));
await page.goto(base, { waitUntil: "load" });
await page.waitForFunction(() => Boolean(window.__lab));

const table = {};

for (const profile of PROFILES) {
  await page.evaluate((p) => window.__lab.setProfile(p), profile);
  await page.waitForTimeout(120);

  for (const pattern of PATTERNS) {
    const rows = [];
    for (let i = 0; i < runs; i += 1) {
      await page.evaluate(() => window.__lab.reset());
      await page.waitForTimeout(120);

      // The prefetch pattern's whole claim is that work started before the
      // click. Simulating the hover is the only way to measure it doing what
      // it exists to do; the cost of that head start is counted separately.
      if (pattern === "prefetch") {
        await page.evaluate(() => window.__lab.prefetch());
        await page.waitForTimeout(600);
      }

      await page.evaluate((name) => window.__lab.run(name), pattern);
      await page.waitForFunction(() => window.__lab.metrics() !== null, null, { timeout: 30_000 });
      rows.push(await page.evaluate(() => window.__lab.metrics()));
    }

    table[`${profile}/${pattern}`] = {
      ttff: median(rows.map((r) => r.ttff)),
      ttfc: median(rows.map((r) => r.ttfc)),
      ttc: median(rows.map((r) => r.ttc)),
      dead: median(rows.map((r) => r.deadMs)),
      paints: median(rows.map((r) => r.paints)),
      shift: median(rows.map((r) => r.shiftPx)),
    };
  }
}

await browser.close();

const pad = (s, n) => String(s).padEnd(n);
const num = (v, n = 9) => `${Math.round(v)} ms`.padStart(n);

for (const profile of PROFILES) {
  console.log(`\n  ${profile}\n  ${"─".repeat(74)}`);
  console.log(
    `  ${pad("pattern", 18)}${"first feedback".padStart(15)}${"first content".padStart(15)}` +
      `${"complete".padStart(11)}${"dead".padStart(10)}${"shift".padStart(8)}`,
  );
  for (const pattern of PATTERNS) {
    const row = table[`${profile}/${pattern}`];
    console.log(
      `  ${pad(pattern, 18)}${num(row.ttff, 15)}${num(row.ttfc, 15)}${num(row.ttc, 11)}` +
        `${num(row.dead, 10)}${`${Math.round(row.shift)} px`.padStart(8)}`,
    );
  }
}

console.log(`\n  median of ${runs} runs per cell\n`);

if (process.env.JSON_OUT) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(process.env.JSON_OUT, JSON.stringify(table, null, 2));
  console.log(`  wrote ${process.env.JSON_OUT}\n`);
}
