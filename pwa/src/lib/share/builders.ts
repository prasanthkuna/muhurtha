import { RASHI_KEYS, normalizeRashiKey } from "@/design-system/rashi";
import { RASHI_GLYPHS, grahaGlyph, purposeGlyph, type GlyphName } from "@/lib/glyphs";
import { CARD_PLANETS, type CardChart, type CardPlanet, type CardVerdict } from "@/lib/share/card-types";

export function rashiGlyph(keyOrSymbol: string | null | undefined): GlyphName | undefined {
  const key = normalizeRashiKey(keyOrSymbol ?? "");
  if (!key) return undefined;
  const i = RASHI_KEYS.indexOf(key);
  return i >= 0 ? RASHI_GLYPHS[i] : undefined;
}

export function verdictFromStatus(status: string | null | undefined): CardVerdict {
  const s = (status ?? "").toLowerCase();
  if (/(not_matched|avoid|poor|weak|unfavou?rable)/.test(s)) return "avoid";
  if (/(^matched$|excellent|good|favou?rable|strong|best|auspicious)/.test(s)) return "good";
  return "mixed";
}

export { grahaGlyph, purposeGlyph };

/** First sentence(s) up to ~max chars, for card bodies. */
export function clip(text: string | null | undefined, max = 220): string | undefined {
  const s = (text ?? "").replace(/\s+/g, " ").trim();
  if (!s) return undefined;
  if (s.length <= max) return s;
  let cut = "";
  for (const part of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)) {
    if (cut.length + part.segment.length > max) break;
    cut += part.segment;
  }
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("। "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (stop > max * 0.35) return cut.slice(0, stop + 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.7 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A real chart export only from a complete confirmed Lagna. No dates, degrees or personal identifiers. */
export function exactCardChart(lagna: number | null | undefined, planets: { name: string; sign: number }[], exact: boolean): CardChart | undefined {
  if (!exact || lagna == null || !Number.isInteger(lagna) || lagna < 0 || lagna > 11 || planets.length !== 9) return;
  const mapped = planets.map(p => ({ name: p.name as CardPlanet, sign: p.sign }));
  if (mapped.some(p => !CARD_PLANETS.includes(p.name) || !Number.isInteger(p.sign) || p.sign < 0 || p.sign > 11) || new Set(mapped.map(p => p.name)).size !== 9) return;
  return { lagna, planets: mapped };
}
