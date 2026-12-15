import { canOpenYouTubeStudio } from '@/lib/adminAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAuthOptional } from '@/platform/session/authContext';

/**
 * Shared articles are written in Articles admin. Preview pages only read them;
 * the authoring links appear for admins alone.
 */
export function useCanAuthorStudioContent(): boolean {
  const auth = useAuthOptional();
  return Boolean(auth && !auth.impersonating && canOpenYouTubeStudio(auth.profile ?? null));
}

/** Articles admin, optionally opened on one article. */
export function studioArticlesHref(slug?: string): string {
  const params = new URLSearchParams();
  if (slug) params.set('article', slug);
  const query = params.toString();
  return `${pagePath('admin')}/articles${query ? `?${query}` : ''}`;
}
