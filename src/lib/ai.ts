// Qué IA usa la app (Claude, ChatGPT, Gemini o una IA local) y su nombre en pantalla.
// La configuración vive en el proceso principal (electron/ai.cjs), con las claves cifradas; aquí solo hay lo visible.
import { useSyncExternalStore } from 'react';
import { api, type AiConfig, type AiConfigPatch, type AiProvider } from './api';
import { setAssistantName } from '../i18n';
import type { Settings } from './types';

export interface ProviderInfo {
  id: AiProvider;
  name: string;
  tagline: string;
  /** Qué hace falta y cuánto cuesta (todo gratis o con un plan que ya tienes). */
  cost: string;
  web: boolean;
  images: boolean;
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'claude', name: 'Claude', tagline: 'Con tu plan de Claude (Pro o Max), mediante Claude Code. La más completa.', cost: 'Incluido en tu plan', web: true, images: true },
  { id: 'chatgpt', name: 'ChatGPT', tagline: 'Con tu cuenta de ChatGPT, mediante Codex (el programa oficial de OpenAI).', cost: 'Incluido en tu plan de ChatGPT', web: true, images: true },
  { id: 'gemini', name: 'Gemini', tagline: 'De Google, con una clave gratuita de Google AI Studio.', cost: 'Gratis con límite diario', web: true, images: true },
  { id: 'local', name: 'IA local', tagline: 'Ollama o LM Studio en tu equipo: privada y sin internet. También OpenRouter o Groq.', cost: 'Gratis', web: false, images: true },
];
export const providerInfo = (id: AiProvider) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];

export const LOCAL_PRESETS: { id: string; name: string; url: string; key?: boolean; hint: string }[] = [
  { id: 'ollama', name: 'Ollama', url: 'http://127.0.0.1:11434/v1', hint: 'Descárgalo de ollama.com, ábrelo y en PowerShell ejecuta «ollama pull llama3.2» (o el modelo que quieras).' },
  { id: 'lmstudio', name: 'LM Studio', url: 'http://127.0.0.1:1234/v1', hint: 'Descárgalo de lmstudio.ai, descarga un modelo y activa el servidor local (pestaña Developer → Start server).' },
  { id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', key: true, hint: 'Crea una clave en openrouter.ai/keys y elige un modelo que termine en «:free».' },
  { id: 'groq', name: 'Groq', url: 'https://api.groq.com/openai/v1', key: true, hint: 'Crea una clave gratuita en console.groq.com/keys.' },
  { id: 'custom', name: 'Otra compatible con OpenAI', url: '', key: true, hint: 'Cualquier servidor con el formato de OpenAI (/v1/chat/completions).' },
];

/** Nombre que se muestra en lugar de «Claude». */
export function displayName(c: AiConfig | null): string {
  if (!c || c.provider === 'claude') return 'Claude';
  if (c.provider === 'local') return LOCAL_PRESETS.find((p) => p.id === c.local.preset && p.id !== 'custom')?.name ?? 'la IA';
  return providerInfo(c.provider).name;
}

let current: AiConfig | null = null;
const subs = new Set<() => void>();
function publish(c: AiConfig | null) {
  current = c;
  setAssistantName(displayName(c));
  subs.forEach((f) => f());
}

/** Lee la IA elegida al arrancar. */
export async function loadAi() {
  if (!api.ai) return null;
  try { publish(await api.ai.config()); } catch { /* sin conector: Claude */ }
  return current;
}

export async function updateAi(patch: AiConfigPatch) {
  if (!api.ai) return null;
  publish(await api.ai.setConfig(patch));
  return current;
}

export const aiProvider = (): AiProvider => current?.provider ?? 'claude';
export const aiConfig = () => current;
export function useAiConfig() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
}

/** Niveles de modelo de la app: con Claude se llaman como sus modelos; con otras IA, por lo que hacen. */
export const TIERS: { id: Settings['claudeModel']; claude: string; generic: string; hint: string }[] = [
  { id: 'haiku', claude: 'Haiku', generic: 'Rápido', hint: 'rápido, gasta poco' },
  { id: 'sonnet', claude: 'Sonnet', generic: 'Equilibrado', hint: 'equilibrado (recomendado)' },
  { id: 'opus', claude: 'Opus', generic: 'Máximo', hint: 'máxima calidad, gasta más' },
];
export const tierLabel = (id: Settings['claudeModel'], provider = aiProvider()) => {
  const t = TIERS.find((x) => x.id === id) ?? TIERS[1];
  return provider === 'claude' ? t.claude : t.generic;
};
