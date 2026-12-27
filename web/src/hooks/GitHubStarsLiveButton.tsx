import {
  GitHubStarsButtonView,
  type GitHubStarsButtonViewProps,
} from '@/components/shared/GitHubStarsButton';
import { GITHUB_REPO_SLUG } from '@/lib/chrome/githubRepo';
import { useGitHubRepoStars } from '@/platform/api/queries/githubStarsQueries';

export type GitHubStarsLiveButtonProps = Omit<GitHubStarsButtonViewProps, 'stars'>;

export default function GitHubStarsLiveButton({
  repo = GITHUB_REPO_SLUG,
  ...rest
}: GitHubStarsLiveButtonProps) {
  const stars = useGitHubRepoStars(repo, true);
  return <GitHubStarsButtonView repo={repo} stars={stars} {...rest} />;
}
