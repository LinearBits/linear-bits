import { useEffect, useRef, useState } from 'react';
import { ImageIcon as ImageIcon, Loader2Icon, SaveIcon, UploadIcon, XIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useDraft } from '@admin/lib/useDraft';
import {
  btnCls,
  dangerCls,
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { SCENE_EDIT_REASONS } from '@admin/shell/forms/readyReasons';
import { resolveSceneImageSrc } from '@/lib/memory/sceneImageSrc';
import { editorFailureMessage } from '../contentEditorChrome';
import { AdminArtwork } from './AdminArtwork';
import {
  uploadAdminMemorySceneImage,
  type AdminMemoryScene,
  type AdminMemorySceneCatalog,
  type AdminMemorySceneProblem,
  type AdminMemorySceneUpload,
} from './memoryScenesApi';
import {
  SCENE_IMAGE_ACCEPT,
  prepareSceneImageUpload,
  sceneImageUploadName,
} from './sceneImageUpload';

export type SceneEditorTarget = {
  problem: AdminMemorySceneProblem;
  scene?: AdminMemoryScene;
};

/** Set while the last update was refused (409) for a stale version. */
export type SceneEditorConflict = {
  /**
   * Re-read the stored scene and move the editor onto its version without
   * remounting. Resolves with that scene for the editor to merge the draft
   * onto, or null when it could not be loaded (the draft is left as it was).
   */
  onKeepMine: () => Promise<AdminMemoryScene | null>;
  /** Drop this draft and reopen the stored scene. */
  onReloadTheirs: () => Promise<void>;
};

export type SceneDraft = {
  id: string;
  title: string;
  trigger: string;
  story: string;
  artSrc: string;
  motifIds: string[];
  reason: string;
  /** Creation only: publish straight away, or save an unpublished draft. */
  publish: boolean;
};

function sceneDraft(scene?: AdminMemoryScene, defaultArtSrc = ''): SceneDraft {
  return {
    id: scene?.id ?? '',
    title: scene?.title ?? '',
    trigger: scene?.trigger ?? '',
    story: scene?.story ?? '',
    artSrc: scene?.imageUrl ?? defaultArtSrc,
    motifIds: [...(scene?.motifIds ?? [])],
    reason: '',
    publish: true,
  };
}

type SceneField = 'title' | 'trigger' | 'story' | 'artSrc' | 'motifIds';

function sameSceneField(a: SceneDraft, b: SceneDraft, field: SceneField): boolean {
  if (field === 'motifIds') {
    return JSON.stringify([...a.motifIds].sort()) === JSON.stringify([...b.motifIds].sort());
  }
  return a[field] === b[field];
}

/**
 * Three-way merge for "Keep my edits" after a 409: a field the operator changed
 * from `base` (the copy they opened) keeps their value; every other field takes
 * the stored scene's, so the retry overwrites only what this operator touched.
 * The id and publish flag are create-only and the reason is never stored on the
 * scene, so those stay as drafted.
 */
function mergeSceneDraft(base: SceneDraft, mine: SceneDraft, theirs: SceneDraft): SceneDraft {
  const pick = <K extends SceneField>(field: K): SceneDraft[K] =>
    sameSceneField(mine, base, field) ? theirs[field] : mine[field];
  return {
    ...mine,
    title: pick('title'),
    trigger: pick('trigger'),
    story: pick('story'),
    artSrc: pick('artSrc'),
    motifIds: [...pick('motifIds')],
  };
}

function validateSceneDraft(draft: SceneDraft, creating: boolean): string {
  if (creating && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.id.trim())) {
    return 'Scene id must use lowercase letters, numbers, and hyphens.';
  }
  const titleLength = draft.title.trim().length;
  if (titleLength < 2 || titleLength > 120) return 'Title must be 2-120 characters.';
  const triggerLength = draft.trigger.trim().length;
  if (triggerLength < 2 || triggerLength > 240) return 'Trigger must be 2-240 characters.';
  const storyLength = draft.story.trim().length;
  if (storyLength < 10 || storyLength > 5000) return 'Story must be 10-5000 characters.';
  if (creating && !draft.artSrc) return 'Upload an image or choose published artwork.';
  if (draft.motifIds.length === 0) return 'Choose at least one problem motif.';
  const reasonLength = draft.reason.trim().length;
  if (reasonLength < 3 || reasonLength > 500) return 'Reason must be 3-500 characters.';
  return '';
}

type UploadState =
  | { phase: 'idle' }
  | { phase: 'working'; message: string }
  | { phase: 'done'; message: string }
  | { phase: 'error'; message: string };

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function SceneEditor({
  target,
  assets,
  uploads,
  onUploaded,
  onDirtyChange,
  onCancel,
  onSave,
  conflict = null,
}: {
  target: SceneEditorTarget;
  assets: AdminMemorySceneCatalog['assets'];
  uploads: AdminMemorySceneUpload[];
  onUploaded: (upload: AdminMemorySceneUpload) => void;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onSave: (draft: SceneDraft) => Promise<void>;
  conflict?: SceneEditorConflict | null;
}) {
  const creating = !target.scene;
  const defaultArtSrc = creating ? (uploads[0]?.src ?? assets[0]?.src ?? '') : '';
  const { draft, setDraft, dirty, commit } = useDraft(() =>
    sceneDraft(target.scene, defaultArtSrc),
  );
  // Read after the conflict reload resolves: the operator may type meanwhile.
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [upload, setUpload] = useState<UploadState>({ phase: 'idle' });
  const [draggingImage, setDraggingImage] = useState(false);
  const [resolvingConflict, setResolvingConflict] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadVersionRef = useRef(0);
  const uploading = upload.phase === 'working';
  useUnsavedChangesWarning(dirty);
  useEffect(
    () => () => {
      uploadVersionRef.current += 1;
    },
    [],
  );
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  const motifs = [...new Set(target.problem.scenes.flatMap((scene) => scene.motifIds))].sort();
  const update = <K extends keyof SceneDraft>(key: K, value: SceneDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const knownArt =
    !draft.artSrc ||
    uploads.some((item) => item.src === draft.artSrc) ||
    assets.some((asset) => asset.src === draft.artSrc);

  const uploadFile = async (file: File | undefined) => {
    if (!file) return;
    const version = ++uploadVersionRef.current;
    setUpload({ phase: 'working', message: 'Preparing image…' });
    try {
      const prepared = await prepareSceneImageUpload(file);
      if (version !== uploadVersionRef.current) return;
      setUpload({ phase: 'working', message: 'Uploading…' });
      const result = await uploadAdminMemorySceneImage(
        prepared.blob,
        sceneImageUploadName(file, prepared.blob),
      );
      if (version !== uploadVersionRef.current) return;
      if (!result.ok) throw new Error(result.error);
      const stored = result.data.image;
      onUploaded(stored);
      setDraft((current) => ({ ...current, artSrc: stored.src }));
      setUpload({
        phase: 'done',
        message: `Uploaded ${stored.width}×${stored.height} · ${formatBytes(stored.bytes)}`,
      });
    } catch (uploadError) {
      if (version !== uploadVersionRef.current) return;
      setUpload({
        phase: 'error',
        message: editorFailureMessage(uploadError, 'Image could not be uploaded'),
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const uploadFiles = (files: FileList | null) => {
    if (!files?.length || saving || uploading) return;
    if (files.length !== 1) {
      setUpload({ phase: 'error', message: 'Choose one image at a time for this scene.' });
      return;
    }
    void uploadFile(files[0]);
  };

  const save = async () => {
    const issue = validateSceneDraft(draft, creating);
    if (issue) {
      setError(issue);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(draft);
    } catch (saveError) {
      setError(editorFailureMessage(saveError, 'Scene could not be saved'));
    } finally {
      setSaving(false);
    }
  };

  const resolveConflict = async (pick: () => Promise<void>) => {
    setResolvingConflict(true);
    try {
      await pick();
    } finally {
      setResolvingConflict(false);
    }
  };

  // The target's scene is the copy this draft started from: the one opened, or
  // the stored one an earlier "Keep my edits" merged onto.
  const keepMyEdits = (keepMine: SceneEditorConflict['onKeepMine']) =>
    resolveConflict(async () => {
      const base = sceneDraft(target.scene);
      const latest = await keepMine();
      if (!latest) return;
      const theirs = sceneDraft(latest);
      const merged = mergeSceneDraft(base, draftRef.current, theirs);
      // The stored scene becomes the baseline, so dirtiness (and the next
      // conflict's base) is measured against what the merge landed on.
      commit(theirs);
      setDraft(merged);
    });

  const saveLabel = creating
    ? draft.publish
      ? 'Create and publish'
      : 'Save unpublished draft'
    : 'Save changes';

  return (
    <section
      aria-label={creating ? 'Create Scene Book scene' : `Edit ${target.scene?.title}`}
      className="max-h-[58%] shrink-0 overflow-y-auto rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-panel p-3 shadow-sm"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-accent">
            {creating ? 'New scene' : 'Edit scene'}
          </p>
          <h3 className="text-sm font-semibold text-ink">{target.problem.problemTitle}</h3>
          <p className="text-[11px] text-ink3">
            Uploads are converted to WebP and stored once; any published image can be reused.
          </p>
        </div>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          aria-label="Close scene editor"
          onClick={onCancel}
        >
          <XIcon className="h-3.5 w-3.5" /> Close
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Scene id">
            <input
              className={inputCls}
              value={draft.id}
              disabled={!creating || saving}
              maxLength={120}
              placeholder="partner-check-cafe"
              onChange={(event) =>
                update(
                  'id',
                  event.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9-]+/g, '-')
                    .replace(/^-+/, ''),
                )
              }
            />
          </Field>
          <Field label="Title">
            <input
              className={inputCls}
              value={draft.title}
              disabled={saving}
              maxLength={120}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field label="Recall trigger" className="sm:col-span-2">
            <input
              className={inputCls}
              value={draft.trigger}
              disabled={saving}
              maxLength={240}
              onChange={(event) => update('trigger', event.target.value)}
            />
          </Field>
          <Field label="Memory story" className="sm:col-span-2">
            <textarea
              className={cn(inputCls, 'min-h-24 resize-y')}
              value={draft.story}
              disabled={saving}
              maxLength={5000}
              onChange={(event) => update('story', event.target.value)}
            />
          </Field>
          <fieldset className="space-y-1 sm:col-span-2">
            <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
              Problem motifs
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {motifs.map((motif) => {
                const checked = draft.motifIds.includes(motif);
                return (
                  <label
                    key={motif}
                    className={cn(
                      'cursor-pointer rounded-full border px-2 py-1 text-[10px] font-semibold',
                      checked
                        ? 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent'
                        : 'border-edge text-ink3',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      disabled={saving}
                      onChange={() =>
                        update(
                          'motifIds',
                          checked
                            ? draft.motifIds.filter((id) => id !== motif)
                            : [...draft.motifIds, motif],
                        )
                      }
                    />
                    {motif}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field label="Operation reason" className="sm:col-span-2">
            <textarea
              className={cn(inputCls, 'min-h-16 resize-y')}
              value={draft.reason}
              disabled={saving}
              maxLength={500}
              placeholder="Why this scene is being created or changed"
              onChange={(event) => update('reason', event.target.value)}
            />
          </Field>
          <ReasonPicks
            className="sm:col-span-2"
            reasons={SCENE_EDIT_REASONS}
            value={draft.reason}
            disabled={saving}
            onPick={(reason) => update('reason', reason)}
          />
        </div>

        <div className="space-y-2">
          <div className="space-y-1">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
              Upload new artwork
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept={SCENE_IMAGE_ACCEPT}
              className="sr-only"
              aria-label="Upload scene artwork"
              disabled={saving || uploading}
              onChange={(event) => uploadFiles(event.target.files)}
            />
            <button
              tabIndex={saving || uploading ? -1 : 0}
              type="button"
              className={cn(
                btnCls,
                'min-h-14 w-full border-dashed',
                draggingImage &&
                  'border-accent bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]',
              )}
              disabled={saving || uploading}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                if (!Array.from(event.dataTransfer.types).includes('Files')) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                setDraggingImage(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                  setDraggingImage(false);
                }
              }}
              onDrop={(event) => {
                setDraggingImage(false);
                if (!event.dataTransfer.files.length) return;
                event.preventDefault();
                uploadFiles(event.dataTransfer.files);
              }}
              onPaste={(event) => {
                if (!event.clipboardData.files.length) return;
                event.preventDefault();
                uploadFiles(event.clipboardData.files);
              }}
            >
              {uploading ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UploadIcon className="h-3.5 w-3.5" />
              )}
              {uploading
                ? upload.message
                : draggingImage
                  ? 'Drop image to upload'
                  : 'Choose image…'}
            </button>
            <p className="text-[10px] text-ink3">
              Drop here or focus the button and paste · WebP, PNG, or JPEG · at least 64 px per
              side.
            </p>
            {upload.phase === 'done' ? (
              <p role="status" className="text-[10px] font-semibold text-good">
                {upload.message}
              </p>
            ) : null}
            {upload.phase === 'error' ? (
              <p role="alert" className="text-[10px] font-semibold text-bad">
                {upload.message}
              </p>
            ) : null}
          </div>
          <Field label="Artwork">
            <select
              className={inputCls}
              value={draft.artSrc}
              disabled={saving || uploading}
              onChange={(event) => update('artSrc', event.target.value)}
            >
              {!creating || !draft.artSrc ? (
                <option value="">
                  {creating ? 'Select artwork…' : 'Keep authored drawn artwork'}
                </option>
              ) : null}
              {knownArt ? null : <option value={draft.artSrc}>Current artwork</option>}
              {uploads.length > 0 ? (
                <optgroup label="Uploaded">
                  {uploads.map((item) => (
                    <option key={item.src} value={item.src}>
                      {item.label} · {item.width}×{item.height}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              <optgroup label="Scene Book catalog">
                {assets.map((asset) => (
                  <option key={asset.src} value={asset.src}>
                    {asset.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          <div className="aspect-video overflow-hidden rounded-lg border border-edge bg-panel2">
            {draft.artSrc ? (
              <AdminArtwork
                src={resolveSceneImageSrc(draft.artSrc)}
                alt="Selected scene artwork preview"
                className="h-full w-full object-cover"
                fallbackClassName="h-full w-full"
                fallbackLabel="Selected scene artwork unavailable"
              />
            ) : (
              <div className="grid h-full place-items-center gap-1 text-center text-[10px] text-ink3">
                <ImageIcon className="h-6 w-6" />
                {creating ? 'No artwork chosen yet' : 'Authored drawing remains unchanged'}
              </div>
            )}
          </div>
          {creating ? (
            <label className="flex items-start gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] p-2">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={draft.publish}
                disabled={saving}
                onChange={(event) => update('publish', event.target.checked)}
              />
              <span className="text-[10px] leading-snug text-ink2">
                <span className="block font-bold text-ink">Publish to learners now</span>
                Leave unchecked to save an unpublished draft you can publish later.
              </span>
            </label>
          ) : null}
          {error ? (
            <p role="alert" className="text-xs text-bad">
              {error}
            </p>
          ) : null}
          {conflict ? (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] p-2 text-xs text-ink2"
            >
              <p>
                This scene was saved elsewhere after you opened it, so your save was refused. Keep
                my edits keeps only the fields you changed and takes their version of everything
                else, ready to save again; Reload theirs drops your draft.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  tabIndex={resolvingConflict ? -1 : 0}
                  type="button"
                  className={btnCls}
                  disabled={resolvingConflict}
                  onClick={() => void resolveConflict(conflict.onReloadTheirs)}
                >
                  Reload theirs
                </button>
                <button
                  tabIndex={resolvingConflict ? -1 : 0}
                  type="button"
                  className={dangerCls}
                  disabled={resolvingConflict}
                  onClick={() => void keepMyEdits(conflict.onKeepMine)}
                >
                  Keep my edits
                </button>
              </div>
            </div>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={cn(creating && draft.publish ? primaryBtnCls : btnCls, 'w-full')}
            disabled={saving || uploading || conflict !== null}
            onClick={() => void save()}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}
            {saveLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
