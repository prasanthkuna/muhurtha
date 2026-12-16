import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const base = process.env.READING_URL ?? "http://127.0.0.1:3100/reading-check";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const mode of ["cards", "essay"]) {
    for (const lang of ["en", "te"]) {
      const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
      const errors = [];
      page.on("pageerror", err => errors.push(err.message));
      await page.goto(base + (mode === "essay" ? "?essay=1" : ""), { waitUntil: "networkidle" });
      if (lang === "te") await page.getByRole("button", { name: "తెలుగు" }).click();
      await page.locator("article[lang=" + lang + "] h1").waitFor({ timeout: 5000 });
      assert.deepEqual(errors, []);
      assert.equal(await page.locator("article").getAttribute("lang"), lang);
      await page.evaluate(() => document.fonts.ready.then(() => true));

      // The chart is the same in both editions: 12 houses, one selected, detail follows the tap.
      assert.equal(await page.locator(".rashi-cell").count(), 12);
      await page.locator('.rashi-cell[data-house="10"]').click();
      assert.match(await page.locator("[data-testid=chart-detail] h3").innerText(), /10/);

      if (mode === "cards") {
        assert.equal(await page.locator(".reading-card").count(), 7);
        assert.equal(await page.locator("[data-testid=reading-yogas] li").count(), 1);
        const toggle = page.locator("[data-card=work] button[aria-expanded]");
        assert.equal(await toggle.getAttribute("aria-expanded"), "false");
        await toggle.click();
        assert.equal(await toggle.getAttribute("aria-expanded"), "true");
        assert.equal(await page.locator("[data-card=work] a[href='/ask?screen=decode&chapter=work']").count(), 1);
        // A chip lights the chart and offers a way back to the card.
        const chip = page.locator("[data-card=work] ul button").first();
        await chip.click();
        await page.locator("[role=status]").waitFor();
        assert.equal(await chip.getAttribute("aria-pressed"), "true");
        await page.waitForFunction(() => { const r = document.getElementById("chart")?.getBoundingClientRect(); return !!r && r.top < 200 && r.top > -200; });
        await page.locator("[role=status] button").first().click();
        await page.waitForFunction(() => document.activeElement?.id === "part-work");
      } else {
        assert.equal(await page.locator(".reading-chapter").count(), 8);
        await page.selectOption("#jump", "work");
        await page.waitForFunction(() => document.activeElement?.id === "part-work");
        assert.equal(await page.locator("#part-work a").getAttribute("href"), "/ask?screen=decode&chapter=work");
      }
      await page.locator("details.reading-facts summary").click();
      assert.equal(await page.locator("details[open] li").count(), 12);
      if (lang === "te") assert.doesNotMatch(await page.locator("article").innerText(), /[a-z]/i);
      for (const width of [320, 360, 390, 430, 768]) {
        await page.setViewportSize({ width, height: 740 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no horizontal scroll at ${width}px`);
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(mode, lang, "reading and chart navigation passed");
    }
  }
} finally {
  await browser.close();
}
