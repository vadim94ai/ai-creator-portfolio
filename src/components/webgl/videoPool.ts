import * as THREE from "three";
import { USER_VIDEOS } from "@/data/portfolioData";

export interface PooledVideo {
  src: string;
  video: HTMLVideoElement;
  texture: THREE.VideoTexture | null;
  stillTexture: THREE.CanvasTexture | null;
  ready: boolean;
  aspect: number;
  listeners: Array<() => void>;
}

const pool: Map<string, PooledVideo> = new Map();

function captureStill(video: HTMLVideoElement): THREE.CanvasTexture | null {
  try {
    const w = 480;
    const aspect =
      video.videoWidth && video.videoHeight
        ? video.videoWidth / video.videoHeight
        : 16 / 9;
    const h = Math.round(w / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
  } catch {
    return null;
  }
}

export function getPooledVideo(src: string): PooledVideo {
  const existing = pool.get(src);
  if (existing) return existing;

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";

  const entry: PooledVideo = {
    src,
    video,
    texture: null,
    stillTexture: null,
    ready: false,
    aspect: 16 / 9,
    listeners: [],
  };

  const onReady = () => {
    if (entry.ready) return;
    entry.ready = true;
    if (video.videoWidth && video.videoHeight) {
      entry.aspect = video.videoWidth / video.videoHeight;
    }
    const vTex = new THREE.VideoTexture(video);
    vTex.colorSpace = THREE.SRGBColorSpace;
    vTex.minFilter = THREE.LinearFilter;
    vTex.magFilter = THREE.LinearFilter;
    vTex.generateMipmaps = false;
    entry.texture = vTex;
    entry.stillTexture = captureStill(video);
    entry.listeners.forEach((fn) => fn());
    entry.listeners = [];
  };

  video.addEventListener("loadeddata", onReady, { once: true });
  video.addEventListener("canplay", onReady, { once: true });
  video.src = src;
  video.play().catch(() => {});

  pool.set(src, entry);
  return entry;
}

export function warmupVideoPool() {
  USER_VIDEOS.forEach((v) => {
    getPooledVideo(v.src);
  });
}

export function onPooledVideoReady(entry: PooledVideo, cb: () => void) {
  if (entry.ready) {
    cb();
  } else {
    entry.listeners.push(cb);
  }
}
