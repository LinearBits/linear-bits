import { cn } from '@/lib/utils/cn';
import { GITHUB_REPO_SLUG } from '@/lib/chrome/githubRepo';
import './github-stars-button.css';

/** Formats a star count in Supabase's compact style (`42`, `1.2K`, `116.1K`, `1.2M`). */
export function formatGitHubStars(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  // 999,950 and up already rounds to "1000K".
  if (count >= 999_950) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(count));
}

export interface GitHubStarsButtonViewProps {
  /** GitHub `owner/repo` slug. Defaults to `LinearBits/linear-bits`. */
  readonly repo?: string | undefined;
  /** Resolved star count, or `null` when unavailable / unloaded. */
  readonly stars?: number | null | undefined;
  /** Compact height/padding variant for dense workspace headers. */
  readonly compact?: boolean | undefined;
  /** Render icon only (keeps full accessible label). */
  readonly iconOnly?: boolean | undefined;
  /** Collapse label below 480px so narrow mobile headers stay uncluttered. */
  readonly responsiveLabel?: boolean | undefined;
  readonly className?: string | undefined;
}

export function GitHubStarsButtonView({
  repo = GITHUB_REPO_SLUG,
  stars = null,
  compact = false,
  iconOnly = false,
  responsiveLabel = false,
  className,
}: GitHubStarsButtonViewProps) {
  const hasStars = stars !== null && stars !== undefined && stars > 0;
  const formattedCount = hasStars ? formatGitHubStars(stars) : null;
  const label = formattedCount ?? 'Star';
  const accessibleName = formattedCount
    ? `LinearBits on GitHub (${formattedCount} ${stars === 1 ? 'star' : 'stars'})`
    : 'Star LinearBits on GitHub';

  return (
    <a
      href={`https://github.com/${repo}`}
      target="_blank"
      rel="noopener noreferrer"
      data-size="tiny"
      aria-label={accessibleName}
      title={accessibleName}
      className={cn(
        'lb-gh-btn',
        compact && 'lb-gh-btn--compact',
        iconOnly && 'lb-gh-btn--icon-only',
        responsiveLabel && !iconOnly && 'lb-gh-btn--responsive-label',
        className,
      )}
    >
      <svg
        className="lb-gh-btn__icon"
        viewBox="0 0 17 16"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8.5 2.22168C5.23312 2.22168 2.58496 4.87398 2.58496 8.14677C2.58496 10.7642 4.27962 12.9853 6.63026 13.7684C6.92601 13.8228 7.03366 13.6401 7.03366 13.4827C7.03366 13.3425 7.02893 12.9693 7.02597 12.4754C5.38041 12.8333 5.0332 11.681 5.0332 11.681C4.76465 10.996 4.37663 10.8139 4.37663 10.8139C3.83954 10.4471 4.41744 10.4542 4.41744 10.4542C5.01072 10.4956 5.32303 11.0647 5.32303 11.0647C5.85065 11.9697 6.70774 11.7082 7.04431 11.5568C7.09873 11.1741 7.25134 10.9132 7.42051 10.7654C6.10737 10.6157 4.72621 10.107 4.72621 7.83683C4.72621 7.19031 4.95689 6.66092 5.33486 6.24686C5.27394 6.09721 5.07105 5.49447 5.39283 4.67938C5.39283 4.67938 5.88969 4.51967 7.01947 5.28626C7.502 5.15466 7.99985 5.08763 8.5 5.08692C9.00278 5.08929 9.50851 5.15495 9.98113 5.28626C11.1103 4.51967 11.606 4.67879 11.606 4.67879C11.9289 5.49447 11.7255 6.09721 11.6651 6.24686C12.0437 6.66092 12.2732 7.19031 12.2732 7.83683C12.2732 10.1129 10.8897 10.6139 9.5724 10.7606C9.78475 10.9434 9.97344 11.3048 9.97344 11.8579C9.97344 12.6493 9.96634 13.2887 9.96634 13.4827C9.96634 13.6413 10.0728 13.8258 10.3733 13.7678C11.5512 13.3728 12.5751 12.6175 13.3003 11.6089C14.0256 10.6002 14.4155 9.38912 14.415 8.14677C14.415 4.87398 11.7663 2.22168 8.5 2.22168Z"
          fill="currentColor"
        />
      </svg>
      {!iconOnly && <span className="lb-gh-btn__label">{label}</span>}
    </a>
  );
}
