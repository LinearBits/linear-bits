import { createContext, useContext } from 'react';

export interface AnimationVariantContextValue {
  activeAnimationId: string | undefined;
  onSelectAnimation: (animationId: string) => void;
}

export const AnimationVariantContext = createContext<AnimationVariantContextValue | null>(null);

export function useAnimationVariant(): AnimationVariantContextValue | null {
  return useContext(AnimationVariantContext);
}
