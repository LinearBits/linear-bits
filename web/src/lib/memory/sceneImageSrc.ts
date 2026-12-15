import { apiUrl } from '@linearbits/shared/api';
import { assetsBaseUrl, sameOriginCatalogUrl } from '@linearbits/shared/assets/catalog-url';

/**
 * Where the API serves Scene Book artwork uploaded from the admin console
 * (`GET /api/learn/scene-images/<sha256>.<ext>`).
 *
 * Catalog art may arrive as a historical absolute CDN URL; Learn serves that
 * catalog path on its own origin. Uploaded art remains on the API origin.
 */
const UPLOADED_SCENE_IMAGE_PREFIX = '/api/learn/scene-images/';

export function resolveSceneImageSrc(src: string | null | undefined): string {
  if (!src) return '';
  if (src.startsWith(UPLOADED_SCENE_IMAGE_PREFIX)) return apiUrl(src);
  const catalogPath = sameOriginCatalogUrl(src);
  return catalogPath.startsWith('/catalog/') ? `${assetsBaseUrl()}${catalogPath}` : catalogPath;
}
