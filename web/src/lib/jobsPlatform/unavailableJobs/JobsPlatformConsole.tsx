/**
 * Fallback stub when the sibling `../../linear-job-oss` checkout is absent
 * (for standalone OSS Pad builds and typechecks).
 */
export function JobsPlatformConsole() {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center p-6 text-center text-xs text-ink3">
      <p className="font-semibold text-ink">Jobs operator console is unavailable</p>
      <p className="mt-1 max-w-md">
        This build does not include the sibling <code>linear-job-oss</code> suite checkout.
      </p>
    </div>
  );
}
