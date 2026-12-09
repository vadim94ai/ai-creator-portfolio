import * as THREE from "three";

export interface PooledVideo {
  src: string;
  poster?: string;
  video: HTMLVideoElement;
  texture: THREE.VideoTexture | null;
  stillTexture: THREE.Texture | null;
  ready: boolean;
  stillReady: boolean;
  aspect: number;
  listeners: Array<() => void>;
  stillListeners: Array<() => void>;
}

const pool: Map<string, PooledVideo> = new Map();
const texLoader = new THREE.TextureLoader();

export function getPooledVideo(src: string, poster?: string, autoPlay = false): PooledVideo {
  const existing = pool.get(src);
  if (existing) {
    if (autoPlay && existing.video.paused) {
      existing.video.play().catch(() => {});
    }
    return existing;
  }

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = autoPlay ? "auto" : "metadata";

  const entry: PooledVideo = {
    src,
    poster,
    video,
    texture: null,
    stillTexture: null,
    ready: false,
    stillReady: false,
    aspect: 16 / 9,
    listeners: [],
    stillListeners: [],
  };

  // Load real local .webp poster immediately for crisp instant preview
  if (poster) {
    texLoader.load(poster, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      if (tex.image && tex.image.width && tex.image.height) {
        entry.aspect = tex.image.width / tex.image.height;
      }
      entry.stillTexture = tex;
      entry.stillReady = true;
      entry.stillListeners.forEach((fn) => fn());
      entry.stillListeners = [];
    });
  }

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
    entry.listeners.forEach((fn) => fn());
    entry.listeners = [];
  };

  video.addEventListener("loadeddata", onReady, { once: true });
  video.addEventListener("canplay", onReady, { once: true });
  video.src = src;
  if (autoPlay) {
    video.play().catch(() => {});
  }

  pool.set(src, entry);
  return entry;
}

export function onPooledVideoReady(entry: PooledVideo, cb: () => void) {
  if (entry.ready) cb();
  else entry.listeners.push(cb);
}

export function onPooledStillReady(entry: PooledVideo, cb: () => void) {
  if (entry.stillReady) cb();
  else entry.stillListeners.push(cb);
}
