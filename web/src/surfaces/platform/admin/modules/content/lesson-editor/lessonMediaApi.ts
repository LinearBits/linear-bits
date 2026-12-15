import { platformAuthRequest } from '@linearbits/shared/api/client';
import { isLessonMediaUrl } from '@linearbits/shared/lessons/media';

export type LessonMediaType = 'video' | 'audio';

const FORMATS: Record<string, { mediaType: LessonMediaType; mime: string; aliases: string[] }> = {
  mp4: { mediaType: 'video', mime: 'video/mp4', aliases: ['video/mp4'] },
  webm: { mediaType: 'video', mime: 'video/webm', aliases: ['video/webm'] },
  mp3: { mediaType: 'audio', mime: 'audio/mpeg', aliases: ['audio/mpeg', 'audio/mp3'] },
  m4a: { mediaType: 'audio', mime: 'audio/mp4', aliases: ['audio/mp4', 'audio/x-m4a'] },
  ogg: { mediaType: 'audio', mime: 'audio/ogg', aliases: ['audio/ogg'] },
  wav: { mediaType: 'audio', mime: 'audio/wav', aliases: ['audio/wav', 'audio/x-wav'] },
};

export const LESSON_MEDIA_ACCEPT = Object.values(FORMATS)
  .flatMap(({ aliases }) => aliases)
  .join(',');

const MAX_LESSON_MEDIA_BYTES = 50 * 1024 * 1024;

export function lessonMediaFormat(file: File): { mediaType: LessonMediaType; mime: string } {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const format = FORMATS[extension];
  if (!format || (file.type && !format.aliases.includes(file.type.toLowerCase()))) {
    throw new Error('Choose an MP4 or WebM video, or an MP3, M4A, OGG, or WAV audio file.');
  }
  if (file.size === 0 || file.size > MAX_LESSON_MEDIA_BYTES) {
    throw new Error('Media files must be nonempty and at most 50 MB.');
  }
  return format;
}

export async function uploadLessonMedia(file: File): Promise<{
  src: string;
  mediaType: LessonMediaType;
}> {
  const format = lessonMediaFormat(file);
  const result = await platformAuthRequest<{
    media: { src: string; mime: string; bytes: number };
  }>(
    `/api/admin/lesson-media?name=${encodeURIComponent(file.name)}`,
    { method: 'POST', body: file, headers: { 'Content-Type': format.mime } },
    5 * 60_000,
  );
  if (!result.ok) throw new Error(result.error);
  const media = result.data?.media;
  if (
    !media ||
    !isLessonMediaUrl(media.src) ||
    media.mime !== format.mime ||
    media.bytes !== file.size
  ) {
    throw new Error('The media server returned an invalid upload.');
  }
  return { src: media.src, mediaType: format.mediaType };
}
