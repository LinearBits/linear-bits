/**
 * Fallback entry when the sibling `../../linear-job-oss` checkout is not present
 * (for standalone OSS Pad builds/typechecks).
 */
export function JobsPublicPage(props: { subpath: string }) {
  void props;
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-ink">Linear Jobs unavailable</h1>
      <p className="text-sm text-ink3">
        This page requires the optional Linear Jobs suite, which is not installed in this build.
      </p>
      <a
        href="/home"
        className="inline-flex min-h-10 items-center rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast"
      >
        Back to Learn
      </a>
    </main>
  );
}
