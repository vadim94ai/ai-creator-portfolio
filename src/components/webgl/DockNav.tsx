"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { BRAND } from "@/data/portfolioData";

export type ViewName = "gallery" | "projects" | "about" | "contact";

interface DockNavProps {
  activeView: ViewName;
  visible: boolean;
  onNavigate: (view: ViewName) => void;
}

const TABS: Array<{ id: ViewName; label: string; num: string }> = [
  { id: "gallery", label: "Главная", num: "1" },
  { id: "projects", label: "Галерея", num: "2" },
  { id: "about", label: "Обо мне", num: "3" },
  { id: "contact", label: "Контакты", num: "4" },
];

export default function DockNav({ activeView, visible, onNavigate }: DockNavProps) {
  const dockRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!visible || revealedRef.current || !dockRef.current) return;
    revealedRef.current = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      gsap.set(dockRef.current, { opacity: 1, y: 0, pointerEvents: "auto" });
      return;
    }
    gsap.fromTo(
      dockRef.current,
      { y: 16, opacity: 0, pointerEvents: "none" },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        ease: "expo.out",
        onStart: () => {
          if (dockRef.current) dockRef.current.style.pointerEvents = "auto";
        },
      }
    );
  }, [visible]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        dockRef.current &&
        !dockRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  const handleSelect = (view: ViewName) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  return (
    <>
      <div
        ref={menuRef}
        className={`dock-menu-panel ${menuOpen ? "is-open" : ""}`}
        role="dialog"
        aria-label="Навигация"
        aria-hidden={!menuOpen}
      >
        <p className="text-[12px] leading-[1.4] text-[#8a8a88] mb-3 font-sans-custom">
          {BRAND.availability}
        </p>
        <div className="flex flex-col">
          <button
            type="button"
            onClick={() => handleSelect("contact")}
            className="flex items-baseline justify-between py-2.5 border-t border-[#232325] text-left text-[#ededeb] hover:opacity-65 transition-opacity cursor-pointer bg-transparent"
          >
            <span className="font-serif-custom text-[17px] leading-none">Контакты</span>
            <span className="font-sans-custom text-[11px] text-[#8a8a88]">04</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect("about")}
            className="flex items-baseline justify-between py-2.5 border-t border-[#232325] text-left text-[#ededeb] hover:opacity-65 transition-opacity cursor-pointer bg-transparent"
          >
            <span className="font-serif-custom text-[17px] leading-none">Обо мне</span>
            <span className="font-sans-custom text-[11px] text-[#8a8a88]">03</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect("projects")}
            className="flex items-baseline justify-between py-2.5 border-t border-[#232325] text-left text-[#ededeb] hover:opacity-65 transition-opacity cursor-pointer bg-transparent"
          >
            <span className="font-serif-custom text-[17px] leading-none">Галерея</span>
            <span className="font-sans-custom text-[11px] text-[#8a8a88]">02</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect("gallery")}
            className="flex items-baseline justify-between py-2.5 border-t border-[#232325] text-left text-[#ededeb] hover:opacity-65 transition-opacity cursor-pointer bg-transparent"
          >
            <span className="font-serif-custom text-[17px] leading-none">Главная</span>
            <span className="font-sans-custom text-[11px] text-[#8a8a88]">01</span>
          </button>
        </div>
      </div>

      <nav ref={dockRef} className="dock-capsule" aria-label="Основная навигация">
        <button
          type="button"
          onClick={() => handleSelect("gallery")}
          className="hidden sm:inline-flex font-sans-custom font-semibold text-[14px] tracking-[-0.02em] text-[#ededeb] px-[10px] pl-[8px] py-[6px] bg-transparent border-none cursor-pointer hover:opacity-75 transition-opacity"
        >
          {BRAND.wordmark}
        </button>

        <div className="hidden sm:block w-[1px] h-[18px] bg-white/10 mx-[4px]" aria-hidden="true" />

        <div className="flex items-center gap-[2px] sm:gap-[4px]">
          {TABS.map((tab) => {
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelect(tab.id)}
                className={`dock-tab ${isActive ? "is-active" : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="dock-tab-label">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="w-[1px] h-[18px] bg-white/10 mx-[2px] sm:mx-[4px]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`dock-dot-btn ${menuOpen ? "is-open" : ""}`}
          aria-label="Открыть меню"
          aria-expanded={menuOpen}
        >
          <span className="dock-dot" />
        </button>
      </nav>
    </>
  );
}
