import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRightIcon, BoxesIcon, Code2Icon, ServerIcon } from 'lucide-react';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { Dialog } from '@admin/shell/overlays';
import { SYSTEM_COMPONENTS, type ComponentGroup, type DocId } from './docsContent';
import { SourcePath } from './SourcePath';

const GROUPS: readonly ComponentGroup[] = ['Clients', 'Learning systems', 'Platform services'];
const GROUP_ICONS = {
  Clients: Code2Icon,
  'Learning systems': BoxesIcon,
  'Platform services': ServerIcon,
};

export function SystemIndex({ jump }: { jump: (id: DocId) => void }) {
  const [params, setParams] = useSearchParams();
  const [group, setGroup] = useState<ComponentGroup>('Clients');
  const selected = SYSTEM_COMPONENTS.find((component) => component.id === params.get('component'));
  const activeGroup = selected?.group ?? group;
  useEffect(() => {
    if (selected) setGroup(selected.group);
  }, [selected]);
  const visible = SYSTEM_COMPONENTS.filter((component) => component.group === activeGroup);
  const tabs: readonly AdminTabOption<ComponentGroup>[] = GROUPS.map((name) => ({
    id: name,
    label: name,
    icon: GROUP_ICONS[name],
    badge: SYSTEM_COMPONENTS.filter((component) => component.group === name).length,
  }));

  const setComponent = (id: string | null) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('component', id);
      else {
        next.set('section', 'system');
        next.delete('component');
      }
      return next;
    });
  };

  return (
    <>
      <p className="max-w-3xl text-sm leading-6 text-ink2">
        Open a component to see its implementation, contract, failure behavior, and owning files.
        The map covers the major runtime and product boundaries; the chapter tabs hold the deeper
        narrative for each area.
      </p>
      <div className="mt-4">
        <AdminTabs
          id="docs-component-group"
          label="Component groups"
          tabs={tabs}
          value={activeGroup}
          onValueChange={setGroup}
        />
      </div>
      <div
        role="tabpanel"
        id={'docs-component-group-panel-' + activeGroup}
        aria-labelledby={'docs-component-group-tab-' + activeGroup}
        className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
      >
        {visible.map((component) => (
          <button
            tabIndex={0}
            key={component.id}
            type="button"
            onClick={() => setComponent(component.id)}
            className="docs-model-card group min-w-0 rounded-xl border border-edge bg-panel px-3 py-3 text-left transition hover:border-sky-400/50 hover:bg-panel2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">{component.title}</span>
              <ArrowRightIcon
                className="h-3.5 w-3.5 shrink-0 text-ink3 transition group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
            <span className="mt-1 block text-xs leading-5 text-ink3">{component.summary}</span>
          </button>
        ))}
      </div>
      <Dialog
        open={Boolean(selected)}
        onClose={() => setComponent(null)}
        icon={GROUP_ICONS[selected?.group ?? 'Clients']}
        title={selected?.title ?? 'Component'}
        description={selected?.summary}
        accent="#38bdf8"
        width="max-w-2xl"
        footer={
          selected ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => jump(selected.chapter)}
              className="docs-text-link"
            >
              Read {selected.chapter === 'ml' ? 'ML architecture' : 'related chapter'}
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                ['Implementation', selected.implementation],
                ['Contract', selected.contract],
                ['When unavailable', selected.whenUnavailable],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-edge bg-panel2 p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink3">
                    {label}
                  </dt>
                  <dd className="mt-1 text-xs leading-5 text-ink2">{value}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-ink3">
                Owning sources
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {selected.sources.map((path) => (
                  <SourcePath key={path} path={path} />
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
