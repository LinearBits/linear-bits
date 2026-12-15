/**
 * Prep tier entry — canonical import path for the prep library.
 *
 * Implementation still lives under `imported/` for historical reasons
 * (generators + pad shims). Prefer importing from `@linear-anim/animations`
 * group loader or this `./prep` barrel rather than deep `imported/prep` paths.
 */
export { prepPlugins, prepCourses } from '../imported/prep';
export { PREP_DATA } from '../imported/prepManifest';
export type { PrepProblem } from '../imported/prepTypes';
