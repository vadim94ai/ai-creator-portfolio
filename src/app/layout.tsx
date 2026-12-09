import type { Metadata, Viewport } from "next";
import { Geist, Newsreader, Cormorant_Garamond, Manrope } from "next/font/google";
import "./globals.css";
import Analytics from "@/components/Analytics";

const geist = Geist({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
  variable: "--font-geist",
});

const manrope = Manrope({
  subsets: ["cyrillic", "latin"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
  variable: "--font-manrope",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-newsreader",
});

const cormorant = Cormorant_Garamond({
  subsets: ["cyrillic", "latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-cormorant",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0c0d",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://cosmos-creator.vercel.app"),
  title: "COSMOS — AI Creator & Visual Artist",
  description:
    "Портфолио ИИ-креатора. Генеративный арт, видео и визуальные исследования. Интерактивная WebGL-галерея, индекс проектов и студия.",
  openGraph: {
    title: "COSMOS — AI Creator Portfolio",
    description:
      "Портфолио ИИ-креатора. Генеративный арт, видео и визуальные исследования.",
    url: "https://cosmos-creator.vercel.app",
    siteName: "COSMOS",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "COSMOS Portfolio",
      },
    ],
    locale: "ru_RU",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "COSMOS — AI Creator Portfolio",
    description: "Портфолио ИИ-креатора.",
    images: ["/og-image.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      className={`${geist.variable} ${manrope.variable} ${newsreader.variable} ${cormorant.variable}`}
    >
      <body className="bg-[#0c0c0d] text-[#ededeb] antialiased overflow-hidden overscroll-none selection:bg-white/15 selection:text-[#ededeb]">
        <Analytics />
        {children}
      </body>
    </html>
  );
}
