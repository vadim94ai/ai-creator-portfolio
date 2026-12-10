import * as THREE from "three";

export interface PooledVideo {
  src: string;
  poster?: string;
  video: HTMLVideoElement | null;
  texture: THREE.VideoTexture | null;
  stillTexture: THREE.Texture | null;
  videoRequested: boolean;
  ready: boolean;
  stillReady: boolean;
  aspect: number;
  listeners: Array<() => void>;
  stillListeners: Array<() => void>;
}

const pool: Map<string, PooledVideo> = new Map();
const texLoader = new THREE.TextureLoader();

/**
 * Loads ONLY the lightweight .webp poster initially so we NEVER saturate
 * the browser's concurrent media connection pool.
 * Call `activatePooledVideo(entry)` on hover/click to stream the .mp4 on demand.
 */
export function getPooledVideo(src: string, poster?: string): PooledVideo {
  const existing = pool.get(src);
  if (existing) return existing;

  const entry: PooledVideo = {
    src,
    poster,
    video: null,
    texture: null,
    stillTexture: null,
    videoRequested: false,
    ready: false,
    stillReady: false,
    aspect: 16 / 9,
    listeners: [],
    stillListeners: [],
  };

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

  pool.set(src, entry);
  return entry;
}

export function activatePooledVideo(entry: PooledVideo) {
  if (!entry.videoRequested) {
    entry.videoRequested = true;
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.preload = "auto";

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
    video.src = entry.src;
    entry.video = video;
  }
  entry.video?.play().catch(() => {});
}

export function pausePooledVideo(entry: PooledVideo) {
  entry.video?.pause();
}

export function pauseAllPooledVideos() {
  pool.forEach((entry) => {
    entry.video?.pause();
  });
}

export function onPooledVideoReady(entry: PooledVideo, cb: () => void) {
  if (entry.ready) cb();
  else entry.listeners.push(cb);
}

export function onPooledStillReady(entry: PooledVideo, cb: () => void) {
  if (entry.stillReady) cb();
  else entry.stillListeners.push(cb);
}
