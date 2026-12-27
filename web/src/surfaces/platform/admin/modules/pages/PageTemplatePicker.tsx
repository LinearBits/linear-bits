import { lazy, Suspense, useState } from 'react';
import { LayoutTemplateIcon, XIcon } from 'lucide-react';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@admin/lib/cn';

export interface PageTemplateChoice {
  readonly id: string;
  readonly title: string;
}

const PageTemplateDialog = lazy(() =>
  import('./PageTemplateDialog').then((module) => ({ default: module.PageTemplateDialog })),
);

/** What a new page starts from. It changes only the form; an open page is never touched. */
export function PageTemplatePicker({
  value,
  disabled,
  onChange,
}: {
  value: PageTemplateChoice | null;
  disabled: boolean;
  onChange: (value: PageTemplateChoice | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-1">
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        className={cn(btnCls, 'min-h-11 min-w-0 flex-1 justify-start sm:min-h-8')}
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <LayoutTemplateIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{`Start from: ${value?.title ?? 'headline only'}`}</span>
      </button>
      {value ? (
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          className={cn(btnCls, 'min-h-11 px-2 sm:min-h-8')}
          disabled={disabled}
          aria-label={`Do not start from ${value.title}`}
          onClick={() => onChange(null)}
        >
          <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
      {open ? (
        <Suspense fallback={null}>
          <PageTemplateDialog
            activeId={value?.id ?? null}
            onClose={() => setOpen(false)}
            onPick={(template) => {
              setOpen(false);
              onChange(template);
            }}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
