/** Local fixture only: copy scripts/share-fixture.tsx into src/app/share-fixture/page.tsx,
 * launch the dev server, run node scripts/share-smoke.mjs; remove temporary route afterwards.
 * Never publish personal data or contact WhatsApp in this test. */
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const base = process.env.SHARE_TEST_URL ?? "http://localhost:3100/share-fixture";
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" }), args: ["--no-sandbox"] });
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAMAAAAECAIAAADETxJQAAAAGElEQVR4nGN8dvs4AwMDAwMDEwMMYGMBAGEXApB75MPKAAAAAElFTkSuQmCC", "base64");
const id = "e50df000-0000-4000-8000-000000000001";
let publishes = 0, previews = 0, revokeFails = true;
try {
  const page = await browser.newPage({ viewport: {width: 390, height: 820}, acceptDownloads:true });
  const errors = [];
  page.on("pageerror", err => errors.push(String(err)));
  await page.route("**/api/public/event", r => r.fulfill({ json:{ok:true} }));
  await page.route("**/api/share/preview", async r => {
    previews++;
    const payload = r.request().postDataJSON();
    assert.equal(payload.publicConsent, undefined);
    assert.notEqual(payload.data.name, "Test");
    await r.fulfill({contentType:"image/png",body:tiny});
  });
  await page.route("**/api/share", async r => {
    if(r.request().method() === "POST") {
      publishes++;
      assert.equal(r.request().postDataJSON().publicConsent, true);
      await r.fulfill({json:{id,url:`https://muhurtha-app.vercel.app/s/${id}`,caption:`A considered approach\nhttps://muhurtha-app.vercel.app/s/${id}`,imageUrl:"/api/card/mock",ogImageUrl:"/api/card/mock"}});
    } else if (r.request().method() === "DELETE") {
      await r.fulfill(revokeFails ? {status:503,json:{error:"unavailable"}} : {json:{ok:true}});
    } else await r.fulfill({json:{cards:[],nextOffset:null}});
  });
  // The app defaults to Telugu; this fixture asserts the English labels.
  await page.addInitScript(() => localStorage.setItem("muh_locale_v2", "en"));
  await page.goto(base);
  const open = page.getByTestId("share-decode");
  await open.click();
  const sheet = page.getByTestId("share-sheet");
  await sheet.getByRole("img").waitFor();
  assert.equal(publishes,0,"Preview did not publish");
  assert.ok(previews >= 1);
  assert.equal(await sheet.getByTestId("publish-share").isDisabled(),true,"Consent gate");
  await sheet.getByRole("button",{name:"Status",exact:true}).click();
  await sheet.getByRole("img").waitFor();
  assert.equal(publishes,0,"Switching format did not publish");
  await sheet.getByTestId("share-consent").check();
  await sheet.getByTestId("publish-share").click();
  await sheet.getByTestId("share-whatsapp").waitFor();
  assert.equal(publishes,1);
  assert.match(decodeURIComponent(await sheet.getByTestId("share-whatsapp").getAttribute("href")),new RegExp(id));
  await sheet.getByRole("button",{name:"Turn off link",exact:true}).click();
  await sheet.getByText("Couldn’t complete that action. Try again.",{exact:true}).waitFor();
  assert.ok(await sheet.getByTestId("share-whatsapp").isVisible(),"Failed revocation must keep link state");
  revokeFails=false;
  await sheet.getByRole("button",{name:"Turn off link",exact:true}).click();
  await sheet.getByText("Link turned off. Previously saved images or previews may still be visible.",{exact:true}).waitFor();
  assert.equal(await sheet.getByTestId("share-whatsapp").count(),0);
  for(const width of [320,360,390,768]) {
    await page.setViewportSize({width,height:820});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),`horizontal overflow at ${width}`);
  }
  await sheet.getByRole("button",{name:"Close",exact:true}).click();
  await page.getByRole("button",{name:"Share an excerpt"}).click();
  assert.equal(await page.getByRole("textbox").inputValue(),"","Ask excerpt starts empty");
  await page.getByRole("textbox").fill("A helpful non-private note.");
  await page.getByRole("button",{name:"Preview excerpt"}).click();
  await sheet.getByRole("img").waitFor();
  assert.equal(publishes,1,"Ask preview is private");
  assert.deepEqual(errors,[]);
  console.log("Share browser fixture passed: consent, preview, format, explicit publish, link, failed/success revoke, 4 widths, blank Ask excerpt.");
} finally { await browser.close(); }
