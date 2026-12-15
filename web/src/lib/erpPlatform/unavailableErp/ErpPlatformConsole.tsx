/**
 * Fallback stub when the sibling `../../linear-erp-oss` checkout is absent
 * (for standalone OSS Pad builds and typechecks).
 */
export const ERP_PLATFORM_TABS = [
  'tenants',
  'users',
  'billing',
  'plugins',
  'flags',
  'logs',
  'governance',
  'templates',
  'tools',
  'dlq',
  'announcements',
  'demos',
  'health',
] as const;

export type ErpPlatformTab = (typeof ERP_PLATFORM_TABS)[number];

export function isErpPlatformTab(value: string | null | undefined): value is ErpPlatformTab {
  return Boolean(value && (ERP_PLATFORM_TABS as readonly string[]).includes(value));
}

export function refreshErpPlatformConsole(): void {}

export function ErpPlatformConsole(props: {
  readonly tab?: ErpPlatformTab | undefined;
  readonly onTabChange?: ((next: ErpPlatformTab) => void) | undefined;
  readonly onDirtyChange?: ((dirty: boolean) => void) | undefined;
  readonly canManage?: boolean | undefined;
  readonly isOwner?: boolean | undefined;
  readonly initialUserQuery?: string | undefined;
  readonly onInspectPadAccount?: ((identifier: string) => void) | undefined;
  readonly onOpenAccessGrants?: (() => void) | undefined;
}) {
  void props;
  return null;
}
