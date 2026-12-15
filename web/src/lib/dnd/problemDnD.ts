/** MIME type for dragging a catalog problem onto the canvas. */
export const PROBLEM_DND_KEY = 'application/algomove-problem';
/** MIME type for dragging a memory room scene onto the canvas. */
export const SCENE_DND_KEY = 'application/algomove-scene';
/** MIME type for dragging an algorithm animation onto the canvas. */
export const ANIMATION_DND_KEY = 'application/algomove-animation';
/** MIME type for dragging a concept article or pattern lesson onto the canvas. */
export const ARTICLE_DND_KEY = 'application/algomove-article';
/** MIME type for dragging a 1-click topic bundle onto the canvas. */
export const BUNDLE_DND_KEY = 'application/algomove-bundle';

function normalizeProblemId(itemId: string): string | null {
  const id = itemId.trim();
  return id.length > 0 ? id : null;
}

export function encodeProblemDrag(itemId: string): string {
  return normalizeProblemId(itemId) ?? '';
}

export function decodeProblemDrag(raw: string): string | null {
  return normalizeProblemId(raw);
}

export function readProblemDrop(dataTransfer: DataTransfer): string | null {
  try {
    return decodeProblemDrag(dataTransfer.getData(PROBLEM_DND_KEY));
  } catch {
    return null;
  }
}

export function readSceneDrop(dataTransfer: DataTransfer): string | null {
  try {
    const raw = dataTransfer.getData(SCENE_DND_KEY);
    return raw?.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function readAnimationDrop(dataTransfer: DataTransfer): string | null {
  try {
    const raw = dataTransfer.getData(ANIMATION_DND_KEY);
    return raw?.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function readArticleDrop(dataTransfer: DataTransfer): string | null {
  try {
    const raw = dataTransfer.getData(ARTICLE_DND_KEY);
    return raw?.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function readBundleDrop(dataTransfer: DataTransfer): string | null {
  try {
    const raw = dataTransfer.getData(BUNDLE_DND_KEY);
    return raw?.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}
