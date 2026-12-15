import { apiUrl } from '@linearbits/shared/api/request';
import { isLessonMediaUrl } from '@linearbits/shared/lessons/media';
import {
  LESSON_MEDIA_ACCEPT,
  lessonMediaFormat,
  uploadLessonMedia,
  type LessonMediaType,
} from '../lessonMediaApi';
import { h, ICONS, labeled, type ToolCtor, type UploadGuardConfig } from './dom';

type MediaData = { mediaType: LessonMediaType; src: string; caption: string };
type MediaPasteEvent = { type: 'file'; detail: { file: File } };

export class LessonMediaTool {
  private data: MediaData;
  private srcInput: HTMLInputElement | null = null;
  private typeInput: HTMLSelectElement | null = null;
  private captionInput: HTMLInputElement | null = null;
  private preview: HTMLDivElement | null = null;
  private note: HTMLDivElement | null = null;
  private fileInput: HTMLInputElement | null = null;
  private chooseButton: HTMLButtonElement | null = null;
  private pendingUpload: Promise<void> | null = null;
  private uploadError: Error | null = null;
  private readonly onSaveBlockedChange?: UploadGuardConfig['onSaveBlockedChange'];
  private saveBlocked = false;

  constructor({ data, config }: ToolCtor<MediaData>) {
    this.onSaveBlockedChange = (config as UploadGuardConfig | undefined)?.onSaveBlockedChange;
    this.data = {
      mediaType: data?.mediaType === 'audio' ? 'audio' : 'video',
      src: data?.src ?? '',
      caption: data?.caption ?? '',
    };
  }

  static get toolbox() {
    return { title: 'Video / audio', icon: ICONS.media };
  }

  static get pasteConfig() {
    return { files: { mimeTypes: LESSON_MEDIA_ACCEPT.split(',') } };
  }

  static get sanitize() {
    return { mediaType: true, src: true, caption: true };
  }

  render(): HTMLElement {
    const wrapper = h('div', 'le-media');
    const typeInput = h('select', 'le-select');
    typeInput.append(
      h('option', '', { value: 'video', textContent: 'Video' }),
      h('option', '', { value: 'audio', textContent: 'Audio' }),
    );
    typeInput.value = this.data.mediaType;
    typeInput.addEventListener('change', () => this.updatePreview());
    this.typeInput = typeInput;

    const srcInput = h('input', 'le-input', {
      value: this.data.src,
      placeholder: 'https://… or upload a file',
      spellcheck: false,
    });
    const handleSrcEdit = () => {
      const value = srcInput.value.trim();
      if (!this.pendingUpload && (!value || isLessonMediaUrl(value))) {
        this.uploadError = null;
        this.markSaveBlocked(false);
      } else if (value && !isLessonMediaUrl(value)) {
        this.markSaveBlocked(true);
      }
      this.updatePreview();
    };
    srcInput.addEventListener('input', handleSrcEdit);
    srcInput.addEventListener('change', handleSrcEdit);
    this.srcInput = srcInput;
    const captionInput = h('input', 'le-input', {
      value: this.data.caption,
      placeholder: 'Optional caption',
    });
    this.captionInput = captionInput;

    const fileInput = h('input', '', { type: 'file', accept: LESSON_MEDIA_ACCEPT });
    fileInput.hidden = true;
    fileInput.setAttribute('aria-label', 'Upload lesson video or audio');
    fileInput.addEventListener('change', () => this.uploadFiles(fileInput.files));
    this.fileInput = fileInput;
    const chooseButton = h('button', 'le-addbtn', {
      type: 'button',
      textContent: 'Choose video or audio…',
    });
    chooseButton.addEventListener('click', () => fileInput.click());
    this.chooseButton = chooseButton;

    const preview = h('div', 'le-media-preview');
    this.preview = preview;
    const note = h('div', 'le-note');
    note.setAttribute('role', 'status');
    this.note = note;
    wrapper.append(
      labeled('Media type', typeInput),
      chooseButton,
      fileInput,
      labeled('Media URL', srcInput),
      labeled('Caption', captionInput),
      preview,
      note,
    );
    wrapper.addEventListener('dragover', (event) => {
      if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      wrapper.classList.add('le-media-dragging');
    });
    wrapper.addEventListener('dragleave', (event) => {
      if (!wrapper.contains(event.relatedTarget as Node)) {
        wrapper.classList.remove('le-media-dragging');
      }
    });
    wrapper.addEventListener('drop', (event) => {
      wrapper.classList.remove('le-media-dragging');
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
    this.updatePreview();
    return wrapper;
  }

  onPaste(event: MediaPasteEvent): void {
    if (event.type === 'file') this.startUpload(event.detail.file);
  }

  async save(): Promise<MediaData> {
    if (this.pendingUpload) await this.pendingUpload;
    if (this.uploadError) throw this.uploadError;
    const src = this.srcInput?.value.trim() ?? this.data.src;
    if (src && !isLessonMediaUrl(src)) {
      this.markSaveBlocked(true);
      this.showStatus('Use an https URL or an uploaded media file.', true);
      throw new Error('Use an https URL or an uploaded media file.');
    }
    const mediaType = this.typeInput?.value === 'audio' ? 'audio' : 'video';
    return { mediaType, src, caption: this.captionInput?.value.trim() ?? this.data.caption };
  }

  private uploadFiles(files: FileList | null): void {
    if (!files?.length || this.pendingUpload) return;
    if (files.length !== 1) {
      this.uploadError = new Error('Choose one media file per lesson block.');
      this.markSaveBlocked(true);
      this.showStatus(this.uploadError.message, true);
      return;
    }
    this.startUpload(files[0]!);
  }

  private startUpload(file: File): void {
    if (this.pendingUpload) return;
    try {
      lessonMediaFormat(file);
    } catch (error) {
      this.uploadError = error as Error;
      this.markSaveBlocked(true);
      this.showStatus(this.uploadError.message, true);
      return;
    }
    this.uploadError = null;
    this.markSaveBlocked(true);
    this.setUploading(true);
    this.showStatus('Uploading media… Save will wait for it.', false);
    const pending = (async () => {
      try {
        const media = await uploadLessonMedia(file);
        this.data = { ...this.data, ...media };
        if (this.srcInput) {
          this.srcInput.value = media.src;
          this.srcInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (this.typeInput) this.typeInput.value = media.mediaType;
        this.updatePreview();
        this.showStatus('Media uploaded. Save the lesson to publish it.', false);
      } catch (error) {
        this.uploadError =
          error instanceof Error ? error : new Error('Media could not be uploaded.');
        this.showStatus(this.uploadError.message, true);
      } finally {
        this.setUploading(false);
        if (!this.uploadError) this.markSaveBlocked(false);
      }
    })();
    this.pendingUpload = pending;
    void pending.then(() => {
      if (this.pendingUpload === pending) this.pendingUpload = null;
    });
  }

  removed(): void {
    this.markSaveBlocked(false);
  }

  private markSaveBlocked(blocked: boolean): void {
    if (this.saveBlocked === blocked) return;
    this.saveBlocked = blocked;
    this.onSaveBlockedChange?.(this, blocked);
  }

  private setUploading(uploading: boolean): void {
    if (this.fileInput) {
      this.fileInput.disabled = uploading;
      if (!uploading) this.fileInput.value = '';
    }
    if (this.chooseButton) {
      this.chooseButton.disabled = uploading;
      this.chooseButton.textContent = uploading ? 'Uploading media…' : 'Choose video or audio…';
    }
  }

  private updatePreview(): void {
    if (!this.preview) return;
    this.preview.replaceChildren();
    if (this.uploadError) {
      this.showStatus(this.uploadError.message, true);
      return;
    }
    const src = this.srcInput?.value.trim() ?? this.data.src;
    if (!src) {
      this.showStatus('Choose, drop, or paste an MP4, WebM, MP3, M4A, OGG, or WAV file.', false);
      return;
    }
    if (!isLessonMediaUrl(src)) {
      this.showStatus('Use an https URL or an uploaded media file.', true);
      return;
    }
    const resolved = src.startsWith('/uploads/') ? apiUrl(src) : src;
    const media = this.typeInput?.value === 'audio' ? h('audio') : h('video');
    media.controls = true;
    media.preload = 'metadata';
    media.src = resolved;
    this.preview.append(media);
    this.showStatus('Preview this media before saving the lesson.', false);
  }

  private showStatus(message: string, bad: boolean): void {
    if (!this.note) return;
    this.note.textContent = message;
    this.note.classList.toggle('le-note--bad', bad);
  }
}
