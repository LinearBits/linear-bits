import { MOTIFS_ARRAY } from './motifs/array';
import { MOTIFS_DP } from './motifs/dp';
import { MOTIFS_GRAPHS } from './motifs/graphs';
import { MOTIFS_STRUCTURES } from './motifs/structures';
import { MOTIFS_STRINGS_SEARCH } from './motifs/strings-search';
import { MOTIFS_MATH_DESIGN } from './motifs/math-design';

export const SCENE_MOTIFS = {
  ...MOTIFS_ARRAY,
  ...MOTIFS_DP,
  ...MOTIFS_GRAPHS,
  ...MOTIFS_STRUCTURES,
  ...MOTIFS_STRINGS_SEARCH,
  ...MOTIFS_MATH_DESIGN,
} as const;

export type SceneMotifId = keyof typeof SCENE_MOTIFS;
