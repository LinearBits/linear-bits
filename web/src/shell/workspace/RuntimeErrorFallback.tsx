import type { ReactNode } from 'react';
import { RotateCcwIcon, SearchXIcon } from 'lucide-react';
import { Btn } from '@linearbits/shared/ui/formControls';
import { EmptyState } from '@linearbits/design/components';
import { ErrorDisplay } from '@linearbits/design/ui/StatePanels';
import { RouteFallback, type RouteFallbackVariant } from '@/shell/RouteFallback';

type WorkspaceFallbackProps = {
  icon: ReactNode;
  title: string;
  hint: string;
  role?: 'status';
} & (
  | {
      actionLabel: string;
      actionIcon?: ReactNode;
      onAction: () => void;
    }
  | {
      actionLabel?: never;
      actionIcon?: never;
      onAction?: never;
    }
);

function WorkspaceFallback({
  icon,
  title,
  hint,
  role,
  actionLabel,
  actionIcon,
  onAction,
  embedded = false,
}: WorkspaceFallbackProps & { embedded?: boolean }) {
  return (
    <div
      className={
        embedded
          ? 'flex w-full justify-center bg-bg px-6 pb-6'
          : 'grid h-full w-full place-items-center bg-bg p-6'
      }
      role={role}
      aria-live={role ? 'assertive' : undefined}
    >
      <div className="flex flex-col items-center gap-1">
        <EmptyState icon={icon} title={title} hint={hint} />
        {actionLabel && (
          <Btn className="-mt-2" icon={actionIcon} onClick={onAction}>
            {actionLabel}
          </Btn>
        )}
      </div>
    </div>
  );
}

/**
 * The route skeleton for the page that is loading, never a separate spinner
 * card: a card between the route skeleton and the page read as the page
 * reloading. Without a variant it follows the URL, as the route loader does.
 */
export function WorkspaceLoadingFallback({
  title,
  variant,
}: {
  title: string;
  variant?: RouteFallbackVariant;
}) {
  return <RouteFallback {...(variant ? { variant } : {})} label={`Loading ${title}`} />;
}

export function WorkspaceUnavailableFallback({
  title,
  actionLabel,
  actionIcon,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  actionIcon?: ReactNode;
  onAction?: () => void;
}) {
  const fallback = {
    icon: <SearchXIcon />,
    title: 'Preview unavailable',
    hint: `${title} is not bound to an interactive preview yet.`,
  };
  if (!actionLabel || !onAction) return <WorkspaceFallback {...fallback} />;
  return (
    <WorkspaceFallback
      {...fallback}
      actionLabel={actionLabel}
      {...(actionIcon !== undefined ? { actionIcon } : {})}
      onAction={onAction}
    />
  );
}

export type RuntimeErrorRecovery = 'none' | 'reset-custom-input' | 'first-sample';

export function resolveRuntimeErrorRecovery(input: {
  customInput: unknown;
  inputId: string;
  firstInputId?: string;
}): RuntimeErrorRecovery {
  if (input.customInput != null) return 'reset-custom-input';
  if (input.firstInputId && input.inputId !== input.firstInputId) return 'first-sample';
  return 'none';
}

export function RuntimeErrorFallback({
  runtimeError,
  customInput,
  setCustomInput,
  inputId,
  selectInput,
  firstInputId,
  fallbackActionLabel,
  fallbackActionIcon,
  onFallbackAction,
  embedded = false,
}: {
  runtimeError: string | null;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  inputId: string;
  selectInput: (id: string) => void;
  firstInputId?: string | undefined;
  fallbackActionLabel?: string;
  fallbackActionIcon?: ReactNode;
  onFallbackAction?: () => void;
  /** Sit under the problem statement instead of replacing the page. */
  embedded?: boolean;
}) {
  const recovery = resolveRuntimeErrorRecovery({
    customInput,
    inputId,
    ...(firstInputId !== undefined ? { firstInputId } : {}),
  });
  const title = 'Preview could not render';
  const hint = runtimeError ?? 'Try another sample input or reset your custom edits.';

  const action =
    recovery === 'reset-custom-input'
      ? {
          label: 'Reset custom input',
          icon: <RotateCcwIcon className="h-3.5 w-3.5" />,
          onClick: () => setCustomInput(null),
        }
      : recovery === 'first-sample' && firstInputId
        ? {
            label: 'Use first sample',
            icon: <RotateCcwIcon className="h-3.5 w-3.5" />,
            onClick: () => selectInput(firstInputId),
          }
        : fallbackActionLabel && onFallbackAction
          ? {
              label: fallbackActionLabel,
              icon: fallbackActionIcon,
              onClick: onFallbackAction,
            }
          : null;

  return (
    <div
      className={
        embedded
          ? 'flex w-full justify-center bg-bg px-6 pb-6'
          : 'grid h-full w-full place-items-center bg-bg p-6'
      }
      role="status"
      aria-live="assertive"
    >
      <ErrorDisplay
        role="presentation"
        title={title}
        errorMessage={hint}
        className="w-full max-w-md"
        actions={
          action ? (
            <Btn size="xs" icon={action.icon} onClick={action.onClick}>
              {action.label}
            </Btn>
          ) : undefined
        }
      />
    </div>
  );
}
