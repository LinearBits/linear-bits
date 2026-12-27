import { useMemo } from 'react';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { useToast } from '@linearbits/shared/ui/toast';
import type { TemplateLibraryView } from './useTemplateLibrary';

/**
 * Everything `<TemplateGallery>` needs from a library: stars, recent use, "make
 * it yours" and delete with Undo. Spread it onto the gallery.
 */
export function useTemplateGalleryActions<TPayload>(view: TemplateLibraryView<TPayload>) {
  const { push } = useToast();
  return useMemo(
    () => ({
      templates: view.templates,
      savedIds: new Set(view.saved.map((item) => item.id)) as ReadonlySet<string>,
      stars: view.stars,
      recent: view.recent,
      onStar: (template: TemplateDefinition<TPayload>, on: boolean) =>
        view.library.setStar(template.id, on),
      onDuplicate: (template: TemplateDefinition<TPayload>) => {
        const { title, description, category, tags, when, payload, variables, id } = template;
        try {
          const saved = view.library.save({
            title,
            description,
            category,
            tags,
            when,
            payload,
            variables,
            basedOn: id,
          });
          push(`Saved “${saved.title}” to your templates`, 'good');
        } catch (reason) {
          push(
            reason instanceof Error ? reason.message : 'Could not save the template. Try again.',
            'bad',
          );
        }
      },
      onDelete: (template: TemplateDefinition<TPayload>) => {
        const undo = view.library.remove(template.id);
        push(`Deleted “${template.title}”`, 'info', { label: 'Undo', onClick: undo });
      },
    }),
    [push, view],
  );
}
