// Estructura de la navegación: pocos apartados arriba y el resto agrupado en secciones desplegables.
import {
  BarChart3, Brain, Building2, CalendarDays, FolderHeart, House, Layers, LayoutList, Lightbulb, LineChart, Palette, PenSquare, Ruler,
  Settings, Sparkles, Telescope, Radar, Inbox, UserRoundCheck, Users, Wand2,
} from 'lucide-react';
import type { View } from './state';

export interface NavItem {
  id: View;
  label: string;
  icon: typeof House;
  /** Otras pantallas que cuentan como este apartado (p. ej. «Plan con Claude» dentro de Ideas). */
  also?: View[];
}
export interface NavGroup { id: string; label: string; icon: typeof House; items: NavItem[] }

export const NAV_TOP: NavItem[] = [
  { id: 'home', label: 'Inicio', icon: House },
  { id: 'assistant', label: 'Asistente', icon: Sparkles, also: ['memory'] },
];

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'content', label: 'Contenido', icon: Layers,
    items: [
      { id: 'calendar', label: 'Calendario', icon: CalendarDays },
      { id: 'posts', label: 'Publicaciones', icon: LayoutList },
      { id: 'inbox', label: 'Bandeja de entrada', icon: Inbox },
      { id: 'ideas', label: 'Ideas y plan', icon: Lightbulb, also: ['planner'] },
    ],
  },
  {
    id: 'analysis', label: 'Análisis', icon: LineChart,
    items: [
      { id: 'results', label: 'Resultados', icon: BarChart3 },
      { id: 'rivals', label: 'Competencia', icon: Telescope },
      { id: 'listening', label: 'Menciones', icon: Radar },
    ],
  },
  {
    id: 'project', label: 'Proyecto', icon: FolderHeart,
    items: [
      { id: 'brand', label: 'Marca', icon: Palette },
      { id: 'networks', label: 'Redes y cuentas', icon: Users },
      { id: 'client', label: 'Cliente', icon: UserRoundCheck },
    ],
  },
];

export const NAV_FOOT: NavItem[] = [
  { id: 'formats', label: 'Formatos', icon: Ruler },
  { id: 'settings', label: 'Ajustes', icon: Settings },
];

export const CREATE: NavItem = { id: 'composer', label: 'Crear publicación', icon: PenSquare };
export const AGENCY: NavItem = { id: 'agency', label: 'Agencia', icon: Building2 };

/** Atajos Ctrl+1…9 (Ctrl+0 = Agencia). */
export const SHORTCUTS: View[] = ['home', 'composer', 'calendar', 'posts', 'ideas', 'results', 'assistant', 'brand', 'settings'];
export const shortcutOf = (v: View) => { const i = SHORTCUTS.indexOf(v); return i >= 0 ? `Ctrl+${i + 1}` : v === 'agency' ? 'Ctrl+0' : ''; };

/** Todas las pantallas, para el buscador (Ctrl+K). */
export const ALL_VIEWS: NavItem[] = [
  CREATE, ...NAV_TOP, AGENCY, ...NAV_GROUPS.flatMap((g) => g.items),
  { id: 'planner', label: 'Plan con Claude', icon: Wand2 },
  { id: 'memory', label: 'Memoria de Claude', icon: Brain },
  ...NAV_FOOT,
];

export const isActive = (item: NavItem, view: View) => item.id === view || !!item.also?.includes(view);
export const groupOf = (view: View) => NAV_GROUPS.find((g) => g.items.some((i) => isActive(i, view)));
