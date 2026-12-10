"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { BRAND, GALLERY_ITEMS, type ProjectItem } from "@/data/portfolioData";

import {
  activatePooledVideo,
  getPooledVideo,
  onPooledStillReady,
  onPooledVideoReady,
  pauseAllPooledVideos,
  pausePooledVideo,
  type PooledVideo,
} from "./videoPool";

interface GalleryViewProps {
  active: boolean;
  skipIntro?: boolean;
  onRevealDock: () => void;
}

interface PlaneEntry {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  item: ProjectItem;
  index: number;
  sphereUnit: THREE.Vector3;
  pooled: PooledVideo;
  hasMedia: boolean;
  aspect: number;
  introPos: THREE.Vector3;
  introScale: number;
  introOpacity: number;
}

export default function GalleryView({
  active,
  skipIntro = false,
  onRevealDock,
}: GalleryViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const leftLabelRef = useRef<HTMLSpanElement>(null);
  const rightLabelRef = useRef<HTMLSpanElement>(null);
  const counterWrapRef = useRef<HTMLDivElement>(null);
  const counterNumRef = useRef<HTMLSpanElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const captionInnerRef = useRef<HTMLDivElement>(null);
  const cursorLabelRef = useRef<HTMLDivElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);

  const activeRef = useRef(active);
  activeRef.current = active;

  const [hoveredItem, setHoveredItem] = useState<ProjectItem | null>(null);
  const [overviewItem, setOverviewItem] = useState<ProjectItem | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [heroReady, setHeroReady] = useState(skipIntro);
  const [cursorText, setCursorText] = useState<"Overview" | "Close">("Overview");

  const closeZoomRef = useRef<() => void>(() => {});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const reduced =
      skipIntro || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isTouch,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x0c0c0d, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
    camera.position.z = 12;

    const px = (v: number) => (v * (2 * 12 * Math.tan(Math.PI / 6))) / height;

    const getLayout = () => {
      const isPhone = width <= 640;
      const isMid = width >= 1025 && width <= 1440;
      const planeSize = isPhone ? 72 : isMid ? 104 * 0.8 : 104;
      const radius = isPhone
        ? Math.max(80, width / 2 - 24 - planeSize / 2)
        : isMid
          ? 250 * 0.8
          : 250;
      const centerScale = planeSize * (120 / 82);
      return { isPhone, planeSize, radius, centerScale };
    };

    const sphereGroup = new THREE.Group();
    scene.add(sphereGroup);

    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    // Intro wordmark sprite/plane
    const wmCanvas = document.createElement("canvas");
    wmCanvas.width = 512;
    wmCanvas.height = 128;
    const wmCtx = wmCanvas.getContext("2d");
    const drawWordmark = () => {
      if (!wmCtx) return;
      wmCtx.clearRect(0, 0, 512, 128);
      const fontFamily = getComputedStyle(document.documentElement)
        .getPropertyValue("--sans")
        .trim() || "sans-serif";
      wmCtx.font = `600 64px ${fontFamily}`;
      wmCtx.fillStyle = "#ededeb";
      wmCtx.textAlign = "center";
      wmCtx.textBaseline = "middle";
      wmCtx.fillText(BRAND.wordmark, 256, 64);
    };
    drawWordmark();
    const wmTex = new THREE.CanvasTexture(wmCanvas);
    wmTex.minFilter = THREE.LinearFilter;
    wmTex.magFilter = THREE.LinearFilter;
    const wmMat = new THREE.MeshBasicMaterial({
      map: wmTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const wmMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), wmMat);
    wmMesh.position.z = 0.5;
    overlayGroup.add(wmMesh);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        drawWordmark();
        wmTex.needsUpdate = true;
      });
    }

    const N = GALLERY_ITEMS.length;
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const entries: PlaneEntry[] = [];

    const getPlaneDims = (maxSide: number, aspect: number) =>
      aspect >= 1
        ? { w: maxSide, h: maxSide / aspect }
        : { w: maxSide * aspect, h: maxSide };

    for (let i = 0; i < N; i++) {
      const item = GALLERY_ITEMS[i];
      const nativeAspect = item.format === "9:16" ? 9 / 16 : 16 / 9;
      const y = i * (2 / N) - 1 + 1 / N;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const angle = Math.PI * (3 - Math.sqrt(5)) * i;
      const sphereUnit = new THREE.Vector3(
        Math.cos(angle) * r,
        y,
        Math.sin(angle) * r
      );

      const pooled = getPooledVideo(item.videoSrc, item.poster);
      const initialMap = pooled.texture || pooled.stillTexture || null;
      const mat = new THREE.MeshBasicMaterial({
        color: initialMap ? 0xffffff : 0x1b1b1d,
        map: initialMap,
        transparent: true,
        opacity: reduced ? 1 : 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(planeGeo, mat);
      sphereGroup.add(mesh);

      const entry: PlaneEntry = {
        mesh,
        item,
        index: i,
        sphereUnit,
        pooled,
        hasMedia: pooled.ready || pooled.stillReady,
        aspect: nativeAspect,
        introPos: new THREE.Vector3(),
        introScale: 0.01,
        introOpacity: reduced ? 1 : 0,
      };

      onPooledStillReady(pooled, () => {
        entry.hasMedia = true;
        entry.aspect = pooled.aspect || nativeAspect;
        if (!pooled.texture && pooled.stillTexture) {
          mat.map = pooled.stillTexture;
          mat.color.setHex(0xffffff);
          mat.needsUpdate = true;
        }
      });

      onPooledVideoReady(pooled, () => {
        entry.hasMedia = true;
        entry.aspect = pooled.aspect || nativeAspect;
        if (pooled.texture) {
          mat.map = pooled.texture;
          mat.color.setHex(0xffffff);
          mat.needsUpdate = true;
        }
      });

      entries.push(entry);
    }

    // Stream video ONLY on hover or zoom so the browser connection pool never saturates
    const loadTimer = 0;

    // State
    let phase: "intro" | "circle" | "collapse" | "explode" | "sphere" = reduced
      ? "sphere"
      : "intro";
    let circleAngle = 0;
    const circleSpinState = { speed: (0.5 * Math.PI) / 180 };
    const explodeState = { t: reduced ? 1 : 0 };

    // Spin physics
    let velX = 0;
    let velY = 0;
    let targetAngleX = 0;
    let targetAngleY = 0;
    let smoothAngleX = 0;
    let smoothAngleY = 0;
    let hasInteracted = reduced;
    const autoAxis = new THREE.Vector3(
      Math.sin((23 * Math.PI) / 180),
      Math.cos((23 * Math.PI) / 180),
      0
    ).normalize();
    const qStep = new THREE.Quaternion();
    const qYaw = new THREE.Quaternion();
    const qPitch = new THREE.Quaternion();
    const worldY = new THREE.Vector3(0, 1, 0);
    const worldX = new THREE.Vector3(1, 0, 0);

    // Zoom & Overview state
    let zoomedEntry: PlaneEntry | null = null;
    const expandState = { value: 0 };
    const overviewBandState = { value: 0 };
    let isOverviewOpen = false;

    const showCursorPill = (show: boolean, label?: "Overview" | "Close") => {
      if (label) setCursorText(label);
      if (!cursorLabelRef.current) return;
      gsap.to(cursorLabelRef.current, {
        scale: show ? 1 : 0.6,
        opacity: show ? 1 : 0,
        duration: 0.6,
        ease: "power4.out",
        overwrite: "auto",
      });
    };

    const closeOverview = () => {
      if (!isOverviewOpen) return;
      isOverviewOpen = false;
      setOverviewOpen(false);
      setCursorText("Overview");
      gsap.to(overviewBandState, {
        value: 0,
        duration: 0.8,
        ease: "power4.out",
      });
      if (overviewRef.current) {
        gsap.to(overviewRef.current, {
          opacity: 0,
          y: 16,
          duration: 0.35,
          ease: "power2.in",
          onComplete: () => setOverviewItem(null),
        });
      }
    };

    const collapseZoom = () => {
      if (!zoomedEntry) return;
      pausePooledVideo(zoomedEntry.pooled);
      setIsZoomed(false);
      if (isOverviewOpen) closeOverview();
      showCursorPill(false);
      gsap.to(expandState, {
        value: 0,
        duration: 0.8,
        ease: "power4.out",
        onComplete: () => {
          zoomedEntry = null;
        },
      });
    };
    closeZoomRef.current = collapseZoom;

    const openOverview = (entry: PlaneEntry) => {
      isOverviewOpen = true;
      setOverviewItem(entry.item);
      setOverviewOpen(true);
      setCursorText("Close");
      gsap.to(overviewBandState, {
        value: 1,
        duration: 0.8,
        ease: "power4.out",
      });
      requestAnimationFrame(() => {
        if (overviewRef.current) {
          gsap.fromTo(
            overviewRef.current,
            { opacity: 0, y: 16 },
            { opacity: 1, y: 0, duration: 0.7, delay: 0.12, ease: "expo.out" }
          );
        }
      });
    };

    // Intro sequence
    const introTimers: number[] = [];
    if (reduced) {
      if (leftLabelRef.current) gsap.set(leftLabelRef.current, { yPercent: 0 });
      if (rightLabelRef.current) gsap.set(rightLabelRef.current, { yPercent: 0 });
      if (hintRef.current) gsap.set(hintRef.current, { opacity: 1 });
      setHeroReady(true);
      onRevealDock();
    } else {
      gsap.to(wmMat, { opacity: 1, duration: 0.6, delay: 0.2, ease: "power2.out" });
      const labels = [leftLabelRef.current, rightLabelRef.current].filter(Boolean);
      gsap.fromTo(
        labels,
        { yPercent: 100 },
        { yPercent: 0, duration: 0.9, stagger: 0.07, delay: 0.5, ease: "expo.out" }
      );
      if (counterWrapRef.current) {
        gsap.fromTo(
          counterWrapRef.current,
          { yPercent: 120, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: 0.75, delay: 0.5, ease: "power4.out" }
        );
      }

      const counterObj = { val: 1 };
      const updateCounterDisplay = () => {
        if (counterNumRef.current) {
          counterNumRef.current.textContent = String(Math.round(counterObj.val)).padStart(3, "0");
        }
      };

      const startTime = performance.now();
      let circleStarted = false;

      const checkInterval = window.setInterval(() => {
        const loadedCount = entries.slice(0, 10).filter((e) => e.hasMedia).length;
        const elapsed = performance.now() - startTime;
        const target = Math.min(99, Math.max(1, Math.round((loadedCount / 10) * 99)));
        gsap.to(counterObj, {
          val: target,
          duration: 0.5,
          ease: "power1.out",
          onUpdate: updateCounterDisplay,
        });

        if (!circleStarted && ((elapsed >= 2000 && loadedCount >= 10) || elapsed >= 6000)) {
          circleStarted = true;
          window.clearInterval(checkInterval);

          // Tween counter to 100 and slide out upward
          gsap.to(counterObj, {
            val: 100,
            duration: 0.4,
            ease: "power1.out",
            onUpdate: updateCounterDisplay,
            onComplete: () => {
              if (counterWrapRef.current) {
                gsap.to(counterWrapRef.current, {
                  yPercent: -120,
                  opacity: 0,
                  duration: 0.55,
                  ease: "power3.in",
                  onComplete: () => {
                    if (counterWrapRef.current) {
                      counterWrapRef.current.style.visibility = "hidden";
                    }
                  },
                });
              }
            },
          });

          // Circle stage
          phase = "circle";
          const { isPhone } = getLayout();
          const cRad = isPhone ? 240 * 0.75 : 240;

          for (let i = 0; i < 10; i++) {
            const e = entries[i];
            e.introScale = 0.01;
            e.introOpacity = 0;
            const ang = -Math.PI / 2 + i * ((36 * Math.PI) / 180);
            e.introPos.set(Math.cos(ang) * cRad, Math.sin(ang) * cRad, 0);
            gsap.to(e, {
              introOpacity: 1,
              duration: 1.0,
              delay: i * 0.1,
              ease: "power3.out",
            });
            gsap.to(e, {
              introScale: 70,
              duration: 1.0,
              delay: i * 0.1,
              ease: "back.out(1.7)",
            });
          }

          // 1.3s later: spin ramps up to 7.3x over 1s
          introTimers.push(
            window.setTimeout(() => {
              gsap.to(circleSpinState, {
                speed: ((0.5 * 7.3) * Math.PI) / 180,
                duration: 1.0,
                ease: "power2.in",
              });

              // 0.8s after ramp start: collapse into centre
              introTimers.push(
                window.setTimeout(() => {
                  phase = "collapse";
                  const { centerScale } = getLayout();
                  gsap.to(wmMat, { opacity: 0, duration: 0.75, ease: "power2.inOut" });
                  gsap.to(labels, {
                    yPercent: -100,
                    duration: 0.7,
                    stagger: 0.05,
                    ease: "power2.inOut",
                  });

                  for (let i = 0; i < 10; i++) {
                    const e = entries[i];
                    gsap.to(e.introPos, {
                      x: 0,
                      y: 0,
                      z: i * 1.5,
                      duration: 1.25,
                      delay: i * 0.05,
                      ease: "power2.inOut",
                    });
                    gsap.to(e, {
                      introScale: centerScale,
                      duration: 1.25,
                      delay: i * 0.05,
                      ease: "power2.inOut",
                    });
                  }

                  // 0.2s after collapse ends (1.25 + 0.45 + 0.2 = 1.9s): explode
                  introTimers.push(
                    window.setTimeout(() => {
                      phase = "explode";
                      explodeState.t = 0;
                      entries.forEach((e) => {
                        e.introOpacity = 1;
                      });
                      gsap.to(explodeState, {
                        t: 1,
                        duration: 1.0,
                        ease: "power3.out",
                        onComplete: () => {
                          phase = "sphere";
                        },
                      });
                      gsap.fromTo(
                        labels,
                        { yPercent: 100 },
                        { yPercent: 0, duration: 0.9, stagger: 0.07, ease: "expo.out" }
                      );
                      if (hintRef.current) {
                        gsap.fromTo(
                          hintRef.current,
                          { opacity: 0, y: 10 },
                          { opacity: 1, y: 0, duration: 0.9, delay: 0.2, ease: "expo.out" }
                        );
                      }
                      setHeroReady(true);
                      onRevealDock();
                    }, 1900)
                  );
                }, 800)
              );
            }, 1300)
          );
        }
      }, 120);
      introTimers.push(checkInterval as unknown as number);
    }

    // Raycaster & pointer interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-99, -99);
    let pointerScreenX = -999;
    let pointerScreenY = -999;
    let pointerDirty = false;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastX = 0;
    let lastY = 0;
    let dragPath = 0;
    let currentHovered: PlaneEntry | null = null;

    const quickCursorX = cursorLabelRef.current
      ? gsap.quickTo(cursorLabelRef.current, "x", { duration: 0.5, ease: "power3.out" })
      : null;
    const quickCursorY = cursorLabelRef.current
      ? gsap.quickTo(cursorLabelRef.current, "y", { duration: 0.5, ease: "power3.out" })
      : null;

    const updateCaption = (item: ProjectItem | null) => {
      if (!captionInnerRef.current) {
        setHoveredItem(item);
        return;
      }
      gsap.to(captionInnerRef.current, {
        yPercent: -110,
        opacity: 0,
        duration: 0.25,
        ease: "power2.in",
        onComplete: () => {
          setHoveredItem(item);
          if (item && captionInnerRef.current) {
            gsap.fromTo(
              captionInnerRef.current,
              { yPercent: 110, opacity: 0 },
              { yPercent: 0, opacity: 1, duration: 0.6, ease: "expo.out" }
            );
          }
        },
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!activeRef.current || phase !== "sphere") return;
      if ((e.target as HTMLElement).closest(".gallery-ui-interactive")) return;
      hasInteracted = true;
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragPath = 0;
      renderer.domElement.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!activeRef.current) return;
      pointerScreenX = e.clientX;
      pointerScreenY = e.clientY;
      pointerNdc.x = (e.clientX / width) * 2 - 1;
      pointerNdc.y = -(e.clientY / height) * 2 + 1;
      pointerDirty = true;

      if (quickCursorX && quickCursorY) {
        quickCursorX(e.clientX + 14);
        quickCursorY(e.clientY + 14);
      }

      if (isDragging && !zoomedEntry) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        dragPath += Math.hypot(dx, dy);
        velX += dx * 0.001;
        velY += dy * 0.001;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      const moved = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);

      if (moved < 6 && dragPath < 10 && phase === "sphere") {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(
          entries.map((en) => en.mesh),
          false
        );
        const hitEntry = hits.length
          ? entries.find((en) => en.mesh === hits[0].object) || null
          : null;

        if (!zoomedEntry) {
          if (hitEntry) {
            zoomedEntry = hitEntry;
            setIsZoomed(true);
            activatePooledVideo(hitEntry.pooled);
            gsap.to(expandState, {
              value: 1,
              duration: 0.8,
              ease: "power4.out",
            });
            showCursorPill(true, "Overview");
            updateCaption(null);
          }
        } else {
          if (hitEntry === zoomedEntry) {
            if (isOverviewOpen) {
              closeOverview();
            } else {
              openOverview(zoomedEntry);
            }
          } else {
            collapseZoom();
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!activeRef.current || phase !== "sphere" || zoomedEntry) return;
      hasInteracted = true;
      velX += e.deltaY * 0.0002;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeRef.current) return;
      if (e.key === "Escape" && zoomedEntry) {
        collapseZoom();
      }
    };

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);

    // Pause all pooled videos when Gallery is not active
    const videoCullInterval = window.setInterval(() => {
      if (!activeRef.current) {
        pauseAllPooledVideos();
      }
    }, 600);

    // Render loop
    let rafId = 0;
    const invQuat = new THREE.Quaternion();

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (!activeRef.current) return;

      const { isPhone, planeSize, radius } = getLayout();

      // Nudge sphere slightly down when not zoomed so the top hero headline has clean breathing room
      const sphereYTarget = zoomedEntry ? 0 : -px(isPhone ? 28 : 42);
      sphereGroup.position.y += (sphereYTarget - sphereGroup.position.y) * 0.1;

      // Update wordmark size (90px wide)
      const wmW = px(90);
      wmMesh.scale.set(wmW, wmW, 1);

      if (phase === "circle") {
        circleAngle += circleSpinState.speed;
        const cRad = isPhone ? 240 * 0.75 : 240;
        for (let i = 0; i < 10; i++) {
          const e = entries[i];
          const ang = -Math.PI / 2 + i * ((36 * Math.PI) / 180) + circleAngle;
          e.introPos.set(Math.cos(ang) * cRad, Math.sin(ang) * cRad, 0);
          e.mesh.position.set(px(e.introPos.x), px(e.introPos.y), px(e.introPos.z));
          const dims = getPlaneDims(px(e.introScale), e.aspect);
          e.mesh.scale.set(dims.w, dims.h, 1);
          e.mesh.material.opacity = e.introOpacity;
          e.mesh.quaternion.identity();
        }
      } else if (phase === "collapse") {
        for (let i = 0; i < 10; i++) {
          const e = entries[i];
          e.mesh.position.set(px(e.introPos.x), px(e.introPos.y), px(e.introPos.z));
          const dims = getPlaneDims(px(e.introScale), e.aspect);
          e.mesh.scale.set(dims.w, dims.h, 1);
          e.mesh.material.opacity = e.introOpacity;
          e.mesh.quaternion.identity();
        }
      } else if (phase === "explode" || phase === "sphere") {
        // Spin physics
        if (!zoomedEntry) {
          if (!hasInteracted && phase === "sphere") {
            qStep.setFromAxisAngle(autoAxis, 0.001);
            sphereGroup.quaternion.premultiply(qStep);
          } else {
            velX *= 0.94;
            velY *= 0.94;
            targetAngleX += velX;
            targetAngleY += velY;
            const prevSmoothX = smoothAngleX;
            const prevSmoothY = smoothAngleY;
            smoothAngleX += (targetAngleX - smoothAngleX) * 0.11;
            smoothAngleY += (targetAngleY - smoothAngleY) * 0.11;
            const dYaw = smoothAngleX - prevSmoothX;
            const dPitch = smoothAngleY - prevSmoothY;
            if (Math.abs(dYaw) > 1e-6) {
              qYaw.setFromAxisAngle(worldY, dYaw);
              sphereGroup.quaternion.premultiply(qYaw);
            }
            if (Math.abs(dPitch) > 1e-6) {
              qPitch.setFromAxisAngle(worldX, dPitch);
              sphereGroup.quaternion.premultiply(qPitch);
            }
          }
        }

        invQuat.copy(sphereGroup.quaternion).invert();
        const tExp = phase === "explode" ? explodeState.t : 1;
        const overshoot = phase === "explode" ? 1 + 0.1 * Math.sin(Math.PI * tExp) : 1;
        const radWorld = px(radius) * overshoot;
        const baseW = px(planeSize);
        const expand = expandState.value;
        const band = overviewBandState.value * 290;

        for (let i = 0; i < N; i++) {
          const e = entries[i];
          const targetPos = e.sphereUnit.clone().multiplyScalar(radWorld);
          const baseDims = getPlaneDims(baseW, e.aspect);

          if (phase === "explode") {
            const startPos =
              i < 10
                ? new THREE.Vector3(px(e.introPos.x), px(e.introPos.y), px(e.introPos.z))
                : new THREE.Vector3(0, 0, 0);
            e.mesh.position.lerpVectors(startPos, targetPos, tExp);
            const startDims = getPlaneDims(px(i < 10 ? e.introScale : 0.01), e.aspect);
            e.mesh.scale.set(
              THREE.MathUtils.lerp(startDims.w, baseDims.w, tExp),
              THREE.MathUtils.lerp(startDims.h, baseDims.h, tExp),
              1
            );
            e.mesh.material.opacity = tExp;
            e.mesh.quaternion.copy(invQuat);
          } else {
            if (zoomedEntry && expand > 0.0001) {
              if (e === zoomedEntry) {
                const availH = Math.max(200, height - band);
                const maxW = isPhone ? width - 16 : width - 64;
                let targetHpx = availH * 0.7;
                let targetWpx = targetHpx * e.aspect;
                if (targetWpx > maxW) {
                  targetWpx = maxW;
                  targetHpx = targetWpx / e.aspect;
                }
                const yShiftWorld = px(band * 0.5);
                const centerWorld = new THREE.Vector3(0, yShiftWorld, 2.2);
                const centerLocal = centerWorld.clone().applyQuaternion(invQuat);
                e.mesh.position.lerpVectors(targetPos, centerLocal, expand);
                const curW = THREE.MathUtils.lerp(baseDims.w, px(targetWpx), expand);
                const curH = THREE.MathUtils.lerp(baseDims.h, px(targetHpx), expand);
                e.mesh.scale.set(curW, curH, 1);
                e.mesh.material.opacity = 1;
                e.mesh.renderOrder = 10;
              } else {
                const pushed = targetPos.clone().multiplyScalar(1 + (1.8 - 1) * expand);
                e.mesh.position.copy(pushed);
                e.mesh.scale.set(baseDims.w, baseDims.h, 1);
                e.mesh.material.opacity = THREE.MathUtils.lerp(1, 0.1, expand);
                e.mesh.renderOrder = 1;
              }
            } else {
              e.mesh.position.copy(targetPos);
              e.mesh.scale.set(baseDims.w, baseDims.h, 1);
              e.mesh.material.opacity = 1;
              e.mesh.renderOrder = 1;
            }
            e.mesh.quaternion.copy(invQuat);
          }
        }

        // Batched hover raycast
        if (pointerDirty && phase === "sphere" && !isDragging) {
          pointerDirty = false;
          raycaster.setFromCamera(pointerNdc, camera);
          const hits = raycaster.intersectObjects(
            entries.map((en) => en.mesh),
            false
          );
          const hitEntry = hits.length
            ? entries.find((en) => en.mesh === hits[0].object) || null
            : null;

          if (zoomedEntry) {
            const overZoomed = hitEntry === zoomedEntry;
            renderer.domElement.style.cursor = overZoomed ? "pointer" : "default";
            showCursorPill(overZoomed, isOverviewOpen ? "Close" : "Overview");
          } else {
            if (hitEntry !== currentHovered) {
              if (currentHovered) pausePooledVideo(currentHovered.pooled);
              currentHovered = hitEntry;
              if (hitEntry) activatePooledVideo(hitEntry.pooled);
              updateCaption(hitEntry ? hitEntry.item : null);
            }
            if (hitEntry) {
              renderer.domElement.style.cursor = "pointer";
            } else {
              const distFromCenter = Math.hypot(
                pointerScreenX - width / 2,
                pointerScreenY - height / 2
              );
              renderer.domElement.style.cursor = distFromCenter <= 250 ? "grab" : "default";
            }
          }
        }
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(loadTimer);
      window.clearInterval(videoCullInterval);
      introTimers.forEach((id) => {
        window.clearTimeout(id);
        window.clearInterval(id);
      });
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      pauseAllPooledVideos();
      entries.forEach((e) => {
        e.mesh.material.dispose();
      });
      planeGeo.dispose();
      wmTex.dispose();
      wmMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onRevealDock]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Top Hero Headline cleanly above the sphere (hides when zoomed into a video) */}
      <div
        className={`fixed top-0 left-0 right-0 flex flex-col items-center text-center px-5 pt-6 sm:pt-8 pb-12 bg-gradient-to-b from-[#0c0c0d] via-[#0c0c0d]/85 to-transparent pointer-events-none z-10 transition-opacity duration-700 ${
          heroReady && !isZoomed ? "opacity-100" : "opacity-0"
        }`}
      >
        <p className="mb-2 font-sans-custom text-[11px] sm:text-[12px] font-medium tracking-[0.14em] uppercase">
          <span className="text-[#8a8a88]">Вадим Спирин · </span>
          <span className="text-[#ededeb]">AI Видеопродакшн</span>
        </p>
        <h1 className="font-serif-custom font-light text-[25px] sm:text-[36px] lg:text-[44px] leading-[1.12] tracking-[-0.015em] text-[#ededeb] max-w-[720px]">
          Снимаю рекламу без съёмочной площадки
          <br />
          <span>
            в нейросетях
            <sup className="font-sans-custom font-normal text-[12px] sm:text-[15px] ml-1 align-super">
              ™
            </sup>
          </span>
        </h1>
      </div>

      {/* Side labels (hidden <=1024px) */}
      <div className="hidden lg:block fixed left-[9%] top-1/2 -translate-y-1/2 overflow-hidden pointer-events-none z-20">
        <span
          ref={leftLabelRef}
          className="block font-sans-custom text-[13px] text-[#ededeb]"
        >
          {BRAND.creatorName}
        </span>
      </div>
      <div className="hidden lg:block fixed right-[9%] top-1/2 -translate-y-1/2 overflow-hidden pointer-events-none z-20">
        <span
          ref={rightLabelRef}
          className="block font-sans-custom text-[13px] text-[#ededeb]"
        >
          {BRAND.role}
        </span>
      </div>

      {/* Intro Counter */}
      <div
        ref={counterWrapRef}
        className="fixed bottom-12 left-1/2 -translate-x-1/2 overflow-hidden pointer-events-none z-20 opacity-0"
      >
        <span
          ref={counterNumRef}
          className="block font-serif-custom text-[14px] text-[#ededeb] tabular-nums"
        >
          001
        </span>
      </div>

      {/* Hover Caption */}
      <div className="fixed bottom-[82px] left-1/2 -translate-x-1/2 overflow-hidden pointer-events-none z-20 h-[24px]">
        <div
          ref={captionInnerRef}
          className="flex items-baseline gap-[6px] whitespace-nowrap"
        >
          {hoveredItem && (
            <>
              <span className="font-sans-custom font-medium text-[13px] text-[#ededeb]">
                {hoveredItem.title}
              </span>
              <span className="font-serif-custom text-[14px] text-[#8a8a88]">
                {hoveredItem.category}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Bottom drag hint */}
      <div
        ref={hintRef}
        className="fixed bottom-[76px] left-1/2 -translate-x-1/2 pointer-events-none z-10 opacity-0 whitespace-nowrap"
      >
        {!hoveredItem && !overviewOpen && (
          <div className="px-3.5 py-1.5 rounded-full bg-[#1c1c1e]/70 border border-white/[0.07] backdrop-blur-md">
            <span className="font-sans-custom text-[10px] tracking-[0.16em] uppercase text-[#ededeb]/75">
              Крути сферу · Нажми на видео
            </span>
          </div>
        )}
      </div>

      {/* Floating Cursor Pill */}
      <div
        ref={cursorLabelRef}
        className="fixed top-0 left-0 pointer-events-none z-40 px-2.5 py-1 rounded-[4px] bg-[#ededeb]/[0.92] text-[#0c0c0d] font-sans-custom font-medium text-[12px] opacity-0 scale-[0.6]"
      >
        {cursorText}
      </div>

      {/* Overview Panel */}
      {overviewItem && (
        <div
          ref={overviewRef}
          className="gallery-ui-interactive fixed bottom-[78px] left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[600px] z-30 opacity-0"
        >
          <div className="flex items-center justify-between gap-4 mb-3">
            <div className="flex items-baseline gap-3">
              <h2 className="font-sans-custom font-medium text-[15px] text-[#ededeb]">
                {overviewItem.title}
              </h2>
              <span className="font-serif-custom text-[15px] text-[#8a8a88]">
                {overviewItem.category}, {overviewItem.year}
              </span>
            </div>
            <button
              type="button"
              onClick={() => closeZoomRef.current()}
              className="h-[26px] px-3 rounded-[5px] bg-[#1c1c1e] hover:bg-[#262628] text-[#ededeb] font-sans-custom text-[12px] border border-white/[0.06] cursor-pointer transition-colors"
            >
              Закрыть
            </button>
          </div>
          <p className="font-serif-custom text-[17px] leading-[1.35] text-[#cfcfcc] max-w-[54ch] mb-4">
            {overviewItem.description}
          </p>
          <div className="flex flex-wrap gap-2">
            {overviewItem.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-1 rounded-[4px] bg-[#1c1c1e] text-[#8a8a88] font-sans-custom text-[11px]"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
