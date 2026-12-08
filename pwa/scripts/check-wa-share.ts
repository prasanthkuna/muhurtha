// bun run scripts/check-wa-share.ts : wa.me encoding (Telugu, Hindi) and the partner-name guard. Exits 1 on failure.
import { waMessage, withoutNames } from "../src/components/share/share-unit";
import { whatsappHref } from "../src/lib/share/share-client";
const line = "శని ఓపికగా చేసిన పనికి గుర్తింపు ఇస్తాడు. ఇప్పుడు మొదలుపెట్టిన పని రెండేళ్లలో ఫలిస్తుంది.";
const text = waMessage(line, "నా జీవిత పటం నుండి", "https://muhurtha-app.vercel.app/s/abc123?src=wa_quote");
const href = whatsappHref(text);
const ok = href.startsWith("https://wa.me/?text=") && !/[^\x00-\x7f]/.test(href) && decodeURIComponent(href.slice(20)) === text;
const hi = waMessage("आपके लिए एक बात & 100% सच?", "मेरे जीवन-नक्शे से", "https://x/s/1");
const ok2 = decodeURIComponent(whatsappHref(hi).slice(20)) === hi && !whatsappHref(hi).includes(" ");
console.log("te roundtrip", ok, "hi roundtrip", ok2, "len", href.length);
console.log(JSON.stringify(withoutNames("Ravi and Sita click", ["Ravi","Sita"])), JSON.stringify(withoutNames("You two click", ["Ravi","Sita"])), JSON.stringify(withoutNames("x", ["", "a"])));
console.log(href.slice(0,120));
if (!ok || !ok2 || withoutNames("Ravi and Sita click", ["Ravi", "Sita"]) !== "") process.exit(1);
