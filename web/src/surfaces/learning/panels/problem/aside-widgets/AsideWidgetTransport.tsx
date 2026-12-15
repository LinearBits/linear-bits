import type { Ref } from 'react';
import { Layers } from 'lucide-react';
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
      {...(manageOpen ? { 'aria-controls': managePanelId } : {})}
      onClick={onToggleManage}
    >
      <Layers className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
