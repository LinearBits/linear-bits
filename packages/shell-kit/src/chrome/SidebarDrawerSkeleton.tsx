export function SidebarDrawerSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-erp-rail-drawer-skeleton=""
      className="fixed inset-y-0 start-0 z-[var(--z-overlay,80)] w-[min(21rem,92vw)] border-e border-edge bg-[var(--studio-rail,var(--surface))] shadow-xl"
    />
  );
}
