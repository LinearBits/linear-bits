import { useEffect, useRef } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';

export function usePlanTemplateImpression<T extends HTMLElement>(templateId: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const record = () =>
      recordEngagement('plan_template_viewed', {
        section: 'plans',
        action: 'impression',
        planId: templateId,
      });
    if (typeof IntersectionObserver === 'undefined') {
      record();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        record();
        observer.disconnect();
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [templateId]);
  return ref;
}
