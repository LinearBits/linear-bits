import SimpleImage from '@editorjs/simple-image';
import { apiUrl } from '@linearbits/shared/api/request';
import { isLessonImageUrl } from '@linearbits/shared/lessons/media';
import { uploadAdminMemorySceneImage } from '../../memory/memoryScenesApi';
import {
  SCENE_IMAGE_ACCEPT,
  prepareSceneImageUpload,
  sceneImageUploadName,
} from '../../memory/sceneImageUpload';
import { h, ICONS, labeled, type ToolCtor, type UploadGuardConfig } from './dom';

type ImageData = {
  url: string;
  caption: string;
  alt?: string;
  withBorder?: boolean;
  withBackground?: boolean;
  stretched?: boolean;
  width?: number;
  height?: number;
};

type ImagePasteEvent =
  | { type: 'tag'; detail: { data: HTMLImageElement } }
  | { type: 'pattern'; detail: { data: string } }
  | { type: 'file'; detail: { file: File } };

/** The parts of `@editorjs/simple-image` this tool extends — it ships no types. */
type SimpleImageInstance = {
  data: ImageData;
  /** Live view nodes; the `data` setter pushes `url` onto `image.src` through them. */
  nodes: { wrapper: HTMLElement | null; image: HTMLImageElement | null };
  render(): HTMLElement;
  save(blockContent: HTMLElement): ImageData | Promise<ImageData>;
  onPaste(event: ImagePasteEvent): void;
};

const SimpleImageBase = SimpleImage as unknown as {
  new (options: ToolCtor<ImageData>): SimpleImageInstance;
};

const HINT = 'Choose, drop, or paste a WebP, PNG, or JPEG image, or enter an https URL.';
const REJECTED =
  'Only https image URLs or uploaded images can be stored, so this source was not kept.';

/**
 * SimpleImage with the sources the lesson format cannot hold taken away.
 *
 * Uploaded images use the same content-addressed store as Scene Book artwork.
 * Its root-relative src stays portable across development and production.
 */
export class LessonImageTool extends SimpleImageBase {
  private readonly onSaveBlockedChange?: UploadGuardConfig['onSaveBlockedChange'];
  private saveBlocked = false;
  private note: HTMLDivElement | null = null;
  private urlInput: HTMLInputElement | null = null;
  private fileInput: HTMLInputElement | null = null;
  private chooseButton: HTMLButtonElement | null = null;
  private uploading = false;
  private pendingUpload: Promise<void> | null = null;
  private uploadError: Error | null = null;
  private meta: { alt?: string; width?: number; height?: number } = {};

  constructor(options: ToolCtor<ImageData>) {
    super(options);
    if (options.data) {
      this.meta = {
        ...(options.data.alt ? { alt: options.data.alt } : {}),
        ...(options.data.width != null ? { width: options.data.width } : {}),
        ...(options.data.height != null ? { height: options.data.height } : {}),
      };
    }
    this.onSaveBlockedChange = (
      options.config as UploadGuardConfig | undefined
    )?.onSaveBlockedChange;
  }

  static get toolbox() {
    return { title: 'Image', icon: ICONS.image };
  }

  static get pasteConfig() {
    return {
      patterns: { image: /https:\/\/\S+\.(gif|jpe?g|tiff|png|webp)(?:[?#]\S*)?$/i },
      tags: [{ img: { src: true } }],
      files: { mimeTypes: SCENE_IMAGE_ACCEPT.split(',') },
    };
  }

  override render(): HTMLElement {
    const wrapper = super.render();
    const urlInput = h('input', 'le-input', {
      value: this.data.url,
      placeholder: 'https://…/diagram.png',
      spellcheck: false,
    });
    const handleUrlEdit = () => this.applyUrl(urlInput.value.trim());
    urlInput.addEventListener('input', handleUrlEdit);
    urlInput.addEventListener('change', handleUrlEdit);
    this.urlInput = urlInput;
    const note = h('div', 'le-note');
    this.note = note;
    note.setAttribute('role', 'status');
    const fileInput = h('input', '', { type: 'file', accept: SCENE_IMAGE_ACCEPT });
    fileInput.hidden = true;
    fileInput.setAttribute('aria-label', 'Upload lesson image');
    fileInput.addEventListener('change', () => this.uploadFiles(fileInput.files));
    this.fileInput = fileInput;
    const chooseButton = h('button', 'le-addbtn', { type: 'button', textContent: 'Choose image…' });
    chooseButton.addEventListener('click', () => fileInput.click());
    this.chooseButton = chooseButton;
    wrapper.addEventListener('dragover', (event) => {
      if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      wrapper.classList.add('le-image-dragging');
    });
    wrapper.addEventListener('dragleave', (event) => {
      if (!wrapper.contains(event.relatedTarget as Node))
        wrapper.classList.remove('le-image-dragging');
    });
    wrapper.addEventListener('drop', (event) => {
      wrapper.classList.remove('le-image-dragging');
      if (!event.dataTransfer?.files.length) return;
      event.preventDefault();
      event.stopPropagation();
      this.uploadFiles(event.dataTransfer.files);
    });
    wrapper.addEventListener('paste', (event) => {
      if (!event.clipboardData?.files.length) return;
      event.preventDefault();
      event.stopPropagation();
      this.uploadFiles(event.clipboardData.files);
    });
    wrapper.append(chooseButton, fileInput, labeled('Image URL', urlInput), note);
    if (this.data.url.startsWith('/api/') && this.nodes.image) {
      this.nodes.image.src = apiUrl(this.data.url);
    }
    this.showNote(this.data.url);
    return wrapper;
  }

  override onPaste(event: ImagePasteEvent): void {
    if (event.type === 'file') {
      this.startUpload(event.detail.file);
      return;
    }
    const pasted = event.type === 'tag' ? event.detail.data.src : event.detail.data;
    if (!isLessonImageUrl(pasted)) {
      this.showNote(pasted);
      return;
    }
    super.onPaste(event);
    this.uploadError = null;
    if (!this.uploading) this.markSaveBlocked(false);
    // `save` reads the URL field back, so a paste has to land in it too.
    if (this.urlInput) this.urlInput.value = this.data.url;
    this.showNote(this.data.url);
  }

  override async save(blockContent: HTMLElement): Promise<ImageData> {
    if (this.pendingUpload) await this.pendingUpload;
    if (this.uploadError) throw this.uploadError;
    const data = await super.save(blockContent);
    // The base class reads the rendered `<img>`, and an emptied `src` resolves
    // back to the console's own page URL — https, so the adapter would store
    // that as the image. The field is what the operator actually asked for.
    const typed = this.urlInput?.value.trim();
    if (typed !== undefined) {
      if (typed && !isLessonImageUrl(typed)) {
        this.markSaveBlocked(true);
        this.showNote(typed);
        throw new Error(REJECTED);
      }
      data.url = typed;
    }
    if (this.meta.alt) data.alt = this.meta.alt;
    if (this.meta.width != null) data.width = this.meta.width;
    if (this.meta.height != null) data.height = this.meta.height;
    return data;
  }

  private applyUrl(url: string) {
    if (url && !isLessonImageUrl(url)) {
      this.markSaveBlocked(true);
      this.showNote(url);
      return;
    }
    this.data = { ...this.data, url };
    this.uploadError = null;
    if (!this.uploading) this.markSaveBlocked(false);
    if (url.startsWith('/api/') && this.nodes.image) this.nodes.image.src = apiUrl(url);
    this.showNote(url);
  }

  private uploadFiles(files: FileList | null) {
    if (!files?.length || this.uploading) return;
    if (files.length !== 1) {
      this.uploadError = new Error('Choose one image at a time for this lesson block.');
      this.markSaveBlocked(true);
      this.showStatus(this.uploadError.message, true);
      return;
    }
    const file = files[0];
    if (file) this.startUpload(file);
  }

  private startUpload(file: File) {
    if (this.uploading) return;
    this.uploadError = null;
    this.markSaveBlocked(true);
    const pending = this.uploadFile(file);
    this.pendingUpload = pending;
    void pending.then(() => {
      if (this.pendingUpload === pending) this.pendingUpload = null;
    });
  }

  private async uploadFile(file: File) {
    if (this.uploading) return;
    this.uploading = true;
    if (this.fileInput) this.fileInput.disabled = true;
    if (this.chooseButton) {
      this.chooseButton.disabled = true;
      this.chooseButton.textContent = 'Uploading image…';
    }
    this.showStatus('Preparing image…', false);
    try {
      const prepared = await prepareSceneImageUpload(file);
      this.showStatus('Uploading image… Save will wait for it.', false);
      const result = await uploadAdminMemorySceneImage(
        prepared.blob,
        sceneImageUploadName(file, prepared.blob),
      );
      if (!result.ok) throw new Error(result.error);
      const src = result.data.image.src;
      if (!isLessonImageUrl(src)) throw new Error('The image server returned an invalid URL.');
      this.applyUrl(src);
      if (this.urlInput) {
        this.urlInput.value = src;
        this.urlInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      this.showStatus('Image uploaded. Save the lesson to publish it.', false);
    } catch (error) {
      this.uploadError = error instanceof Error ? error : new Error('Image could not be uploaded.');
      this.showStatus(this.uploadError.message, true);
    } finally {
      this.uploading = false;
      if (this.fileInput) {
        this.fileInput.disabled = false;
        this.fileInput.value = '';
      }
      if (this.chooseButton) {
        this.chooseButton.disabled = false;
        this.chooseButton.textContent = 'Choose image…';
      }
      if (!this.uploadError) this.markSaveBlocked(false);
    }
  }

  removed(): void {
    this.markSaveBlocked(false);
  }

  private markSaveBlocked(blocked: boolean): void {
    if (this.saveBlocked === blocked) return;
    this.saveBlocked = blocked;
    this.onSaveBlockedChange?.(this, blocked);
  }

  private showStatus(message: string, bad: boolean) {
    if (!this.note) return;
    this.note.textContent = message;
    this.note.classList.toggle('le-note--bad', bad);
  }

  private showNote(url: string) {
    if (!this.note) return;
    const rejected = Boolean(url) && !isLessonImageUrl(url);
    this.showStatus(rejected ? REJECTED : HINT, rejected);
  }
}
