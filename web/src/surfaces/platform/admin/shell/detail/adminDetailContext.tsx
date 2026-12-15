import { createContext, useContext, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * The details sidebar's contract, apart from its renderer so the overlay kit
 * can suppress it without importing the host (which imports the overlay kit).
 */
export type AdminDetailSpec = {
  /** Identity of the open record; the owning table highlights the row with it. */
  key: string;
  /** Which list opened it, so two tables on one screen never both highlight. */
  owner: string;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  /** Small chips beside the title (status, plan, …). */
  badges?: ReactNode;
  body: ReactNode;
  /** Buttons pinned to the sidebar's foot. */
  actions?: ReactNode;
  /** Wire J/K and the header arrows to the neighbouring rows. */
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  /** Position in the list, e.g. "3 of 40". */
  position?: string | undefined;
};

export type AdminDetailContextValue = {
  spec: AdminDetailSpec | null;
  open: (spec: AdminDetailSpec) => void;
  close: () => void;
};

export const AdminDetailContext = createContext<AdminDetailContextValue | null>(null);

/** Returns `null` outside a host (tests, modals) so callers can fall back. */
export function useAdminDetail(): AdminDetailContextValue | null {
  return useContext(AdminDetailContext);
}

/** Cuts a subtree off from the host — used by modal overlays. */
export function AdminDetailSuppress({ children }: { children: ReactNode }) {
  return <AdminDetailContext.Provider value={null}>{children}</AdminDetailContext.Provider>;
}
