// Renders the three portal cover images from the game itself.
// Serve tidepool/ on port 8765 first (python3 -m http.server 8765), then from the repository root:
// node tools/make_covers.js   (needs Playwright with Chromium)
const path = require("path");
const { chromium } = require("playwright");

const SIZES = [["landscape", 640, 360, 3], ["portrait", 400, 600, 2], ["square", 400, 400, 2]]; // name, css w, css h, scale
const POOL = { n: 9e4, life: 3e8, counts: { algae: 120, barnacle: 16, snail: 10, crab: 5, anemone: 4, goby: 3, starfish: 2, octopus: 1, lobster: 1, eel: 1, otter: 1, seal: 1 }, level: 8, pearls: 0, tideT: 70, tides: 3,
  decor: [{ id: "wreck", x: 0.3, y: 0.55, f: 0 }, { id: "chest", x: 0.72, y: 0.9, f: 0 }, { id: "fan", x: 0.9, y: 0.3, f: 0 }, { id: "stag", x: 0.1, y: 0.75, f: 0 }] };
const CSS = "#btnPlay, #tagline { display: none !important; } #title { background: none !important; justify-content: flex-start !important; padding-top: 4% !important; } * { animation: none !important; }";

(async () => {
  const browser = await chromium.launch();
  for (const [name, width, height, scale] of SIZES) {
    const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: "en-US" })).newPage();
    await page.goto("http://localhost:8765/index.html");
    await page.addStyleTag({ content: CSS + (name === "landscape" ? "#mascots { display: none; } #logo { width: 52vw !important; }" : "#mascots { width: 46vw !important; }") });
    await page.evaluate(pool => { const st = window.__tidepool.st, counts = Object.assign(st.counts, pool.counts); Object.assign(st, pool, { counts }); window.__tidepool.callVisitor("turtle"); }, POOL);
    await page.waitForTimeout(5000);
    const out = path.resolve(__dirname, `../tidepool/covers/${name}.png`);
    await page.screenshot({ path: out });
    console.log(out, width * scale + "x" + height * scale);
  }
  await browser.close();
})();
