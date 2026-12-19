import type { PlatformId } from '../data/platforms';
import { BrandIcon } from './BrandIcon';

/** Logotipo oficial de cada red (src/components/BrandIcon.tsx). */
export function PlatformIcon({ id, size = 18, label }: { id: PlatformId; size?: number; label?: string | false }) {
  return <BrandIcon id={id} size={size} label={label} />;
}
