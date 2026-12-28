import { consoleChrome } from '@admin/shell/console';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { useMemo } from 'react';
import {
  EyeIcon,
  EyeOffIcon,
  GripVerticalIcon,
  ImagesIcon,
  Loader2Icon,
  PaletteIcon,
  PanelRightOpenIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
} from 'lucide-react';
import { DisableInteraction } from '@linearbits/design/ui/DisableInteraction';
import { cn } from '@linearbits/shared/ui/cn';
import { stampedTime } from '@admin/lib/format';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, dangerCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';
import { SortableGrip, SortableRow, reorderIds } from '@/lib/dnd';
import { memoryRoomPlateSrcAttrs } from '@/lib/memory/memoryRoomPlate';
import { resolveSceneImageSrc } from '@/lib/memory/sceneImageSrc';
import { AdminArtwork } from './AdminArtwork';
import type { AdminMemoryScene, AdminMemorySceneProblem } from './memoryScenesApi';

/** Far enough that a click on a card button is not read as a drag. */
function useMemoryScenesSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

export function ProblemScenes({
  problem,
  canCreate,
  canEdit,
  canPublish,
  reordering,
  settingDefault,
  onStatus,
  onCreate,
  onEdit,
  onReorder,
  onSetDefault,
}: {
  problem: AdminMemorySceneProblem;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  reordering: ReadonlySet<string>;
  settingDefault: string;
  onStatus: (scene: AdminMemoryScene, publish: boolean) => void;
  onCreate: () => void;
  onEdit: (scene: AdminMemoryScene) => void;
  onReorder: (nextActiveIds: string[]) => void;
  onSetDefault: (scene: AdminMemoryScene) => void;
}) {
  const sensors = useMemoryScenesSensors();
  const publishedScenes = problem.scenes.filter((scene) => scene.published);
  const unpublishedScenes = problem.scenes.filter((scene) => !scene.published);
  // Display order — published first — so J/K in the sidebar walks the cards.
  const orderedScenes = useMemo(
    () => [
      ...problem.scenes.filter((scene) => scene.published),
      ...problem.scenes.filter((scene) => !scene.published),
    ],
    [problem.scenes],
  );
  const detail = useDetailRows({
    rows: orderedScenes,
    // The Edit action follows the grant.
    refreshKey: canEdit,
    keyOf: (scene) => `${problem.problemId}/${scene.id}`,
    build: (scene) => ({
      title: scene.title,
      subtitle: `${problem.problemTitle} · ${problem.topicTitle}`,
      icon: ImagesIcon,
      badges: <SceneBadges scene={scene} />,
      body: <SceneDetail scene={scene} problem={problem} />,
      ...(canEdit
        ? {
            actions: (
              <button tabIndex={0} type="button" className={btnCls} onClick={() => onEdit(scene)}>
                <PencilIcon className="h-3.5 w-3.5" /> Edit scene
              </button>
            ),
          }
        : {}),
    }),
  });
  const publishedIds = publishedScenes.map((scene) => scene.id);
  const isReordering = reordering.has(problem.problemId);
  // Nothing to reorder with zero or one published scene, so skip mounting dnd-kit.
  const sortableEnabled = canEdit && publishedScenes.length > 1;

  const handleDragEnd = (event: DragEndEvent) => {
    if (isReordering) return;
    const next = reorderIds(publishedIds, event);
    if (next === publishedIds) return;
    onReorder(next);
  };

  const cardProps = {
    problem,
    canEdit,
    canPublish,
    settingDefault,
    onStatus,
    onEdit,
    onSetDefault,
    detailOpenKey: detail.openKey,
    ...(detail.enabled ? { onDetails: detail.openRow } : {}),
  };

  return (
    <section className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] p-3">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-accent">
            {problem.topicTitle}
          </p>
          <h3 className="truncate text-sm font-bold text-ink">{problem.problemTitle}</h3>
          <p className="truncate font-mono text-[10px] text-ink3">{problem.problemId}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-edge bg-panel px-2 py-1 text-[10px] font-semibold text-ink2">
            {problem.activeCount}/{problem.totalCount} published
          </span>
          {canCreate ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              aria-label={`Add scene to ${problem.problemTitle}`}
              onClick={onCreate}
            >
              <PlusIcon className="h-3.5 w-3.5" /> Add scene
            </button>
          ) : null}
        </div>
      </div>
      {publishedScenes.length === 0 ? (
        <p className="mb-2 rounded-lg border border-dashed border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)] px-2.5 py-2 text-[10px] text-warn">
          No published scene — learners do not see this problem in the Scene Book.
        </p>
      ) : null}
      {sortableEnabled ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={publishedIds} strategy={rectSortingStrategy}>
            <DisableInteraction disabled={isReordering} className="grid gap-2 lg:grid-cols-3">
              {publishedScenes.map((scene) => (
                <SceneCard key={scene.id} scene={scene} sortable {...cardProps} />
              ))}
            </DisableInteraction>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="grid gap-2 lg:grid-cols-3">
          {publishedScenes.map((scene) => (
            <SceneCard key={scene.id} scene={scene} sortable={false} {...cardProps} />
          ))}
        </div>
      )}
      {unpublishedScenes.length > 0 ? (
        <div className="mt-2 grid gap-2 lg:grid-cols-3">
          {unpublishedScenes.map((scene) => (
            <SceneCard key={scene.id} scene={scene} sortable={false} {...cardProps} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function SceneCard({
  problem,
  scene,
  sortable,
  canEdit,
  canPublish,
  settingDefault,
  onStatus,
  onEdit,
  onSetDefault,
  onDetails,
  detailOpenKey,
}: {
  problem: AdminMemorySceneProblem;
  scene: AdminMemoryScene;
  sortable: boolean;
  canEdit: boolean;
  canPublish: boolean;
  settingDefault: string;
  onStatus: (scene: AdminMemoryScene, publish: boolean) => void;
  onEdit: (scene: AdminMemoryScene) => void;
  onSetDefault: (scene: AdminMemoryScene) => void;
  /** Opens the scene in the console's details sidebar; absent outside a host. */
  onDetails?: (scene: AdminMemoryScene) => void;
  detailOpenKey: string | null;
}) {
  const settingThisDefault = settingDefault === `${problem.problemId}/${scene.id}`;
  const detailOpen = detailOpenKey === `${problem.problemId}/${scene.id}`;
  const className = cn(
    'overflow-hidden rounded-lg border border-edge bg-panel',
    !scene.published &&
      'border-dashed border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)]',
    detailOpen && 'ring-2 ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
  );

  const body = (
    <>
      <SceneArt scene={scene} />
      <div className="space-y-2 p-2.5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1">
              {sortable ? (
                <SortableGrip className="grid h-5 w-4 shrink-0 cursor-grab place-items-center text-ink3">
                  <GripVerticalIcon className="h-3.5 w-3.5" />
                </SortableGrip>
              ) : null}
              <p className="truncate text-xs font-bold text-ink">{scene.title}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {scene.published ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
                  )}
                >
                  Published
                </span>
              ) : (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
                  )}
                >
                  Unpublished
                </span>
              )}
              {scene.isDefault && scene.published ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'gap-0.5 border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
                  )}
                >
                  <StarIcon className="h-2.5 w-2.5 fill-current" /> Default
                </span>
              ) : null}
              {scene.source === 'admin_created' ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
                  )}
                >
                  Admin-created
                </span>
              ) : scene.customized ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
                  )}
                >
                  Customized
                </span>
              ) : null}
            </div>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-ink3">
            {scene.trigger || scene.id}
          </p>
          {!scene.published && scene.deletedBy ? (
            <p className="mt-0.5 truncate text-[10px] text-ink3">
              Unpublished by {scene.deletedBy}
              {scene.deletedAt ? ` · ${stampedTime(scene.deletedAt)}` : ''}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {canEdit && scene.published ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={scene.isDefault || settingThisDefault}
              aria-label={
                scene.isDefault
                  ? `${scene.title} is the default for ${problem.problemTitle}`
                  : `Set ${scene.title} as default for ${problem.problemTitle}`
              }
              onClick={() => onSetDefault(scene)}
            >
              {settingThisDefault ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <StarIcon className={cn('h-3.5 w-3.5', scene.isDefault && 'fill-current')} />
              )}
              {scene.isDefault ? 'Default scene' : 'Set as default'}
            </button>
          ) : null}
          {canEdit ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              aria-label={`Edit ${scene.title} for ${problem.problemTitle}`}
              onClick={() => onEdit(scene)}
            >
              <PencilIcon className="h-3.5 w-3.5" /> Edit
            </button>
          ) : null}
          {onDetails ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              aria-label={`Details for ${scene.title}`}
              aria-pressed={detailOpen}
              title="Open the scene's details in the sidebar"
              onClick={() => onDetails(scene)}
            >
              <PanelRightOpenIcon className="h-3.5 w-3.5" /> Details
            </button>
          ) : null}
          {canPublish ? (
            scene.published ? (
              <button
                tabIndex={0}
                type="button"
                className={dangerCls}
                aria-label={`Unpublish ${scene.title} from ${problem.problemTitle}`}
                onClick={() => onStatus(scene, false)}
              >
                <EyeOffIcon className="h-3.5 w-3.5" /> Unpublish
              </button>
            ) : (
              <button
                tabIndex={0}
                type="button"
                className={primaryBtnCls}
                aria-label={`Publish ${scene.title} for ${problem.problemTitle}`}
                onClick={() => onStatus(scene, true)}
              >
                <EyeIcon className="h-3.5 w-3.5" /> Publish
              </button>
            )
          ) : null}
        </div>
      </div>
    </>
  );

  if (sortable) {
    return (
      <SortableRow id={scene.id} handle className={className}>
        {body}
      </SortableRow>
    );
  }

  return <article className={className}>{body}</article>;
}

// Cards are a fraction of the desk; the 800px plate covers them on 2x screens.
const CARD_ART_SIZES = '(min-width: 1024px) 25vw, 50vw';

function SceneArt({ scene }: { scene: AdminMemoryScene }) {
  return (
    <div
      className={cn(
        'relative aspect-[16/8] overflow-hidden bg-panel2',
        !scene.published && 'opacity-70',
      )}
    >
      {scene.imageUrl || scene.artKind !== 'drawn' ? (
        <AdminArtwork
          src={resolveSceneImageSrc(scene.imageUrl ?? '')}
          {...memoryRoomPlateSrcAttrs(resolveSceneImageSrc(scene.imageUrl ?? ''), CARD_ART_SIZES)}
          alt={`${scene.title} artwork`}
          className="absolute inset-0 h-full w-full object-cover"
          fallbackClassName="absolute inset-0 h-full w-full"
          fallbackLabel={`${scene.title} artwork unavailable`}
        />
      ) : (
        <div
          className="absolute inset-0 grid place-items-center gap-1 text-center text-[10px] text-ink3"
          role="img"
          aria-label={`${scene.title} uses code-drawn artwork`}
        >
          <PaletteIcon className="h-5 w-5" aria-hidden />
          Code-drawn artwork
        </div>
      )}
    </div>
  );
}

const badgeTone = {
  good: 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
  warn: 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  accent:
    'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
} as const;

function SceneBadges({ scene }: { scene: AdminMemoryScene }) {
  return (
    <>
      <span className={cn(consoleChrome.badge, scene.published ? badgeTone.good : badgeTone.warn)}>
        {scene.published ? 'Published' : 'Unpublished'}
      </span>
      {scene.isDefault && scene.published ? (
        <span className={cn(consoleChrome.badge, badgeTone.accent)}>Default</span>
      ) : null}
    </>
  );
}

/** Everything about one scene the card has no room for. */
function SceneDetail({
  scene,
  problem,
}: {
  scene: AdminMemoryScene;
  problem: AdminMemorySceneProblem;
}) {
  return (
    <>
      <div className="mb-4 overflow-hidden rounded-lg border border-edge">
        <SceneArt scene={scene} />
      </div>
      <AdminDetailSection
        title="Scene"
        fields={[
          { label: 'Trigger', value: scene.trigger, wide: true },
          {
            label: 'Story',
            value: scene.story ? (
              <span className="whitespace-pre-wrap leading-relaxed">{scene.story}</span>
            ) : null,
            wide: true,
          },
          {
            label: 'Motifs',
            value: scene.motifIds.length ? scene.motifIds.join(', ') : null,
            wide: true,
          },
        ]}
      />
      <AdminDetailSection
        title="Record"
        fields={[
          { label: 'Scene id', value: <code>{scene.id}</code> },
          { label: 'Problem', value: <code>{problem.problemId}</code> },
          {
            label: 'Source',
            value:
              scene.source === 'admin_created'
                ? 'Admin-created'
                : scene.customized
                  ? 'Built-in, customized'
                  : 'Built-in',
          },
          { label: 'Artwork', value: scene.artKind === 'drawn' ? 'Code-drawn' : 'Image' },
          { label: 'Content version', value: scene.version },
          {
            label: 'Display order',
            value: scene.sortOrder === null ? 'Not set' : scene.sortOrder + 1,
          },
          {
            label: 'Updated',
            value: scene.updatedAt
              ? `${stampedTime(scene.updatedAt)}${scene.updatedBy ? ` · ${scene.updatedBy}` : ''}`
              : null,
          },
          ...(!scene.published
            ? [
                {
                  label: 'Unpublished',
                  value: scene.deletedAt
                    ? `${stampedTime(scene.deletedAt)}${scene.deletedBy ? ` · ${scene.deletedBy}` : ''}`
                    : (scene.deletedBy ?? 'Never published'),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}
