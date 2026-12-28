import { useEffect, useRef, useState } from 'react';
import { ImagePlusIcon, Loader2Icon } from 'lucide-react';
import { BUTTON, PANEL, PANEL_HINT, PANEL_TITLE, PRIMARY_BUTTON } from './composerStyles';
import { prepareSceneImageUpload } from './sceneImageUpload';

const ACCEPT = 'image/webp,image/png,image/jpeg';
const MAX_BYTES = 20 * 1024 * 1024;

type Selection = { file: File; preview: string };

function imageMime(file: File): string | null {
  if (ACCEPT.split(',').includes(file.type)) return file.type;
  const extension = file.name.toLowerCase().split('.').pop();
  if (extension === 'webp') return 'image/webp';
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  return null;
}

export function ArticleCoverUpload({
  slug,
  coverSrc,
  onCoverSrcChange,
  onPendingChange,
}: {
  slug: string;
  coverSrc: string;
  onCoverSrcChange: (src: string) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const [replaceNeeded, setReplaceNeeded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [savedSlug, setSavedSlug] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestVersion = useRef(0);

  useEffect(
    () => () => {
      if (selection) URL.revokeObjectURL(selection.preview);
    },
    [selection],
  );
  useEffect(
    () => () => {
      requestVersion.current += 1;
      abortRef.current?.abort();
    },
    [],
  );
  useEffect(() => {
    requestVersion.current += 1;
    abortRef.current?.abort();
    setUploading(false);
    setReplaceNeeded(false);
    setError('');
  }, [slug]);
  useEffect(() => {
    if (
      savedSlug !== null &&
      coverSrc !== '' &&
      coverSrc !== `/articles/covers/${savedSlug}.webp`
    ) {
      setSavedSlug(null);
    }
  }, [coverSrc, savedSlug]);
  const coverMoved =
    savedSlug !== null && savedSlug !== slug && coverSrc === `/articles/covers/${savedSlug}.webp`;
  useEffect(() => {
    onPendingChange(Boolean(selection) || coverMoved);
  }, [selection, coverMoved, onPendingChange]);
  useEffect(() => {
    if (coverMoved) setStatus(`The cover was saved for ${savedSlug}. Choose a cover for ${slug}.`);
    else if (savedSlug !== null && savedSlug === slug) {
      setStatus(`Saved public/articles/covers/${slug}.webp. Save the article draft to use it.`);
    }
  }, [coverMoved, savedSlug, slug]);

  if (!import.meta.env.DEV) return null;

  const chooseFiles = (files: FileList | File[] | null) => {
    if (!files?.length || uploading) return;
    setStatus('');
    setReplaceNeeded(false);
    if (files.length !== 1) {
      setSelection(null);
      setError('Choose one cover image at a time.');
      return;
    }
    const file = files[0];
    if (!file) return;
    const mime = imageMime(file);
    if (!mime) {
      setSelection(null);
      setError('Choose a WebP, PNG, or JPEG image.');
      return;
    }
    if (!file.size || file.size > MAX_BYTES) {
      setSelection(null);
      setError('Choose an image smaller than 20 MB.');
      return;
    }
    setSelection({ file, preview: URL.createObjectURL(file) });
    setError('');
  };

  const saveCover = async (replace: boolean) => {
    if (!selection || uploading) return;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setError('Set a valid article slug before saving the cover.');
      return;
    }
    const operation = ++requestVersion.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setUploading(true);
    setError('');
    try {
      const mime = imageMime(selection.file);
      if (!mime) throw new Error('Choose a WebP, PNG, or JPEG image.');
      const source =
        selection.file.type === mime
          ? selection.file
          : new File([selection.file], selection.file.name, { type: mime });
      const prepared = await prepareSceneImageUpload(source);
      if (operation !== requestVersion.current) return;
      const query = new URLSearchParams({ slug });
      if (replace) query.set('replace', '1');
      const response = await fetch(`/__local/article-cover?${query}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': prepared.blob.type,
          'X-Local-Article-Cover': '1',
        },
        body: prepared.blob,
        signal: controller.signal,
      });
      // A proxy or size refusal answers with HTML, not the endpoint's JSON.
      const parsed = await response.json().catch(() => null);
      const result = (parsed && typeof parsed === 'object' ? parsed : {}) as {
        src?: string;
        error?: string;
        detail?: string;
      };
      if (operation !== requestVersion.current) return;
      if (!response.ok || !result.src) {
        if (response.status === 409) setReplaceNeeded(true);
        throw new Error(result.detail || result.error || 'Cover could not be saved.');
      }
      onCoverSrcChange(result.src);
      setSavedSlug(slug);
      setSelection(null);
      setReplaceNeeded(false);
      setPreviewVersion((version) => version + 1);
      setStatus(`Saved public/articles/covers/${slug}.webp. Save the article draft to use it.`);
    } catch (uploadError) {
      if (operation !== requestVersion.current || controller.signal.aborted) return;
      setError(uploadError instanceof Error ? uploadError.message : 'Cover could not be saved.');
    } finally {
      if (operation === requestVersion.current) setUploading(false);
    }
  };

  const target = `public/articles/covers/${slug || '<slug>'}.webp`;
  const currentPreview = replaceNeeded
    ? `/articles/covers/${slug}.webp?v=${previewVersion}`
    : coverSrc
      ? `${coverSrc}${coverSrc.includes('?') ? '&' : '?'}v=${previewVersion}`
      : '';

  return (
    <section aria-label="Article cover upload" className={`${PANEL} space-y-3`}>
      <div>
        <h2 className={PANEL_TITLE}>Cover Image</h2>
        <p className={PANEL_HINT}>
          In local development, choose or drop a WebP, PNG, or JPEG. Saving converts it to WebP at{' '}
          <code>{target}</code>.
        </p>
      </div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          chooseFiles(event.dataTransfer.files);
        }}
        className={`flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3 ${dragging ? 'border-good bg-goodbg' : 'border-edge2'}`}
      >
        <input
          ref={inputRef}
          aria-label="Choose article cover image"
          type="file"
          accept={ACCEPT}
          disabled={uploading}
          className="sr-only"
          onChange={(event) => {
            chooseFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <button
          tabIndex={uploading ? -1 : 0}
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className={BUTTON}
        >
          <ImagePlusIcon size={16} aria-hidden="true" />
          Choose cover image
        </button>
        <span className="text-xs text-ink3">or drop one here</span>
      </div>
      {selection ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs text-ink2">Selected: {selection.file.name}</p>
            <img
              src={selection.preview}
              alt="Selected cover preview"
              className="w-full rounded-lg"
            />
          </div>
          {currentPreview ? (
            <div>
              <p className="mb-1 text-xs text-ink2">Current cover</p>
              <img src={currentPreview} alt="Current article cover" className="w-full rounded-lg" />
            </div>
          ) : null}
        </div>
      ) : null}
      {selection ? (
        <button
          tabIndex={uploading ? -1 : 0}
          type="button"
          disabled={uploading}
          aria-busy={uploading}
          onClick={() => void saveCover(replaceNeeded)}
          className={PRIMARY_BUTTON}
        >
          {uploading ? (
            <Loader2Icon
              size={16}
              className="animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {replaceNeeded ? 'Replace existing cover' : 'Save cover to article assets'}
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
      {status ? (
        <p role="status" className="text-sm text-good">
          {status}
        </p>
      ) : null}
    </section>
  );
}
