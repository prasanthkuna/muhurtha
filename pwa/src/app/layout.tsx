import type { Metadata, Viewport } from "next";
import { Fraunces, Instrument_Sans, Noto_Sans_Devanagari, Noto_Sans_Symbols_2, Noto_Sans_Telugu, Noto_Serif_Telugu } from "next/font/google";
import { UiProviders } from "@/components/ui/providers";
import { SwRegister } from "@/components/pwa/sw-register";
import { MovedSheet } from "@/components/pwa/moved-sheet";
import { CANONICAL_ORIGIN } from "@/lib/site";
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/install-capture";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  display: "swap",
});

// Indian scripts: consistent shaping on every Android skin. Only the script subset is fetched,
// and only when that script is on screen (unicode-range), so English users pay nothing.
const telugu = Noto_Sans_Telugu({
  variable: "--font-telugu",
  subsets: ["telugu"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

const teluguSerif = Noto_Serif_Telugu({
  variable: "--font-serif-telugu",
  subsets: ["telugu"],
  weight: ["500", "600", "700"],
  display: "swap",
  preload: false,
});

const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

const symbols = Noto_Sans_Symbols_2({
  variable: "--font-symbols",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || CANONICAL_ORIGIN),
  title: "Muhūrta — your birth star, decoded",
  description: "Your birth star decoded: who you are, your life in chapters, today's good hours for your city and a 36-guna match. English, తెలుగు, हिन्दी. Free.",
  openGraph: {
    siteName: "Muhūrta",
    title: "Muhūrta — your birth star, decoded",
    description: "Find your birth star in 10 seconds. English, తెలుగు, हिन्दी. Free.",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512 }],
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Muhūrta",
  },
};

export const viewport: Viewport = {
  themeColor: "#F8F5EE",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {/* Capture beforeinstallprompt before hydration (Chrome may fire it very early). */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
      </head>
      <body className={`${fraunces.variable} ${instrument.variable} ${symbols.variable} ${telugu.variable} ${teluguSerif.variable} ${devanagari.variable} antialiased`}>
        <UiProviders>{children}</UiProviders>
        <SwRegister />
        <MovedSheet />
      </body>
    </html>
  );
}
