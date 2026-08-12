/** Screenshots for the README. node bench/shots.mjs [url] */
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://localhost:3151").replace(/\/$/, "");
const browser = await chromium.launch({ headless: process.env.HEADLESS !== "0" });

for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({
    viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2, colorScheme: scheme,
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("  uncaught:", e.message));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__lab));

  // A finished run of the streamed skeleton, with its metrics on screen.
  await page.evaluate(() => window.__lab.setProfile("slow"));
  await page.getByRole("button", { name: "skeleton-stream", exact: true }).click();
  await page.evaluate(() => window.__lab.run("skeleton-stream"));
  await page.waitForFunction(() => window.__lab.metrics() !== null, null, { timeout: 30000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `docs/lab-${scheme}.png` });

  if (scheme === "light") {
    // Mid-stream, so the caret and partial text are visible.
    await page.evaluate(() => window.__lab.reset());
    await page.evaluate(() => window.__lab.run("skeleton-stream"));
    await page.waitForTimeout(2900);
    await page.locator(".stage").screenshot({ path: "docs/streaming.png" });

    // The skeleton, before anything has arrived.
    await page.evaluate(() => window.__lab.reset());
    await page.evaluate(() => window.__lab.run("skeleton-wrong"));
    await page.waitForTimeout(700);
    await page.locator(".stage").screenshot({ path: "docs/skeleton-wrong.png" });

    await page.goto(`${base}/perceived`, { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.screenshot({ path: "docs/perceived.png" });
  }
  await ctx.close();
}

await browser.close();
console.log("  wrote docs/lab-{light,dark}.png, streaming.png, skeleton-wrong.png, perceived.png");
