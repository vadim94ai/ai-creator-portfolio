"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { BRAND } from "@/data/portfolioData";
import { trackEvent } from "@/components/Analytics";

const CHANNELS = [
  {
    id: "telegram",
    label: "Telegram",
    handle: "@vad1msp",
    href: BRAND.telegramUrl,
    primary: true,
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    handle: "Написать в чат",
    href: BRAND.whatsappUrl,
    primary: false,
  },
  {
    id: "instagram",
    label: "Instagram",
    handle: "@vadim__spirin",
    href: BRAND.instagramUrl,
    primary: false,
  },
  {
    id: "email",
    label: "Email",
    handle: "vadim94ai@gmail.com",
    href: BRAND.emailUrl,
    primary: false,
  },
];

const PACKAGES = [
  { name: "Быстрые Reels и Shorts", price: "от 3 000 ₽", note: "до 1 мин · ИИ-аватар и монтаж" },
  { name: "Креативное промо", price: "от 25 000 ₽", note: "15–30 сек · сценарий, озвучка, цвет" },
  { name: "Киноролик 2K/4K", price: "от 100 000 ₽", note: "до 1 мин · постоянные герои, 3D" },
];

export default function ContactView() {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const items = el.querySelectorAll(".contact-reveal");
    gsap.fromTo(
      items,
      { opacity: 0, y: 18 },
      {
        opacity: 1,
        y: 0,
        duration: 0.85,
        stagger: 0.06,
        ease: "expo.out",
      }
    );
  }, []);

  return (
    <div className="relative w-full h-full bg-[#0c0c0d] overflow-y-auto overscroll-contain">
      <div
        ref={wrapRef}
        className="min-h-full w-full max-w-[760px] mx-auto px-5 sm:px-8 pt-14 sm:pt-20 pb-32 flex flex-col justify-center"
      >
        <p className="contact-reveal font-sans-custom text-[11px] tracking-[0.18em] uppercase text-[#8a8a88] mb-4">
          {BRAND.creatorName} · {BRAND.role}
        </p>

        <h1 className="contact-reveal font-serif-custom font-light text-[38px] sm:text-[56px] leading-[1.06] tracking-[-0.02em] text-[#ededeb] mb-4">
          Обсудим ваш <span className="italic">следующий</span> проект
        </h1>

        <p className="contact-reveal font-serif-custom text-[18px] sm:text-[20px] leading-[1.4] text-[#8a8a88] max-w-[46ch] mb-8 sm:mb-10">
          {BRAND.availability}
        </p>

        {/* Quick Contact Channels */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          {CHANNELS.map((ch) => (
            <a
              key={ch.id}
              href={ch.href}
              target={ch.id === "email" ? undefined : "_blank"}
              rel={ch.id === "email" ? undefined : "noopener noreferrer"}
              onClick={() => trackEvent("social_click", { network: ch.id })}
              className={`contact-reveal group flex items-center justify-between px-5 py-4 rounded-[10px] border transition-all duration-300 ${
                ch.primary
                  ? "bg-[#ededeb] text-[#0c0c0d] border-[#ededeb] hover:bg-[#ffffff]"
                  : "bg-[#1c1c1e]/75 text-[#ededeb] border-white/[0.08] hover:bg-[#262628] hover:border-white/[0.16]"
              }`}
            >
              <div className="flex flex-col">
                <span className="font-sans-custom font-medium text-[15px] leading-tight">
                  {ch.label}
                </span>
                <span
                  className={`font-serif-custom text-[14px] mt-0.5 ${
                    ch.primary ? "text-[#0c0c0d]/70" : "text-[#8a8a88]"
                  }`}
                >
                  {ch.handle}
                </span>
              </div>
              <span
                className={`text-[18px] transition-transform duration-300 group-hover:translate-x-1 ${
                  ch.primary ? "text-[#0c0c0d]" : "text-[#8a8a88] group-hover:text-[#ededeb]"
                }`}
              >
                →
              </span>
            </a>
          ))}
        </div>

        {/* Additional AI Automation Skills (Notion) */}
        <a
          href={BRAND.notionUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent("social_click", { network: "notion" })}
          className="contact-reveal group flex items-center justify-between gap-4 px-5 py-4 rounded-[10px] bg-[#161618] border border-white/[0.1] hover:bg-[#222225] hover:border-white/[0.2] transition-all duration-300 mb-10 sm:mb-12"
        >
          <div className="flex flex-col">
            <span className="font-sans-custom text-[11px] tracking-[0.14em] uppercase text-[#8a8a88]">
              Доп. навыки и AI-автоматизации · Notion
            </span>
            <span className="font-serif-custom text-[17px] sm:text-[18px] text-[#ededeb] mt-1 leading-snug">
              🎥 AI-видеопродакшен и пайплайн Storyboard Studio / Google Flow
            </span>
          </div>
          <span className="text-[18px] text-[#8a8a88] group-hover:text-[#ededeb] group-hover:translate-x-1 transition-all duration-300 shrink-0">
            →
          </span>
        </a>

        {/* Compact Formats & Pricing */}
        <div className="contact-reveal border-t border-[#232325] pt-6">
          <p className="font-sans-custom text-[11px] tracking-[0.16em] uppercase text-[#8a8a88] mb-4">
            Форматы и ориентир по стоимости
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PACKAGES.map((pkg) => (
              <div
                key={pkg.name}
                className="p-4 rounded-[8px] bg-[#141416] border border-white/[0.05] flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="font-sans-custom font-medium text-[13px] text-[#ededeb]">
                    {pkg.name}
                  </div>
                  <div className="font-serif-custom text-[13px] text-[#8a8a88] mt-1">
                    {pkg.note}
                  </div>
                </div>
                <div className="font-sans-custom font-medium text-[14px] text-[#ededeb] pt-1">
                  {pkg.price}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
