import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { DocPage } from './docsContent';
import { SourcePath } from './SourcePath';

export function Sources({ page }: { page: DocPage }) {
  return (
    <div>
      <p className="text-xs leading-5 text-ink3">
        These files are the source of truth. This handbook gives the implementation map; the linked
        guides and code carry the full contract.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {page.sources.map((path) => (
          <SourcePath key={path} path={path} />
        ))}
      </div>
    </div>
  );
}

export function DocSection({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      {eyebrow ? (
        <p className="text-[11px] font-bold uppercase tracking-[0.17em] docs-accent-text">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Note({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-edge bg-panel p-4">
      <Icon className="h-5 w-5 docs-accent-text" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-ink2">{children}</p>
    </div>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <p className="max-w-3xl text-sm leading-7 text-ink2">{children}</p>;
}

export function InlineCode({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-[0.9em] text-ink">
      {children}
    </code>
  );
}
