/**
 * Fallback when the sibling `../../linear-memory-language-oss` checkout is not present
 * (standalone Learn builds and typechecks).
 */
function MemoryRoomsUnavailable() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-ink">Memory House unavailable</h1>
      <p className="text-sm text-ink3">
        The optional Memory Language suite is not installed in this standalone build.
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

export function MemoryRoomsPage() {
  return <MemoryRoomsUnavailable />;
}

export function MemoryRoomsSurface() {
  return <MemoryRoomsUnavailable />;
}
