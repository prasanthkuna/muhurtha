/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS test harness */
/* Dependency-free test runner using the existing TypeScript devDependency.
 * npm install then node scripts/check-share-cards.cjs [output-directory]
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const root = path.resolve(__dirname, "../src");
const resolve = Module._resolveFilename;
Module._resolveFilename = function(id, ...args) {
  return resolve.call(this, id.startsWith("@/") ? path.join(root, id.slice(2)) : id, ...args);
};
require.extensions[".ts"] = (mod, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  mod._compile(output, filename);
};
const { CARD_TYPES, CARD_SOURCES, CARD_DIMENSIONS, sanitizeCardPayload, cardCaption, cardSource } = require("../src/lib/share/card-types.ts");
const { FIXTURES, SOURCE_FIXTURES } = require("../src/lib/share/fixtures.ts");
const { renderCard } = require("../src/lib/share/render-card.ts");

// Rendering native Skia canvases at these sizes consumes significant memory. Bound
// each process to one language and a handful of cards rather than retaining 117 canvases.
if (!process.env.MUH_SHARE_TEST_CASE) {
  const child = require("node:child_process");
  let n = 0;
  for (const loc of ["en", "te", "hi"]) {
    for (const set of [["you","past","forecast"],["bond","calendar","today"],["ask","yoga","chart"],["legacy"]]) {
      const result = child.spawnSync(process.execPath,[__filename,...process.argv.slice(2)],{ stdio:"inherit", env:{...process.env,MUH_SHARE_TEST_CASE:loc+":"+set.join(",")} });
      if (result.status !== 0) throw new Error("Share render failed: "+loc+":"+set.join(",")+" ("+String(result.signal??result.status)+")");
      n+=set[0]==="legacy"?12:9;
    }
  }
  console.log("Share-card smoke passed: "+n+" total PNGs");
  process.exit(0);
}

(async () => {
  const out = process.argv[2];
  if (out) fs.mkdirSync(out, { recursive:true });
  let n=0;
  const [testLocale,testSources] = process.env.MUH_SHARE_TEST_CASE.split(":");
  const locales = [testLocale];
  const sizes = ["feed","og","story"];
  const verify = async (payload, name, sizesToRender) => {
    assert.ok(payload, name);
    for(const size of sizesToRender) {
      const png=await renderCard(payload,size);
      assert.equal(png.subarray(1,4).toString(),"PNG",name);
      assert.equal(png.readUInt32BE(16),CARD_DIMENSIONS[size].w,name);
      assert.equal(png.readUInt32BE(20),CARD_DIMENSIONS[size].h,name);
      if(out) fs.writeFileSync(path.join(out,name+"-"+size+".png"),png);
      n++;
    }
  };
  for(const locale of locales) {
    for(const source of CARD_SOURCES.filter(source=>testSources.split(",").includes(source))) {
      const type = source==="bond"?"match":source==="forecast"||source==="past"?"chapter":source==="calendar"?"calendar":source==="today"?"today":source==="ask"?"ask":"decode";
      const payload=sanitizeCardPayload({type,source,locale,data:SOURCE_FIXTURES[locale][source]});
      assert.equal(cardSource(payload),source);
      assert.ok(cardCaption(payload,"https://example.test/s/1").includes("https://example.test/s/1"));
      await verify(payload,source+"-"+locale,sizes);
    }
    // All existing card types remain renderable with their legacy fields.
    if (testSources==="legacy") for(const type of CARD_TYPES) await verify(sanitizeCardPayload({type,locale,data:FIXTURES[locale][type]}),"legacy-"+type+"-"+locale,["og"]);
  }
  const chart = SOURCE_FIXTURES.en.chart.chart;
  assert.equal(sanitizeCardPayload({type:"decode",source:"chart",data:{title:"demo",chart:{...chart,planets:chart.planets.slice(1)}}}),null);
  assert.equal(sanitizeCardPayload({type:"decode",source:"chart",data:{title:"demo",approximate:true,chart}}),null);
  const noNames=sanitizeCardPayload({type:"match",source:"bond",data:{title:"demo",name:"Person Test",approximate:true}});
  assert.equal(noNames.data.name,undefined);
  assert.equal(noNames.data.approximate,true);
  const invalidTiming=sanitizeCardPayload({type:"today",source:"calendar",data:{title:"demo",event:{date:"2027-02-30",start:"10:00",end:"11:00",timezone:"Asia/Kolkata"}}});
  assert.equal(invalidTiming.data.event,undefined);
  const timezoneMissing=sanitizeCardPayload({type:"today",source:"calendar",data:{title:"demo",event:{date:"2027-02-10",start:"10:00",end:"11:00"}}});
  assert.equal(timezoneMissing.data.event.start,undefined);
  const quote=sanitizeCardPayload({type:"quote",locale:"te",data:{title:"నిలకడగా",value:"ఒక ఉదాహరణ"}});
  assert.ok(cardCaption(quote,"https://example.test").includes("నిలకడగా"));
  console.log(`Share-card smoke passed: ${n} images; payload, privacy, legacy and uncertainty assertions`);
})().catch(error=>{console.error(error);process.exit(1);});
