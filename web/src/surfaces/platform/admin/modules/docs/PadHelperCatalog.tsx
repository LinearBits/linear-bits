import { useSearchParams, Link } from 'react-router-dom';
import { ArrowRightIcon, BanIcon, BracesIcon, DatabaseIcon, Layers3Icon } from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { Dialog } from '@admin/shell/overlays';
import { ML_MODULES } from '@admin/modules/ml/mlModules';
import { HELPER_DETAILS, OTHER_PAD_HELPERS, RETIRED_PAD_CAPABILITIES } from './docsContent';
import { SourcePath } from './SourcePath';

type HelperFamily = 'planning' | 'quality' | 'operations';

const FAMILIES: readonly {
  id: HelperFamily;
  label: string;
  moduleGroup: string;
}[] = [
  { id: 'planning', label: 'Study planning', moduleGroup: 'Study planning' },
  { id: 'quality', label: 'Search & quality', moduleGroup: 'Search & quality' },
  { id: 'operations', label: 'Operations', moduleGroup: 'Operations' },
];

function parseFamily(value: string | null): HelperFamily {
  return FAMILIES.find((family) => family.id === value)?.id ?? 'planning';
}

export function PadHelperCatalog() {
  const [params, setParams] = useSearchParams();
  const selected = ML_MODULES.find((module) => module.id === params.get('model'));
  const selectedFamily = selected
    ? (FAMILIES.find((family) => family.moduleGroup === selected.group)?.id ?? 'planning')
    : parseFamily(params.get('family'));
  const family = FAMILIES.find((item) => item.id === selectedFamily)!;
  const visible = ML_MODULES.filter((module) => module.group === family.moduleGroup);
  const tabs: readonly AdminTabOption<HelperFamily>[] = FAMILIES.map((item) => ({
    id: item.id,
    label: item.label,
    badge: ML_MODULES.filter((module) => module.group === item.moduleGroup).length,
  }));
  const detail = selected ? HELPER_DETAILS[selected.id] : undefined;

  const setFamily = (next: HelperFamily) => {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      updated.set('family', next);
      updated.delete('model');
      return updated;
    });
  };

  const setHelper = (id: string | null) => {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      if (id) {
        const helper = ML_MODULES.find((module) => module.id === id);
        const helperFamily = FAMILIES.find((item) => item.moduleGroup === helper?.group);
        if (helperFamily) updated.set('family', helperFamily.id);
        updated.set('model', id);
      } else {
        if (selected) updated.set('family', selectedFamily);
        updated.set('section', 'models');
        updated.delete('model');
      }
      return updated;
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-panel px-4 py-3">
        <p className="max-w-2xl text-xs leading-5 text-ink2">
          Implementation reference for the {ML_MODULES.length} Pad helpers in the{' '}
          <Link to="/admin/ml?tab=playground" className="docs-inline-link">
            ML Lab playground
          </Link>
          . Each runs fixed rules or statistics; none loads a trained model.
        </p>
        <span className="rounded-full bg-sky-400/10 px-2.5 py-1 text-xs font-semibold docs-accent-text">
          {ML_MODULES.length} helpers
        </span>
      </div>
      <section className="mt-6" aria-labelledby="docs-helper-heading">
        <h2 id="docs-helper-heading" className="text-lg font-semibold text-ink">
          Learn and staff helpers
        </h2>
        <p className="mt-1 text-xs text-ink3">
          Choose a family, then open a helper for its method and request shape.
        </p>
        <div className="mt-3">
          <AdminTabs
            id="docs-helper-family"
            label="Helper families"
            tabs={tabs}
            value={selectedFamily}
            onValueChange={setFamily}
          />
        </div>
        <div
          role="tabpanel"
          id={'docs-helper-family-panel-' + selectedFamily}
          aria-labelledby={'docs-helper-family-tab-' + selectedFamily}
          className="mt-3 grid gap-2 sm:grid-cols-2"
        >
          {visible.map((module) => (
            <button
              tabIndex={0}
              key={module.id}
              type="button"
              onClick={() => setHelper(module.id)}
              className="docs-model-card group flex min-w-0 items-start gap-3 rounded-xl border border-edge bg-panel px-3 py-3 text-left transition hover:border-sky-400/50 hover:bg-panel2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-400/10 docs-accent-text">
                <BracesIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{module.label}</span>
                <span className="docs-model-card__summary mt-0.5 block text-xs leading-5 text-ink3">
                  {module.summary}
                </span>
              </span>
              <ArrowRightIcon
                className="mt-2 h-3.5 w-3.5 shrink-0 text-ink3 transition group-hover:translate-x-0.5 group-hover:text-ink"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </section>
      <details className="mt-6 rounded-xl border border-edge bg-panel">
        <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold text-ink">
          <Layers3Icon className="h-4 w-4 docs-accent-text" aria-hidden="true" />
          Other Pad helpers
          <span className="ms-auto rounded-full bg-panel2 px-2 py-0.5 text-xs text-ink3">
            {OTHER_PAD_HELPERS.length}
          </span>
        </summary>
        <div className="grid gap-2 border-t border-edge p-3 sm:grid-cols-2">
          {OTHER_PAD_HELPERS.map(([id, description]) => (
            <div key={id} className="rounded-lg bg-panel2 px-3 py-2">
              <p className="font-mono text-xs font-semibold text-ink">{id}</p>
              <p className="mt-1 text-xs leading-5 text-ink3">{description}</p>
            </div>
          ))}
        </div>
      </details>
      <details className="mt-3 rounded-xl border border-edge bg-panel">
        <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold text-ink">
          <BanIcon className="h-4 w-4 text-ink3" aria-hidden="true" />
          Retired capabilities
          <span className="ms-auto rounded-full bg-panel2 px-2 py-0.5 text-xs text-ink3">
            {RETIRED_PAD_CAPABILITIES.length}
          </span>
        </summary>
        <div className="border-t border-edge p-3">
          <p className="text-xs leading-5 text-ink3">
            These needed a trained model. The service answers 410 and the Go gateway returns an
            unavailable result, so their product surfaces stay hidden.
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {RETIRED_PAD_CAPABILITIES.map((id) => (
              <li
                key={id}
                className="rounded-md bg-panel2 px-2 py-0.5 font-mono text-[11px] text-ink3"
              >
                {id}
              </li>
            ))}
          </ul>
        </div>
      </details>
      <Dialog
        open={Boolean(selected)}
        onClose={() => setHelper(null)}
        icon={DatabaseIcon}
        title={selected?.label ?? 'Helper'}
        description={selected?.summary}
        accent="#38bdf8"
        width="max-w-2xl"
        footer={
          selected ? (
            <Link
              to={'/admin/ml?tab=playground&module=' + selected.id}
              className="docs-inline-link inline-flex items-center gap-1 text-xs font-semibold"
            >
              Open in ML Lab <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <p className="rounded-lg border border-sky-400/20 bg-sky-400/5 px-3 py-2 text-xs leading-5 text-ink2">
              Deterministic: the same input always gives the same answer, and no artifact or
              training run is involved.
            </p>
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                ['Method', detail?.method],
                ['Input', detail?.input],
                ['Product use', detail?.consumer],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-edge bg-panel2 p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink3">
                    {label}
                  </dt>
                  <dd className="mt-1 text-xs leading-5 text-ink2">{value}</dd>
                </div>
              ))}
            </dl>
            <details className="rounded-lg border border-edge bg-panel2">
              <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-ink">
                Example predict payload
              </summary>
              <div className="border-t border-edge p-2">
                <CodeBlock
                  code={JSON.stringify(selected.sample(), null, 2)}
                  language="json"
                  preClassName="max-h-52 overflow-auto p-2.5 text-[11px] leading-5"
                />
              </div>
            </details>
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-ink3">
                Owning code
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <SourcePath path="ml/services/pad/src/linearml_pad/serving/deterministic.py" />
                <SourcePath
                  path={'ml/services/pad/src/linearml_pad/' + selected.id + '/runtime.py'}
                />
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
