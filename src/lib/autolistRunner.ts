// Mantiene las listas automáticas al día: cada media hora (y al cambiarlas) crea las copias de los próximos 14 días.
import { useEffect, useRef } from 'react';
import { useApp } from './state';
import { fillAutolist } from './autolists';
import type { Post } from './types';

export function useAutolists() {
  const { ready, projects, posts, addPosts, updateProject } = useApp();
  const ref = useRef({ projects, posts });
  ref.current = { projects, posts };
  const sig = projects.map((p) => (p.autolists ?? []).map((l) => `${l.id}:${l.active}:${l.postIds.join(',')}:${l.slots.map((s) => s.day + s.time).join(',')}:${l.filledUntil ?? 0}`).join('|')).join('/');

  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const { projects: list, posts: all } = ref.current;
      const now = Date.now();
      const created: Post[] = [];
      for (const p of list) {
        const lists = p.autolists ?? [];
        if (!lists.some((l) => l.active && (l.filledUntil ?? 0) < now + 13 * 864e5)) continue;
        const next = lists.map((l) => {
          if (!l.active || (l.filledUntil ?? 0) >= now + 13 * 864e5) return l;
          const r = fillAutolist(l, all, now);
          created.push(...r.copies);
          return r.list;
        });
        updateProject(p.id, (cur) => ({ ...cur, autolists: next }));
      }
      if (created.length) addPosts(created);
    };
    const t = window.setTimeout(run, 1500);
    const id = window.setInterval(run, 30 * 60_000);
    return () => { clearTimeout(t); clearInterval(id); };
  }, [ready, sig, addPosts, updateProject]);
}
