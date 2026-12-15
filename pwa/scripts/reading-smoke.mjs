import { chromium } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const lang of ["en", "te"]) {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    await page.route("**/*", route => route.request().resourceType() === "document"
      ? route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="' + lang + '"><body><main style="max-width:512px;padding:20px;margin:auto" id="fixture"></main></body></html>' })
      : route.request().resourceType() === "font" && /\/[\w.-]+\.woff2$/.test(route.request().url())
        ? route.fulfill({ body: readFileSync(".next/static/media/" + route.request().url().split("/").pop()), contentType: "font/woff2" })
        : route.abort());
    await page.goto("https://fixture.invalid/" + lang);
    for (const file of readdirSync(".next/static/css").filter(f => f.endsWith(".css"))) {
      await page.addStyleTag({ path: ".next/static/css/" + file });
    }
    await page.evaluate(() => {
      window.process = { env: { NODE_ENV: "production" } };
      const classes = [...document.styleSheets].flatMap(s => [...s.cssRules])
        .filter(r => r.style?.cssText.includes("--font-") && /^\\?\.[\w-]+$/.test(r.selectorText))
        .map(r => r.selectorText.slice(1));
      document.body.classList.add(...classes);
    });
    await page.addScriptTag({ path: "/tmp/reading-fixture.js" });
    await page.waitForTimeout(300);
    assert.deepEqual(errors, []);
    await page.locator("h1").waitFor({ timeout: 5000 });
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
