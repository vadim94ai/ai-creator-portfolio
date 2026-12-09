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
  title: "Вадим Спирин — AI-режиссёр & Видеопродакшн",
  description:
    "Снимаю рекламу без съёмочной площадки: сценарий, кадры, движение камеры, голос и музыка в нейросетях. Интерактивное WebGL-портфолио.",
  openGraph: {
    title: "Вадим Спирин — AI Видеопродакшн",
    description:
      "Рекламные ролики для брендов и бизнеса без съёмочной площадки. Интерактивная WebGL-галерея и шоурил.",
    url: "https://cosmos-creator.vercel.app",
    siteName: "VS.AI",
    images: [
      {
        url: "/media/showreel.webp",
        width: 1200,
        height: 630,
        alt: "Вадим Спирин — AI Видеопродакшн",
      },
    ],
    locale: "ru_RU",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Вадим Спирин — AI Видеопродакшн",
    description: "Реклама без съёмочной площадки в нейросетях.",
    images: ["/media/showreel.webp"],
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
