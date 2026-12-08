// bun run scripts/check-wa-share.ts : wa.me text (title line, then the line, then the link), Telugu/Hindi encoding, and the partner-name guard. Exits 1 on failure.
import { waMessage, withoutNames } from "../src/components/share/share-unit";
import { whatsappHref } from "../src/lib/share/share-client";
import { cardCaption, sanitizeCardPayload } from "../src/lib/share/card-types";

const title = "శని దశ: ఓపికైన పనితో పేరు తెచ్చుకునే సమయం";
const line = "శని ఓపికగా చేసిన పనికి గుర్తింపు ఇస్తాడు. ఇప్పుడు మొదలుపెట్టిన పని రెండేళ్లలో ఫలిస్తుంది.";
const url = "https://muhurtha-app.vercel.app/s/abc123?src=wa_quote";
const text = waMessage(title, line, url);
const href = whatsappHref(text);
const decoded = decodeURIComponent(href.slice("https://wa.me/?text=".length));
const lines = decoded.split("\n");
const te = href.startsWith("https://wa.me/?text=") && !/[^\x00-\x7f]/.test(href) && decoded === text && lines[0] === title && lines[1] === `“${line}”` && lines[2] === "" && lines[3] === url;
const hiT = "शनि का दौर: धीरज & नाम?";
const hi = waMessage(hiT, "अभी शुरू किया काम 100% पहचान दिलाएगा।", "https://x/s/1");
const hiOk = decodeURIComponent(whatsappHref(hi).slice(20)) === hi && hi.startsWith(hiT + "\n") && !whatsappHref(hi).includes(" ") && !whatsappHref(hi).includes("&n");
const noTitle = waMessage("", "Just the line", "https://x/s/1") === "“Just the line”\n\nhttps://x/s/1";
const names = withoutNames("Ravi and Sita click", ["Ravi", "Sita"]) === "" && withoutNames("You two click", ["Ravi", "Sita"]) === "You two click";
const p = sanitizeCardPayload({ type: "quote", locale: "te", data: { title: line, value: title, subtitle: "x", name: "Ravi" } });
const cap = p ? cardCaption(p, "https://x/s/1").split("\n") : [];
const caption = !!p && p.data.name === undefined && cap[0] === title && cap[1] === `“${line}”`;
console.log({ te, hiOk, noTitle, names, caption, len: href.length });
console.log(decoded);
if (!(te && hiOk && noTitle && names && caption)) process.exit(1);
