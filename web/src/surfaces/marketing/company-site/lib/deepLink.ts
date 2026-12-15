/**
 * `/company/<page>` deep links land on a section of the one-page site. The
 * page names are the ones the ERP company site used, so old links keep working.
 */
const SECTION_FOR_PAGE: Readonly<Record<string, string>> = {
  services: 'products',
  layers: 'products',
  products: 'products',
  how: 'how',
  plans: 'pricing',
  pricing: 'pricing',
  faq: 'faq',
  contact: 'contact',
};

/** The section id a `/company/<page>` (or `/erp/company/<page>`) path points at, if any. */
export function companySectionFor(pathname: string): string | null {
  const match = /^(?:\/erp)?\/company\/([^/?#]+)/.exec(pathname);
  const page = match?.[1]?.toLowerCase();
  return page ? (SECTION_FOR_PAGE[page] ?? null) : null;
}

/**
 * Scrolls to `id` once its lazily loaded section has mounted. Gives up after
 * `timeoutMs`; returns a cancel function for effect cleanup.
 */
export function scrollToSectionWhenReady(id: string, timeoutMs = 4000): () => void {
  const deadline = Date.now() + timeoutMs;
  let frame = 0;
  const tick = () => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ block: 'start' });
      return;
    }
    if (Date.now() < deadline) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
