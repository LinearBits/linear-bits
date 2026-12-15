/**
 * Crop geometry for the cipher art bake — pure functions, so the build
 * script's only non-trivial arithmetic is unit-tested where vitest can see it.
 */
export type Box = readonly [left: number, top: number, width: number, height: number];

export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Thumbnail contract shared by the bake and the page's `width`/`height` attributes. */
export const CIPHER_THUMB = { width: 720, height: 540, aspect: 4 / 3, quality: 78 } as const;
export const CIPHER_SHEET = { maxWidth: 1376, quality: 75 } as const;

/**
 * Expands a box to the target aspect about its own centre, then clamps it
 * inside the image — an author boxes the subject, the tool pads it.
 *
 * A box wider than the image (or taller) is shrunk to fit while keeping the
 * aspect, so the result is always a valid extract region with the exact aspect
 * (to the pixel) and never overruns an edge by rounding.
 */
export function fitCropToAspect(
  box: Box,
  imageWidth: number,
  imageHeight: number,
  aspect = CIPHER_THUMB.aspect,
): Region {
  if (imageWidth <= 0 || imageHeight <= 0) throw new Error('fitCropToAspect: empty image');
  const [boxLeft, boxTop, boxWidth, boxHeight] = box;
  const centreX = boxLeft + boxWidth / 2;
  const centreY = boxTop + boxHeight / 2;
  let width = Math.max(1, boxWidth);
  let height = Math.max(1, boxHeight);
  if (width / height < aspect) width = height * aspect;
  else height = width / aspect;
  if (width > imageWidth) {
    width = imageWidth;
    height = width / aspect;
  }
  if (height > imageHeight) {
    height = imageHeight;
    width = height * aspect;
  }
  width = Math.floor(width);
  height = Math.floor(height);
  const left = Math.round(Math.min(Math.max(0, centreX - width / 2), imageWidth - width));
  const top = Math.round(Math.min(Math.max(0, centreY - height / 2), imageHeight - height));
  return { left, top, width, height };
}

/** Clamps an authored box inside the image without changing its aspect. */
export function clampBox(box: Box, imageWidth: number, imageHeight: number): Region {
  const left = Math.min(Math.max(0, Math.round(box[0])), Math.max(0, imageWidth - 1));
  const top = Math.min(Math.max(0, Math.round(box[1])), Math.max(0, imageHeight - 1));
  const width = Math.max(1, Math.min(Math.round(box[2]), imageWidth - left));
  const height = Math.max(1, Math.min(Math.round(box[3]), imageHeight - top));
  return { left, top, width, height };
}
