import type { StudioTab } from '@/lib/canvas/studioTabs';

/** Tab immediately after `tabId` in the canonical arc order. */
export function studioTabAfter(order: StudioTab[], tabId: string): StudioTab | undefined {
  const i = order.findIndex((t) => t.id === tabId);
  return i >= 0 ? order[i + 1] : undefined;
}

/** Tab immediately before `tabId` in the canonical arc order. */
export function studioTabBefore(order: StudioTab[], tabId: string): StudioTab | undefined {
  const i = order.findIndex((t) => t.id === tabId);
  return i > 0 ? order[i - 1] : undefined;
}
