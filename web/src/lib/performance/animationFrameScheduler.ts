import { createAnimationFrameScheduler } from '@linearbits/shared/ui/animationFrameScheduler';

export {
  createAnimationFrameScheduler,
  type AnimationFrameScheduler,
} from '@linearbits/shared/ui/animationFrameScheduler';

export function subscribeViewportRaf(callback: () => void, includeScroll = false): () => void {
  const frame = createAnimationFrameScheduler(callback);
  window.addEventListener('resize', frame.schedule, { passive: true });
  if (includeScroll) {
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
  }
  return () => {
    frame.cancel();
    window.removeEventListener('resize', frame.schedule);
    if (includeScroll) {
      window.removeEventListener('scroll', frame.schedule, true);
    }
  };
}
