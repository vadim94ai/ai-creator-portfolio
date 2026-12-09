"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { BRAND } from "@/data/portfolioData";
import { trackEvent } from "@/components/Analytics";
import type { ViewName } from "./DockNav";

interface AboutViewProps {
  active: boolean;
  onNavigate: (view: ViewName) => void;
}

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

  // Chromatic dispersion from nd 0.6 (8 samples)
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

  // White nova + #252ba7 rings + thin white rim
  float novaSize = 4.0 * 11.0 * 0.003;
  float nova = exp(-(nd * nd) / max(0.0001, novaSize)) * (0.285 * (11.0 / 17.0) * 1.15);

  vec3 blueCol = vec3(0.145, 0.169, 0.655); // #252ba7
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
  baseX: number; // px from track origin
  baseY: number; // px from vertical centre (+ up, - down)
  wPx: number;
  hPx: number;
  side: "top" | "bottom";
  shift: number; // current magnetic vertical shift in world units
  href?: string;
  route?: ViewName;
  trackType?: string;
  baseOpacity: number;
  hoverOpacity: number;
}

interface TrackBlock {
  side: "top" | "bottom";
  lines: LineItem[];
}

export default function AboutView({ active, onNavigate }: AboutViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const visitCountRef = useRef(0);
  const revealTriggerRef = useRef<((delay: number) => void) | null>(null);

  useEffect(() => {
    if (active) {
      visitCountRef.current += 1;
      if (visitCountRef.current > 1 && revealTriggerRef.current) {
        revealTriggerRef.current(0.45);
      }
    }
  }, [active]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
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

    // PMREM dark room with 6 emissive white panels
    const pmremGen = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a0a0b);

    const addEnvPanel = (
      w: number,
      h: number,
      pos: [number, number, number],
      rot: [number, number, number],
      intensity: number
    ) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(intensity, intensity, intensity),
          side: THREE.DoubleSide,
        })
      );
      m.position.set(...pos);
      m.rotation.set(...rot);
      envScene.add(m);
    };

    addEnvPanel(14, 5, [0, 6, 0], [Math.PI / 2, 0, 0], 1.1);
    addEnvPanel(3.2, 10, [-6, 0, 0], [0, Math.PI / 2, 0], 1.0);
    addEnvPanel(2.4, 10, [6, 0, 0], [0, -Math.PI / 2, 0], 0.85);
    addEnvPanel(12, 2.2, [0, -1.5, -6], [0, 0, 0], 0.6);
    addEnvPanel(5, 4, [3, 2.5, 6], [0, Math.PI, 0], 0.8);
    addEnvPanel(14, 6, [0, -6, 0], [-Math.PI / 2, 0, 0], 0.22);

    const envRT = pmremGen.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    pmremGen.dispose();

    // Shared bot shader uniforms (liquid-glass reveal + hover glow)
    const botUniforms = {
      uReveal: { value: reduced ? 1 : 0 },
      uTime: { value: 0 },
      uHover: { value: 0 },
      uHitWorld: { value: new THREE.Vector3(0, 0, 0) },
      uMinY: { value: -1.6 },
      uMaxY: { value: 1.6 },
    };

    const enhanceBotMaterial = <T extends THREE.Material>(mat: T): T => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uReveal = botUniforms.uReveal;
        shader.uniforms.uTime = botUniforms.uTime;
        shader.uniforms.uHover = botUniforms.uHover;
        shader.uniforms.uHitWorld = botUniforms.uHitWorld;
        shader.uniforms.uMinY = botUniforms.uMinY;
        shader.uniforms.uMaxY = botUniforms.uMaxY;

        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vBotLocalPos;
            varying vec3 vBotWorldPos;`
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            vBotLocalPos = position;
            vBotWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vBotLocalPos;
            varying vec3 vBotWorldPos;
            uniform float uReveal;
            uniform float uTime;
            uniform float uHover;
            uniform vec3 uHitWorld;
            uniform float uMinY;
            uniform float uMaxY;

            float bHash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }
            float bNoise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x),
                mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x),
                f.y
              );
            }`
          )
          .replace(
            "#include <dithering_fragment>",
            `
            float band = 0.97;
            float n = bNoise(vBotWorldPos.xz * 2.2 + vec2(uTime * 0.7, -uTime * 0.45)) - 0.5;
            float wave = n * 0.95 * (1.0 - uReveal);
            float frontY = mix(uMinY - band, uMaxY + 0.25 * band, uReveal) + wave;

            if (uReveal < 0.999 && vBotWorldPos.y > frontY) discard;

            if (uReveal < 0.999) {
              float distBelow = frontY - vBotWorldPos.y;
              float bandFrac = clamp(1.0 - distBelow / band, 0.0, 1.0);
              vec3 liquidTint = vec3(0.56, 0.627, 1.0); // #8fa0ff
              gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.15 + liquidTint * 0.28, bandFrac * 0.65);
              float meniscus = pow(bandFrac, 3.0) * 1.4;
              vec3 blueGlow = vec3(0.086, 0.129, 1.0); // #1621ff
              gl_FragColor.rgb += blueGlow * meniscus;
            }

            if (uHover > 0.001) {
              float dHit = distance(vBotWorldPos, uHitWorld);
              float g = clamp(1.0 - max(0.0, dHit - 0.262) / 1.09, 0.0, 1.0);
              float glowStrength = pow(g, 3.0) * 0.4 * uHover;
              gl_FragColor.rgb += vec3(0.086, 0.129, 1.0) * glowStrength;
            }
            #include <dithering_fragment>`
          );
      };
      return mat;
    };

    const chromeMat = enhanceBotMaterial(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 1,
        roughness: 0.07,
      })
    );

    // Load Vadim's transparent 3D Simpsons head texture
    const headTexLoader = new THREE.TextureLoader();
    const simpsonsTex = headTexLoader.load("/simpsons-head.png");
    simpsonsTex.colorSpace = THREE.SRGBColorSpace;
    simpsonsTex.minFilter = THREE.LinearFilter;
    simpsonsTex.magFilter = THREE.LinearFilter;

    const simpsonsMat = enhanceBotMaterial(
      new THREE.MeshStandardMaterial({
        map: simpsonsTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.35,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    );

    // Build curved 3D sculpted relief bust (558x889 aspect -> 1.52 x 2.42)
    const botRoot = new THREE.Group();
    const botAnimGroup = new THREE.Group();
    const botParts = new THREE.Group();
    botAnimGroup.add(botParts);
    botRoot.add(botAnimGroup);
    scene.add(botRoot);

    const headW = 1.52;
    const headH = 2.42;
    const headGeo = new THREE.PlaneGeometry(headW, headH, 48, 48);
    const posAttr = headGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i) / (headW * 0.5);
      const vy = posAttr.getY(i) / (headH * 0.5);
      const r = Math.min(1, Math.hypot(vx, vy));
      const zCurve = Math.cos(r * Math.PI * 0.5) * 0.34;
      posAttr.setZ(i, zCurve);
    }
    headGeo.computeVertexNormals();

    const headMesh = new THREE.Mesh(headGeo, simpsonsMat);
    botParts.add(headMesh);

    // Subtle directional + ambient lighting so the 3D curved Simpsons bust has rich depth
    const ambLight = new THREE.AmbientLight(0xffffff, 1.35);
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
    keyLight.position.set(2.5, 4, 6);
    const rimLight = new THREE.DirectionalLight(0x8fa0ff, 0.45);
    rimLight.position.set(-4, 2, -3);
    scene.add(ambLight, keyLight, rimLight);

    // Dummy eye refs so sleep/blink/recoil animations stay cleanly wired without errors
    const leftEye = { scale: { y: 1 } };
    const rightEye = { scale: { y: 1 } };

    // Spinning chrome halo floating beneath the Simpsons bust
    const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.04, 16, 48), chromeMat);
    haloMesh.position.set(0, -1.32, 0);
    haloMesh.rotation.x = 0.92 * (Math.PI / 2);
    botParts.add(haloMesh);

    // Centre bust on its bounding box
    const box = new THREE.Box3().setFromObject(botParts);
    const boxCenter = new THREE.Vector3();
    const boxSize = new THREE.Vector3();
    box.getCenter(boxCenter);
    box.getSize(boxSize);
    botParts.position.sub(boxCenter);
    const botNativeHeight = boxSize.y || 2.8;

    botRoot.position.set(0, 0, -1);

    const updateBotScale = () => {
      const dist = camera.position.z - botRoot.position.z; // 14
      const visH = 2 * dist * Math.tan((22.5 * Math.PI) / 180);
      const scaleMult = width <= 1024 ? 0.85 : width <= 1440 ? 0.92 : 1;
      const targetPx = 235 * scaleMult;
      const targetWorldH = (targetPx / height) * visH;
      const s = targetWorldH / botNativeHeight;
      botRoot.scale.setScalar(s);
      botUniforms.uMinY.value = -targetWorldH * 0.55;
      botUniforms.uMaxY.value = targetWorldH * 0.55;
    };
    updateBotScale();

    // Lens burst disc at z = -8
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

    // Text layer at z = -8
    const textGroup = new THREE.Group();
    scene.add(textGroup);

    const getTextScale = () => {
      const dist = camera.position.z - -8; // 21
      const visH = 2 * dist * Math.tan((22.5 * Math.PI) / 180);
      return visH / height; // world units per px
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

    // Headline + subtitle mesh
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

      // 1. Headline canvas (full viewport)
      const hc = document.createElement("canvas");
      hc.width = Math.max(2, Math.ceil(width * dpr));
      hc.height = Math.max(2, Math.ceil(height * dpr));
      const hctx = hc.getContext("2d", { willReadFrequently: true });
      if (hctx) {
        hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        hctx.clearRect(0, 0, width, height);
        let fs = isPhone ? 42 : isTablet ? 58 : 72;
        const rawLines = [
          "Снимаю рекламу",
          "без съёмочной площадки",
          "в нейросетях",
        ];
        // Shrink to fit width
        hctx.font = `300 ${fs}px ${serif}`;
        while (
          fs > 26 &&
          Math.max(...rawLines.map((l) => hctx.measureText(l).width)) > width - 48
        ) {
          fs -= 2;
          hctx.font = `300 ${fs}px ${serif}`;
        }

        const lineStep = fs * 1.18;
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
            const tmSize = isTablet ? 16 : 24;
            hctx.font = `400 ${tmSize}px ${sans}`;
            hctx.textAlign = "left";
            hctx.fillText("™", width / 2 + lw / 2 + 8, ly - fs * 0.2);
            hctx.textAlign = "center";
          }
        });

        // Subtitle 56px below last line
        const subY = startY + (rawLines.length - 1) * lineStep + 56;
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

      // 2. Build 10 stops on the horizontal magnetic track (preserving user's real portfolio content!)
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
            links: Array<{ text: string; href?: string; route?: ViewName; muted?: boolean; trackType?: string }>;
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
          quote: "«Визуализация уровня съёмки от 150 000 ₽ на нейросетях в 2–3 раза дешевле и в разы быстрее.»",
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
      const bandGap = isPhone ? 64 : 78;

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
            lineSpecs.push({ text: l, font: qFont, color: "#ededeb", step: Math.round(qSize * 1.15) });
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

          // Top block: bottom sits at +bandGap; Bottom block: top sits at -bandGap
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
            baseOpacity: 1,
            hoverOpacity: 1,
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

    // Bot reveal animation
    const triggerReveal = (delay: number) => {
      if (reduced) {
        botUniforms.uReveal.value = 1;
        return;
      }
      botUniforms.uReveal.value = 0;
      gsap.to(botUniforms.uReveal, {
        value: 1,
        duration: 3.85,
        delay,
        ease: "power2.out",
      });
    };
    revealTriggerRef.current = triggerReveal;
    triggerReveal(1.0);

    // Scroll hint fade in
    if (hintRef.current) {
      if (reduced) {
        gsap.set(hintRef.current, { opacity: 1, x: 0 });
      } else {
        gsap.fromTo(
          hintRef.current,
          { opacity: 0, x: -8 },
          { opacity: 1, x: 0, duration: 0.9, delay: 1.6, ease: "expo.out" }
        );
      }
    }

    // Bot motion state
    let hasMovedMouse = false;
    const rotTarget = {
      x: isTouch ? 0 : -0.62,
      y: isTouch ? 0 : 0.59,
      z: isTouch ? 0 : 0.2,
    };
    const rotCurrent = { x: rotTarget.x, y: rotTarget.y, z: rotTarget.z };
    const hitRotOffset = { x: 0, y: 0, z: 0 };
    const shakeOffset = { y: 0 };
    const floatState = { speed: 1, amp: 1, phase: 0 };
    let smoothedFloatY = 0;
    let isSleeping = false;
    let isBursting = false;
    let hitAlternator = false;
    let lastActivity = performance.now();

    const triggerHeadShake = () => {
      const tl = gsap.timeline();
      tl.to(shakeOffset, { y: 0.22, duration: 0.09, ease: "power2.out" })
        .to(shakeOffset, { y: -0.18, duration: 0.12, ease: "power2.inOut" })
        .to(shakeOffset, { y: 0.1, duration: 0.11, ease: "power2.inOut" })
        .to(shakeOffset, { y: 0, duration: 0.18, ease: "power2.out" });
    };

    const wakeBot = () => {
      lastActivity = performance.now();
      if (!isSleeping) return;
      isSleeping = false;
      gsap.to(floatState, { speed: 1, amp: 1, duration: 0.8, ease: "power2.out" });
      gsap.to([leftEye.scale, rightEye.scale], { y: 1, duration: 0.25, ease: "power3.out" });
      triggerHeadShake();
    };

    // Blink timer (3–5s)
    let blinkTimeout = 0;
    const scheduleBlink = () => {
      blinkTimeout = window.setTimeout(() => {
        if (activeRef.current && !isSleeping && !isBursting) {
          gsap.to([leftEye.scale, rightEye.scale], {
            y: 0.1,
            duration: 0.09,
            yoyo: true,
            repeat: 1,
            ease: "power2.inOut",
          });
        }
        scheduleBlink();
      }, 3000 + Math.random() * 2000);
    };
    scheduleBlink();

    const triggerLensBurst = () => {
      if (isBursting || botUniforms.uReveal.value < 0.8) return;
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

      // Alternating hit reaction
      hitAlternator = !hitAlternator;
      if (hitAlternator) {
        // Recoil
        gsap.to([leftEye.scale, rightEye.scale], {
          y: 0.2,
          duration: 0.12,
          yoyo: true,
          repeat: 1,
        });
        const tl = gsap.timeline({ onComplete: triggerHeadShake });
        tl.to(hitRotOffset, { x: -0.45, y: 0.18, duration: 0.16, ease: "power3.out" }).to(
          hitRotOffset,
          { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.45)" }
        );
      } else {
        // Full 360 spin + z wobble
        const tl = gsap.timeline({ onComplete: triggerHeadShake });
        tl.to(hitRotOffset, {
          y: Math.PI * 2,
          duration: 1.1,
          ease: "power3.inOut",
          onComplete: () => {
            hitRotOffset.y = 0;
          },
        });
        gsap
          .timeline()
          .to(hitRotOffset, { z: 0.25, duration: 0.25, ease: "power2.out" })
          .to(hitRotOffset, { z: 0, duration: 0.85, ease: "elastic.out(1, 0.5)" });
      }
    };

    // Track scroll state
    let scrollTarget = 0;
    let scrollCurrent = 0;
    let swipeVel = 0;
    let isSwiping = false;
    let lastSwipeX = 0;
    let lastSwipeY = 0;
    let hintHidden = false;

    const hideScrollHint = () => {
      if (hintHidden || !hintRef.current) return;
      hintHidden = true;
      gsap.to(hintRef.current, { opacity: 0, duration: 0.5, ease: "power2.out" });
    };

    // Raycaster for bot hover/click & link hover/click
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-99, -99);
    let hoverBotTarget = 0;
    let hoveredLink: LineItem | null = null;
    let hoveredStudio = false;
    let downX = 0;
    let downY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (!activeRef.current) return;
      wakeBot();
      hasMovedMouse = true;

      pointerNdc.x = (e.clientX / width) * 2 - 1;
      pointerNdc.y = -(e.clientY / height) * 2 + 1;

      if (!isTouch && !isSleeping) {
        const nx = (e.clientX - width / 2) / (width / 2);
        const ny = (e.clientY - height / 2) / (height / 2);
        rotTarget.x = THREE.MathUtils.clamp(ny, -0.62, 0.62);
        rotTarget.y = THREE.MathUtils.clamp(nx, -0.59, 0.59);
        rotTarget.z = 0.2 * nx;
      }

      if (isSwiping) {
        const dx = lastSwipeX - e.clientX;
        const dy = lastSwipeY - e.clientY;
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
        swipeVel = delta;
        scrollTarget += delta;
        lastSwipeX = e.clientX;
        lastSwipeY = e.clientY;
        if (Math.abs(delta) > 2) hideScrollHint();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!activeRef.current) return;
      wakeBot();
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

      pointerNdc.x = (e.clientX / width) * 2 - 1;
      pointerNdc.y = -(e.clientY / height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const botHits = raycaster.intersectObjects(botParts.children, true);
      if (botHits.length > 0) {
        triggerLensBurst();
        return;
      }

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
      wakeBot();
      const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      scrollTarget += delta;
      if (Math.abs(delta) > 1) hideScrollHint();
    };

    const onKeyDown = () => {
      if (activeRef.current) wakeBot();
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
      updateBotScale();
      buildTextLayer();
    };

    window.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);

    // Wrap helper: ((x + L/2) mod L) - L/2
    const wrapX = (x: number, L: number) => {
      const m = ((((x + L / 2) % L) + L) % L) - L / 2;
      return m;
    };

    let rafId = 0;
    let lastTime = performance.now();

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (!activeRef.current) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      botUniforms.uTime.value += dt;

      // Sleep check (30s idle, desktop, revealed)
      if (!isTouch && !isSleeping && botUniforms.uReveal.value >= 0.99 && now - lastActivity > 30000) {
        isSleeping = true;
        gsap.to([leftEye.scale, rightEye.scale], { y: 0.2, duration: 1.1, ease: "power2.inOut" });
        gsap.to(rotTarget, { x: 0.42, y: 0, z: 0.12, duration: 1.4, ease: "power2.inOut" });
        gsap.to(floatState, { speed: 0.35, amp: 1.6, duration: 1.6, ease: "power2.inOut" });
      }

      // Bot rotation & float
      const easeF = 1 - Math.pow(1 - 0.08, 60 * dt);
      if (!isBursting) {
        rotCurrent.x += (rotTarget.x - rotCurrent.x) * easeF;
        rotCurrent.y += (rotTarget.y - rotCurrent.y) * easeF;
        rotCurrent.z += (rotTarget.z - rotCurrent.z) * easeF;
      }

      botAnimGroup.rotation.set(
        rotCurrent.x + hitRotOffset.x,
        rotCurrent.y + hitRotOffset.y + shakeOffset.y,
        rotCurrent.z + hitRotOffset.z
      );

      if (!reduced) {
        floatState.phase += dt * 1.5 * floatState.speed;
        const targetFloatY = Math.sin(floatState.phase) * 0.2 * floatState.amp * botUniforms.uReveal.value;
        smoothedFloatY += (targetFloatY - smoothedFloatY) * easeF;
        botAnimGroup.position.y = smoothedFloatY;
        haloMesh.rotation.z += dt * 0.35;
      }

      // Scroll track update
      if (!isSwiping && Math.abs(swipeVel) > 0.1) {
        scrollTarget += swipeVel;
        swipeVel *= 0.95;
      }
      scrollCurrent += (scrollTarget - scrollCurrent) * 0.12;

      const pxToWorld = getTextScale();
      const isPhone = width <= 640;

      // Position headline & dim overlay
      const headWrappedX = wrapX(-scrollCurrent, trackLengthPx);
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

      // Magnetic make-space oval around bot
      const ovScale = isPhone ? 0.7875 : 1;
      const Rx = 3.4 * ovScale;
      const Ry = 4.0543 * ovScale;
      const pad = 0.35;

      blocks.forEach((block) => {
        // Order lines from nearest to bot outward
        const ordered =
          block.side === "top" ? [...block.lines].reverse() : [...block.lines];

        let prevShift = 0;
        ordered.forEach((line, k) => {
          const wxPx = wrapX(line.baseX - scrollCurrent, trackLengthPx);
          const cx = wxPx * pxToWorld;
          const halfW = (line.wPx * pxToWorld) / 2;
          const halfH = (line.hPx * pxToWorld) / 2;
          const restY = line.baseY * pxToWorld;

          // Horizontal distance from bot (x = 0) to nearest point of line
          const d = cx - halfW <= 0 && cx + halfW >= 0 ? 0 : Math.min(Math.abs(cx - halfW), Math.abs(cx + halfW));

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

          // Cascade: never overlap inner neighbour
          if (block.side === "top") {
            need = Math.max(need, prevShift);
          } else {
            need = Math.min(need, prevShift);
          }

          const factor = Math.max(0.1, 0.14 - 0.012 * k);
          line.shift += (need - line.shift) * factor;
          prevShift = line.shift;

          line.mesh.scale.set(line.wPx * pxToWorld, line.hPx * pxToWorld, 1);
          line.mesh.position.set(cx, restY + line.shift, -8);
        });
      });

      // Hover raycast (bot glow, links, studio dim)
      if (hasMovedMouse) {
        raycaster.setFromCamera(pointerNdc, camera);
        const botHits = raycaster.intersectObjects(botParts.children, true);
        if (botHits.length > 0) {
          hoverBotTarget = 1;
          botUniforms.uHitWorld.value.copy(botHits[0].point);
          renderer.domElement.style.cursor = botUniforms.uReveal.value >= 0.8 ? "pointer" : "default";
        } else {
          hoverBotTarget = 0;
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

          // Studio hover dim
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
      }

      const hoverEase = hoverBotTarget > botUniforms.uHover.value ? 0.1 : 0.05;
      botUniforms.uHover.value += (hoverBotTarget - botUniforms.uHover.value) * hoverEase;

      // Render: if lens bursting, render background without bot/lens first
      if (lensDisc.visible) {
        botRoot.visible = false;
        lensDisc.visible = false;
        renderer.setRenderTarget(bgTarget);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        botRoot.visible = true;
        lensDisc.visible = true;
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(blinkTimeout);
      window.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      clearTextLayer();
      bgTarget.dispose();
      envRT.dispose();
      chromeMat.dispose();
      simpsonsMat.dispose();
      simpsonsTex.dispose();
      headGeo.dispose();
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

      {/* Bottom SCROLL -> hint */}
      <div
        ref={hintRef}
        className="fixed bottom-[78px] left-1/2 -translate-x-1/2 pointer-events-none z-20 opacity-0"
      >
        <span className="font-sans-custom text-[11px] tracking-[0.22em] uppercase text-[#8a8a88]">
          SCROLL <span className="scroll-arrow-nudge">→</span>
        </span>
      </div>
    </div>
  );
}
