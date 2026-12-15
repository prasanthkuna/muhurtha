import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const lang of ["en", "te"]) {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    await page.goto("http://127.0.0.1:3100/reading-check", { waitUntil: "networkidle" });
    if (lang === "te") await page.getByRole("button", { name: "తెలుగు" }).click();
    await page.locator("article[lang=" + lang + "] h1").waitFor({ timeout: 5000 });
    assert.deepEqual(errors, []);
    assert.equal(await page.locator(".reading-chapter").count(), 8);
    assert.equal(await page.locator("article").getAttribute("lang"), lang);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const intro = await page.locator("#part-portrait p").first().boundingBox();
    assert.ok(intro && intro.y < 600);
    await page.selectOption("#jump","part-work");
    await page.waitForFunction(() => document.activeElement?.id === "part-work");
    assert.equal(await page.locator("#part-work a").getAttribute("href"), "/ask?screen=decode&chapter=work");
    await page.locator("nav button").click();
    assert.equal(await page.locator("details[open] li").count(),12);
    if (lang === "te") assert.doesNotMatch(await page.locator("article").innerText(), /[a-z]/i);
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 740 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(lang, "reading and chart navigation passed");
  }
} finally {
  await browser.close();
}
