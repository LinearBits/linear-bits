/**
 * Embeddable read-only canvas helpers and URL builders.
 * URL detection lives in `lib/navigation/embedMode` (store-safe); builders stay here.
 */

export { isEmbedCanvasEnabled, isEmbedReadOnly } from '@/lib/navigation/embedMode';

/** Append embed flags to an existing share URL (keeps `state=` payload). */
export function withEmbedParams(
  shareUrl: string,
  opts?: { readOnly?: boolean; startFrame?: number },
): string {
  try {
    const url = new URL(
      shareUrl,
      typeof window !== 'undefined' ? window.location.origin : 'http://local',
    );
    url.searchParams.set('embed', '1');
    if (opts?.readOnly !== false) url.searchParams.set('ro', '1');
    else url.searchParams.delete('ro');
    if (opts?.startFrame != null) url.searchParams.set('frame', String(opts.startFrame));
    return url.toString();
  } catch {
    return shareUrl;
  }
}
