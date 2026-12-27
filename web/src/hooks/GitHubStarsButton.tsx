import { lazy, Suspense } from 'react';
import {
  GitHubStarsButtonView,
  type GitHubStarsButtonViewProps,
} from '@/components/shared/GitHubStarsButton';
import { GITHUB_REPO_SLUG } from '@/lib/chrome/githubRepo';

const LazyGitHubStarsLiveButton = lazy(() => import('./GitHubStarsLiveButton'));

export interface GitHubStarsButtonProps extends Omit<GitHubStarsButtonViewProps, 'stars'> {
  /**
   * Override whether to fetch live star count from GitHub's public API.
   * Defaults to `true` in the browser and `false` under Vitest (`MODE === 'test'`)
   * so unrelated UI tests never issue outbound requests.
   */
  readonly fetchStars?: boolean | undefined;
}

export function GitHubStarsButton({
  repo = GITHUB_REPO_SLUG,
  fetchStars = import.meta.env.MODE !== 'test',
  ...rest
}: GitHubStarsButtonProps) {
  const fallback = <GitHubStarsButtonView repo={repo} {...rest} />;
  if (!fetchStars) return fallback;
  return (
    <Suspense fallback={fallback}>
      <LazyGitHubStarsLiveButton repo={repo} {...rest} />
    </Suspense>
  );
}
