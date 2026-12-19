// Estado de las actualizaciones automáticas (electron/updater.cjs), compartido por el aviso y Ajustes.
import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';

export interface UpdateStatus {
  state: 'idle' | 'dev' | 'off' | 'checking' | 'latest' | 'downloading' | 'ready' | 'error';
  current?: string;
  version?: string;
  percent?: number;
  notes?: string;
  error?: string;
  at?: number;
}

let status: UpdateStatus = { state: 'idle' };
const subs = new Set<() => void>();
let started = false;

function start() {
  if (started) return;
  started = true;
  const u = api.sys.update;
  if (!u) { status = { state: 'dev' }; return; }
  u.status().then((s) => { status = s; subs.forEach((f) => f()); });
  u.onStatus((s) => { status = s; subs.forEach((f) => f()); });
}

export function useUpdateStatus() {
  useEffect(start, []);
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => status);
}
