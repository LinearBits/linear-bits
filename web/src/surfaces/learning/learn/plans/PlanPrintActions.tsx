import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarDaysIcon, FileCode2Icon, Loader2Icon, PrinterIcon } from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import { useToast } from '@/shell/ToastProvider';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import {
  authorizePremiumLearningOperation,
  premiumOperationRefusalMessage,
} from '@/platform/api/learningApi';
import { usePremiumActionIntentHandler } from '@/surfaces/commerce/billing/checkout/premiumActionResume';
import { usePlan } from './PlanContext';
import {
  PrintablePacksNotice,
  usePrintablePacksAccess,
  usePrintWithheldIds,
} from './printablePacksAccess';
import type { PrepPlan } from './data/prepPlansApi';
import type { PlanPrintKind } from './planPrint';
import { usePlanPrint } from './usePlanPrint';

const PRINT_PACKS: readonly {
  kind: PlanPrintKind;
  label: string;
  hint: string;
  ariaLabel: string;
  icon: typeof CalendarDaysIcon;
  tone: 'accent' | 'good';
}[] = [
  {
    kind: 'plan',
    label: 'Study plan',
    hint: 'Sessions + checkboxes',
    ariaLabel: 'Print study plan',
    icon: CalendarDaysIcon,
    tone: 'accent',
  },
  {
    kind: 'problems',
    label: 'Problems',
    hint: 'Prompts + work space',
    ariaLabel: 'Print practice problems',
    icon: PrinterIcon,
    tone: 'accent',
  },
  {
    kind: 'cheat-sheet',
    label: 'Cheat sheet',
    hint: 'Patterns + reference',
    ariaLabel: 'Print solution cheat sheet',
    icon: FileCode2Icon,
    tone: 'good',
  },
];

export function PlanPrintActions({
  compact = false,
  inline = false,
  medium = false,
  onPackOpened,
}: {
  compact?: boolean;
  inline?: boolean;
  /** Icon and label, sized to sit on the company-tag row. */
  medium?: boolean;
  /** Called once the pack has been handed to its print surface. */
  onPackOpened?: () => void;
}) {
  const { activePlan, itemIds } = usePlan();
  return (
    <PlanPrintControls
      plan={activePlan}
      itemIds={itemIds}
      compact={compact}
      inline={inline}
      medium={medium}
      {...(onPackOpened ? { onPackOpened } : {})}
    />
  );
}

export function PlanPrintControls({
  plan: activePlan,
  itemIds,
  compact = false,
  inline = false,
  medium = false,
  onPackOpened,
}: {
  plan: Pick<PrepPlan, 'id' | 'title' | 'notes'> | null;
  itemIds: readonly string[];
  compact?: boolean;
  inline?: boolean;
  /** Icon and label, sized to sit on the company-tag row. */
  medium?: boolean;
  /** Called once the pack has been handed to its print surface. */
  onPackOpened?: () => void;
}) {
  const { catalog } = useCatalog();
  const { push } = useToast();
  const printablePacks = usePrintablePacksAccess();
  const { printing, reserve } = usePlanPrint();
  const [authorizing, setAuthorizing] = useState<PlanPrintKind | null>(null);
  const pendingRef = useRef(false);
  const mountedRef = useRef(false);
  // A print authorized against one plan must not print another: the generation
  // moves whenever what would be printed changes, and an in-flight request
  // compares against it before printing. The item list counts by value — a
  // host that derives it from a re-exposed plan hands over a fresh, equal array.
  const requestGeneration = useRef(0);
  const planId = activePlan?.id;
  const planTitle = activePlan?.title;
  const planNotes = activePlan?.notes;
  const itemKey = useMemo(() => JSON.stringify(itemIds), [itemIds]);
  useLayoutEffect(() => {
    requestGeneration.current += 1;
  }, [planId, planTitle, planNotes, itemKey, printablePacks.allowed, printablePacks.viewerKey]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const items = useMemo(
    () =>
      itemIds.flatMap((id) => {
        const item = catalog.getItem(id);
        return item ? [item] : [];
      }),
    [catalog, itemIds],
  );
  const withheldIds = usePrintWithheldIds(items);
  const disabled = !activePlan || items.length === 0 || printing !== null || authorizing !== null;

  const handlePrint = useCallback(
    async (kind: PlanPrintKind) => {
      if (!printablePacks.allowed || pendingRef.current || printing !== null) return;
      if (!activePlan || items.length === 0) {
        push('Add at least one problem before printing a study pack.', 'bad');
        return;
      }
      // Opened inside the click: after the authorize round trip the gesture is
      // gone and pop-up blockers refuse the window.
      const popup = reserve();
      if (!popup) return;
      let printed = false;
      pendingRef.current = true;
      setAuthorizing(kind);
      const generation = requestGeneration.current;
      const isCurrent = () => mountedRef.current && requestGeneration.current === generation;
      try {
        // The plan id keys the usage allowance: reprinting the same plan's pack
        // in one period never counts twice.
        const authorization = await authorizePremiumLearningOperation(
          'printable-packs',
          activePlan.id,
        );
        if (!isCurrent()) return;
        if (!authorization.ok || authorization.data?.authorized !== true) {
          push(premiumOperationRefusalMessage('printable-packs', authorization), 'bad');
          return;
        }
        popup.print(kind, {
          title: activePlan.title,
          notes: activePlan.notes,
          items,
          withheldIds,
        });
        printed = true;
        onPackOpened?.();
      } catch {
        if (isCurrent()) {
          push('Printable packs could not be authorized. Refresh your plan and try again.', 'bad');
        }
      } finally {
        if (!printed) popup.cancel();
        pendingRef.current = false;
        if (mountedRef.current) setAuthorizing(null);
      }
    },
    [activePlan, items, onPackOpened, printablePacks.allowed, printing, push, reserve, withheldIds],
  );

  usePremiumActionIntentHandler(
    useCallback(
      (intent) => {
        if (
          intent.kind !== 'printable-pack' ||
          intent.planId !== activePlan?.id ||
          !printablePacks.allowed ||
          items.length === 0 ||
          authorizing !== null ||
          printing !== null
        ) {
          return false;
        }
        void handlePrint(intent.pack);
        return true;
      },
      [activePlan?.id, authorizing, handlePrint, items.length, printablePacks.allowed, printing],
    ),
  );

  if (!printablePacks.allowed) {
    if (printablePacks.loading || !printablePacks.resolved) {
      return (
        <div
          className={cn(medium ? 'ml-auto min-h-8' : compact || inline ? 'min-h-7' : 'min-h-12')}
          data-testid="printable-packs-gate-loading"
          aria-hidden="true"
        />
      );
    }
    return (
      <div className={cn(medium && 'ml-auto')}>
        <PrintablePacksNotice
          source="plan-print-actions"
          compact={compact || medium}
          {...(activePlan
            ? {
                intent: {
                  kind: 'printable-pack' as const,
                  planId: activePlan.id,
                  pack: 'plan' as const,
                },
              }
            : {})}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        inline
          ? 'flex flex-wrap justify-end gap-1'
          : medium
            ? 'ml-auto flex flex-wrap items-center justify-end gap-1.5'
            : cn('grid gap-1.5', !compact && 'sm:grid-cols-3'),
      )}
      role="group"
      aria-label="Printable study packs"
    >
      {PRINT_PACKS.map((pack) => {
        const Icon = pack.icon;
        const busy = printing === pack.kind || authorizing === pack.kind;
        const tone = pack.tone === 'good' ? 'text-good' : 'text-accent';
        const well = pack.tone === 'good' ? 'bg-good/10' : 'bg-accent/10';
        return (
          <button
            tabIndex={disabled ? -1 : 0}
            key={pack.kind}
            type="button"
            disabled={disabled}
            title={medium ? pack.hint : undefined}
            onClick={() => void handlePrint(pack.kind)}
            aria-label={pack.ariaLabel}
            className={cn(
              'rounded-lg border border-edge bg-panel transition',
              'hover:border-accent/50 hover:bg-panel2 disabled:cursor-not-allowed disabled:opacity-50',
              inline
                ? 'inline-flex h-7 w-7 shrink-0 items-center justify-center'
                : medium
                  ? 'inline-flex h-8 shrink-0 items-center gap-1.5 px-2.5 text-[0.8125rem] font-medium leading-none text-ink'
                  : 'flex min-w-0 items-center gap-2 px-2.5 py-2 text-left',
            )}
          >
            <span
              className={cn(
                'grid shrink-0 place-items-center',
                tone,
                inline ? 'h-full w-full' : medium ? 'h-3.5 w-3.5' : cn('h-7 w-7 rounded-md', well),
              )}
            >
              {busy ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Icon className="h-3.5 w-3.5" />
              )}
            </span>
            {medium ? <span className="whitespace-nowrap">{pack.label}</span> : null}
            {!inline && !medium ? (
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-tight text-ink">
                  {pack.label}
                </span>
                <span className={cn('mt-0.5 block leading-snug text-ink3', chromeText.xs)}>
                  {pack.hint}
                </span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
