import { useMemo, useRef, useState } from 'react';
import { DownloadIcon, PencilIcon, SearchIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { useToast } from '@linearbits/shared/ui/toast';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import { Btn, INPUT_CLS } from '@linearbits/design/ui/formControls';
import { relativeTime } from '@linearbits/design/ui/relativeTime';
import {
  TEMPLATE_FILE_LIMIT,
  readTemplateFile,
  templateAppLabel,
  templateFile,
  templateLibrary,
  templateSurfaceLabel,
  useSavedTemplates,
  type PlacedSavedTemplate,
} from '@/lib/templates';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

const SEARCH_FROM = 6;
const NONE: readonly PlacedSavedTemplate[] = [];

const words = (reason: unknown) =>
  reason instanceof Error ? reason.message : 'That did not work. Try again.';

const count = (many: number) => (many === 1 ? '1 template' : `${many} templates`);

/** Every template this person made, wherever they made it. */
export function TemplatesSection() {
  const { saved, unsynced, refresh } = useSavedTemplates();
  const { push } = useToast();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const all = saved ?? NONE;
  const wanted = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const byPlace = new Map<string, PlacedSavedTemplate[]>();
    for (const placed of all) {
      const { app, surface } = placed.library;
      const place = `${templateAppLabel(app)} · ${templateSurfaceLabel(surface)}`;
      const { title, description } = placed.template;
      if (wanted && !`${place} ${title} ${description ?? ''}`.toLowerCase().includes(wanted)) {
        continue;
      }
      byPlace.set(place, [...(byPlace.get(place) ?? []), placed]);
    }
    return [...byPlace].sort(([a], [b]) => a.localeCompare(b));
  }, [all, wanted]);

  const save = (items: readonly PlacedSavedTemplate[], name: string) => {
    const file = templateFile(
      items.map(({ library, template }) => ({ app: library.app, template })),
    );
    downloadBlob(`${name}.templates.json`, new Blob([file], { type: 'application/json' }));
  };
  const add = async (file: File) => {
    setError('');
    try {
      const { templates, unreadable, over } = await readTemplateFile(file);
      const refused: string[] = [];
      for (const { app, surface, input } of templates) {
        // A full place, or one long template, must not stop the rest.
        try {
          templateLibrary(app, surface).add([input]);
        } catch (reason) {
          refused.push(`“${input.title}”: ${words(reason)}`);
        }
      }
      const added = templates.length - refused.length;
      if (added > 0) push(`Added ${count(added)}`, 'good');
      setError(
        [
          refused.length > 0 && `Could not add ${count(refused.length)}. ${refused[0]}`,
          unreadable > 0 && `Left out ${count(unreadable)} this page could not read.`,
          over > 0 &&
            `Left out ${count(over)}: one file can add ${TEMPLATE_FILE_LIMIT}. Split the file to add the rest.`,
        ]
          .filter(Boolean)
          .join(' '),
      );
      if (added > 0) await refresh();
    } catch (reason) {
      setError(words(reason));
    }
  };
  const remove = ({ library, template }: PlacedSavedTemplate) => {
    const undo = library.remove(template.id);
    push(`Deleted “${template.title}”`, 'info', { label: 'Undo', onClick: undo });
  };

  return (
    <section aria-label="Your templates" aria-busy={saved === null}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="settings-dialog__group me-auto">Your templates</h3>
        <Btn onClick={() => fileInput.current?.click()}>
          <UploadIcon className="size-3.5" aria-hidden="true" />
          Add from a file
        </Btn>
        {all.length > 0 ? (
          <Btn onClick={() => save(all, 'my')}>
            <DownloadIcon className="size-3.5" aria-hidden="true" />
            Download all
          </Btn>
        ) : null}
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Template file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void add(file);
          }}
        />
      </div>
      {error ? (
        <Admonition type="destructive" role="alert" className="mt-3" description={error} />
      ) : null}
      {unsynced ? (
        <Admonition
          type="warning"
          role="status"
          className="mt-3"
          description="Some changes are only on this device. We try again when you are back online or open this page."
        />
      ) : null}
      {all.length >= SEARCH_FROM || query ? (
        <label className="relative mt-3 block">
          <span className="sr-only">Search your templates</span>
          <SearchIcon
            className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-foreground-lighter"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name or place"
            className={cn(INPUT_CLS, 'ps-8')}
          />
        </label>
      ) : null}
      {saved === null ? (
        <p role="status" className={cn(chromeText.sm, 'mt-3 text-foreground-light')}>
          Loading your templates…
        </p>
      ) : all.length === 0 ? (
        <EmptyState
          className="mt-3"
          title="No templates of your own yet"
          hint="Look for “Save as template” in a letter, a form, a board or a pad. What you save shows here."
        />
      ) : groups.length === 0 ? (
        <p role="status" className={cn(chromeText.sm, 'mt-3 text-foreground-light')}>
          No template matches “{query.trim()}”.
        </p>
      ) : (
        groups.map(([place, items]) => (
          <div key={place} className="mt-4">
            <h4 className={cn(chromeText.sm, 'm-0 font-medium text-foreground-light')}>{place}</h4>
            <ul className="m-0 mt-1.5 list-none divide-y divide-border-muted rounded-md border border-border-default bg-surface-100 p-0">
              {items.map((placed) => (
                <TemplateRow
                  key={placed.template.id}
                  placed={placed}
                  onSave={() =>
                    save([placed], placed.template.title.replace(/[^\p{L}\p{N}]+/gu, '-'))
                  }
                  onRemove={() => remove(placed)}
                  onError={setError}
                />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function TemplateRow({
  placed: { library, template },
  onSave,
  onRemove,
  onError,
}: {
  readonly placed: PlacedSavedTemplate;
  readonly onSave: () => void;
  readonly onRemove: () => void;
  readonly onError: (message: string) => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const { title, description } = template;
  const rename = () => {
    const next = name?.trim();
    setName(null);
    if (!next || next === title) return;
    try {
      library.save({ ...template, title: next });
    } catch (reason) {
      onError(words(reason));
    }
  };
  if (name !== null) {
    return (
      <li className="p-2">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            rename();
          }}
        >
          <input
            autoFocus
            aria-label="Template name"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              setName(null);
            }}
            className={cn(INPUT_CLS, 'min-w-0 flex-1')}
          />
          <Btn type="submit" variant="primary">
            Save
          </Btn>
          <Btn onClick={() => setName(null)}>Cancel</Btn>
        </form>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-1 py-1.5 pe-1.5 ps-3">
      <div className="min-w-0 flex-1">
        <p className={cn(chromeText.base, 'm-0 font-medium text-ink wrap-anywhere')}>{title}</p>
        <p className={cn(chromeText.sm, 'm-0 text-foreground-lighter wrap-anywhere')}>
          {description ? `${description} · ` : ''}Changed {relativeTime(template.updatedAt)}
        </p>
      </div>
      <Btn
        aria-label={`Rename ${title}`}
        onClick={() => setName(title)}
        icon={<PencilIcon className="size-3.5" aria-hidden="true" />}
      />
      <Btn
        aria-label={`Download ${title}`}
        onClick={onSave}
        icon={<DownloadIcon className="size-3.5" aria-hidden="true" />}
      />
      <Btn
        aria-label={`Delete ${title}`}
        onClick={onRemove}
        icon={<Trash2Icon className="size-3.5" aria-hidden="true" />}
      />
    </li>
  );
}
