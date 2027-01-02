import { SearchIcon } from 'lucide-react';
import { KeyboardShortcut } from '@linearbits/design/ui/ChromePolish';
import { adminEnvironmentToneClass, type AdminEnvironment } from './adminEnvironment';
import { openAdminCommandPalette } from './CommandPalette';
import { cn } from '@linearbits/shared/ui/cn';

export function EnvironmentChip({
  environment,
  short = false,
}: {
  environment: AdminEnvironment;
  short?: boolean;
}) {
  return (
    <span
      title={`Environment: ${environment.label}`}
      data-environment={environment.id}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide',
        adminEnvironmentToneClass[environment.tone],
      )}
    >
      <span className="sr-only">Environment: {environment.label}</span>
      {short ? (
        <span aria-hidden="true">{environment.short}</span>
      ) : (
        <>
          <span className="max-[381px]:hidden" aria-hidden="true">
            {environment.label}
          </span>
          <span className="min-[381px]:hidden" aria-hidden="true">
            {environment.short}
          </span>
        </>
      )}
    </span>
  );
}

export function AdminSearchButton({
  onClick = openAdminCommandPalette,
  inDrawer = false,
  centered = false,
}: {
  onClick?: (() => void) | undefined;
  inDrawer?: boolean;
  centered?: boolean;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      aria-label="Search modules and records"
      aria-keyshortcuts="Meta+K Control+K"
      onClick={onClick}
      className={cn(
        'admin-shell-search',
        inDrawer && 'admin-shell-search--drawer',
        centered && 'w-full max-w-[26rem]',
      )}
    >
      <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn('min-w-0 truncate', !inDrawer && 'hidden sm:inline')}>
        Search modules and records
      </span>
      <KeyboardShortcut
        keys={['Meta', 'K']}
        variant="pill"
        className={cn('ms-auto shrink-0', !inDrawer && 'hidden sm:inline-flex')}
      />
    </button>
  );
}
