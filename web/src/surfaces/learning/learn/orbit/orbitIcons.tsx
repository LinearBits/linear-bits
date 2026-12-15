import { EyeOff, Flame, Zap, type LucideIcon } from 'lucide-react';
import type { OrbitReactionIcon } from '@/lib/orbit/reactions';

/** The vocabulary names its icons; only the shell may reach for lucide. */
export const ORBIT_ICONS: Readonly<Record<OrbitReactionIcon, LucideIcon>> = {
  zap: Zap,
  flame: Flame,
  'eye-off': EyeOff,
};
