import { assert, assertEquals } from "jsr:@std/assert@1";
import { decodeJargon, decodeV51, DECODE_RULES_V51 } from "./reading_v5.ts";

Deno.test("decode v5.1 is off unless forced or enabled", () => {
  assertEquals(decodeV51({ locale: "en" }), false);
  assertEquals(decodeV51({ locale: "en", decode_v51: true }), true);
});

Deno.test("decode jargon: English chart words are caught, everyday words pass", () => {
  assert(decodeJargon("Saturn in your first house makes you steady.", "en").length >= 2);
  assert(decodeJargon("Your Lagna lord sits in the tenth house.", "en").length >= 2);
  assert(decodeJargon("Your birth star gives you an eye for detail.", "en").length === 1);
  assertEquals(decodeJargon("You turn messy details into something useful, and people lean on your help at work.", "en"), []);
});

Deno.test("decode jargon: Telugu and Hindi chart words are caught, weekdays pass", () => {
  assert(decodeJargon("మీ లగ్నాధిపతి శని బలంగా ఉన్నాడు.", "te").length >= 1);
  assert(decodeJargon("మీ రాశి, నక్షత్రం చెబుతున్నాయి.", "te").length >= 2);
  assertEquals(decodeJargon("మీరు చిన్న విషయాలను కూడా శ్రద్ధగా చక్కబెడతారు. మీ నిలకడైన స్వభావం పనిలో కనిపిస్తుంది.", "te"), []);
  assert(decodeJargon("పదో భావంలో గ్రహాలు ఉన్నాయి.", "te").length >= 2);
  assert(decodeJargon("आपकी राशि और नक्षत्र बताते हैं, शनि मजबूत है।", "hi").length >= 3);
  assertEquals(decodeJargon("आप उलझे कामों को सुलझाकर आसान बना देते हैं। शनिवार को आराम करें। आपके स्वभाव में धैर्य है।", "hi"), []);
});

Deno.test("decode v5.1 rules name all three layers internally and forbid jargon in text", () => {
  const all = DECODE_RULES_V51.join(" ");
  for (const k of ["rising sign", "Moon's sign", "birth star", "houses", "Plain words only"]) assert(all.includes(k), k);
});
