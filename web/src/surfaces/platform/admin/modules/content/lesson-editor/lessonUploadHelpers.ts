import { createContext, useContext } from 'react';
import {
  isHttpsUrl,
  isLessonImageUrl,
  isLessonMediaUrl,
  isSafeEmbedUrl,
  type LessonEmbedProvider,
} from '@linearbits/shared/lessons/media';
import type { ProblemOption } from './lessonBlocks';
import { lessonMediaFormat, uploadLessonMedia, type LessonMediaType } from './lessonMediaApi';
import { uploadAdminMemorySceneImage } from '../memory/memoryScenesApi';
import { prepareSceneImageUpload, sceneImageUploadName } from '../memory/sceneImageUpload';

export const IMAGE_HINT =
  'Choose, drop, or paste a WebP, PNG, or JPEG image, or enter an https URL.';
export const IMAGE_REJECTED =
  'Only https image URLs or uploaded images can be stored, so this source was not kept.';

export const MEDIA_HINT = 'Choose, drop, or paste an MP4, WebM, MP3, M4A, OGG, or WAV file.';
export const MEDIA_REJECTED = 'Use an https URL or an uploaded media file.';

export type SaveBlockRegistry = {
  setBlocked: (blockId: string, blocked: boolean) => void;
};

const NOOP_SAVE_REGISTRY: SaveBlockRegistry = {
  setBlocked: () => undefined,
};

export const SaveBlockRegistryContext = createContext<SaveBlockRegistry>(NOOP_SAVE_REGISTRY);

export function useSaveBlockRegistry(): SaveBlockRegistry {
  return useContext(SaveBlockRegistryContext);
}

export const LessonProblemsContext = createContext<readonly ProblemOption[]>([]);

export function useLessonProblems(): readonly ProblemOption[] {
  return useContext(LessonProblemsContext);
}

export async function uploadLessonImageFile(file: File): Promise<string> {
  const prepared = await prepareSceneImageUpload(file);
  const result = await uploadAdminMemorySceneImage(
    prepared.blob,
    sceneImageUploadName(file, prepared.blob),
  );
  if (!result.ok) throw new Error(result.error);
  const src = result.data.image.src;
  if (!isLessonImageUrl(src)) {
    throw new Error('The image server returned an invalid URL.');
  }
  return src;
}

export async function uploadLessonMediaFile(
  file: File,
): Promise<{ src: string; mediaType: LessonMediaType }> {
  lessonMediaFormat(file);
  return uploadLessonMedia(file);
}

export function validateSingleFile(files: FileList | readonly File[] | null, noun: string): File {
  if (!files || files.length === 0) {
    throw new Error(`Choose ${noun} to upload.`);
  }
  if (files.length !== 1) {
    throw new Error(`Choose one ${noun} at a time for this lesson block.`);
  }
  const file = files[0];
  if (!file) throw new Error(`Choose ${noun} to upload.`);
  return file;
}

export function isValidImageInput(url: string): boolean {
  const trimmed = url.trim();
  return trimmed === '' || isLessonImageUrl(trimmed);
}

export function isValidMediaInput(url: string): boolean {
  const trimmed = url.trim();
  return trimmed === '' || isLessonMediaUrl(trimmed);
}

export function deriveEmbedUrl(provider: LessonEmbedProvider, source: string): string {
  const trimmed = source.trim();
  if (!isHttpsUrl(trimmed)) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }
  const host = parsed.hostname.toLowerCase();
  if (provider === 'youtube') {
    let id = '';
    if (host === 'youtu.be') {
      id = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
    } else if (/youtube\.com$/.test(host)) {
      if (parsed.pathname === '/watch') id = parsed.searchParams.get('v') ?? '';
      else if (parsed.pathname.startsWith('/shorts/'))
        id = parsed.pathname.slice('/shorts/'.length).split('/')[0] ?? '';
      else if (parsed.pathname.startsWith('/embed/'))
        id = parsed.pathname.slice('/embed/'.length).split('/')[0] ?? '';
    }
    if (id && /^[A-Za-z0-9_-]{4,32}$/.test(id)) {
      return `https://www.youtube.com/embed/${id}`;
    }
  }
  if (provider === 'vimeo' && /vimeo\.com$/.test(host)) {
    const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
    if (/^\d+$/.test(seg)) return `https://player.vimeo.com/video/${seg}`;
  }
  if (provider === 'codepen' && /codepen\.io$/.test(host)) {
    const parts = parsed.pathname.replace(/^\/+/, '').split('/');
    if (parts.length >= 3 && parts[1] === 'pen' && parts[2]) {
      return `https://codepen.io/${parts[0]}/embed/${parts[2]}`;
    }
  }
  return isSafeEmbedUrl(trimmed, provider) ? trimmed : '';
}
