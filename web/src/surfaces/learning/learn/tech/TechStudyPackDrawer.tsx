import { countLabel } from '@/lib/utils/plural';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, CopyIcon, LockIcon, PrinterIcon, Trash2Icon, XIcon } from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { authorizePremiumLearningOperation } from '@/platform/api/learningApi';
import { premiumOperationRefusalMessage } from '@/platform/api/learningApiModels';
import { useToast } from '@/shell/ToastProvider';
import { useWorkspaceNavigation } from '@/store/workspace';
import { buildTechStudyPackMarkdown, buildTechStudyPackPrintHtml } from './techPrepModel';
import type { TechPrepController } from './useTechPrepController';

export function TechStudyPackDrawer({
  open,
  onClose,
  skillById,
  controller,
  onCopy,
  onSelectSkill,
}: {
  open: boolean;
  onClose: () => void;
  skillById: ReadonlyMap<string, TechSkillDef>;
  controller: TechPrepController;
  onCopy: (text: string) => Promise<boolean>;
  onSelectSkill: (skillId: string) => void;
}) {
  const { push: pushToast } = useToast();
  const nav = useWorkspaceNavigation();
  const [printing, setPrinting] = useState(false);
  const { key: copiedMd, mark: markCopied } = useTimedKey<true>(1600);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, dialogRef, { onEscape: onClose });

  const items = controller.studyPackItems;
  const previewHtml = useMemo(
    () =>
      open && items.length > 0
        ? buildTechStudyPackPrintHtml(items, skillById, { embed: true })
        : '',
    [items, open, skillById],
  );

  if (!open) return null;

  const handleCopyMarkdown = () => {
    if (!items.length) return;
    void onCopy(buildTechStudyPackMarkdown(items, skillById)).then((ok) => {
      if (ok) markCopied(true);
    });
  };

  const handlePrintPack = async () => {
    if (!items.length || printing) return;
    // While the plan is unknown the server decides, so nobody is sent to pricing by mistake.
    if (controller.printPackLocked) {
      const target = pagePath('pricing');
      if (typeof nav.navigateToAppUrl === 'function') nav.navigateToAppUrl(target);
      else pushAppUrl(target);
      onClose();
      return;
    }
    const popup = window.open('', '_blank');
    setPrinting(true);
    try {
      const authRes = await authorizePremiumLearningOperation('printable-packs', 'tech-study-pack');
      if (!authRes.ok) {
        if (popup && !popup.closed) popup.close();
        pushToast(premiumOperationRefusalMessage('printable-packs', authRes), 'bad');
        return;
      }
      const html = buildTechStudyPackPrintHtml(items, skillById);
      if (popup && !popup.closed) {
        popup.opener = null;
        popup.document.open();
        popup.document.write(html);
        popup.document.close();
      } else {
        downloadBlob(
          'linearbits-tech-study-pack.html',
          new Blob([html], { type: 'text/html;charset=utf-8' }),
        );
      }
    } catch {
      if (popup && !popup.closed) popup.close();
      pushToast('Could not prepare the printable Study Pack. Please try again.', 'bad');
    } finally {
      setPrinting(false);
    }
  };

  const drawerNode = (
    <div
      ref={dialogRef}
      className="tech-pack-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Study Pack cart"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={
          items.length > 0 ? 'tech-pack-drawer tech-pack-drawer--wide' : 'tech-pack-drawer'
        }
      >
        <div className="tech-pack-drawer__head">
          <div>
            <span className="tech-drill-card__eyebrow">Cross-Topic Print Cart</span>
            <h3 className="text-base font-semibold text-ink">
              Notebook Study Pack ({items.length})
            </h3>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="tech-header-action"
            aria-label="Close Study Pack drawer"
            onClick={onClose}
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="tech-pack-drawer__body">
          {items.length === 0 ? (
            <div className="tech-command-empty">
              <p className="text-sm font-medium text-ink">Your Study Pack is empty</p>
              <p className="mt-1 text-xs text-ink3">
                Click <strong>+ Pack</strong> on any topic card, interview question, or incident
                playbook to assemble a custom pre-interview notebook sheet.
              </p>
            </div>
          ) : (
            <div className="tech-pack-drawer__columns">
              <ul className="space-y-2">
                {items.map((item) => {
                  const skill = skillById.get(item.skillId);
                  return (
                    <li key={item.id} className="tech-pack-item">
                      <div className="min-w-0 flex-1">
                        <span className="tech-facet mr-1.5">{item.kind}</span>
                        <button
                          tabIndex={0}
                          type="button"
                          className="text-left text-xs font-medium text-ink hover:underline"
                          onClick={() => {
                            onSelectSkill(item.skillId);
                            onClose();
                          }}
                        >
                          {item.label}
                        </button>
                        {skill && item.kind !== 'skill' ? (
                          <p className="mt-0.5 text-2xs text-ink3">{skill.name}</p>
                        ) : null}
                      </div>
                      <button
                        tabIndex={0}
                        type="button"
                        className="tech-topic-card__icon-btn"
                        aria-label={`Remove ${item.label} from Study Pack`}
                        onClick={() => controller.removeStudyPackItem(item.id)}
                      >
                        <Trash2Icon className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <section className="tech-pack-drawer__preview" aria-label="Print preview">
                <div className="tech-pack-drawer__preview-head">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink2">
                    <PrinterIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                    Print preview
                  </span>
                  <span className="text-2xs text-ink3">Ruled notebook</span>
                </div>
                <iframe
                  title="Study Pack print preview"
                  sandbox=""
                  srcDoc={previewHtml}
                  className="tech-pack-drawer__preview-frame"
                />
              </section>
            </div>
          )}
        </div>

        <div className="tech-pack-drawer__foot">
          {controller.printPackLocked ? (
            <p className="mb-2 flex items-center gap-1.5 text-2xs text-ink3">
              <LockIcon className="h-3 w-3 text-accent" aria-hidden />
              Printing ruled-notebook PDFs uses Pro Printable Packs. Copy Markdown is always open.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              tabIndex={0}
              type="button"
              disabled={items.length === 0 || printing}
              className="tech-primary-btn flex-1 justify-center"
              onClick={() => void handlePrintPack()}
            >
              <PrinterIcon className="h-3.5 w-3.5" aria-hidden />
              {printing
                ? 'Preparing sheet…'
                : controller.printPackLocked
                  ? 'Unlock PDF Print (Pro)'
                  : 'Print / Save PDF'}
            </button>
            <button
              tabIndex={0}
              type="button"
              disabled={items.length === 0}
              className="tech-header-action"
              onClick={handleCopyMarkdown}
            >
              {copiedMd ? (
                <CheckIcon className="h-3.5 w-3.5" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5" />
              )}
              {copiedMd ? 'Copied' : 'Markdown'}
            </button>
            {items.length > 0 ? (
              <button
                tabIndex={0}
                type="button"
                className="tech-header-action"
                onClick={() => {
                  void requestConfirm({
                    title: 'Clear the Study Pack?',
                    body: `${countLabel(items.length, 'item')} will be removed. This cannot be undone.`,
                    confirmLabel: 'Clear',
                  }).then((ok) => {
                    if (ok) controller.clearStudyPack();
                  });
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
}
