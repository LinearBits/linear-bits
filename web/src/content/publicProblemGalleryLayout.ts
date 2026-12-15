export const PUBLIC_PROBLEM_GALLERY_IMAGE_SIZES = '(max-width: 720px) calc(100vw - 2rem), 720px';
export const PUBLIC_PROBLEM_GALLERY_AVIF_MEDIA = '(max-width: 540px)';

export function publicProblemGalleryAvif(srcSet: string | undefined): string | undefined {
  return srcSet?.split(' ', 1)[0]?.replace(/\.webp$/, '.avif');
}
