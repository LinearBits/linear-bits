import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';

/**
 * Every editor link lands in Content Studio, which the route guard turns a
 * viewer without that module away from — so the link is not offered at all.
 */
export function useCanOpenEditor(): boolean {
  // Same question the registry's `canOpenAdminModule` asks for a granted
  // module; asked through the permission hook so this chunk never imports the
  // registry that lazy-loads it.
  return useAdminModulePermission('content', 'view');
}

export function DetailChip({ label, value }: { label: string; value: string }) {
  return (
    <div className={consoleChrome.statusChip}>
      <dt className={consoleChrome.statusChipLabel}>{label}</dt>
      <dd
        className={cn(consoleChrome.statusChipValue, 'min-w-0 max-w-full break-words text-right')}
      >
        {value}
      </dd>
    </div>
  );
}
