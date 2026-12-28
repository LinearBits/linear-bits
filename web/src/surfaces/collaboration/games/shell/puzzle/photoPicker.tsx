/**
 * Shared picture picker for the photo-based games (jigsaw, photo slide).
 * Offers the built-in cat scene, the user's uploaded photos, uploading new
 * ones (click or drag-drop), and deleting saved ones. All local-only.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Trash2Icon, UploadIcon } from 'lucide-react';
import { announce, ConfirmDialog, focusRing } from '@linearbits/sdk/ui';
import { rescueFocus } from '@linearbits/sdk/ui';
import { PageGrid } from '@linearbits/sdk/ui';
import { formatDate } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { CatArt, IMG_H, IMG_W } from './catArt';
import {
  fileToPuzzleDataUrl,
  puzzleNameFromFile,
  readGallery,
  writeGallery,
  type SavedPuzzle,
} from './lib';

/** A playable picture: the built-in cat scene or an uploaded photo (data URL). */
export interface PictureDef {
  id: string;
  name: string;
  art: 'cat' | string;
}

const PICTURE_MIN = 'clamp(9rem, 42vw, 15rem)';

export function PictureThumb({ picture, className }: { picture: PictureDef; className?: string }) {
  return picture.art === 'cat' ? (
    <svg
      className={className}
      viewBox={`0 0 ${IMG_W} ${IMG_H}`}
      role="img"
      aria-label={picture.name}
    >
      <CatArt uid={`-thumb-${picture.id}`} />
    </svg>
  ) : (
    <img src={picture.art} alt={picture.name} className={cn('object-cover', className)} />
  );
}

function PictureCard({
  name,
  hint,
  deleteLabel,
  onPlay,
  onDelete,
  children,
}: {
  name: string;
  hint: string;
  deleteLabel?: string;
  onPlay: () => void;
  onDelete?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-edge bg-panel shadow-theme-sm transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-theme-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <button
        tabIndex={0}
        type="button"
        onClick={onPlay}
        data-saved-photo={onDelete ? '' : undefined}
        className={cn(focusRing, 'block w-full rounded-2xl text-start')}
      >
        <div className="aspect-[4/3] w-full overflow-hidden bg-panel2">{children}</div>
        <div className="px-3 py-2">
          <p className="truncate text-sm font-semibold text-ink">{name}</p>
          <p className="truncate text-[length:var(--fs-2xs)] font-medium uppercase tracking-[0.14em] text-ink3">
            {hint}
          </p>
        </div>
      </button>
      {onDelete ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onDelete}
          aria-label={deleteLabel}
          className={cn(
            focusRing,
            'absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-edge bg-[var(--surface-glass)] text-ink3 backdrop-blur-xl transition hover:text-bad',
          )}
        >
          <Trash2Icon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export function PhotoPicker({
  prompt,
  onPick,
}: {
  prompt: string;
  onPick: (picture: PictureDef) => void;
}) {
  const t = useArcadeStrings().puzzle.photo;
  const { isRtl } = useGamesLocale();
  const catPicture: PictureDef = { id: 'cat', name: t.catPicture, art: 'cat' };
  const [saved, setSaved] = useState<SavedPuzzle[]>(readGallery);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SavedPuzzle | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLElement>(null);
  const deletedAt = useRef<number | null>(null);
  // Mirrors `saved` so an in-flight upload never clobbers a concurrent change.
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const busyRef = useRef(false);
  const copyRef = useRef(t);
  copyRef.current = t;

  const addFiles = useCallback(async (files: FileList | File[]) => {
    if (busyRef.current) return;
    setError(null);
    const file = [...files].find((f) => f.type.startsWith('image/'));
    if (!file) {
      setError(copyRef.current.notAnImage);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const dataUrl = await fileToPuzzleDataUrl(file);
      const item: SavedPuzzle = {
        id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        name: puzzleNameFromFile(file),
        dataUrl,
        createdAt: Date.now(),
      };
      const next = [item, ...savedRef.current];
      if (!writeGallery(next)) {
        setError(copyRef.current.storageFull);
        return;
      }
      setSaved(next);
      announce(copyRef.current.added(item.name));
    } catch {
      setError(copyRef.current.readFailed);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const remove = useCallback((id: string) => {
    deletedAt.current = savedRef.current.findIndex((p) => p.id === id);
    const next = savedRef.current.filter((p) => p.id !== id);
    writeGallery(next);
    setSaved(next);
  }, []);

  // The deleted card took its button with it: focus the photo now in its
  // place (or the one before it), or "Add a photo" once none are left.
  useEffect(() => {
    const index = deletedAt.current;
    if (index == null || pendingDelete) return;
    deletedAt.current = null;
    rescueFocus(() => {
      const cards = gridRef.current?.querySelectorAll<HTMLElement>('[data-saved-photo]');
      return cards?.[Math.min(index, cards.length - 1)] ?? addRef.current;
    });
  }, [saved, pendingDelete]);

  return (
    <div className="ws-scroll min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-6">
        <p className="text-sm text-ink2">{prompt}</p>
        {error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-bad">
            {error}
          </p>
        ) : null}
        <PageGrid ref={gridRef} min={PICTURE_MIN} className="mt-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!busy) void addFiles(e.dataTransfer.files);
            }}
          >
            <button
              tabIndex={busy ? -1 : 0}
              ref={addRef}
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              aria-busy={busy || undefined}
              className={cn(
                focusRing,
                'flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-edge2 bg-panel text-ink3 transition hover:border-accent/60 hover:text-accent motion-reduce:transition-none',
                dragOver && 'border-accent bg-accent/5 text-accent',
                busy && 'cursor-wait opacity-60',
              )}
            >
              <UploadIcon aria-hidden="true" className="h-6 w-6" />
              <span className="text-sm font-semibold">{busy ? t.preparing : t.add}</span>
              <span className="px-3 text-center text-[length:var(--fs-2xs)] uppercase tracking-[0.14em]">
                {t.dropHint}
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          <PictureCard name={catPicture.name} hint={t.builtIn} onPlay={() => onPick(catPicture)}>
            <PictureThumb picture={catPicture} className="h-full w-full" />
          </PictureCard>

          {saved.map((p) => (
            <PictureCard
              key={p.id}
              name={p.name}
              hint={formatDate(p.createdAt)}
              deleteLabel={t.deleteNamed(p.name)}
              onPlay={() => onPick({ id: p.id, name: p.name, art: p.dataUrl })}
              onDelete={() => setPendingDelete(p)}
            >
              <img src={p.dataUrl} alt={p.name} className="h-full w-full object-cover" />
            </PictureCard>
          ))}
        </PageGrid>
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={t.deleteTitle}
        body={t.deleteBody(pendingDelete?.name ?? '')}
        confirmLabel={t.deleteConfirm}
        cancelLabel={t.deleteCancel}
        dir={isRtl ? 'rtl' : 'ltr'}
        onConfirm={() => {
          if (pendingDelete) remove(pendingDelete.id);
          setPendingDelete(null);
        }}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
