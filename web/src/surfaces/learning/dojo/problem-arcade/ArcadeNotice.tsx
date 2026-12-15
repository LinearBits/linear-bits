/** The status line a problem's game shows while it resolves access, its seed or its board. */
export function ArcadeNotice({ children }: { children: string }) {
  return (
    <div className="grid min-h-40 place-items-center p-6 text-sm text-ink3" role="status">
      {children}
    </div>
  );
}
