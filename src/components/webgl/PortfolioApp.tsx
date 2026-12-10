"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import DockNav, { type ViewName } from "./DockNav";
import GalleryView from "./GalleryView";
import ProjectsView from "./ProjectsView";
import AboutView from "./AboutView";
import ContactView from "./ContactView";

function getHashView(): ViewName {
  if (typeof window === "undefined") return "gallery";
  const h = window.location.hash.replace("#", "").toLowerCase();
  if (h === "projects" || h === "about" || h === "gallery" || h === "contact") return h;
  return "gallery";
}

export default function PortfolioApp() {
  const [activeView, setActiveView] = useState<ViewName>("gallery");
  const [ready, setReady] = useState(false);
  const [dockVisible, setDockVisible] = useState(false);
  const [galleryIntroDone, setGalleryIntroDone] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<ViewName>("gallery");
  const transitioningRef = useRef(false);

  const switchTo = useCallback((next: ViewName) => {
    if (next === activeRef.current || transitioningRef.current) return;
    transitioningRef.current = true;

    if (typeof window !== "undefined" && window.location.hash !== `#${next}`) {
      window.history.pushState(null, "", `#${next}`);
    }

    if (next !== "gallery") {
      setDockVisible(true);
      setGalleryIntroDone(true);
    }

    const stage = stageRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const mountNext = () => {
      activeRef.current = next;
      setActiveView(next);
      requestAnimationFrame(() => {
        if (stage) {
          if (reduced) {
            gsap.set(stage, { opacity: 1 });
            transitioningRef.current = false;
          } else {
            gsap.fromTo(
              stage,
              { opacity: 0 },
              {
                opacity: 1,
                duration: 0.5,
                ease: "power2.out",
                onComplete: () => {
                  transitioningRef.current = false;
                },
              }
            );
          }
        } else {
          transitioningRef.current = false;
        }
      });
    };

    if (stage && !reduced) {
      gsap.to(stage, {
        opacity: 0,
        duration: 0.35,
        ease: "power2.in",
        onComplete: mountNext,
      });
    } else {
      mountNext();
    }
  }, []);

  useEffect(() => {
    const initial = getHashView();
    activeRef.current = initial;
    setActiveView(initial);
    if (initial !== "gallery") {
      setDockVisible(true);
      setGalleryIntroDone(true);
    }
    setReady(true);

    const onHashChange = () => {
      switchTo(getHashView());
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [switchTo]);

  return (
    <main className="fixed inset-0 w-full h-full bg-[#0c0c0d] overflow-hidden select-none">
      <div ref={stageRef} className="fixed inset-0 w-full h-full bg-[#0c0c0d]">
        {ready && activeView === "gallery" && (
          <GalleryView
            active={true}
            skipIntro={galleryIntroDone}
            onRevealDock={() => {
              setDockVisible(true);
              setGalleryIntroDone(true);
            }}
          />
        )}

        {ready && activeView === "projects" && <ProjectsView active={true} />}

        {ready && activeView === "about" && (
          <AboutView active={true} onNavigate={switchTo} />
        )}

        {ready && activeView === "contact" && <ContactView />}
      </div>

      <DockNav
        activeView={activeView}
        visible={dockVisible}
        onNavigate={switchTo}
      />
    </main>
  );
}
