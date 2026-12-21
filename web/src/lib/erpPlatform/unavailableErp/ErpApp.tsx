/**
 * Fallback entry when the private sibling `../../linear-erp` checkout is not
 * present (for standalone OSS Pad builds/typechecks).
 */
export function preloadErpRoute(pathname: string): Promise<unknown> {
  void pathname;
  return Promise.resolve();
}

export function ErpApp() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-ink">Linear ERP unavailable</h1>
      <p className="text-sm text-ink3">
        The optional Linear ERP workspace is not installed in this standalone build.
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
