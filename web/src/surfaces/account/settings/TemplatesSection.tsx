import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DownloadIcon, PencilIcon, SearchIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import type { SavedTemplate } from '@linearbits/shared/templates';
import { useToast } from '@linearbits/shared/ui/toast';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import { Btn, INPUT_CLS } from '@linearbits/design/ui/formControls';
import { relativeTime } from '@linearbits/design/ui/relativeTime';
import {
  listTemplateLibraries,
  readTemplateFile,
  templateAppLabel,
  templateFile,
  templateLibrary,
  templateSurfaceLabel,
  type TemplateLibrary,
} from '@/lib/templates';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

const SEARCH_FROM = 6;

interface Placed {
  readonly library: TemplateLibrary;
  readonly template: SavedTemplate;
}

const words = (reason: unknown) =>
  reason instanceof Error ? reason.message : 'That did not work. Try again.';

/** The libraries with something in them, live. Null until they are found. */
function useLibraries() {
  const [libraries, setLibraries] = useState<readonly TemplateLibrary[] | null>(null);
  const live = useRef(true);
  const refresh = useCallback(async () => {
    const found = await listTemplateLibraries();
    if (live.current) setLibraries(found);
  }, []);
  useEffect(() => {
    live.current = true;
    void refresh();
    return () => {
      live.current = false;
    };
  }, [refresh]);
  const subscribe = useCallback(
    (run: () => void) => {
      const stops = (libraries ?? []).map((library) => library.subscribe(run));
      return () => stops.forEach((stop) => stop());
    },
    [libraries],
  );
  // One string that changes with any of them, so the list below is read again.
  const version = useSyncExternalStore(subscribe, () =>
    (libraries ?? [])
      .map((library) => {
        const { items } = library.getState();
        return `${items.length}:${items[0]?.updatedAt ?? ''}:${library.isUnsynced()}`;
      })
      .join('|'),
  );
  return { libraries, version, refresh };
}

/** Every template this person made, wherever they made it. */
export function TemplatesSection() {
  const { libraries, version, refresh } = useLibraries();
  const { push } = useToast();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const all = useMemo<readonly Placed[]>(
    () =>
      (libraries ?? []).flatMap((library) =>
        library.getState().items.map((template) => ({ library, template })),
      ),
    // `version` stands for what the libraries hold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [libraries, version],
  );
  const unsynced = (libraries ?? []).some((library) => library.isUnsynced());
  const wanted = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const byPlace = new Map<string, Placed[]>();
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

  const save = (items: readonly Placed[], name: string) => {
    const file = templateFile(
      items.map(({ library, template }) => ({ app: library.app, template })),
    );
    downloadBlob(`${name}.templates.json`, new Blob([file], { type: 'application/json' }));
  };
  const add = async (file: File) => {
    setError('');
    let added = 0;
    try {
      for (const { app, surface, input } of readTemplateFile(await file.text())) {
        templateLibrary(app, surface).add([input]);
        added += 1;
      }
      push(added === 1 ? 'Added 1 template' : `Added ${added} templates`, 'good');
    } catch (reason) {
      setError(added > 0 ? `Added ${added}, then stopped. ${words(reason)}` : words(reason));
    }
    if (added > 0) await refresh();
  };
  const remove = ({ library, template }: Placed) => {
    const undo = library.remove(template.id);
    push(`Deleted “${template.title}”`, 'info', { label: 'Undo', onClick: undo });
  };

  return (
    <section aria-label="Your templates" aria-busy={libraries === null}>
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
          description="Some changes are only on this device. They are sent to your account with your next change."
        />
      ) : null}
      {all.length >= SEARCH_FROM ? (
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
      {libraries === null ? (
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
  readonly placed: Placed;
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
