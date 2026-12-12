import { expect, test, type Page } from "@playwright/test";

const queries = [
  ["tooth pain", "Bethel Dental Clinic"],
  ["pregnacy scn", "Nisa Premier Hospital"],
  ["Ophtalmolgy", "Rachel Eye Center"],
  ["pregnancy scan", "Nisa Premier Hospital"],
  ["toth pian", "Bethel Dental Clinic"],
  ["Nisa Premir Hospitl", "Nisa Premier Hospital"],
  ["Root Cnal Therpy", "Bethel Dental Clinic"],
  ["Aquila Clinic and Fertility", "Aquila Clinic and Fertility"],
];

async function measure(page: Page, query: string, provider: string, home: boolean) {
  const input = home ? page.getByPlaceholder("Condition, doctor, or clinic...") : page.locator("#search-bar-input");
  await input.waitFor();
  // Browser event time includes routing or debounce. The second animation
  // frame allows the browser to paint the result before stopping the clock.
  await input.evaluate((element, event) => element.addEventListener(event, () => {
    performance.mark("search-start");
  }, { once: true, capture: true }), home ? "keydown" : "input");
  await input.fill(query);
  if (home) await input.press("Enter");
  await page.waitForFunction(({ query, provider }) => {
    const title = document.title.toLowerCase();
    return title.includes(query.toLowerCase()) && [...document.querySelectorAll("h3")].some(h => {
      const card = h.closest("div.cursor-pointer");
      return h.textContent === provider && card && Number(getComputedStyle(card).opacity) > 0;
    });
  }, { query, provider }, { polling: "raf", timeout: 12000 });
  return page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    return performance.measure("search-to-paint", "search-start").duration;
  });
}

test("patient searches return relevant care within two seconds on 3G", async ({ browser, baseURL }) => {
  test.setTimeout(900_000);
  const samples: Record<string, number[]> = { cold: [], warm: [] };
  for (let i = 0; i < 20; i++) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false, latency: 150, downloadThroughput: 1_600_000 / 8,
        uploadThroughput: 750_000 / 8, connectionType: "cellular3g",
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      // Exercise local address and landmark resolution on the home-page submit.
      await page.getByPlaceholder("City, area, or address...").fill(i % 2 ? "26 Monrovia Street" : "Jabi Lake Mall");
      for (const [offset, group] of [[0, "cold"], [1, "warm"]] as const) {
        const [query, provider] = queries[(i + offset) % queries.length];
        try {
          samples[group].push(await measure(page, query, provider, group === "cold"));
        } catch (error) {
          if (!(error instanceof Error) || error.name !== 'TimeoutError') throw error;
          console.error("Timed out", i, group, query);
          samples[group].push(Infinity);
          continue;
        }
        if (/pregnan|pregnac/i.test(query)) {
          await expect(page.getByText(/obstetric ultrasound/i).first()).toBeVisible();
          await expect(page.getByRole("heading", { name: "Aquila Clinic and Fertility" })).toHaveCount(0);
        }
      }
    } finally {
      await context.close();
    }
  }
  for (const [group, timings] of Object.entries(samples)) {
    const p95 = timings.sort((a, b) => a - b)[Math.ceil(timings.length * 0.95) - 1];
    console.log(group, "samples", timings.length, "p95 ms", Math.round(p95), "max ms", Math.round(timings.at(-1)!));
    expect.soft(p95).toBeLessThanOrEqual(2000);
  }
});
