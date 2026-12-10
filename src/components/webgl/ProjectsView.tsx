"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { PROJECTS_ITEMS, type ProjectItem } from "@/data/portfolioData";
import {
  activatePooledVideo,
  getPooledVideo,
  onPooledStillReady,
  onPooledVideoReady,
  pauseAllPooledVideos,
  pausePooledVideo,
  type PooledVideo,
} from "./videoPool";

interface ProjectsViewProps {
  active: boolean;
}

const TILE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TILE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uTex2;
uniform float uMix;
uniform float uReveal;
uniform float uOpacity;
uniform float uTime;

void main() {
  float sweep = fract(uTime * 0.6);
  float band = smoothstep(0.18, 0.0, abs((vUv.x + vUv.y) * 0.5 - sweep)) * 0.035;
  vec3 skel = vec3(0.085 + band);

  vec3 c1 = texture2D(uTex, vUv).rgb;
  vec3 c2 = texture2D(uTex2, vUv).rgb;
  vec3 media = mix(c1, c2, uMix);
  vec3 col = mix(skel, media, uReveal);
  gl_FragColor = vec4(col, uOpacity);
}
`;

const CHIP_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uTex2;
uniform sampler2D uLabelTex;
uniform float uMix;
uniform float uReveal;
uniform float uOpacity;
uniform vec2 uTileSize;
uniform vec2 uChipSize;
uniform vec2 uChipOffset;

void main() {
  // Rounded rect SDF (4px radius)
  vec2 p = (vUv - 0.5) * uChipSize;
  vec2 b = uChipSize * 0.5 - vec2(4.0);
  vec2 q = abs(p) - b;
  float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 4.0;
  float mask = 1.0 - smoothstep(-0.75, 0.75, dist);
  if (mask <= 0.001) discard;

  // Map chip UV to underlying tile UV
  vec2 tilePx = uChipOffset + vec2(vUv.x * uChipSize.x, (1.0 - vUv.y) * uChipSize.y);
  vec2 baseUv = vec2(tilePx.x / uTileSize.x, 1.0 - tilePx.y / uTileSize.y);

  // 32-tap golden-angle spiral blur (radius 40px)
  vec3 acc = vec3(0.0);
  float radius = 40.0;
  float goldenAngle = 2.39996323;
  for (int i = 0; i < 32; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 32.0) * radius;
    float a = fi * goldenAngle;
    vec2 off = vec2(cos(a), sin(a)) * r / uTileSize;
    vec2 suv = clamp(baseUv + off, 0.001, 0.999);
    vec3 s1 = texture2D(uTex, suv).rgb;
    vec3 s2 = texture2D(uTex2, suv).rgb;
    acc += mix(s1, s2, uMix);
  }
  acc /= 32.0;
  vec3 bg = mix(vec3(0.085), acc, uReveal);
  bg = mix(bg, vec3(0.05), 0.45);

  vec4 lbl = texture2D(uLabelTex, vUv);
  vec3 finalCol = mix(bg, lbl.rgb, lbl.a);
  gl_FragColor = vec4(finalCol, mask * uOpacity);
}
`;

const POST_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;

vec3 linearToSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

void main() {
  float band = 0.08;
  float t = 0.0;
  float dir = 0.0;
  if (vUv.y > 1.0 - band) {
    t = (vUv.y - (1.0 - band)) / band;
    dir = -1.0; // push toward inner edge (down)
  } else if (vUv.y < band) {
    t = (band - vUv.y) / band;
    dir = 1.0; // push toward inner edge (up)
  }

  vec3 col = vec3(0.0);
  if (t > 0.0001) {
    float sag = 1.0 - sqrt(max(0.0, 1.0 - t * t));
    float distortion = sag * band;
    vec2 baseUv = vec2(vUv.x, clamp(vUv.y + dir * distortion, 0.001, 0.999));

    vec3 sum = vec3(0.0);
    vec3 wSum = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      float st = float(i) / 15.0;
      float spreadY = (st - 0.5) * 0.01 * distortion * 30.0;
      vec2 suv = vec2(baseUv.x, clamp(baseUv.y + spreadY, 0.001, 0.999));
      vec3 s = texture2D(tDiffuse, suv).rgb;
      vec3 w = vec3(
        smoothstep(0.8, 0.2, st),
        smoothstep(0.0, 0.5, st) * smoothstep(1.0, 0.5, st),
        smoothstep(0.2, 0.8, st)
      );
      sum += s * w;
      wSum += w;
    }
    col = sum / max(wSum, vec3(0.0001));
  } else {
    col = texture2D(tDiffuse, vUv).rgb;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

interface TileEntry {
  item: ProjectItem;
  index: number;
  col: number;
  row: number;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  chipMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  labelMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  tileUniforms: Record<string, THREE.IUniform>;
  chipUniforms: Record<string, THREE.IUniform>;
  chipW: number;
  chipH: number;
  baseY: number;
  tileX: number;
  tileW: number;
  tileH: number;
  enterYOffset: number;
  enterOpacity: number;
  loaded: boolean;
  pooled: PooledVideo | null;
  videoTex: THREE.VideoTexture | null;
  stillTex: THREE.Texture | null;
  playing: boolean;
}

export default function ProjectsView({ active }: ProjectsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxInnerRef = useRef<HTMLDivElement>(null);
  const lightboxVideoRef = useRef<HTMLVideoElement>(null);

  const activeRef = useRef(active);
  activeRef.current = active;

  const [lightboxItem, setLightboxItem] = useState<ProjectItem | null>(null);

  const closeLightbox = () => {
    if (!lightboxItem) return;
    if (lightboxVideoRef.current) {
      lightboxVideoRef.current.pause();
      lightboxVideoRef.current.removeAttribute("src");
      lightboxVideoRef.current.load();
    }
    if (lightboxRef.current) {
      gsap.to(lightboxRef.current, {
        opacity: 0,
        duration: 0.3,
        ease: "power2.in",
        onComplete: () => setLightboxItem(null),
      });
    } else {
      setLightboxItem(null);
    }
  };

  useEffect(() => {
    if (!lightboxItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
    };
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => {
      if (lightboxRef.current) {
        gsap.fromTo(
          lightboxRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.45, ease: "power2.out" }
        );
      }
      if (lightboxInnerRef.current) {
        gsap.fromTo(
          lightboxInnerRef.current,
          { scale: 0.94, y: 20, opacity: 0 },
          { scale: 1, y: 0, opacity: 1, duration: 0.9, ease: "expo.out" }
        );
      }
    });
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxItem]);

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
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0c0d);

    const camera = new THREE.PerspectiveCamera(35, width / height, 1, 10000);
    const updateCamera = () => {
      camera.aspect = width / height;
      const camZ = height / 2 / Math.tan((17.5 * Math.PI) / 180);
      camera.position.set(width / 2, -height / 2, camZ);
      camera.lookAt(width / 2, -height / 2, 0);
      camera.updateProjectionMatrix();
    };
    updateCamera();

    // Render target + fullscreen glass-lens post pass (UnsignedByteType for universal WebGL compatibility)
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.UnsignedByteType,
      }
    );
    const postScene = new THREE.Scene();
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: { tDiffuse: { value: rt.texture } },
      depthTest: false,
      depthWrite: false,
    });
    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    postScene.add(postQuad);

    const contentGroup = new THREE.Group();
    scene.add(contentGroup);

    const getFonts = () => {
      const style = getComputedStyle(document.documentElement);
      const sans = style.getPropertyValue("--sans").trim() || "sans-serif";
      const serif = style.getPropertyValue("--serif").trim() || "serif";
      return { sans, serif };
    };

    // Placeholder 1x1 dark texture
    const blankData = new Uint8Array([22, 22, 24, 255]);
    const blankTex = new THREE.DataTexture(blankData, 1, 1);
    blankTex.needsUpdate = true;

    // Headline canvas mesh with scramble reveal
    const headCanvas = document.createElement("canvas");
    const headCtx = headCanvas.getContext("2d", { willReadFrequently: true });
    const headTex = new THREE.CanvasTexture(headCanvas);
    headTex.minFilter = THREE.LinearFilter;
    headTex.magFilter = THREE.LinearFilter;
    const headMat = new THREE.MeshBasicMaterial({
      map: headTex,
      transparent: true,
      opacity: reduced ? 1 : 0,
      depthWrite: false,
    });
    const headMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), headMat);
    contentGroup.add(headMesh);

    const headPart1 = "Избранные работы — ";
    const headPart2 = "Motion и ИИ-визуал";
    const glyphs = [".", ":", "·", ",", ";", "_"];
    const fullHeadText = headPart1 + headPart2;
    const charSeeds = Array.from(fullHeadText).map(() => Math.random());
    const scrambleState = { progress: reduced ? 1 : 0 };

    const scrambleString = (str: string, offset: number, progress: number) => {
      if (progress >= 1) return str;
      let out = "";
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === " ") {
          out += " ";
          continue;
        }
        const pos = (offset + i) / fullHeadText.length;
        const threshold = 0.7 * pos + 0.3 * charSeeds[offset + i];
        if (progress >= threshold) {
          out += ch;
        } else {
          out += glyphs[Math.floor((progress * 37 + i * 7) % glyphs.length)];
        }
      }
      return out;
    };

    const drawHeadline = () => {
      if (!headCtx) return;
      const { sans, serif } = getFonts();
      const isPhone = width <= 640;
      const cw = Math.min(width - 16, 800);
      const ch = isPhone ? 64 : 40;
      headCanvas.width = Math.ceil(cw * dpr);
      headCanvas.height = Math.ceil(ch * dpr);
      headCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      headCtx.clearRect(0, 0, cw, ch);

      const s1 = scrambleString(headPart1, 0, scrambleState.progress);
      const s2 = scrambleString(headPart2, headPart1.length, scrambleState.progress);

      headCtx.fillStyle = "#ededeb";
      headCtx.textBaseline = "middle";

      if (isPhone) {
        headCtx.textAlign = "center";
        headCtx.font = `500 16px ${sans}`;
        headCtx.fillText(s1.trim(), cw / 2, ch / 2 - 10);
        headCtx.font = `400 17px ${serif}`;
        headCtx.fillText(s2, cw / 2, ch / 2 + 10);
      } else {
        headCtx.textAlign = "left";
        headCtx.font = `500 16px ${sans}`;
        const w1 = headCtx.measureText(s1).width;
        headCtx.font = `400 17px ${serif}`;
        const w2 = headCtx.measureText(s2).width;
        const startX = (cw - (w1 + w2)) / 2;
        headCtx.font = `500 16px ${sans}`;
        headCtx.fillText(s1, startX, ch / 2);
        headCtx.font = `400 17px ${serif}`;
        headCtx.fillText(s2, startX + w1, ch / 2);
      }

      headMesh.scale.set(cw, ch, 1);
      headMesh.position.set(width / 2, -200, 0);
      headTex.needsUpdate = true;
    };

    // Footer canvas mesh
    const footCanvas = document.createElement("canvas");
    const footCtx = footCanvas.getContext("2d", { willReadFrequently: true });
    const footTex = new THREE.CanvasTexture(footCanvas);
    footTex.minFilter = THREE.LinearFilter;
    footTex.magFilter = THREE.LinearFilter;
    const footMat = new THREE.MeshBasicMaterial({
      map: footTex,
      transparent: true,
      depthWrite: false,
    });
    const footMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), footMat);
    contentGroup.add(footMesh);

    const drawFooter = (yPos: number) => {
      if (!footCtx) return;
      const { serif } = getFonts();
      const isPhone = width <= 640;
      const cw = width - 16;
      const ch = 36;
      footCanvas.width = Math.ceil(cw * dpr);
      footCanvas.height = Math.ceil(ch * dpr);
      footCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      footCtx.clearRect(0, 0, cw, ch);
      footCtx.font = `400 13px ${serif}`;
      footCtx.fillStyle = "#8a8a88";
      footCtx.textBaseline = "middle";
      if (isPhone) {
        footCtx.textAlign = "left";
        footCtx.fillText("Вадим Спирин", 0, ch / 2);
        footCtx.textAlign = "right";
        footCtx.fillText("Индекс работ 2026", cw, ch / 2);
      } else {
        footCtx.textAlign = "center";
        footCtx.fillText("Вадим Спирин — Индекс работ 2026", cw / 2, ch / 2);
      }
      footMesh.scale.set(cw, ch, 1);
      footMesh.position.set(width / 2, -yPos, 0);
      footTex.needsUpdate = true;
    };

    const makeChipLabelTex = (text: string) => {
      const { sans } = getFonts();
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      let w = 100;
      const h = 24;
      if (ctx) {
        ctx.font = `500 12px ${sans}`;
        w = Math.ceil(ctx.measureText(text).width) + 16;
        c.width = Math.ceil(w * dpr);
        c.height = Math.ceil(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = `500 12px ${sans}`;
        ctx.fillStyle = "#ededeb";
        ctx.textBaseline = "middle";
        ctx.fillText(text, 8, h / 2 + 1);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return { tex, w, h };
    };

    const makeTitleLabelTex = (title: string, sub: string, maxW: number) => {
      const { sans, serif } = getFonts();
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      const h = 42;
      const w = Math.max(120, Math.floor(maxW));
      c.width = Math.ceil(w * dpr);
      c.height = Math.ceil(h * dpr);
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.font = `500 12px ${sans}`;
        ctx.fillStyle = "#ededeb";
        ctx.textBaseline = "top";
        ctx.fillText(title, 0, 0);
        ctx.font = `400 13px ${serif}`;
        ctx.fillStyle = "#8a8a88";
        ctx.fillText(sub, 0, 18);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return { tex, w, h };
    };

    // Build tiles
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const tiles: TileEntry[] = [];
    let pageHeight = height;

    for (let i = 0; i < PROJECTS_ITEMS.length; i++) {
      const item = PROJECTS_ITEMS[i];
      const chipText = `${String(item.id).padStart(2, "0")}  ${item.category}`;
      const chipLabel = makeChipLabelTex(chipText);

      const tileUniforms: Record<string, THREE.IUniform> = {
        uTex: { value: blankTex },
        uTex2: { value: blankTex },
        uMix: { value: 0 },
        uReveal: { value: 0 },
        uOpacity: { value: reduced ? 1 : 0 },
        uTime: { value: 0 },
      };

      const tileMat = new THREE.ShaderMaterial({
        vertexShader: TILE_VERT,
        fragmentShader: TILE_FRAG,
        uniforms: tileUniforms,
        transparent: true,
      });
      const mesh = new THREE.Mesh(planeGeo, tileMat);
      contentGroup.add(mesh);

      const chipUniforms: Record<string, THREE.IUniform> = {
        uTex: { value: blankTex },
        uTex2: { value: blankTex },
        uLabelTex: { value: chipLabel.tex },
        uMix: { value: 0 },
        uReveal: { value: 0 },
        uOpacity: { value: reduced ? 1 : 0 },
        uTileSize: { value: new THREE.Vector2(400, 225) },
        uChipSize: { value: new THREE.Vector2(chipLabel.w, chipLabel.h) },
        uChipOffset: { value: new THREE.Vector2(8, 8) },
      };
      const chipMat = new THREE.ShaderMaterial({
        vertexShader: TILE_VERT,
        fragmentShader: CHIP_FRAG,
        uniforms: chipUniforms,
        transparent: true,
        depthWrite: false,
      });
      const chipMesh = new THREE.Mesh(planeGeo, chipMat);
      chipMesh.position.z = 1;
      contentGroup.add(chipMesh);

      const titleLabel = makeTitleLabelTex(item.title, `${item.category}, ${item.year}`, 300);
      const labelMat = new THREE.MeshBasicMaterial({
        map: titleLabel.tex,
        transparent: true,
        opacity: reduced ? 1 : 0,
        depthWrite: false,
      });
      const labelMesh = new THREE.Mesh(planeGeo, labelMat);
      labelMesh.position.z = 1;
      contentGroup.add(labelMesh);

      tiles.push({
        item,
        index: i,
        col: 0,
        row: 0,
        mesh,
        chipMesh,
        labelMesh,
        tileUniforms,
        chipUniforms,
        chipW: chipLabel.w,
        chipH: chipLabel.h,
        baseY: 0,
        tileX: 0,
        tileW: 0,
        tileH: 0,
        enterYOffset: reduced ? 0 : 60,
        enterOpacity: reduced ? 1 : 0,
        loaded: false,
        pooled: null,
        videoTex: null,
        stillTex: null,
        playing: false,
      });
    }

    const layoutGrid = () => {
      const cols = width > 1024 ? 3 : width > 640 ? 2 : 1;
      const pad = width > 640 ? 16 : 12;
      const colGap = width > 640 ? 14 : 10;
      const rowGap = 44;
      const maxContainerW = Math.min(width, 1440);
      const startX = (width - maxContainerW) / 2 + pad;
      const tileW = (maxContainerW - pad * 2 - colGap * (cols - 1)) / cols;
      const labelBlockH = 12 + 38;
      const startY = 200 + 80;

      // Balanced editorial masonry: place each tile in the shortest column
      // with its exact native aspect ratio (16:9 horizontal vs 9:16 vertical)
      const colBottom = new Array<number>(cols).fill(startY);
      const colCount = new Array<number>(cols).fill(0);

      pauseAllPooledVideos();
      tiles.forEach((t) => {
        // Pick shortest column
        let bestCol = 0;
        for (let c = 1; c < cols; c++) {
          if (colBottom[c] < colBottom[bestCol]) bestCol = c;
        }

        const isVertical = t.item.format === "9:16";
        const tileH = isVertical ? (tileW * 16) / 9 : (tileW * 9) / 16;

        t.col = bestCol;
        t.row = colCount[bestCol];
        t.tileW = tileW;
        t.tileH = tileH;

        const left = startX + bestCol * (tileW + colGap);
        const top = colBottom[bestCol];
        t.tileX = left + tileW / 2;
        t.baseY = top + tileH / 2;

        colBottom[bestCol] = top + tileH + labelBlockH + rowGap;
        colCount[bestCol] += 1;

        t.mesh.scale.set(tileW, tileH, 1);
        t.chipMesh.scale.set(t.chipW, t.chipH, 1);
        t.chipUniforms.uTileSize.value.set(tileW, tileH);

        // Redraw label texture for width
        const oldMap = t.labelMesh.material.map;
        const tl = makeTitleLabelTex(t.item.title, `${t.item.category}, ${t.item.year}`, tileW);
        t.labelMesh.material.map = tl.tex;
        t.labelMesh.material.needsUpdate = true;
        oldMap?.dispose();
        t.labelMesh.scale.set(tl.w, tl.h, 1);
      });

      const lastBottom = Math.max(...colBottom) - rowGap;
      const footerY = lastBottom + 200;
      drawFooter(footerY);
      pageHeight = footerY + 110;
      drawHeadline();
    };

    layoutGrid();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        layoutGrid();
      });
    }

    // Entrance animations
    if (!reduced) {
      gsap.to(headMat, { opacity: 1, duration: 0.3, ease: "power2.out" });
      gsap.to(scrambleState, {
        progress: 1,
        duration: 1.1,
        ease: "power2.out",
        onUpdate: drawHeadline,
      });

      pauseAllPooledVideos();
      tiles.forEach((t) => {
        const delay = 0.35 + t.col * 0.08 + t.row * 0.06;
        gsap.to(t, {
          enterOpacity: 1,
          duration: 0.9,
          delay,
          ease: "power2.out",
        });
        gsap.to(t, {
          enterYOffset: 0,
          duration: 1.2,
          delay,
          ease: "expo.out",
        });
      });
    }

    // Scroll state
    let targetScroll = 0;
    let currentScroll = 0;
    let touchVel = 0;
    let isTouchDragging = false;
    let lastTouchY = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let scrollHintHidden = false;

    const hideScrollHint = () => {
      if (scrollHintHidden || !scrollHintRef.current) return;
      scrollHintHidden = true;
      gsap.to(scrollHintRef.current, { opacity: 0, duration: 0.45, ease: "power2.out" });
    };

    if (scrollHintRef.current) {
      gsap.fromTo(
        scrollHintRef.current,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.8, delay: 0.7, ease: "expo.out" }
      );
    }

    // Hover & bubble
    let hoveredTile: TileEntry | null = null;
    const quickBubbleX = bubbleRef.current
      ? gsap.quickTo(bubbleRef.current, "x", { duration: 0.5, ease: "power3.out" })
      : null;
    const quickBubbleY = bubbleRef.current
      ? gsap.quickTo(bubbleRef.current, "y", { duration: 0.5, ease: "power3.out" })
      : null;

    const showBubble = (show: boolean) => {
      if (!bubbleRef.current) return;
      gsap.to(bubbleRef.current, {
        scale: show ? 1 : 0.6,
        opacity: show ? 1 : 0,
        duration: show ? 0.75 : 0.6,
        ease: "power4.out",
        overwrite: "auto",
      });
    };

    const setTilePlaying = (t: TileEntry, play: boolean) => {
      if (t.playing === play) return;
      t.playing = play;
      if (play && t.pooled) {
        activatePooledVideo(t.pooled);
        if (t.pooled.texture) {
          gsap.to(t.tileUniforms.uMix, { value: 1, duration: 0.45, ease: "power2.out" });
          gsap.to(t.chipUniforms.uMix, { value: 1, duration: 0.45, ease: "power2.out" });
        }
      } else {
        gsap.to(t.tileUniforms.uMix, {
          value: 0,
          duration: 0.45,
          ease: "power2.out",
          onComplete: () => {
            if (!t.playing && t.pooled) pausePooledVideo(t.pooled);
          },
        });
        gsap.to(t.chipUniforms.uMix, { value: 0, duration: 0.45, ease: "power2.out" });
      }
    };

    const loadTileMedia = (t: TileEntry) => {
      if (t.loaded) return;
      t.loaded = true;

      const pooled = getPooledVideo(t.item.videoSrc, t.item.poster);
      t.pooled = pooled;

      onPooledStillReady(pooled, () => {
        if (pooled.stillTexture) {
          t.stillTex = pooled.stillTexture;
          t.tileUniforms.uTex.value = pooled.stillTexture;
          t.chipUniforms.uTex.value = pooled.stillTexture;
          gsap.to(t.tileUniforms.uReveal, { value: 1, duration: 0.8, ease: "power2.out" });
          gsap.to(t.chipUniforms.uReveal, { value: 1, duration: 0.8, ease: "power2.out" });
        }
      });

      onPooledVideoReady(pooled, () => {
        const still = pooled.stillTexture || pooled.texture || blankTex;
        const vidTex = pooled.texture || still;
        t.stillTex = still;
        t.videoTex = pooled.texture;
        t.tileUniforms.uTex.value = still;
        t.tileUniforms.uTex2.value = vidTex;
        t.chipUniforms.uTex.value = still;
        t.chipUniforms.uTex2.value = vidTex;
        if (t.playing) {
          gsap.to(t.tileUniforms.uMix, { value: 1, duration: 0.45, ease: "power2.out" });
          gsap.to(t.chipUniforms.uMix, { value: 1, duration: 0.45, ease: "power2.out" });
        }
        if (t.tileUniforms.uReveal.value < 0.01) {
          gsap.to(t.tileUniforms.uReveal, { value: 1, duration: 0.8, ease: "power2.out" });
          gsap.to(t.chipUniforms.uReveal, { value: 1, duration: 0.8, ease: "power2.out" });
        }
      });
    };

    const pickTileAt = (clientX: number, clientY: number): TileEntry | null => {
      const pageY = clientY + currentScroll;
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        const halfW = t.tileW / 2;
        const halfH = t.tileH / 2;
        if (
          clientX >= t.tileX - halfW &&
          clientX <= t.tileX + halfW &&
          pageY >= t.baseY - halfH &&
          pageY <= t.baseY + halfH
        ) {
          return t;
        }
      }
      return null;
    };

    const onWheel = (e: WheelEvent) => {
      if (!activeRef.current) return;
      const maxScroll = Math.max(0, pageHeight - height);
      targetScroll = Math.max(0, Math.min(maxScroll, targetScroll + e.deltaY));
      if (targetScroll > 40) hideScrollHint();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!activeRef.current) return;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      if (e.pointerType === "touch") {
        isTouchDragging = true;
        lastTouchY = e.clientY;
        touchVel = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!activeRef.current) return;
      if (isTouchDragging && e.pointerType === "touch") {
        const dy = lastTouchY - e.clientY;
        touchVel = dy;
        const maxScroll = Math.max(0, pageHeight - height);
        targetScroll = Math.max(0, Math.min(maxScroll, targetScroll + dy));
        if (targetScroll > 40) hideScrollHint();
        lastTouchY = e.clientY;
        return;
      }

      if (quickBubbleX && quickBubbleY) {
        quickBubbleX(e.clientX - 32);
        quickBubbleY(e.clientY - 32);
      }

      if (!isTouch && width > 1024) {
        const hit = pickTileAt(e.clientX, e.clientY);
        if (hit !== hoveredTile) {
          if (hoveredTile) setTilePlaying(hoveredTile, false);
          hoveredTile = hit;
          if (hoveredTile) {
            setTilePlaying(hoveredTile, true);
            showBubble(true);
            renderer.domElement.style.cursor = "pointer";
          } else {
            showBubble(false);
            renderer.domElement.style.cursor = "default";
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!activeRef.current) return;
      isTouchDragging = false;
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved < 8) {
        const hit = pickTileAt(e.clientX, e.clientY);
        if (hit) {
          setLightboxItem(hit.item);
        }
      }
    };

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      renderer.setSize(width, height);
      rt.setSize(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr)));
      updateCamera();
      layoutGrid();
    };

    renderer.domElement.addEventListener("wheel", onWheel, { passive: true });
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const clock = new THREE.Clock();

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (!activeRef.current) return;

      const elapsed = clock.getElapsedTime();
      const maxScroll = Math.max(0, pageHeight - height);

      if (!isTouchDragging && Math.abs(touchVel) > 0.1) {
        targetScroll = Math.max(0, Math.min(maxScroll, targetScroll + touchVel));
        touchVel *= 0.95;
      }

      currentScroll += (targetScroll - currentScroll) * 0.12;
      contentGroup.position.y = currentScroll;

      // Lazy load & position tiles
      let closestCenterTile: TileEntry | null = null;
      let closestDist = Infinity;
      const viewCenterY = currentScroll + height / 2;

      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        t.tileUniforms.uTime.value = elapsed;
        t.tileUniforms.uOpacity.value = t.enterOpacity;
        t.chipUniforms.uOpacity.value = t.enterOpacity;
        t.labelMesh.material.opacity = t.enterOpacity;

        const yPos = -(t.baseY + t.enterYOffset);
        t.mesh.position.set(t.tileX, yPos, 0);

        const chipLeft = t.tileX - t.tileW / 2 + 8 + t.chipW / 2;
        const chipTop = -(t.baseY - t.tileH / 2 + 8 + t.chipH / 2 + t.enterYOffset);
        t.chipMesh.position.set(chipLeft, chipTop, 1);

        const lblX = t.tileX - t.tileW / 2 + t.labelMesh.scale.x / 2;
        const lblY = -(t.baseY + t.tileH / 2 + 12 + t.labelMesh.scale.y / 2 + t.enterYOffset);
        t.labelMesh.position.set(lblX, lblY, 1);

        // Within 1.6 viewports below or 0.6 above
        const relY = t.baseY - currentScroll;
        if (!t.loaded && relY > -height * 0.6 && relY < height * 2.6) {
          loadTileMedia(t);
        }

        if (isTouch || width <= 1024) {
          const d = Math.abs(t.baseY - viewCenterY);
          if (d < closestDist) {
            closestDist = d;
            closestCenterTile = t;
          }
        }
      }

      if (isTouch || width <= 1024) {
        pauseAllPooledVideos();
      tiles.forEach((t) => {
          setTilePlaying(t, t === closestCenterTile);
        });
      }

      // Render into MSAA target, then glass-lens post pass
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      pauseAllPooledVideos();
      tiles.forEach((t) => {
        t.mesh.material.dispose();
        t.chipMesh.material.dispose();
        t.labelMesh.material.map?.dispose();
        t.labelMesh.material.dispose();
      });
      planeGeo.dispose();
      headTex.dispose();
      headMat.dispose();
      footTex.dispose();
      footMat.dispose();
      blankTex.dispose();
      rt.dispose();
      postMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Bottom scroll hint */}
      <div
        ref={scrollHintRef}
        className="fixed bottom-[76px] left-1/2 -translate-x-1/2 pointer-events-none z-20 opacity-0 whitespace-nowrap"
      >
        <div className="px-3.5 py-1.5 rounded-full bg-[#1c1c1e]/75 border border-white/[0.08] backdrop-blur-md">
          <span className="font-sans-custom text-[10px] tracking-[0.14em] uppercase text-[#ededeb]/80">
            Листай вниз ↓ · Нажми на ролик
          </span>
        </div>
      </div>

      {/* 64px round View cursor bubble */}
      <div
        ref={bubbleRef}
        className="fixed top-0 left-0 w-[64px] h-[64px] rounded-full bg-[#ededeb]/[0.94] text-[#0c0c0d] flex items-center justify-center font-serif-custom italic text-[16px] pointer-events-none z-40 opacity-0 scale-[0.6]"
      >
        View
      </div>

      {/* Lightbox */}
      {lightboxItem && (
        <div
          ref={lightboxRef}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeLightbox();
          }}
          className="fixed inset-0 z-50 bg-[#080809]/[0.86] backdrop-blur-[14px] flex items-center justify-center p-4 md:p-8 opacity-0"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
        >
          <div
            ref={lightboxInnerRef}
            className={`flex flex-col gap-5 ${
              lightboxItem.format === "9:16" ? "w-full max-w-[460px]" : "w-full max-w-[1100px]"
            }`}
          >
            <div
              className={`rounded-[6px] overflow-hidden bg-[#141416] mx-auto ${
                lightboxItem.format === "9:16"
                  ? "h-[72vh] aspect-[9/16] max-w-full"
                  : "w-full max-h-[70vh] aspect-video"
              }`}
            >
              <video
                ref={lightboxVideoRef}
                src={lightboxItem.videoSrc}
                poster={lightboxItem.poster}
                autoPlay
                muted
                loop
                playsInline
                controls
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div>
                <div className="flex items-baseline gap-3 mb-2">
                  <h2 className="font-sans-custom font-medium text-[15px] text-[#ededeb]">
                    {lightboxItem.title}
                  </h2>
                  <span className="font-serif-custom text-[15px] text-[#8a8a88]">
                    {lightboxItem.category}, {lightboxItem.year}
                  </span>
                </div>
                <p className="font-serif-custom text-[17px] leading-[1.35] text-[#cfcfcc] max-w-[54ch]">
                  {lightboxItem.description}
                </p>
              </div>

              <button
                type="button"
                onClick={closeLightbox}
                className="self-start h-[28px] px-3.5 rounded-[5px] bg-[#1c1c1e] hover:bg-[#262628] text-[#ededeb] font-sans-custom text-[12px] border border-white/[0.06] cursor-pointer transition-colors"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
