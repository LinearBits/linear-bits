export declare const ALLOW_UNPINNED_SIBLINGS_ENV: string;

export interface PinnedSibling {
  repo: string;
  dir: string | null;
  paths?: string[];
}

export interface SiblingPinOptions {
  repoRoot?: string;
  env?: NodeJS.ProcessEnv;
  warn?: (message: string) => void;
}

export declare function readWorkspacePins(repoRoot?: string): Record<string, string>;

export declare function siblingPinProblems(
  siblings: PinnedSibling[],
  options?: { repoRoot?: string },
): string[];

export declare function assertSiblingsPinned(
  what: string,
  siblings: PinnedSibling[],
  options?: SiblingPinOptions,
): void;

export declare function assertContentSiblingsPinned(what: string, options?: SiblingPinOptions): void;
