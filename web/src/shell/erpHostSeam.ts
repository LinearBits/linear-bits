/**
 * Host seam for Linear ERP (`../linear-erp/web/`).
 * Exposes Learn-owned document title helpers, signed-in session hint check, and
 * React Flow stylesheet loaders through the sanctioned `@/shell/` host boundary.
 */
export { pageTitle, useDocumentTitle } from '@/hooks/useDocumentTitle';
export { canSpeculateSignedInSession } from '@/store/auth/signedInHint';
export {
  ensureReactFlowCssLoaded,
  ensureReactFlowCssLoadedWithRetry,
} from '@/styles/ensureWorkspaceCss';
