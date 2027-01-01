import {
  AlertTriangleIcon,
  Loader2Icon,
  RotateCcwIcon,
  SaveIcon,
  ShieldAlertIcon,
  UserCogIcon,
} from 'lucide-react';
import { ADMIN_MODULE_CATALOG, ADMIN_ROLE_PRESETS } from '@linearbits/shared/adminModuleCatalog';
import { isPlatformOwner, type AdminModuleId } from '@linearbits/shared/permissions';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { AccessRoleHistory } from './AccessRoleHistory';
import { ACCESS_ROLES, accessIdentity, accessRoleLabel } from './accessPresentation';
import type { AccessModel } from './useAccessModel';

function GrantCheckbox({
  checked,
  label,
  moduleLabel,
  onChange,
}: {
  checked: boolean;
  label: string;
  moduleLabel: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={cn(
        // The checkbox is visually hidden, so the label carries its focus ring;
        // without it a keyboard user tabbed through the grid with no visible focus.
        'inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-[12px] font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
        checked
          ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent'
          : 'border-edge text-ink3',
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        aria-label={`${label} ${moduleLabel}`}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span aria-hidden="true">{label}</span>
    </label>
  );
}

export function AccessPermissionsWorkspace({
  model,
  onSave,
}: {
  model: AccessModel;
  onSave: () => void;
}) {
  const selected = model.selected;
  const draft = model.draft;
  const scoped = draft?.role === 'admin';
  const isOwner = isPlatformOwner(selected);
  const offDomain = selected ? !model.emailEligible(selected.email) : false;

  return (
    <section
      data-testid="panel-grid"
      aria-labelledby="permissions-workspace-title"
      className="flex min-h-[32rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
    >
      <div className="border-b border-edge px-3 py-2">
        <h2 id="permissions-workspace-title" className="truncate text-sm font-semibold text-ink">
          Permissions workspace
        </h2>
        <p className="text-[12px] text-ink3">Role, module reach, and sensitive-data access</p>
      </div>
      {!selected || !draft ? (
        <div className={cn(consoleChrome.empty, 'm-3 min-h-64 flex-1')}>
          <UserCogIcon className="h-5 w-5 text-ink3" aria-hidden="true" />
          <p className="font-semibold text-ink2">Select a teammate</p>
          <p>Their role and module permissions will appear here.</p>
        </div>
      ) : (
        <fieldset
          className="flex min-h-0 flex-1 flex-col"
          aria-busy={model.saving}
          disabled={model.saving}
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            <div className="flex items-center gap-2.5 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] p-3">
              <span
                className="grid size-8 shrink-0 place-items-center rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-[12px] font-bold uppercase text-accent"
                aria-hidden="true"
              >
                {(selected.display_name || selected.email || '?').slice(0, 2)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">
                  {selected.display_name || accessIdentity(selected)}
                </span>
                <span className="block truncate text-xs text-ink3">
                  {selected.email || selected.id}
                </span>
              </span>
            </div>

            {offDomain ? (
              <p
                role="status"
                className="flex items-start gap-1.5 rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[12px] text-warn"
              >
                <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  This address is outside the allowed domains. Existing access continues until
                  changed, but a new grant will be refused.
                </span>
              </p>
            ) : null}

            <fieldset className="space-y-1.5">
              <legend className={consoleChrome.metaLabel}>Console role</legend>
              {isOwner ? (
                <p className="rounded-lg border border-edge bg-panel2 px-2.5 py-2 text-xs text-ink2">
                  Platform owner · Unrestricted full access across every module, workspace, and
                  billing control.
                </p>
              ) : (
                <>
                  {draft.role !== 'admin' && draft.role !== '' ? (
                    <p className="text-xs text-ink3">
                      Current role: {accessRoleLabel(draft.role)}. Choose scoped Admin access or
                      remove access.
                    </p>
                  ) : null}
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-1.5">
                    {ACCESS_ROLES.map((entry) => (
                      <label
                        key={entry.id || 'none'}
                        className={cn(
                          'flex cursor-pointer flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                          draft.role === entry.id
                            ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                            : 'border-edge hover:bg-panel2',
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="admin-role"
                            className="sr-only"
                            aria-label={entry.label}
                            checked={draft.role === entry.id}
                            onChange={() => model.setRole(entry.id)}
                          />
                          <span className="text-xs font-semibold text-ink">{entry.label}</span>
                        </span>
                        <span className="text-[12px] leading-snug text-ink3">{entry.hint}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </fieldset>

            <section aria-labelledby="module-permissions-title" className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 id="module-permissions-title" className="text-xs font-semibold text-ink">
                    Module permissions
                  </h3>
                  <p className="text-[12px] text-ink3">Manage always includes view access.</p>
                </div>
                {scoped ? (
                  <button tabIndex={0} type="button" className={btnCls} onClick={model.clearGrants}>
                    Clear all
                  </button>
                ) : null}
              </div>
              {!scoped ? (
                <div className={cn(consoleChrome.empty, 'min-h-24')}>
                  {draft.role === 'owner'
                    ? 'The platform owner reaches every module.'
                    : draft.role === ''
                      ? 'No console access, so there is nothing to scope.'
                      : `${accessRoleLabel(draft.role)} is a legacy role with a fixed permission set. Switch to Admin to pick modules.`}
                </div>
              ) : (
                <div>
                  <div className="mb-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink3">
                        Quick role presets
                      </span>
                      <span className="text-[12px] text-ink3">
                        Applies starter grants you can customize below
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Role presets">
                      {ADMIN_ROLE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          tabIndex={0}
                          type="button"
                          title={preset.description}
                          className={btnCls}
                          onClick={() => model.applyPreset(preset.grants)}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mb-1.5 text-[12px] text-ink3">
                    Revenue, billing catalog, database explorer, system, modules, and access
                    controls stay reserved for the platform owner.
                  </p>
                  <div
                    role="region"
                    aria-label="Module permissions table"
                    tabIndex={0}
                    className="overflow-auto rounded-xl border border-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
                  >
                    <table className="w-full min-w-[24rem] border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 bg-panel2">
                        <tr className="border-b border-edge text-[12px] uppercase tracking-[0.08em] text-ink3">
                          <th scope="col" className="px-2.5 py-1.5 font-semibold">
                            Module
                          </th>
                          <th
                            scope="col"
                            className="hidden px-2.5 py-1.5 font-semibold 2xl:table-cell"
                          >
                            Classification
                          </th>
                          <th scope="col" className="px-2.5 py-1.5 text-center font-semibold">
                            View
                          </th>
                          <th scope="col" className="px-2.5 py-1.5 text-center font-semibold">
                            Manage
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {ADMIN_MODULE_CATALOG.filter((module) => !module.ownerOnly).map(
                          (module) => {
                            const level = draft.grants[module.id];
                            const view = level === 'view' || level === 'manage';
                            const manage = level === 'manage';
                            return (
                              <tr
                                key={module.id}
                                className="border-b border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] last:border-b-0"
                              >
                                <th
                                  scope="row"
                                  className="max-w-[20rem] px-2.5 py-1.5 text-left font-normal"
                                >
                                  <span className="block font-semibold text-ink">
                                    {module.label}
                                  </span>
                                  <span className="block text-[12px] leading-snug text-ink3">
                                    {manage ? module.manageHint : module.viewHint}
                                  </span>
                                </th>
                                <td className="hidden px-2.5 py-1.5 2xl:table-cell">
                                  {module.restricted ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] px-1.5 text-[12px] font-semibold uppercase tracking-wide text-warn">
                                      <ShieldAlertIcon className="h-2.5 w-2.5" aria-hidden="true" />{' '}
                                      Sensitive
                                    </span>
                                  ) : (
                                    <span className="text-[12px] text-ink3">Standard</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-1 text-center">
                                  <GrantCheckbox
                                    checked={view}
                                    label="View"
                                    moduleLabel={module.label}
                                    onChange={(next) =>
                                      model.setGrant(
                                        module.id as AdminModuleId,
                                        next ? 'view' : null,
                                      )
                                    }
                                  />
                                </td>
                                <td className="px-2.5 py-1 text-center">
                                  {module.viewOnly ? (
                                    <span className="text-[12px] text-ink3">Read-only</span>
                                  ) : (
                                    <GrantCheckbox
                                      checked={manage}
                                      label="Manage"
                                      moduleLabel={module.label}
                                      onChange={(next) =>
                                        model.setGrant(
                                          module.id as AdminModuleId,
                                          next ? 'manage' : 'view',
                                        )
                                      }
                                    />
                                  )}
                                </td>
                              </tr>
                            );
                          },
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            <AccessRoleHistory
              key={selected.id}
              profileId={selected.id}
              email={selected.email}
              version={`${selected.admin_role}|${JSON.stringify(selected.admin_modules ?? {})}`}
            />
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-edge px-3 py-2">
            <span
              className={cn('text-[12px] font-semibold', model.dirty ? 'text-warn' : 'text-ink3')}
            >
              {model.dirty ? 'Unsaved permission changes' : 'Permissions are up to date'}
            </span>
            <span className="flex flex-wrap gap-1.5">
              {model.dirty ? (
                <button tabIndex={0} type="button" className={btnCls} onClick={model.reset}>
                  <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Discard
                </button>
              ) : null}
              <button
                tabIndex={!model.dirty || model.saving ? -1 : 0}
                type="button"
                className={primaryBtnCls}
                disabled={!model.dirty || model.saving}
                onClick={onSave}
              >
                {model.saving ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" />
                )}{' '}
                Save access
              </button>
            </span>
          </footer>
        </fieldset>
      )}
    </section>
  );
}
