"use client";
import { LocaleProvider } from "@/context/locale-context";
import { ShareCardButton } from "@/components/share/share-button";
import { AskShareExcerpt } from "@/components/ask/ask-share-excerpt";
export default function Page() { return <LocaleProvider><main className="p-4"><ShareCardButton type="decode" source="you" build={() => ({title:"A considered approach",body:"A clear goal can bring out your steady side.",glyph:"decode"})}/><AskShareExcerpt answer="Private test answer goes here, never automatically published."/></main></LocaleProvider> }
