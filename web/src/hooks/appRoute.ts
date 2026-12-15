/**
 * Route helpers for layers that may only reach `lib` through hooks.
 * Article Studio lives in `modules`, which cannot import `@/lib` directly.
 */
export {
  pagePath,
  pathnameRest,
  pushAppUrl,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
