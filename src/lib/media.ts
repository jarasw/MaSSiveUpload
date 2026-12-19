import { api, mediaUrlForPath } from './api';
import type { MediaItem } from './types';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const VIDEO_EXT = /\.(mp4|mov|webm|m4v|avi|mkv)$/i;

/** Lee dimensiones, duración y fotograma de un archivo elegido por el usuario. */
export async function fileToMedia(file: File): Promise<MediaItem> {
  const path = api.sys.pathForFile(file);
  const isVideo = file.type.startsWith('video/') || VIDEO_EXT.test(file.name);
  const probeUrl = URL.createObjectURL(file);
  const url = path ? mediaUrlForPath(path) : probeUrl;
  try {
    if (isVideo) {
      const info = await probeVideo(probeUrl);
      return { id: uid(), name: file.name, kind: 'video', path, url, size: file.size, ...info };
    }
    const info = await probeImage(probeUrl);
    return { id: uid(), name: file.name, kind: 'image', path, url, size: file.size, ...info };
  } finally {
    if (path) URL.revokeObjectURL(probeUrl);
  }
}

function probeImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('No se pudo leer la imagen'));
    img.src = url;
  });
}

function probeVideo(url: string): Promise<{ width: number; height: number; duration: number; poster?: string }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'auto';
    v.muted = true;
    v.playsInline = true;
    let done = false;
    const finish = (poster?: string) => {
      if (done) return;
      done = true;
      resolve({ width: v.videoWidth, height: v.videoHeight, duration: v.duration, poster });
      v.removeAttribute('src');
      v.load();
    };
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(1, (v.duration || 2) / 4);
    };
    v.onseeked = () => finish(grabFrame(v));
    v.onerror = () => reject(new Error('No se pudo leer el vídeo (formato no compatible)'));
    setTimeout(() => (v.videoWidth ? finish() : null), 6000);
    v.src = url;
  });
}

function grabFrame(v: HTMLVideoElement, maxW = 480): string | undefined {
  try {
    const scale = Math.min(1, maxW / v.videoWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } catch {
    return undefined;
  }
}

/** Saca un fotograma concreto de un vídeo para usarlo como miniatura. */
export function captureFrame(url: string, time: number, maxW = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'auto';
    v.muted = true;
    v.crossOrigin = 'anonymous';
    v.onloadedmetadata = () => { v.currentTime = Math.min(time, Math.max(0, v.duration - 0.1)); };
    v.onseeked = () => {
      const f = grabFrame(v, maxW);
      if (f) resolve(f); else reject(new Error('No se pudo capturar el fotograma'));
    };
    v.onerror = () => reject(new Error('No se pudo leer el vídeo'));
    v.src = url;
  });
}

export function dataUrlToMedia(dataUrl: string, name: string, width: number, height: number): MediaItem {
  return { id: uid(), name, kind: 'image', path: null, url: dataUrl, width, height, size: Math.round(dataUrl.length * 0.75) };
}

export function imageSize(url: string) {
  return probeImage(url);
}

export function formatBytes(n: number) {
  if (n < 1024) return n + ' B';
  if (n < 1024 ** 2) return (n / 1024).toFixed(0) + ' KB';
  if (n < 1024 ** 3) return (n / 1024 ** 2).toFixed(1) + ' MB';
  return (n / 1024 ** 3).toFixed(2) + ' GB';
}

export function formatDuration(s?: number) {
  if (!s || !isFinite(s)) return '';
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function ratioLabel(w: number, h: number) {
  if (!w || !h) return '';
  const r = w / h;
  const known: [number, string][] = [[1, '1:1'], [0.8, '4:5'], [0.75, '3:4'], [9 / 16, '9:16'], [16 / 9, '16:9'], [1.91, '1.91:1'], [4 / 3, '4:3'], [3, '3:1'], [4, '4:1'], [2 / 3, '2:3'], [3 / 2, '3:2']];
  for (const [v, l] of known) if (Math.abs(r - v) < 0.02) return l;
  return r.toFixed(2) + ':1';
}

/** Cuando se recarga un borrador, las URL temporales (blob:) ya no valen. */
export function refreshMediaUrl(m: MediaItem): MediaItem {
  if (m.path && !m.url.startsWith('media:')) return { ...m, url: mediaUrlForPath(m.path) };
  return m;
}

/** Recorta una imagen (en píxeles de la original) y la guarda como archivo nuevo. */
export async function cropMedia(m: MediaItem, rect: { x: number; y: number; w: number; h: number }, suffix: string): Promise<MediaItem> {
  const blob = await (await fetch(m.url)).blob();
  const bmp = await createImageBitmap(blob);
  // Escala por si las medidas guardadas no coinciden con las reales.
  const kx = bmp.width / (m.width || bmp.width), ky = bmp.height / (m.height || bmp.height);
  const sx = Math.round(rect.x * kx), sy = Math.round(rect.y * ky), sw = Math.round(rect.w * kx), sh = Math.round(rect.h * ky);
  const k = Math.min(1, 4096 / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * k);
  c.height = Math.round(sh * k);
  c.getContext('2d')!.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL('image/jpeg', 0.92);
  const name = m.name.replace(/\.[^.]+$/, '') + `-${suffix}.jpg`;
  const saved = await api.sys.saveImage(dataUrl, name);
  return {
    id: uid(), name, kind: 'image', path: saved?.path ?? null,
    url: saved ? mediaUrlForPath(saved.path) : dataUrl,
    width: c.width, height: c.height, size: saved?.size ?? Math.round(dataUrl.length * 0.75),
  };
}
