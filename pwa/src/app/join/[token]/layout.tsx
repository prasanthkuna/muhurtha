import type { Metadata } from "next";
import { LocaleProvider } from "@/context/locale-context";

export const metadata: Metadata = {
  title: "You're invited · Muhūrta Bond",
  description: "See how you two click: your match score, a monthly couple guide, and one small thing to do together each day.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function JoinLayout({ children }: { children: React.ReactNode }) {
  return <LocaleProvider>{children}</LocaleProvider>;
}
