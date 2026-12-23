import type { Ref } from 'react';
import { LayersIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export function AsideWidgetTransport({
  manageOpen,
  managePanelId,
  manageTriggerRef,
  onToggleManage,
}: {
  manageOpen: boolean;
  managePanelId: string;
  manageTriggerRef: Ref<HTMLButtonElement>;
  onToggleManage: () => void;
}) {
  return (
    <button
      ref={manageTriggerRef}
      type="button"
      className={cn(
        'aside-widget-deck__manage nowheel nodrag',
        manageOpen && 'aside-widget-deck__manage--open',
      )}
      data-noswipe
      aria-label="Manage widgets"
      aria-haspopup="dialog"
      aria-expanded={manageOpen}
      tabIndex={0}
      {...(manageOpen ? { 'aria-controls': managePanelId } : {})}
      onClick={onToggleManage}
    >
      <LayersIcon className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
