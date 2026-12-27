/**
 * Template gallery: the shared gallery (search, groups, stars, recent, your own)
 * with a tiny map of each layout. A pick goes to the board, which places it
 * beside what is already there as one undo step.
 */
import { useEffect, useId, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { RecordTemplateDialog, TemplateGallery } from '@linearbits/shared/templates/ui';
import { useToast } from '@linearbits/shared/ui/toast';
import { DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { IdeaBoardTemplateDetails } from './IdeaBoardTemplateDetails';
import {
  boardTemplateParts,
  boardTemplateRefusal,
  boardTemplateSnapshot,
  readBoardTemplate,
  type BoardTemplatePick,
  type BoardTemplateSource,
} from './ideaBoardOwnTemplates';
import {
  BOARD_PRESETS,
  BOARD_PRESET_CATEGORIES,
  NEEDS_EDIT_ACCESS,
  blueprintBounds,
  blueprintCardSize,
  hasBoardEditAccess,
  type BoardBlueprint,
  type BoardPreset,
} from './ideaBoardPresets';
import './idea-board-chrome.css';

type BoardTemplate = TemplateDefinition<BoardBlueprint>;

const stop = (event: SyntheticEvent) => event.stopPropagation();
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const CATEGORIES = BOARD_PRESET_CATEGORIES.map((id) => ({ id, label: id }));

const definitionOf = ({
  id,
  title,
  description,
  category,
  keywords,
  sections,
  notes,
  links,
}: BoardPreset): BoardTemplate => ({
  id,
  title,
  description,
  category,
  tags: keywords,
  payload: { sections, notes, links },
});

export function PresetPreview({ preset }: { preset: BoardBlueprint }) {
  const bounds = blueprintBounds(preset);
  if (!bounds) return null;
  const pad = Math.max(bounds.width, bounds.height) * 0.05;
  const sectionColor = new Map(preset.sections.map((section) => [section.key, section.color]));
  const centers = new Map(
    preset.notes.map((note) => {
      const size = blueprintCardSize(note);
      return [note.key, { x: note.x + size.width / 2, y: note.y + size.height / 2 }];
    }),
  );
  return (
    <svg
      className="idea-chrome-preview"
      viewBox={`${bounds.x - pad} ${bounds.y - pad} ${bounds.width + pad * 2} ${bounds.height + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      focusable="false"
    >
      {preset.sections.map((section) => (
        <rect
          key={section.key}
          className="idea-chrome-preview__section"
          data-color={section.color}
          x={section.x}
          y={section.y}
          width={section.width}
          height={section.height}
          rx={22}
        />
      ))}
      {preset.links.map((link) => {
        const from = centers.get(link.from);
        const to = centers.get(link.to);
        if (!from || !to) return null;
        return (
          <line
            key={`${link.from}-${link.to}`}
            className="idea-chrome-preview__link"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      {preset.notes.map((note) => {
        const size = blueprintCardSize(note);
        return (
          <rect
            key={note.key}
            className="idea-chrome-preview__note"
            data-color={
              note.color ??
              (note.sectionKey ? sectionColor.get(note.sectionKey) : undefined) ??
              'sun'
            }
            data-kind={note.kind}
            x={note.x}
            y={note.y}
            width={size.width}
            height={size.height}
            rx={note.shape === 'pill' ? size.height / 2 : 16}
          />
        );
      })}
    </svg>
  );
}

export interface IdeaBoardTemplateGalleryProps {
  open: boolean;
  onClose: () => void;
  canEdit: boolean;
  /** A guest's access (`board.guestAccess`): comment-only guests cannot add templates. */
  guestAccess?: 'edit' | 'comment' | 'view' | undefined;
  /**
   * Called with the chosen template; the gallery then closes itself (onClose).
   * Return a reason (`AppliedBlueprint.refused`) to keep it open and show why.
   */
  onApply: (template: BoardTemplatePick) => string | null | undefined | void;
  /** Override the catalogue (tests). */
  presets?: readonly BoardPreset[] | undefined;
  /** Preset IDs offered first (e.g. for the active board mode). */
  featuredPresetIds?: readonly string[] | undefined;
  /** False where interviewer panels must stay hidden (a candidate's board). */
  interviewTools?: boolean | undefined;
  /** What "Save as template" keeps; without it the button is left out. */
  source?: BoardTemplateSource | undefined;
}

export function IdeaBoardTemplateGallery(props: IdeaBoardTemplateGalleryProps) {
  return props.open ? <GalleryDialog {...props} /> : null;
}

type Panel = { kind: 'save' } | { kind: 'details'; template: BoardTemplate } | null;

function GalleryDialog({
  onClose,
  canEdit: canEditBoard,
  guestAccess,
  onApply,
  presets = BOARD_PRESETS,
  featuredPresetIds,
  interviewTools = true,
  source,
}: IdeaBoardTemplateGalleryProps) {
  const canEdit = hasBoardEditAccess({ canEdit: canEditBoard, guestAccess });
  const titleId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const { push } = useToast();
  const [problem, setProblem] = useState('');
  const [panel, setPanel] = useState<Panel>(null);

  const builtIn = useMemo(() => {
    const featured = new Set(featuredPresetIds);
    return [
      ...presets.filter((preset) => featured.has(preset.id)),
      ...presets.filter((preset) => !featured.has(preset.id)),
    ].map(definitionOf);
  }, [presets, featuredPresetIds]);
  const view = useTemplateLibrary<BoardBlueprint>('learn', 'idea-boards', builtIn);
  const actions = useTemplateGalleryActions(view);
  const own = useMemo(
    () =>
      new Map(
        view.saved.map((item) => [item.id, readBoardTemplate(item.payload, { interviewTools })]),
      ),
    [interviewTools, view.saved],
  );
  const blueprintOf = (template: BoardTemplate) =>
    own.has(template.id) ? (own.get(template.id) ?? null) : template.payload;

  useEffect(() => {
    bodyRef.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
  }, []);

  const pick = (template: BoardTemplate) => {
    if (!canEdit) {
      setProblem(`${NEEDS_EDIT_ACCESS} to add “${template.title}”.`);
      return;
    }
    const blueprint = blueprintOf(template);
    if (!blueprint) {
      setProblem(`“${template.title}” could not be read. Delete it and save the board again.`);
      return;
    }
    const refusal = onApply({ ...blueprint, title: template.title });
    if (refusal) {
      setProblem(refusal);
      return;
    }
    view.library.markUsed(template.id);
    onClose();
  };

  const save = (from: BoardTemplateSource, title: string, keys: readonly string[]) => {
    const { blueprint, leftOut } = boardTemplateSnapshot(from, keys);
    const names = blueprint.sections.map((section) => section.title.trim()).filter(Boolean);
    const saved = view.library.save({
      title,
      ...(names.length ? { description: names.join(', ').slice(0, 200) } : {}),
      payload: blueprint,
    });
    setProblem('');
    push(
      `Saved “${saved.title}” to your templates${leftOut.length ? ` without ${leftOut.join(' and ')}` : ''}`,
      'good',
    );
  };

  return (
    // React events bubble out of a portal, so the board would treat a press here as its own.
    <div
      className="contents"
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
      onClick={stop}
      onDoubleClick={stop}
      onContextMenu={stop}
      onWheel={stop}
      onPaste={stop}
      onKeyDown={(event) => {
        // The dialog's focus trap listens on the document, past where a stopped event gets.
        if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
      }}
    >
      <SectionedDialog open onClose={onClose} size="xlarge" labelledBy={titleId}>
        <DialogHeader
          id={titleId}
          title="Templates"
          description="Each one lands beside what is already on the board. Undo takes it back."
          onClose={onClose}
          closeLabel="Close templates"
        />
        <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {canEdit ? null : (
            <p className="m-0 rounded-[var(--radius)] bg-warn/12 px-3 py-2 text-[12px] text-ink2">
              {canEditBoard
                ? `${NEEDS_EDIT_ACCESS}: you can comment on this board; ask the host for edit access to add a template.`
                : 'View only: ask the host for edit access to add a template.'}
            </p>
          )}
          {problem ? (
            <p
              role="alert"
              className="m-0 rounded-[var(--radius)] bg-bad/12 px-3 py-2 text-[12px] text-ink"
            >
              {problem}
            </p>
          ) : null}
          <TemplateGallery
            {...actions}
            categories={CATEGORIES}
            onPick={pick}
            onEdit={(template) => setPanel({ kind: 'details', template })}
            {...(source && canEdit
              ? {
                  createLabel: source.selection ? 'Save selection' : 'Save this board',
                  onCreate: () => {
                    const refusal = boardTemplateRefusal(source);
                    setProblem(refusal ?? '');
                    if (!refusal) setPanel({ kind: 'save' });
                  },
                }
              : {})}
            renderPreview={(template) => {
              const blueprint = blueprintOf(template);
              return (
                <span className="block h-24 rounded-[var(--radius)] bg-panel2 p-1.5">
                  {blueprint ? <PresetPreview preset={blueprint} /> : null}
                </span>
              );
            }}
            renderMeta={(template) => {
              const { sections = [], notes = [] } = blueprintOf(template) ?? {};
              return (
                <span>
                  {sections.length ? `${plural(sections.length, 'section')} · ` : ''}
                  {plural(notes.length, 'card')}
                </span>
              );
            }}
            searchPlaceholder="Retro, data model, STAR"
          />
        </div>
      </SectionedDialog>
      {source && panel?.kind === 'save' ? (
        <RecordTemplateDialog
          open
          noun="board"
          onClose={() => setPanel(null)}
          suggestedTitle={source.selection ? '' : source.title}
          fields={boardTemplateParts(source).map((part) => ({
            key: part.key,
            label: part.label,
            display: plural(part.cards, 'card'),
            keep: true,
          }))}
          onSave={({ title, keys }) => save(source, title, keys)}
        />
      ) : null}
      {panel?.kind === 'details' ? (
        <IdeaBoardTemplateDetails
          template={panel.template}
          onClose={() => setPanel(null)}
          onSave={({ title, description }) => {
            const { id, payload, category, tags, when, variables } = panel.template;
            view.library.save({ id, title, description, payload, category, tags, when, variables });
          }}
        />
      ) : null}
    </div>
  );
}
