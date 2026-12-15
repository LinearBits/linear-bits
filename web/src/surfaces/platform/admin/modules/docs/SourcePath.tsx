import { ExternalLink, FileCode2 } from 'lucide-react';

const REPO_SOURCE = 'https://github.com/LinearBits/linear-bits-oss/blob/main/';

export function SourcePath({ path }: { path: string }) {
  return (
    <a
      href={REPO_SOURCE + path}
      target="_blank"
      rel="noreferrer"
      className="docs-source-link inline-flex min-w-0 items-center gap-2 rounded-lg border border-edge bg-panel2 px-3 py-2 text-left text-xs text-ink2 transition hover:border-[color:var(--accent)] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]"
    >
      <FileCode2 className="h-3.5 w-3.5 shrink-0 docs-accent-text" aria-hidden="true" />
      <span className="truncate font-mono">{path}</span>
      <ExternalLink className="h-3 w-3 shrink-0 text-ink3" aria-hidden="true" />
    </a>
  );
}
