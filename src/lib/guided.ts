import { useEffect, useState } from 'react';
import { api, type GuidedJob, type GuidedStatus } from './api';
import type { PlatformId } from '../data/platforms';
import type { MediaItem, Post, Project } from './types';
import { forPlatform, platformText, platformTitle, resolvePostType } from './validate';

/** Redes que permiten texto alternativo en las imágenes. */
export const ALT_NETS: PlatformId[] = ['instagram', 'x', 'linkedin', 'pinterest', 'bluesky', 'threads', 'facebook'];

const paths = (list: MediaItem[]) => list.map((m) => m.path).filter((p): p is string => !!p);

/** Prepara qué archivos y textos se llevan a cada red en la subida guiada. */
export function buildGuidedJob(pid: PlatformId, full: Post, project?: Pick<Project, 'id' | 'name' | 'color'>): GuidedJob {
  const post = forPlatform(pid, full);
  const type = resolvePostType(pid, post).id;
  const text = platformText(pid, post);
  const title = platformTitle(pid, post);
  const images = post.media.filter((m) => m.kind === 'image');
  const video = post.media.filter((m) => m.kind === 'video').slice(0, 1);

  let files: string[] = [];
  let kinds: GuidedJob['kinds'] = 'image';
  let pdfImages: GuidedJob['pdfImages'];
  switch (pid) {
    case 'instagram':
      if (type === 'reel') { files = paths(video); kinds = 'video'; }
      else if (type === 'feed') { files = paths(images.slice(0, 1)); }
      else if (type === 'story') { files = paths(post.media.slice(0, 1)); kinds = post.media[0]?.kind === 'video' ? 'video' : 'image'; }
      else { files = paths(post.media.slice(0, 20)); kinds = post.media.some((m) => m.kind === 'video') ? 'mixed' : 'image'; }
      break;
    case 'tiktok':
      if (type === 'video') { files = paths(video); kinds = 'video'; } else files = paths(images.slice(0, 35));
      break;
    case 'x':
      if (type === 'video') { files = paths(video); kinds = 'video'; } else if (type === 'images') files = paths(images.slice(0, 4));
      break;
    case 'youtube':
      files = paths(video);
      kinds = 'video';
      break;
    case 'bluesky':
      if (type === 'video') { files = paths(video); kinds = 'video'; } else if (type === 'images') files = paths(images.slice(0, 4));
      break;
    case 'threads':
      files = paths(post.media.slice(0, 20));
      kinds = post.media.some((m) => m.kind === 'video') ? (post.media.length > 1 ? 'mixed' : 'video') : 'image';
      break;
    case 'facebook':
      if (type === 'video') { files = paths(video); kinds = 'video'; } else if (type === 'images') files = paths(images.slice(0, 30));
      break;
    case 'pinterest':
      if (type === 'video') { files = paths(video); kinds = 'video'; } else files = paths(images.slice(0, type === 'carousel' ? 5 : 1));
      break;
    case 'linkedin':
      if (type === 'video') { files = paths(video); kinds = 'video'; }
      else if (type === 'images') files = paths(images.slice(0, 20));
      else if (type === 'document') { pdfImages = images.map((m) => ({ path: m.path, url: m.url, width: m.width, height: m.height })); kinds = 'document'; }
      break;
  }

  const fields: GuidedJob['fields'] =
    pid === 'pinterest'
      ? [{ label: 'Título', value: title }, { label: 'Descripción', value: text }]
      : pid === 'youtube'
      ? [{ label: 'Título', value: title }, { label: 'Descripción', value: text }, ...(post.tags.length ? [{ label: 'Etiquetas', value: post.tags.join(', ') }] : [])]
      : pid === 'tiktok' && type === 'photo' && title
        ? [{ label: 'Título', value: title }, { label: 'Descripción', value: text }]
        : [{ label: 'Texto', value: text }];

  // Extras para copiar en la ventana guiada: enlace del pin, primer comentario y textos alternativos.
  const o = full.overrides[pid] ?? {};
  if (pid === 'pinterest' && o.link) fields.push({ label: 'Enlace', value: o.link });
  if (ALT_NETS.includes(pid)) {
    const used = kinds === 'video' ? [] : post.media.filter((m) => m.kind === 'image' && m.alt?.trim());
    used.forEach((m, i) => fields.push({ label: used.length > 1 ? `Texto alternativo ${i + 1}` : 'Texto alternativo', value: m.alt!.trim() }));
  }
  if (o.firstComment?.trim()) fields.push({ label: pid === 'x' || pid === 'threads' || pid === 'bluesky' ? 'Respuesta' : 'Primer comentario', value: o.firstComment.trim() });

  const projectId = post.projectId ?? project?.id ?? 'default';
  return { platform: pid, postId: post.id, projectId, projectName: project?.name, projectColor: project?.color, text, fields, files, pdfImages, kinds };
}

/** Abre la red con la sesión del proyecto de la publicación (nunca con la de otro proyecto). */
export async function openGuided(pid: PlatformId, post: Post, project?: Pick<Project, 'id' | 'name' | 'color'>) {
  const job = buildGuidedJob(pid, post, project);
  // El texto principal queda en el portapapeles: solo hay que pulsar Ctrl+V.
  await api.sys.copy(pid === 'youtube' ? job.fields[0].value : job.text);
  return api.guided.open(job);
}

/** Estado en vivo de cada ventana de subida guiada (clave: postId:red). */
export function useGuidedStatus() {
  const [map, setMap] = useState<Record<string, GuidedStatus>>({});
  useEffect(() => api.guided.onStatus((s) => setMap((m) => ({ ...m, [`${s.postId}:${s.platform}`]: s }))), []);
  return map;
}
