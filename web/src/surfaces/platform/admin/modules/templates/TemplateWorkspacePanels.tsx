import { useRef, useState } from 'react';
import { FileCode2Icon, SendIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useAuth } from '@admin/shell/adminAuth';
import { consoleChrome } from '@admin/shell/console';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { TemplatePreview } from './TemplatePreview';
import { sendMailTest } from './templatesApi';
import { audienceLabel, kindLabel, type TemplateRow } from './templateRows';
import { type TemplatesModel } from './useTemplatesModel';
import { DetailChip, useCanOpenEditor } from './templatesPanelPrimitives';

export function PreviewPanel({ model }: { model: TemplatesModel }) {
  const selected = model.selected;
  const canOpenEditor = useCanOpenEditor();
  if (!selected) {
    return <div className={consoleChrome.empty}>Select a template to preview it.</div>;
  }
  if (!selected.previewable) {
    return (
      <div className="flex h-full flex-col items-start gap-2">
        <p className="text-xs text-ink2">{selected.name} has no rendered form.</p>
        {/* Only an in-app row reaches this: every mail row is previewable. */}
        <p className="text-[11px] leading-relaxed text-ink3">
          These are data definitions the app consumes rather than documents — a preview would be a
          screenshot of a feature, not a render of a template.
        </p>
        {selected.entries.length > 0 ? (
          <ul className="flex flex-wrap gap-1">
            {selected.entries.map((entry) => (
              <li key={entry} className={consoleChrome.badge}>
                {entry}
              </li>
            ))}
          </ul>
        ) : null}
        {canOpenEditor && selected.editorPath ? (
          <GuardedLink to={selected.editorPath} className={btnCls}>
            Open the editor
          </GuardedLink>
        ) : null}
      </div>
    );
  }
  return (
    <TemplatePreview
      actions={<SendTestButton row={selected} configured={model.delivery?.configured ?? false} />}
      html={model.preview.html}
      title={selected.name}
      loading={model.preview.loading}
      error={model.preview.error}
      width={model.previewWidth}
      onWidthChange={model.setPreviewWidth}
      onRetry={() => void model.reloadPreview(selected)}
    />
  );
}

/**
 * "Send test to me": the rendered sample, mailed to the operator's own inbox.
 *
 * The server takes no recipient, so the confirm names the one address it can
 * reach. Disabled with the reason when delivery is off or the grant is view-only.
 */
function SendTestButton({ row, configured }: { row: TemplateRow; configured: boolean }) {
  const canManage = useAdminModulePermission('templates', 'manage');
  const { profile } = useAuth();
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const email = typeof profile?.email === 'string' ? profile.email.trim() : '';
  if (row.kind === 'in-app') return null;
  const blocked = !canManage
    ? 'Sending a test needs manage access to Templates.'
    : !configured
      ? 'Outbound mail is not configured on this deploy.'
      : !email
        ? 'Your account has no email address.'
        : '';
  // A refusal is thrown so the confirm stays open with it; a normal return
  // closes the dialog as though the test had gone out.
  const send = async () => {
    const res = await sendMailTest(row.kind === 'message' ? 'message' : 'template', row.id);
    if (!res.ok) {
      const reason = res.error || 'Could not send the test email';
      throw new Error(res.status === 429 ? `Slow down — ${reason}` : reason);
    }
    toast(`Test sent to ${res.data.to}`, 'good');
  };
  return (
    <>
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        disabled={Boolean(blocked)}
        title={blocked || `Send a test of ${row.name} to ${email}`}
        onClick={() => setConfirmOpen(true)}
      >
        <SendIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Send test to me
      </button>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Send a test email?"
        description={`${row.name} is rendered with its sample data, marked [Test], and sent only to your own inbox.`}
        confirmLabel={`Send to ${email}`}
        onConfirm={send}
      />
    </>
  );
}

export function DetailsPanel({ model }: { model: TemplatesModel }) {
  const canOpenEditor = useCanOpenEditor();
  const row = model.selected;
  const headingRef = useRef<HTMLHeadingElement>(null);

  /**
   * Selects a row and puts focus somewhere that still exists.
   *
   * Both cross-panel controls delete themselves by working: a message row
   * carries no `usedBy`, so the badge that jumped here unmounts, and a template
   * row carries no `templateId`, so the "Open the … template" button unmounts
   * too. Focus would land on `<body>` and a keyboard user would restart from
   * the top of the console, so it moves to this panel's heading — which has
   * just been rewritten to name whatever they selected.
   */
  const goTo = (key: string) => {
    model.setSelectedKey(key);
    requestAnimationFrame(() => headingRef.current?.focus());
  };
  if (!row) {
    return <div className={consoleChrome.empty}>Select a template to see how it is built.</div>;
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-1">
      <header className="flex flex-col gap-1">
        {/* Focusable so `goTo` has somewhere to land, with a real focus ring:
            `outline-none` here would hide the move from the keyboard users the
            whole mechanism exists for. */}
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="rounded text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
        >
          {row.name}
        </h3>
        <p className={consoleChrome.metaLabel}>{kindLabel(row.kind)}</p>
        {row.description ? (
          <p className="text-xs leading-relaxed text-ink2">{row.description}</p>
        ) : null}
      </header>

      <dl className="flex flex-col gap-1.5">
        {row.subject ? <DetailChip label="Subject" value={row.subject} /> : null}
        {/* An in-app group has no send to be triggered; what `trigger` carries
            for it is where the definitions live and how they change. Labelling
            that "Trigger" asked the operator to read it as something it is not. */}
        <DetailChip label={row.kind === 'in-app' ? 'Stored' : 'Trigger'} value={row.trigger} />
        {/* Humanised, matching the filter that offers the same values — the raw
            codes were the one place this panel spoke in schema. */}
        <DetailChip label="Audience" value={audienceLabel(row.audience)} />
        <DetailChip label="Renders as" value={row.engine} />
        <DetailChip label="Source" value={`${row.repo}/${row.sourcePath}`} />
      </dl>

      {row.notes ? (
        <section className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2">
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>Operator notes</h4>
          <p className="text-[11px] leading-relaxed text-ink2">{row.notes}</p>
        </section>
      ) : null}

      {row.variables.length > 0 ? (
        <section>
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>
            Variables · {row.variables.length}
          </h4>
          <ul className="flex flex-col gap-1">
            {row.variables.map((variable) => (
              <li
                key={variable.name}
                className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2"
              >
                <p className="flex flex-wrap items-center gap-1.5">
                  <code className="font-mono text-[11px] font-semibold text-ink">
                    {variable.name}
                  </code>
                  <span className="font-mono text-[10px] text-ink3">{variable.type}</span>
                  {variable.required ? (
                    <span
                      className={cn(
                        consoleChrome.badge,
                        'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
                      )}
                    >
                      required
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink3">
                  {variable.description}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {row.usedBy.length > 0 ? (
        <section>
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>
            Messages using it · {row.usedBy.length}
          </h4>
          <ul className="flex flex-wrap gap-1">
            {row.usedBy.map((id) => (
              <li key={id}>
                <button
                  tabIndex={0}
                  type="button"
                  className={cn(
                    consoleChrome.badge,
                    'hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent',
                  )}
                  onClick={() => goTo(`message:${id}`)}
                >
                  {id}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Only offered when the target row is actually present. The API ships
          separately from this console, so a message can name a template this
          snapshot does not carry — and selecting a missing key blanks both the
          preview and these details with no way back. */}
      {row.templateId && model.rows.some((r) => r.key === `template:${row.templateId}`) ? (
        <button
          tabIndex={0}
          type="button"
          className={cn(btnCls, 'self-start')}
          onClick={() => goTo(`template:${row.templateId}`)}
        >
          <FileCode2Icon className="h-3.5 w-3.5" aria-hidden="true" />
          Open the {row.templateId} template
        </button>
      ) : row.templateId ? (
        <p className="text-[11px] text-ink3">
          Renders through <code className="font-mono text-ink2">{row.templateId}</code>, which this
          API did not return.
        </p>
      ) : null}

      {row.entries.length > 0 ? (
        <section>
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>
            Shipped entries · {row.entries.length}
          </h4>
          <ul className="flex flex-wrap gap-1">
            {row.entries.map((entry) => (
              <li key={entry} className={consoleChrome.badge}>
                {entry}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canOpenEditor && row.editorPath ? (
        <GuardedLink to={row.editorPath} className={cn(btnCls, 'self-start')}>
          Open the editor
        </GuardedLink>
      ) : null}
    </div>
  );
}
