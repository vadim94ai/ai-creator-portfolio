"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { BRAND } from "@/data/portfolioData";
import { trackEvent } from "@/components/Analytics";
import type { ViewName } from "./DockNav";

interface AboutViewProps {
  active: boolean;
  onNavigate: (view: ViewName) => void;
}

type AvatarState = "idle" | "hover" | "click" | "usp";

const LENS_VERT = `
varying vec2 vLocalPos;
varying vec4 vClipPos;
void main() {
  vLocalPos = position.xy;
  vec4 cp = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vClipPos = cp;
  gl_Position = cp;
}
`;

const LENS_FRAG = `
precision highp float;
varying vec2 vLocalPos;
varying vec4 vClipPos;
uniform sampler2D uBgTex;
uniform float uDissolve;
uniform vec2 uCenterScreen;
uniform float uRadiusScreen;
uniform vec2 uResolution;

void main() {
  float nd = length(vLocalPos);
  if (nd > 1.0) discard;

  vec2 screenUv = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;

  float lightFade = 1.0 - smoothstep(0.0, 0.6, uDissolve);
  float distFade = 1.0 - smoothstep(0.0, 0.8, uDissolve);
  float alphaFade = 1.0 - smoothstep(0.8, 1.0, uDissolve);

  vec2 toCenter = uCenterScreen - screenUv;
  float zoomPull = 0.5 * 0.30 * nd * nd * distFade;
  float rimFactor = smoothstep(0.85, 1.0, nd);
  float rimPull = 0.2344 * rimFactor * distFade;

  vec2 baseUv = clamp(screenUv + toCenter * (zoomPull + rimPull), 0.001, 0.999);

  float dispMask = smoothstep(0.6, 1.0, nd) * distFade;
  float dispAmt = 1.64 * 0.004 * dispMask;
  vec2 dir = length(toCenter) > 0.0001 ? normalize(toCenter) : vec2(0.0, 1.0);

  vec3 bgSum = vec3(0.0);
  vec3 wSum = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float t = float(i) / 7.0;
    vec2 suv = clamp(baseUv + dir * (t - 0.5) * dispAmt * 6.0, 0.001, 0.999);
    vec3 s = texture2D(uBgTex, suv).rgb;
    vec3 w = vec3(
      exp(-pow((t - 0.18) / 0.24, 2.0)),
      exp(-pow((t - 0.50) / 0.24, 2.0)),
      exp(-pow((t - 0.82) / 0.24, 2.0))
    );
    bgSum += s * w;
    wSum += w;
  }
  vec3 col = bgSum / max(wSum, vec3(0.0001));

  float novaSize = 4.0 * 11.0 * 0.003;
  float nova = exp(-(nd * nd) / max(0.0001, novaSize)) * (0.285 * (11.0 / 17.0) * 1.15);

  vec3 blueCol = vec3(0.145, 0.169, 0.655);
  float ring1 = exp(-pow((nd - 0.49) / 0.08, 2.0)) * (0.9 * (11.0 / 17.0) * 1.8);
  float aura = exp(-pow((nd - 0.49) / 0.24, 2.0)) * 0.22;
  float whiteRim = exp(-pow((nd - 0.483) / 0.012, 2.0)) * 0.55;
  float edgeRing = exp(-pow((nd - 0.478) / 0.06, 2.0)) * 1.053;

  vec3 glow = vec3(nova + whiteRim) + blueCol * (ring1 + aura + edgeRing);
  col += glow * lightFade;

  float edgeSoft = 1.0 - smoothstep(0.92, 1.0, nd);
  gl_FragColor = vec4(col, edgeSoft * alphaFade);
}
`;

interface LineItem {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  baseX: number;
  baseY: number;
  wPx: number;
  hPx: number;
  side: "top" | "bottom";
  shift: number;
  href?: string;
  route?: ViewName;
  trackType?: string;
}

interface TrackBlock {
  side: "top" | "bottom";
  lines: LineItem[];
}

export default function AboutView({ active, onNavigate }: AboutViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const avatarWrapRef = useRef<HTMLDivElement>(null);
  const avatarTiltRef = useRef<HTMLDivElement>(null);

  const idleVideoRef = useRef<HTMLVideoElement>(null);
  const hoverVideoRef = useRef<HTMLVideoElement>(null);
  const clickVideoRef = useRef<HTMLVideoElement>(null);
  const uspVideoRef = useRef<HTMLVideoElement>(null);

  const activeRef = useRef(active);
  activeRef.current = active;
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const triggerBurstRef = useRef<() => void>(() => {});
  const [avatarVisible, setAvatarVisible] = useState(false);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const avatarStateRef = useRef<AvatarState>("idle");
  avatarStateRef.current = avatarState;

  const stopAllTransient = useCallback(() => {
    [hoverVideoRef.current, clickVideoRef.current, uspVideoRef.current].forEach((v) => {
      if (v) {
        v.pause();
        v.currentTime = 0;
      }
    });
    if (uspVideoRef.current) uspVideoRef.current.muted = true;
    setAvatarState("idle");
  }, []);

  // Pause audio if user leaves About tab
  useEffect(() => {
    if (!active) {
      stopAllTransient();
    } else {
      idleVideoRef.current?.play().catch(() => {});
    }
  }, [active, stopAllTransient]);

  const playHoverState = useCallback(() => {
    if (avatarStateRef.current === "usp" || avatarStateRef.current === "click") return;
    const v = hoverVideoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.play().catch(() => {});
    setAvatarState("hover");
  }, []);

  const leaveHoverState = useCallback(() => {
    if (avatarStateRef.current === "hover") {
      hoverVideoRef.current?.pause();
      setAvatarState("idle");
    }
  }, []);

  const playClickState = useCallback(() => {
    if (avatarStateRef.current === "usp") {
      stopAllTransient();
      return;
    }
    triggerBurstRef.current();
    const v = clickVideoRef.current;
    if (!v) return;
    hoverVideoRef.current?.pause();
    v.currentTime = 0;
    v.play().catch(() => {});
    setAvatarState("click");
    trackEvent("avatar_click", { action: "reaction" });
  }, [stopAllTransient]);

  const toggleUspSpeech = useCallback(() => {
    if (avatarStateRef.current === "usp") {
      stopAllTransient();
      return;
    }
    const v = uspVideoRef.current;
    if (!v) return;
    hoverVideoRef.current?.pause();
    clickVideoRef.current?.pause();
    v.currentTime = 0;
    v.muted = false;
    v.volume = 1;
    v.play().catch(() => {});
    setAvatarState("usp");
    triggerBurstRef.current();
    trackEvent("avatar_usp_play", { action: "voice_usp" });
  }, [stopAllTransient]);

  // Animate Living Portrait container reveal/hide when scrolling past headline
  useEffect(() => {
    const wrap = avatarWrapRef.current;
    if (!wrap) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!avatarVisible) {
      stopAllTransient();
    } else if (idleVideoRef.current) {
      idleVideoRef.current.muted = true;
      idleVideoRef.current.play().catch(() => {});
    }
    if (reduced) {
      gsap.set(wrap, {
        opacity: avatarVisible ? 1 : 0,
        scale: avatarVisible ? 1 : 0.94,
        pointerEvents: avatarVisible ? "auto" : "none",
      });
      return;
    }
    gsap.to(wrap, {
      opacity: avatarVisible ? 1 : 0,
      scale: avatarVisible ? 1 : 0.9,
      duration: avatarVisible ? 0.85 : 0.45,
      ease: avatarVisible ? "expo.out" : "power2.inOut",
      onStart: () => {
        if (avatarVisible && wrap) wrap.style.pointerEvents = "auto";
      },
      onComplete: () => {
        if (!avatarVisible && wrap) wrap.style.pointerEvents = "none";
      },
    });
  }, [avatarVisible, stopAllTransient]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let width = window.innerWidth;
    let height = window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.setClearColor(0x0c0c0d, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0c0d);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0, 13);

    const bgTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.UnsignedByteType,
      }
    );

    // Lens burst disc at z = -8 (fires behind Living Portrait on click / USP!)
    const lensUniforms = {
      uBgTex: { value: bgTarget.texture },
      uDissolve: { value: 0 },
      uCenterScreen: { value: new THREE.Vector2(0.5, 0.5) },
      uRadiusScreen: { value: 0.1 },
      uResolution: { value: new THREE.Vector2(width, height) },
    };
    const lensMat = new THREE.ShaderMaterial({
      vertexShader: LENS_VERT,
      fragmentShader: LENS_FRAG,
      uniforms: lensUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const lensDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), lensMat);
    lensDisc.position.set(0, 0, -8);
    lensDisc.visible = false;
    lensDisc.renderOrder = 20;
    scene.add(lensDisc);

    let isBursting = false;
    const triggerLensBurst = () => {
      if (isBursting) return;
      isBursting = true;
      lensDisc.visible = true;
      lensDisc.scale.setScalar(0.001);
      lensUniforms.uDissolve.value = 0;

      const burstObj = { s: 0.001 };
      let dissolveStarted = false;

      gsap.to(burstObj, {
        s: 10,
        duration: 4.0,
        ease: "expo.out",
        onUpdate: () => {
          lensDisc.scale.setScalar(burstObj.s);
          if (!dissolveStarted && burstObj.s >= 6.14) {
            dissolveStarted = true;
            gsap.to(lensUniforms.uDissolve, {
              value: 1,
              duration: 0.8975,
              ease: "sine.inOut",
              onComplete: () => {
                lensDisc.visible = false;
                isBursting = false;
              },
            });
          }
        },
      });
    };
    triggerBurstRef.current = triggerLensBurst;

    // Text layer at z = -8
    const textGroup = new THREE.Group();
    scene.add(textGroup);

    const getTextScale = () => {
      const dist = camera.position.z - -8; // 21
      const visH = 2 * dist * Math.tan((22.5 * Math.PI) / 180);
      return visH / height;
    };

    const getFonts = () => {
      const style = getComputedStyle(document.documentElement);
      return {
        sans: style.getPropertyValue("--sans").trim() || "sans-serif",
        serif: style.getPropertyValue("--serif").trim() || "serif",
      };
    };

    const drawTextPlane = (
      text: string,
      font: string,
      color: string,
      maxW?: number,
      align: CanvasTextAlign = "left"
    ) => {
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d", { willReadFrequently: true });
      let w = 200;
      let h = 32;
      if (ctx) {
        ctx.font = font;
        const m = ctx.measureText(text);
        const fontSizeMatch = font.match(/(\d+(?:\.\d+)?)px/);
        const fs = fontSizeMatch ? parseFloat(fontSizeMatch[1]) : 18;
        w = Math.ceil(maxW ? Math.max(maxW, m.width + 8) : m.width + 8);
        h = Math.ceil(fs * 1.45);
        c.width = Math.max(2, Math.ceil(w * dpr));
        c.height = Math.max(2, Math.ceil(h * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.fillText(text, align === "center" ? w / 2 : 0, h / 2);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      return { mesh, w, h };
    };

    const wrapLines = (text: string, font: string, maxW: number): string[] => {
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      if (!ctx) return [text];
      ctx.font = font;
      const words = text.split(" ");
      const lines: string[] = [];
      let cur = "";
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    };

    let headlineMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
    let headlineDimMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
    let headlineDimRect = { x: 0, y: 0, w: 0, h: 0 };
    let blocks: TrackBlock[] = [];
    let allLines: LineItem[] = [];
    let trackLengthPx = 3000;

    const clearTextLayer = () => {
      while (textGroup.children.length) {
        const child = textGroup.children[0] as THREE.Mesh;
        textGroup.remove(child);
        child.geometry?.dispose();
        const m = child.material as THREE.MeshBasicMaterial;
        m?.map?.dispose();
        m?.dispose();
      }
      blocks = [];
      allLines = [];
      headlineMesh = null;
      headlineDimMesh = null;
    };

    const buildTextLayer = () => {
      clearTextLayer();
      const { sans, serif } = getFonts();
      const isPhone = width <= 640;
      const isTablet = width <= 1024;
      const blockMaxW = isPhone ? Math.min(width - 56, 300) : 320;

      // 1. Centered headline canvas
      const hc = document.createElement("canvas");
      hc.width = Math.max(2, Math.ceil(width * dpr));
      hc.height = Math.max(2, Math.ceil(height * dpr));
      const hctx = hc.getContext("2d", { willReadFrequently: true });
      if (hctx) {
        hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        hctx.clearRect(0, 0, width, height);
        let fs = isPhone ? 34 : isTablet ? 56 : 72;
        const rawLines = [
          "Снимаю рекламу",
          "без съёмочной площадки",
          "в нейросетях",
        ];
        hctx.font = `300 ${fs}px ${serif}`;
        while (
          fs > 22 &&
          Math.max(...rawLines.map((l) => hctx.measureText(l).width)) > width - 40
        ) {
          fs -= 2;
          hctx.font = `300 ${fs}px ${serif}`;
        }

        const lineStep = fs * 1.2;
        const totalH = lineStep * rawLines.length;
        const startY = height / 2 - totalH / 2 + fs * 0.5;
        hctx.fillStyle = "#ededeb";
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";

        rawLines.forEach((line, idx) => {
          const ly = startY + idx * lineStep;
          hctx.font = `300 ${fs}px ${serif}`;
          hctx.fillText(line, width / 2, ly);
          if (idx === 2) {
            const lw = hctx.measureText(line).width;
            const tmSize = isTablet ? 15 : 24;
            hctx.font = `400 ${tmSize}px ${sans}`;
            hctx.textAlign = "left";
            hctx.fillText("™", width / 2 + lw / 2 + 6, ly - fs * 0.2);
            hctx.textAlign = "center";
          }
        });

        const subY = startY + (rawLines.length - 1) * lineStep + (isPhone ? 38 : 56);
        const subFs = isPhone ? 12 : 14;
        hctx.font = `500 ${subFs}px ${sans}`;
        const subPrefix = "Вадим Спирин · ";
        const subStudio = "AI Видеопродакшн";
        const wPre = hctx.measureText(subPrefix).width;
        const wStu = hctx.measureText(subStudio).width;
        const sx = width / 2 - (wPre + wStu) / 2;
        hctx.textAlign = "left";
        hctx.fillStyle = "#8a8a88";
        hctx.fillText(subPrefix, sx, subY);
        hctx.fillStyle = "#ededeb";
        hctx.fillText(subStudio, sx + wPre, subY);

        headlineDimRect = {
          x: sx + wPre + wStu / 2 - width / 2,
          y: height / 2 - subY,
          w: wStu + 8,
          h: subFs * 1.6,
        };
      }
      const hTex = new THREE.CanvasTexture(hc);
      hTex.minFilter = THREE.LinearFilter;
      hTex.magFilter = THREE.LinearFilter;
      hTex.generateMipmaps = false;
      headlineMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: hTex, transparent: true, depthWrite: false })
      );
      headlineMesh.position.z = -8;
      textGroup.add(headlineMesh);

      headlineDimMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          color: 0x0c0c0d,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      headlineDimMesh.position.z = -7.95;
      textGroup.add(headlineDimMesh);

      // 2. 10 stops on the horizontal magnetic track
      const stops: Array<
        | { kind: "paragraph"; side: "top" | "bottom"; head: string; body: string }
        | { kind: "list"; side: "top" | "bottom"; head: string; items: string[] }
        | { kind: "chapter"; side: "top" | "bottom"; head: string; num: string; body: string }
        | { kind: "quote"; side: "top" | "bottom"; quote: string; author: string }
        | { kind: "stats"; side: "top" | "bottom"; head: string; rows: Array<[string, string]> }
        | {
            kind: "links";
            side: "top" | "bottom";
            head: string;
            links: Array<{
              text: string;
              href?: string;
              route?: ViewName;
              muted?: boolean;
              trackType?: string;
            }>;
          }
      > = [
        {
          kind: "paragraph",
          side: "top",
          head: "Обо мне",
          body: "Я Вадим Спирин. Сценарий, кадры, движение камеры, голос и музыка рождаются в нейросетях, а в цельный ролик их собираю я.",
        },
        {
          kind: "list",
          side: "bottom",
          head: "Инструменты",
          items: [
            "Midjourney · Flux · ComfyUI",
            "Runway · Kling · Luma · Veo",
            "HeyGen · ElevenLabs · Suno",
            "Монтаж · Звук · Цвет",
          ],
        },
        {
          kind: "chapter",
          side: "top",
          head: "Подход  ·  01",
          num: "I",
          body: "Мне важно, чтобы зритель запомнил продукт, а не ИИ. Держу героев узнаваемыми от кадра к кадру и чищу артефакты вручную.",
        },
        {
          kind: "quote",
          side: "bottom",
          quote:
            "«Визуализация уровня съёмки от 150 000 ₽ на нейросетях в 2–3 раза дешевле и в разы быстрее.»",
          author: "— Полный цикл в одних руках",
        },
        {
          kind: "stats",
          side: "top",
          head: "Форматы и цены",
          rows: [
            ["от 3 000 ₽", "Быстрые Reels и Shorts"],
            ["от 25 000 ₽", "Креативное промо 15–30с"],
            ["от 100 000 ₽", "Киноролик 2K/4K"],
          ],
        },
        {
          kind: "paragraph",
          side: "bottom",
          head: "Этапы работы",
          body: "Бриф и ТЗ → Договор 50% → Стартовые кадры → Анимация и сборка → Озвучка и звук → Правки → Передача файлов.",
        },
        {
          kind: "chapter",
          side: "top",
          head: "Условия  ·  02",
          num: "II",
          body: "Предоплата 50% до старта, 3 рабочих дня на приёмку. Технические правки включены, исключительные права — ваши.",
        },
        {
          kind: "list",
          side: "bottom",
          head: "Что входит",
          items: [
            "Сценарий и концепт",
            "Стартовые кадры и липсинк",
            "Анимация, монтаж и цвет",
            "Озвучка и саунд-дизайн",
          ],
        },
        {
          kind: "quote",
          side: "top",
          quote: "«Пишите с задачей, даже если пока есть только идея.»",
          author: "— Вадим Спирин",
        },
        {
          kind: "links",
          side: "bottom",
          head: "Контакты",
          links: [
            { text: "Telegram @vad1msp →", href: BRAND.telegramUrl, trackType: "telegram" },
            { text: "WhatsApp →", href: BRAND.whatsappUrl, trackType: "whatsapp" },
            { text: "Instagram @vadim__spirin →", href: BRAND.instagramUrl, trackType: "instagram" },
            { text: "vadim94ai@gmail.com →", href: BRAND.emailUrl, trackType: "email" },
            { text: "Смотреть все работы →", route: "projects" },
          ],
        },
      ];

      let cursorX = width / 2 + (isPhone ? 70 : 200);
      const bandGap = isPhone ? 68 : 84;

      stops.forEach((stop) => {
        const lineSpecs: Array<{
          text: string;
          font: string;
          color: string;
          step: number;
          href?: string;
          route?: ViewName;
          trackType?: string;
        }> = [];

        const headFont = `500 12px ${sans}`;
        if (stop.kind === "paragraph") {
          lineSpecs.push({ text: stop.head, font: headFont, color: "#8a8a88", step: 28 });
          const bodyFont = `300 22px ${serif}`;
          wrapLines(stop.body, bodyFont, blockMaxW).forEach((l) => {
            lineSpecs.push({ text: l, font: bodyFont, color: "#ededeb", step: 29 });
          });
        } else if (stop.kind === "list") {
          lineSpecs.push({ text: stop.head, font: headFont, color: "#8a8a88", step: 26 });
          const itemFont = `400 18px ${serif}`;
          stop.items.forEach((it) => {
            lineSpecs.push({ text: it, font: itemFont, color: "#ededeb", step: 27 });
          });
        } else if (stop.kind === "chapter") {
          lineSpecs.push({ text: stop.head, font: headFont, color: "#8a8a88", step: 24 });
          lineSpecs.push({ text: stop.num, font: `300 72px ${serif}`, color: "#ededeb", step: 78 });
          const bodyFont = `300 19px ${serif}`;
          wrapLines(stop.body, bodyFont, Math.min(300, blockMaxW)).forEach((l) => {
            lineSpecs.push({ text: l, font: bodyFont, color: "#ededeb", step: 26 });
          });
        } else if (stop.kind === "quote") {
          const qSize = isPhone ? 26 : 36;
          const qFont = `italic 300 ${qSize}px ${serif}`;
          wrapLines(stop.quote, qFont, isPhone ? blockMaxW : 440).forEach((l) => {
            lineSpecs.push({
              text: l,
              font: qFont,
              color: "#ededeb",
              step: Math.round(qSize * 1.15),
            });
          });
          lineSpecs.push({ text: stop.author, font: headFont, color: "#8a8a88", step: 28 });
        } else if (stop.kind === "stats") {
          lineSpecs.push({ text: stop.head, font: headFont, color: "#8a8a88", step: 26 });
          const sFont = `400 18px ${sans}`;
          stop.rows.forEach(([num, lbl]) => {
            lineSpecs.push({ text: `${num}  ${lbl}`, font: sFont, color: "#ededeb", step: 29 });
          });
        } else if (stop.kind === "links") {
          lineSpecs.push({ text: stop.head, font: headFont, color: "#8a8a88", step: 28 });
          const lFont = `300 22px ${serif}`;
          stop.links.forEach((lnk) => {
            lineSpecs.push({
              text: lnk.text,
              font: lFont,
              color: lnk.muted ? "#8a8a88" : "#ededeb",
              step: 32,
              href: lnk.href,
              route: lnk.route,
              trackType: lnk.trackType,
            });
          });
        }

        const totalBlockH = lineSpecs.reduce((acc, s) => acc + s.step, 0);
        let maxLineW = 0;
        const createdLines: LineItem[] = [];

        let offsetY = 0;
        lineSpecs.forEach((spec) => {
          const { mesh, w, h } = drawTextPlane(spec.text, spec.font, spec.color);
          maxLineW = Math.max(maxLineW, w);
          mesh.position.z = -8;
          textGroup.add(mesh);

          const baseY =
            stop.side === "top"
              ? bandGap + totalBlockH - offsetY - spec.step / 2
              : -bandGap - offsetY - spec.step / 2;

          const item: LineItem = {
            mesh,
            baseX: cursorX + w / 2,
            baseY,
            wPx: w,
            hPx: h,
            side: stop.side,
            shift: 0,
            href: spec.href,
            route: spec.route,
            trackType: spec.trackType,
          };
          createdLines.push(item);
          allLines.push(item);
          offsetY += spec.step;
        });

        blocks.push({ side: stop.side, lines: createdLines });
        const stepX = isPhone
          ? Math.max(0.62 * maxLineW, 150) + 60
          : Math.max(0.62 * maxLineW, 200) + 90;
        cursorX += stepX;
      });

      trackLengthPx = cursorX + (isPhone ? 140 : 260) + width / 2;
    };

    buildTextLayer();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        buildTextLayer();
      });
    }

    // Scroll hint fade in
    if (hintRef.current) {
      if (reduced) {
        gsap.set(hintRef.current, { opacity: 1, y: 0 });
      } else {
        gsap.fromTo(
          hintRef.current,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.9, delay: 0.8, ease: "expo.out" }
        );
      }
    }

    // Smooth 3D CSS tilt for the Living Portrait following mouse cursor
    const quickTiltX = avatarTiltRef.current
      ? gsap.quickTo(avatarTiltRef.current, "rotateX", { duration: 0.65, ease: "power3.out" })
      : null;
    const quickTiltY = avatarTiltRef.current
      ? gsap.quickTo(avatarTiltRef.current, "rotateY", { duration: 0.65, ease: "power3.out" })
      : null;

    // Track scroll state
    let scrollTarget = 0;
    let scrollCurrent = 0;
    let swipeVel = 0;
    let isSwiping = false;
    let lastSwipeX = 0;
    let lastSwipeY = 0;
    let hintHidden = false;
    let lastAvatarVis = false;

    const hideScrollHint = () => {
      if (hintHidden || !hintRef.current) return;
      hintHidden = true;
      gsap.to(hintRef.current, { opacity: 0, duration: 0.5, ease: "power2.out" });
    };

    // Raycaster for link hover/click
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-99, -99);
    let hasMovedMouse = false;
    let hoveredLink: LineItem | null = null;
    let hoveredStudio = false;
    let downX = 0;
    let downY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (!activeRef.current) return;
      hasMovedMouse = true;

      pointerNdc.x = (e.clientX / width) * 2 - 1;
      pointerNdc.y = -(e.clientY / height) * 2 + 1;

      if (!reduced && quickTiltX && quickTiltY) {
        const nx = (e.clientX - width / 2) / (width / 2);
        const ny = (e.clientY - height / 2) / (height / 2);
        quickTiltY(THREE.MathUtils.clamp(nx * 14, -14, 14));
        quickTiltX(THREE.MathUtils.clamp(-ny * 10, -10, 10));
      }

      if (isSwiping) {
        const dx = lastSwipeX - e.clientX;
        const dy = lastSwipeY - e.clientY;
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
        swipeVel = delta;
        scrollTarget += delta;
        lastSwipeX = e.clientX;
        lastSwipeY = e.clientY;
        if (Math.abs(scrollTarget) > 40) hideScrollHint();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!activeRef.current) return;
      downX = e.clientX;
      downY = e.clientY;
      if (e.pointerType === "touch") {
        isSwiping = true;
        lastSwipeX = e.clientX;
        lastSwipeY = e.clientY;
        swipeVel = 0;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!activeRef.current) return;
      isSwiping = false;
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved >= 8) return;
      if ((e.target as HTMLElement).closest(".living-portrait-ui")) return;

      pointerNdc.x = (e.clientX / width) * 2 - 1;
      pointerNdc.y = -(e.clientY / height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const linkMeshes = allLines.filter((l) => l.href || l.route).map((l) => l.mesh);
      const linkHits = raycaster.intersectObjects(linkMeshes, false);
      if (linkHits.length > 0) {
        const hitLine = allLines.find((l) => l.mesh === linkHits[0].object);
        if (hitLine?.route) {
          onNavigateRef.current(hitLine.route);
        } else if (hitLine?.href) {
          if (hitLine.trackType) {
            trackEvent("social_click", { network: hitLine.trackType });
          }
          window.open(hitLine.href, "_blank", "noopener,noreferrer");
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!activeRef.current) return;
      const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      scrollTarget += delta;
      if (Math.abs(scrollTarget) > 40) hideScrollHint();
    };

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      bgTarget.setSize(
        Math.max(1, Math.floor(width * dpr)),
        Math.max(1, Math.floor(height * dpr))
      );
      lensUniforms.uResolution.value.set(width, height);
      buildTextLayer();
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("resize", onResize);

    const wrapX = (x: number, L: number) => ((((x + L / 2) % L) + L) % L) - L / 2;

    let rafId = 0;

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (!activeRef.current) return;

      if (!isSwiping && Math.abs(swipeVel) > 0.1) {
        scrollTarget += swipeVel;
        swipeVel *= 0.95;
      }
      scrollCurrent += (scrollTarget - scrollCurrent) * 0.12;

      const pxToWorld = getTextScale();
      const isPhone = width <= 640;

      const headWrappedX = wrapX(-scrollCurrent, trackLengthPx);
      const headlineClearThreshold = Math.min(width * 0.38, 340);
      const shouldShowAvatar = Math.abs(headWrappedX) >= headlineClearThreshold;
      if (shouldShowAvatar !== lastAvatarVis) {
        lastAvatarVis = shouldShowAvatar;
        setAvatarVisible(shouldShowAvatar);
      }

      if (headlineMesh) {
        headlineMesh.scale.set(width * pxToWorld, height * pxToWorld, 1);
        headlineMesh.position.set(headWrappedX * pxToWorld, 0, -8);
      }
      if (headlineDimMesh) {
        headlineDimMesh.scale.set(headlineDimRect.w * pxToWorld, headlineDimRect.h * pxToWorld, 1);
        headlineDimMesh.position.set(
          (headWrappedX + headlineDimRect.x) * pxToWorld,
          headlineDimRect.y * pxToWorld,
          -7.95
        );
      }

      // Magnetic make-space oval around the Living Portrait
      const ovScale = isPhone ? 0.7875 : 1;
      const Rx = 3.5 * ovScale;
      const Ry = 4.35 * ovScale;
      const pad = 0.4;

      blocks.forEach((block) => {
        const ordered = block.side === "top" ? [...block.lines].reverse() : [...block.lines];
        let prevShift = 0;
        ordered.forEach((line, k) => {
          const wxPx = wrapX(line.baseX - scrollCurrent, trackLengthPx);
          const cx = wxPx * pxToWorld;
          const halfW = (line.wPx * pxToWorld) / 2;
          const halfH = (line.hPx * pxToWorld) / 2;
          const restY = line.baseY * pxToWorld;

          const d =
            cx - halfW <= 0 && cx + halfW >= 0
              ? 0
              : Math.min(Math.abs(cx - halfW), Math.abs(cx + halfW));

          let need = 0;
          if (d < Rx) {
            const hOval = Ry * Math.sqrt(Math.max(0, 1 - (d / Rx) * (d / Rx))) + pad;
            if (block.side === "top") {
              const lowerEdge = restY - halfH;
              if (lowerEdge < hOval) need = hOval - lowerEdge;
            } else {
              const upperEdge = restY + halfH;
              if (upperEdge > -hOval) need = -(upperEdge + hOval);
            }
          }

          if (block.side === "top") need = Math.max(need, prevShift);
          else need = Math.min(need, prevShift);

          const factor = Math.max(0.1, 0.14 - 0.012 * k);
          line.shift += (need - line.shift) * factor;
          prevShift = line.shift;

          line.mesh.scale.set(line.wPx * pxToWorld, line.hPx * pxToWorld, 1);
          line.mesh.position.set(cx, restY + line.shift, -8);
        });
      });

      // Hover raycast for links & studio dim
      if (hasMovedMouse) {
        raycaster.setFromCamera(pointerNdc, camera);
        const linkMeshes = allLines.filter((l) => l.href || l.route).map((l) => l.mesh);
        const linkHits = raycaster.intersectObjects(linkMeshes, false);
        const hitLine = linkHits.length
          ? allLines.find((l) => l.mesh === linkHits[0].object) || null
          : null;

        if (hitLine !== hoveredLink) {
          if (hoveredLink) {
            gsap.to(hoveredLink.mesh.material, { opacity: 1, duration: 0.55, ease: "expo.out" });
          }
          hoveredLink = hitLine;
          if (hoveredLink) {
            gsap.to(hoveredLink.mesh.material, { opacity: 0.5, duration: 0.55, ease: "expo.out" });
          }
        }

        const dimHit = headlineDimMesh
          ? raycaster.intersectObject(headlineDimMesh, false).length > 0
          : false;
        if (dimHit !== hoveredStudio) {
          hoveredStudio = dimHit;
          if (headlineDimMesh) {
            gsap.to(headlineDimMesh.material, {
              opacity: dimHit ? 0.5 : 0,
              duration: 0.55,
              ease: "expo.out",
            });
          }
        }

        renderer.domElement.style.cursor = hitLine || dimHit ? "pointer" : "default";
      }

      if (lensDisc.visible) {
        lensDisc.visible = false;
        renderer.setRenderTarget(bgTarget);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        lensDisc.visible = true;
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      clearTextLayer();
      bgTarget.dispose();
      lensMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Living Portrait: 4-state AI video avatar (idle / hover / click / usp with voice) */}
      <div
        ref={avatarWrapRef}
        className="living-portrait-ui fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center opacity-0 pointer-events-none"
        style={{ perspective: "900px" }}
      >
        <div
          ref={avatarTiltRef}
          onMouseEnter={playHoverState}
          onMouseLeave={leaveHoverState}
          onClick={playClickState}
          role="button"
          tabIndex={avatarVisible ? 0 : -1}
          aria-label="Нажмите на аватар для реакции"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              playClickState();
            }
          }}
          className="relative w-[170px] h-[275px] sm:w-[220px] sm:h-[355px] overflow-hidden rounded-[28px] bg-[#0c0c0d] cursor-pointer select-none will-change-transform"
        >
          {/* Base Idle Loop */}
          <video
            ref={idleVideoRef}
            src="/media/avatar/idle.mp4"
            poster="/simpsons-head.png"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Hover Smirk & Wink */}
          <video
            ref={hoverVideoRef}
            src="/media/avatar/hover.mp4"
            muted
            playsInline
            preload="metadata"
            onEnded={() => {
              if (avatarStateRef.current === "hover") setAvatarState("idle");
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
              avatarState === "hover" ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />

          {/* Click Expressive Grimace */}
          <video
            ref={clickVideoRef}
            src="/media/avatar/click.mp4"
            muted
            playsInline
            preload="metadata"
            onEnded={() => {
              if (avatarStateRef.current === "click") setAvatarState("idle");
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-150 ${
              avatarState === "click" ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />

          {/* USP Voice Lip-Sync */}
          <video
            ref={uspVideoRef}
            src="/media/avatar/usp.mp4"
            playsInline
            preload="metadata"
            onEnded={() => {
              if (uspVideoRef.current) uspVideoRef.current.muted = true;
              setAvatarState("idle");
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
              avatarState === "usp" ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />

          {/* Soft vignette into #0c0c0d (avoids Chromium/Safari mask-image + preserve-3d video bug) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse 48% 45% at 50% 50%, rgba(12,12,13,0) 64%, rgba(12,12,13,0.85) 88%, #0c0c0d 100%)",
            }}
          />
        </div>

        {/* Voice USP Pill Button right below the head */}
        <button
          type="button"
          onClick={toggleUspSpeech}
          className={`mt-1 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-sans-custom tracking-[0.08em] uppercase border backdrop-blur-md transition-all duration-300 cursor-pointer ${
            avatarState === "usp"
              ? "bg-[#ededeb] text-[#0c0c0d] border-[#ededeb]"
              : "bg-[#1c1c1e]/80 text-[#ededeb]/90 border-white/[0.1] hover:bg-[#262628]"
          }`}
        >
          <span>{avatarState === "usp" ? "⏹ Остановить" : "🔊 Послушать УТП"}</span>
        </button>
      </div>

      {/* Bottom swipe/scroll hint */}
      <div
        ref={hintRef}
        className="fixed bottom-[76px] left-1/2 -translate-x-1/2 pointer-events-none z-20 opacity-0 whitespace-nowrap"
      >
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1c1c1e]/75 border border-white/[0.08] backdrop-blur-md">
          <span className="font-sans-custom text-[11px] tracking-[0.12em] uppercase text-[#ededeb]/80 md:hidden">
            ← Свайпай, чтобы читать <span className="scroll-arrow-nudge">→</span>
          </span>
          <span className="hidden md:inline font-sans-custom text-[11px] tracking-[0.14em] uppercase text-[#ededeb]/80">
            Листай или скролль <span className="scroll-arrow-nudge">→</span>
          </span>
        </div>
      </div>
    </div>
  );
}
