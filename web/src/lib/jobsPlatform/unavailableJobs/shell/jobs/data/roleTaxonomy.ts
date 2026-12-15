import { JOBS_ROLE_CATEGORY_IDS } from '@/lib/siteConfig';

/**
 * Fallback role taxonomy mirror when the sibling `../../linear-job-oss` checkout
 * is absent (for standalone OSS Pad tests/typechecks).
 */
export const ROLE_CATEGORIES = JOBS_ROLE_CATEGORY_IDS;
