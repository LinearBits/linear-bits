import { useEffect } from 'react';

export function pageTitle(section: string | null | undefined, brand = 'LinearBits'): string {
  const trimmed = section?.trim();
  if (!trimmed) return brand;
  const suffix = ` · ${brand}`;
  return trimmed === brand || trimmed.endsWith(suffix) ? trimmed : trimmed + suffix;
}

export function useDocumentTitle(section: string | null | undefined, brand = 'LinearBits'): void {
  const resolved = pageTitle(section, brand);
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = resolved;
    }
  }, [resolved]);
}
