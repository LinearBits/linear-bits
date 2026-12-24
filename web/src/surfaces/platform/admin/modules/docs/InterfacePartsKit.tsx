import { useState, type ReactElement, type ReactNode } from 'react';
import { Btn, cn } from '@linearbits/sdk/ui';

export interface PartEntry {
  readonly name: string;
  /** The files in `packages/design/src/ui` this entry stands for, without `.tsx`. */
  readonly files: readonly string[];
  readonly rule: ReactNode;
  /** A live example, or a `UsedIn` note for a part that cannot run inside this page. */
  readonly example: ReactElement;
}

export interface PartGroup {
  readonly title: string;
  readonly parts: readonly PartEntry[];
}

export function Part({
  name,
  rule,
  children,
}: {
  readonly name: string;
  readonly rule: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <li className="grid gap-3 border-t border-edge py-4 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
      <div>
        <h3 className="m-0 font-mono text-[12px] font-medium text-ink">{name}</h3>
        <p className="mb-0 mt-1 text-sm leading-6 text-ink2">{rule}</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-start gap-2">{children}</div>
    </li>
  );
}

/** A bounded box. Paint containment keeps `position: fixed` and sticky parts inside it. */
export function Frame({
  className,
  children,
}: {
  readonly className?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative w-full min-w-0 overflow-hidden rounded-md border border-edge bg-panel [contain:paint]',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Stands in for an example when the part would take over this page. */
export function UsedIn({ children }: { readonly children: ReactNode }) {
  return <p className="m-0 text-sm text-ink3">Shown in the app: {children}</p>;
}

/** For parts that announce themselves as alerts: nothing is read out until someone asks. */
export function Reveal({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid w-full gap-2">
      <Btn
        size="sm"
        variant="ghost"
        className="justify-self-start"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {label}
      </Btn>
      {open ? children : null}
    </div>
  );
}
