import fs from "node:fs";
import path from "node:path";
import { createCanvas, GlobalFonts, Path2D, type SKRSContext2D } from "@napi-rs/canvas";
import { GLYPHS, RASHI_GLYPHS } from "@/lib/glyphs";
import {
  cardCTA, cardEyebrow, cardSource, CARD_NOTES,
  CARD_DIMENSIONS,
  CARD_LABELS,
  DEFAULT_GLYPH,
  type CardPayload,
  type CardSize,
} from "@/lib/share/card-types";

/**
 * Share-card renderer. Skia (via @napi-rs/canvas) with HarfBuzz shaping — chosen over
 * satori/ImageResponse because satori breaks Telugu and Devanagari conjuncts.
 */

const C = {
  canvas: "#F8F5EE",
  paper: "#FFFCF6",
  wash: "#F3E8D2",
  ink: "#242019",
  ink2: "#5E564B",
  ink3: "#6B6256",
  gold: "#8A601C",
  goldAccent: "#8A601C",
  goldButton: "#8A601C",
  line: "#E3D3B0",
  good: "#275839",
  goodWash: "#E4F0E7",
  avoid: "#843020",
  avoidWash: "#F8E3DE",
};

const SERIF = "MuhSerif, MuhSerifTe, MuhSerifHi";
const SANS = "MuhSans, MuhSansTe, MuhSansHi";
const SANS_BOLD = "MuhSansB, MuhSansTeB, MuhSansHiB";

let fontsReady = false;

function fontDir(): string {
  const candidates = [
    path.join(process.cwd(), "assets/fonts"),
    path.join(process.cwd(), "pwa/assets/fonts"),
    path.join(__dirname, "../../../assets/fonts"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "NotoSerif-Bold.ttf"))) return c;
  }
  throw new Error(`share-card fonts not found (cwd ${process.cwd()})`);
}

function ensureFonts() {
  if (fontsReady) return;
  const dir = fontDir();
  const reg = (file: string, family: string) => GlobalFonts.registerFromPath(path.join(dir, file), family);
  reg("NotoSerif-Bold.ttf", "MuhSerif");
  reg("NotoSerifTelugu-Bold.ttf", "MuhSerifTe");
  reg("NotoSerifDevanagari-Bold.ttf", "MuhSerifHi");
  reg("NotoSans-Regular.ttf", "MuhSans");
  reg("NotoSansTelugu-Regular.ttf", "MuhSansTe");
  reg("NotoSansDevanagari-Regular.ttf", "MuhSansHi");
  reg("NotoSans-Bold.ttf", "MuhSansB");
  reg("NotoSansTelugu-Bold.ttf", "MuhSansTeB");
  reg("NotoSansDevanagari-Bold.ttf", "MuhSansHiB");
  fontsReady = true;
}

type Ctx = SKRSContext2D;

type TextBlock = { lines: string[]; size: number; lineHeight: number; font: string; color: string; gap: number };
function graphemes(text: string): string[] {
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(x => x.segment);
}
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const trial = current ? current + " " + word : word;
    if (ctx.measureText(trial).width <= width) { current = trial; continue; }
    if (current) lines.push(current);
    current = "";
    // A long Telugu/Hindi word can overflow on narrow OG tiles. Split only at graphemes.
    for (const g of graphemes(word)) {
      if (current && ctx.measureText(current + g).width > width) { lines.push(current); current = ""; }
      current += g;
    }
  }
  if (current) lines.push(current);
  return lines;
}
function block(ctx: Ctx, text: string | undefined, width: number, size: number, font: string, color: string, gap = 0): TextBlock {
  ctx.font = `${size}px ${font}`;
  return { lines: text ? wrap(ctx, text, width) : [], size, lineHeight: size * 1.48, font, color, gap };
}
const heightOf = (b: TextBlock) => b.lines.length ? b.lineHeight * b.lines.length + b.gap : 0;
function paint(ctx: Ctx, b: TextBlock, x: number, y: number): number {
  if (!b.lines.length) return y;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `${b.size}px ${b.font}`;
  ctx.fillStyle = b.color;
  for (const line of b.lines) {
    ctx.fillText(line, x, y);
    y += b.lineHeight;
  }
  return y + b.gap;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGlyph(ctx: Ctx, d: string, cx: number, cy: number, size: number, color: string, stroke = 1.6) {
  ctx.save();
  const s = size / 24;
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D(d));
  ctx.restore();
}

/** Small source-specific artwork; no fake degree markings or predictive timeline. */
function motif(ctx: Ctx, p: CardPayload, x: number, y: number, size: number) {
  const source = cardSource(p);
  const col = p.data.verdict === "avoid" ? C.avoid : p.data.verdict === "good" && !p.data.approximate ? C.good : C.gold;
  const wash = p.data.verdict === "avoid" ? C.avoidWash : p.data.verdict === "good" && !p.data.approximate ? C.goodWash : C.wash;
  roundRect(ctx, x, y, size, size, size * 0.25);
  ctx.fillStyle = wash;
  ctx.fill();
  if (source === "past" || source === "forecast") {
    const cy = y + size / 2;
    ctx.lineWidth = 3;
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(x + size * 0.2, cy); ctx.lineTo(x + size * 0.8, cy); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(x + size * (0.24 + i * 0.26), cy, size * 0.065, 0, Math.PI * 2);
      ctx.fillStyle = i === (source === "past" ? 0 : 2) ? col : C.paper;
      ctx.fill(); ctx.stroke();
    }
  } else {
    const g = source === "bond" ? "bond" : source === "calendar" ? p.data.glyph ?? "findDate" : source === "today" ? "sunrise" : p.data.glyph ?? DEFAULT_GLYPH[p.type];
    drawGlyph(ctx, GLYPHS[g], x + size / 2, y + size / 2, size * 0.58, col, 1.5);
  }
}

function chartGrid(ctx: Ctx, p: CardPayload, x: number, y: number, size: number) {
  if (!p.data.chart) return;
  const chart = p.data.chart;
  const side = size / 4;
  const cells: [number, number][] = [[1,0],[2,0],[3,0],[3,1],[3,2],[3,3],[2,3],[1,3],[0,3],[0,2],[0,1],[0,0]];
  const abbr = {
    en: ["Su","Mo","Ma","Me","Ju","Ve","Sa","Ra","Ke"],
    te: ["సూ","చం","కు","బు","గు","శు","శ","రా","కే"],
    hi: ["सू","चं","मं","बु","गु","शु","श","रा","के"],
  }[p.locale];
  const planetNames = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"];
  const lagna = { en:"Asc", te:"లగ్న", hi:"लग्न" }[p.locale];
  for (let i = 0; i < cells.length; i++) {
    const [cx, cy] = cells[i], left = x + cx*side, top = y + cy*side;
    ctx.fillStyle = i === chart.lagna ? C.wash : C.paper;
    ctx.fillRect(left,top,side,side);
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.strokeRect(left,top,side,side);
    drawGlyph(ctx, GLYPHS[RASHI_GLYPHS[i]], left + side * .18, top + side * .18, side * .18, C.gold);
    const names = chart.planets.filter(a => a.sign === i).map(a => abbr[planetNames.indexOf(a.name)]);
    if (i === chart.lagna) names.unshift(lagna);
    // Three short rows fit even an unusually crowded sign; no long degree strings.
    const text = names.join(" · ");
    let f = Math.max(9, Math.min(28, side * (names.length > 4 ? .105 : .16)));
    let b = block(ctx,text,side*.84,f,SANS_BOLD,C.ink);
    while (f > 9 && heightOf(b) > side*.61) {
      f -= 1;
      b = block(ctx,text,side*.84,f,SANS_BOLD,C.ink);
    }
    ctx.save(); ctx.beginPath();ctx.rect(left+side*.03,top+side*.30,side*.94,side*.67);ctx.clip();
    paint(ctx,b,left+side*.08,top+side*.35);
    ctx.restore();
  }
  ctx.fillStyle = C.wash;
  ctx.fillRect(x+side,y+side,side*2,side*2);
  const heading = { en:"Rāśi", te:"రాశి చక్రం", hi:"राशि चक्र" }[p.locale];
  ctx.font = `${side*.23}px ${SERIF}`;
  ctx.fillStyle = C.gold; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText(heading,x+side*2,y+side*2);
  ctx.textAlign="left";
}

function dateLabel(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "te" ? "te-IN" : locale === "hi" ? "hi-IN" : "en-IN", { weekday:"short", year:"numeric", month:"short", day:"numeric", timeZone:"UTC" }).format(new Date(date + "T00:00:00Z"));
}
function fields(p: CardPayload) {
  const oldQuote = !p.source && p.type === "quote";
  const d = p.data;
  const event = d.event;
  const value = event ? dateLabel(event.date,p.locale) : !oldQuote ? d.value : undefined;
  const eventTime = event?.start && event.end ? [event.start + "–" + event.end, event.timezone].filter(Boolean).join(" · ") : "";
  const extra = event ? [eventTime,event.city].filter(Boolean).join(" · ") : d.subtitle;
  // Legacy quotes stored the long line in title and small heading in value.
  const title = oldQuote && d.value ? d.value : d.title;
  const body = oldQuote && d.value ? d.title : d.body;
  const chips = d.chips?.join(" · ");
  return { title, body, value, extra, chips };
}
function footer(ctx: Ctx,p: CardPayload, x: number, bottom: number, width: number, og: boolean) {
  const note = p.data.approximate ? CARD_NOTES[p.locale].approximate :
    cardSource(p) === "chart" ? CARD_NOTES[p.locale].chart :
    CARD_NOTES[p.locale].interpretation;
  const s = og ? 19 : 26;
  const disclaimer = block(ctx,note,width,s,SANS,C.ink3,og?7:12);
  const cta = block(ctx,cardCTA(p),width,og?26:36,SANS_BOLD,C.gold,og?5:8);
  const site = block(ctx,"muhurtha-app.vercel.app",width,og?18:26,SANS,C.ink2);
  const name = block(ctx,p.data.name ? CARD_LABELS[p.locale].forName(p.data.name) : undefined,width,s,SANS,C.ink2,8);
  let y = bottom-heightOf(disclaimer)-heightOf(cta)-heightOf(site)-heightOf(name);
  ctx.strokeStyle=C.line; ctx.lineWidth=2; ctx.beginPath();ctx.moveTo(x,y-18);ctx.lineTo(x+width,y-18);ctx.stroke();
  y=paint(ctx,disclaimer,x,y);y=paint(ctx,name,x,y);y=paint(ctx,cta,x,y);paint(ctx,site,x,y);
  return bottom-heightOf(disclaimer)-heightOf(cta)-heightOf(site)-heightOf(name)-36;
}

function renderModern(ctx: Ctx,p: CardPayload,w: number,h: number) {
  const og = w>h, tall = h>1500;
  const pad = og?44:70, width = w-pad*2, source=cardSource(p);
  ctx.fillStyle=C.canvas;ctx.fillRect(0,0,w,h);
  const wash=ctx.createLinearGradient(0,0,w,h); wash.addColorStop(0,C.paper); wash.addColorStop(1,C.canvas);
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
  // Restrained band rather than double certificate borders; one hierarchy across formats.
  ctx.fillStyle=C.gold;ctx.fillRect(0,0,w,og?8:14);
  const brandSize=og?32:43, icon=og?32:44;
  drawGlyph(ctx,GLYPHS.chandra,pad+icon/2,pad+icon/2,icon,C.gold);
  paint(ctx,block(ctx,"Muhūrta",width*.5,brandSize,SERIF,C.ink),pad+icon+14,pad-2);
  const footerTop=footer(ctx,p,pad,h-pad,width,og);
  const data=fields(p), trans=p.data.transition;
  const start=pad+(og?58:100);
  const available=footerTop-start;
  if (source==="chart" && p.data.chart) {
    const heading=block(ctx,data.title,og?width*.46:width,og?45:62,SERIF,C.ink,12);
    const eyebrow=block(ctx,cardEyebrow(p),og?width*.46:width,og?23:31,SANS_BOLD,C.gold,12);
    if (og) {
      const size=Math.min(available,width*.42);
      const y=paint(ctx,eyebrow,pad,start+20);
      paint(ctx,heading,pad,y);
      chartGrid(ctx,p,w-pad-size,start+(available-size)/2,size);
    } else {
      let y=paint(ctx,eyebrow,pad,start);
      y=paint(ctx,heading,pad,y);
      const size=Math.min(width,footerTop-y-24);
      chartGrid(ctx,p,(w-size)/2,y+Math.max(0,(footerTop-y-size)/2),size);
    }
    return;
  }

  const gap=og?10:22;
  const art=og?122:120;
  const x=og?pad+art+30:pad;
  const tw=og?width-art-30:width;
  // Landscape transition cards use two stacked text groups; portrait uses roomier cards.
  const bodyColor=C.ink2;
  function make(scale:number) {
    const titleFont= Math.max(og?24:33, Math.round((og?52:tall?81:68)*scale));
    const bodyFont= Math.max(og?19:27, Math.round((og?30:tall?48:43)*scale));
    const smallFont=Math.max(og?18:24,Math.round((og?24:35)*scale));
    const items: TextBlock[]=[];
    const b=(text:string|undefined,size:number,font:string,color:string,space=gap) => block(ctx,text,tw,size,font,color,space);
    items.push(b(cardEyebrow(p),smallFont,SANS_BOLD,C.gold));
    if(trans) items.push(b(CARD_NOTES[p.locale].now,smallFont,SANS_BOLD,C.gold,4));
    if (source==="past" && data.extra) items.push(b(data.extra,smallFont+4,SANS_BOLD,C.gold));
    items.push(b(data.title,titleFont,SERIF,C.ink));
    if(data.value) items.push(b(data.value,source==="calendar"||source==="bond"?titleFont:smallFont+8,SANS_BOLD,C.gold));
    if(data.extra && source!=="past") items.push(b(data.extra,smallFont,SANS,C.ink3));
    if(data.body) items.push(b(data.body,bodyFont,SANS,bodyColor));
    if(trans) {
      items.push(b(CARD_NOTES[p.locale].next,smallFont,SANS_BOLD,C.gold,4));
      items.push(b(trans.title,Math.round(titleFont*.82),SERIF,C.ink));
      if(trans.period) items.push(b(trans.period,smallFont,SANS_BOLD,C.gold));
      if(trans.body) items.push(b(trans.body,bodyFont,SANS,C.ink2));
    }
    if(data.chips) items.push(b(data.chips,smallFont,SANS_BOLD,C.gold));
    return items;
  }
  const artH=og?0:art+24;
  let blocks=make(1);
  for(let scale=.95;scale>=.36 && blocks.reduce((a,b)=>a+heightOf(b),0)>available-artH;scale-=.05) blocks=make(scale);
  // Last resort: trim secondary body lines at grapheme boundaries, never date/title/CTA/note.
  let total=blocks.reduce((a,b)=>a+heightOf(b),0);
  if(total>available-artH) {
    for(const b of blocks.filter(b=>b.color===bodyColor).sort((a,b)=>b.lines.length-a.lines.length)) {
      while(b.lines.length>1 && total>available-artH) { b.lines.pop();total-=b.lineHeight; }
      if(b.lines.length) {
        const chars=graphemes(b.lines[b.lines.length-1]);ctx.font=`${b.size}px ${b.font}`;
        while(chars.length && ctx.measureText(chars.join("")+"…").width>tw) chars.pop();
        b.lines[b.lines.length-1]=chars.join("")+"…";
      }
    }
  }
  // Even for maximal-length hostile text, safely clip to the content region, never overlap footer.
  ctx.save(); ctx.beginPath(); ctx.rect(pad,start,width,available);ctx.clip();
  const contentHeight=blocks.reduce((a,b)=>a+heightOf(b),0)+artH;
  let y=start+Math.max(0,(available-contentHeight)/2);
  motif(ctx,p,pad,og?start+(available-art)/2:y,art);
  if(!og)y+=artH;
  for(const b of blocks)y=paint(ctx,b,x,y);
  ctx.restore();
}

export async function renderCard(p: CardPayload, size: CardSize = "feed"): Promise<Buffer> {
  ensureFonts();
  const { w,h }=CARD_DIMENSIONS[size];
  const canvas=createCanvas(w,h);
  renderModern(canvas.getContext("2d"),p,w,h);
  // Synchronous encoding keeps the native canvas alive for the whole encode.
  return canvas.toBuffer("image/png");
}
