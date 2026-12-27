import { getBlockPlugin } from '@linearbits/shared/blocks/registry';
import { TemplateGallery } from '@linearbits/shared/templates/ui';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { Dialog } from '@admin/shell/overlays';
import { PAGE_TEMPLATE_CATEGORIES, PAGE_TEMPLATES, type PageTemplate } from './pageTemplates';
import type { PageTemplateChoice } from './PageTemplatePicker';

function PageOutline({ template }: { template: PageTemplate }) {
  return (
    <ol
      aria-hidden="true"
      className="m-0 flex list-none flex-col gap-1 rounded-lg border border-edge bg-panel2 p-2"
    >
      {template.payload.root.map((node, index) => (
        <li
          key={index}
          className="truncate rounded border border-edge bg-panel px-2 py-0.5 text-xs text-ink3"
        >
          {getBlockPlugin(node.pluginId)?.title ?? node.pluginId}
          {node.children ? ` (${node.children.length} parts)` : ''}
        </li>
      ))}
    </ol>
  );
}

export function PageTemplateDialog({
  activeId,
  onPick,
  onClose,
}: {
  activeId: string | null;
  onPick: (template: PageTemplateChoice) => void;
  onClose: () => void;
}) {
  const view = useTemplateLibrary('admin', 'pages', PAGE_TEMPLATES);
  const { stars, recent, onStar } = useTemplateGalleryActions(view);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Page templates"
      description="The new page starts with these blocks. Text in double brackets is yours to replace."
      width="max-w-5xl"
    >
      <TemplateGallery
        templates={PAGE_TEMPLATES}
        categories={PAGE_TEMPLATE_CATEGORIES}
        stars={stars}
        recent={recent}
        onStar={onStar}
        activeId={activeId}
        renderPreview={(template) => <PageOutline template={template} />}
        onPick={(template) => {
          view.library.markUsed(template.id);
          onPick({ id: template.id, title: template.title });
        }}
      />
    </Dialog>
  );
}
