// One implementation, in `@linearbits/shared` — same seam as `cn.ts` and
// `chromeTypography.ts`. The two copies had drifted: this one floored and
// guarded clock skew, the shared one rounded and did not.
export { relativeTime } from '@linearbits/shared/ui/relativeTime';
