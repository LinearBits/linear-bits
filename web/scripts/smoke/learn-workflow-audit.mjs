#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import {
  ADMIN_WORKFLOW_MODULES,
  deleteProWorkflowDraft,
  listField,
  parseWorkflowConfig,
  redactSecrets,
  WORKFLOW_READ_ITEM_ID,
} from './learnWorkflowAudit.lib.mjs';
import {
  createWorkflowHarness,
  parseOnlyFlags,
  selectWorkflowSteps,
} from '../lib/workflowHarness.mjs';
import { step as adminAccess } from './workflow-audit/steps/admin-access.mjs';
import { step as adminAnalytics } from './workflow-audit/steps/admin-analytics.mjs';
import { step as adminAudit } from './workflow-audit/steps/admin-audit.mjs';
import { step as adminBilling } from './workflow-audit/steps/admin-billing.mjs';
import { step as adminBillingCatalog } from './workflow-audit/steps/admin-billing-catalog.mjs';
import { step as adminCommunity } from './workflow-audit/steps/admin-community.mjs';
import { step as adminCompanies } from './workflow-audit/steps/admin-companies.mjs';
import { step as adminComps } from './workflow-audit/steps/admin-comps.mjs';
import { step as adminConfig } from './workflow-audit/steps/admin-config.mjs';
import { step as adminContent } from './workflow-audit/steps/admin-content.mjs';
import { step as adminDatabase } from './workflow-audit/steps/admin-database.mjs';
import { step as adminDocs } from './workflow-audit/steps/admin-docs.mjs';
import { step as adminErrors } from './workflow-audit/steps/admin-errors.mjs';
import { step as adminErpPlatform } from './workflow-audit/steps/admin-erp-platform.mjs';
import { step as adminExtensions } from './workflow-audit/steps/admin-extensions.mjs';
import { step as adminFeedback } from './workflow-audit/steps/admin-feedback.mjs';
import { step as adminFlags } from './workflow-audit/steps/admin-flags.mjs';
import { step as adminGrowth } from './workflow-audit/steps/admin-growth.mjs';
import { step as adminInterview } from './workflow-audit/steps/admin-interview.mjs';
import { step as adminJobs } from './workflow-audit/steps/admin-jobs.mjs';
import { step as adminMl } from './workflow-audit/steps/admin-ml.mjs';
import { step as adminPages } from './workflow-audit/steps/admin-pages.mjs';
import { step as adminPeople } from './workflow-audit/steps/admin-people.mjs';
import { step as adminReads } from './workflow-audit/steps/admin-reads.mjs';
import { step as adminSystem } from './workflow-audit/steps/admin-system.mjs';
import { step as adminTemplates } from './workflow-audit/steps/admin-templates.mjs';
import { step as adminUsers } from './workflow-audit/steps/admin-users.mjs';
import { step as adminYouTube } from './workflow-audit/steps/admin-youtube.mjs';
import { step as assetRuntime } from './workflow-audit/steps/asset-runtime.mjs';
import { step as collab } from './workflow-audit/steps/collab.mjs';
import { step as freeColdReload } from './workflow-audit/steps/free-cold-reload.mjs';
import { step as guestAdmissionBrowser } from './workflow-audit/steps/guest-admission-browser.mjs';
import { step as identities } from './workflow-audit/steps/identities.mjs';
import { step as jobsTracker } from './workflow-audit/steps/jobs-tracker.mjs';
import { step as padMl } from './workflow-audit/steps/pad-ml.mjs';
import { step as pro } from './workflow-audit/steps/pro.mjs';
import { step as profile } from './workflow-audit/steps/profile.mjs';
import { step as publicSurfaces } from './workflow-audit/steps/public.mjs';
import { step as readiness } from './workflow-audit/steps/readiness.mjs';
import { step as runner } from './workflow-audit/steps/runner.mjs';
import { step as seed } from './workflow-audit/steps/seed.mjs';
import { step as studyBoard } from './workflow-audit/steps/study-board.mjs';

/**
 * The learn workflow audit: every product surface, driven against a live app
 * with three disposable sessions.
 *
 * This file is a manifest and a runner. Each entry is a step module under
 * `workflow-audit/steps/`, listed in the order a full sweep runs them, which is
 * the order the product is used in — services up, sessions resolved, public
 * paths, then learner state, then the paid and admin surfaces built on top.
 *
 * `needs` exists so `--only` can be trusted. A step named on the command line
 * pulls in everything it depends on, transitively, and the selection then runs
 * in manifest order: `--only free-cold-reload` also runs `seed`, because
 * asserting that seeded rows survived a cold browser against a profile nobody
 * seeded is a test that passes while proving nothing. Steps with no `needs` are
 * genuinely standalone.
 *
 *   VITEST=1 vite-node scripts/smoke/learn-workflow-audit.mjs
 *   VITEST=1 vite-node scripts/smoke/learn-workflow-audit.mjs -- --only admin-comps
 *
 * The `--` matters: vite-node owns the arguments before it and forwards only
 * what follows.
 *
 * Whatever is selected, cleanup always runs. A partial or failed sweep must not
 * leave the disposable note, read, or learner plans behind: the next run starts
 * by refusing a profile that already holds cleanup-owned state, so a stranded
 * row does not just litter — it blocks.
 */
const STEPS = Object.freeze([
  readiness,
  identities,
  publicSurfaces,
  profile,
  jobsTracker,
  seed,
  padMl,
  freeColdReload,
  assetRuntime,
  runner,
  pro,
  adminReads,
  adminContent,
  adminPages,
  adminInterview,
  adminJobs,
  adminErrors,
  adminFeedback,
  adminUsers,
  adminPeople,
  adminBilling,
  adminBillingCatalog,
  adminDatabase,
  adminConfig,
  adminFlags,
  adminTemplates,
  adminCompanies,
  adminComps,
  adminAccess,
  adminAudit,
  adminSystem,
  adminExtensions,
  adminErpPlatform,
  adminCommunity,
  adminAnalytics,
  adminGrowth,
  adminMl,
  adminDocs,
  adminYouTube,
  collab,
  studyBoard,
  guestAdmissionBrowser,
]);

/**
 * Every registered admin module must have a workflow step.
 *
 * `ADMIN_WORKFLOW_MODULES` is the one list of admin surfaces the product
 * claims to have, and it is what the read contract and the permission matrix
 * iterate over. Adding a module there while forgetting to write its mutation
 * step used to be caught by a dispatch table inside the admin verifier; now
 * that each module owns a step file, the same drift is caught here, before any
 * session is spent — the failure mode being guarded against is an audit that
 * reports green admin modules while omitting a registered workbench.
 *
 * The classification check travels with it: a module whose mutation mode or
 * coverage is unstated has not been decided about, and an undecided module is
 * indistinguishable from one that is silently read-only.
 */
function assertAdminRegistryCoverage(steps) {
  const stepIds = new Set(steps.map(({ id }) => id));
  for (const module of ADMIN_WORKFLOW_MODULES) {
    if (!stepIds.has(`admin-${module.id}`)) {
      throw new Error(`${module.id} has no admin workflow`);
    }
    if (!module.mutation?.mode || !module.mutation?.coverage) {
      throw new Error(`${module.id} has no explicit mutation classification`);
    }
  }
}

const config = parseWorkflowConfig(process.env);
const secretValues = Object.values(config.credentials).map(({ value }) => value);
const nonce = randomUUID().replaceAll('-', '').slice(0, 16);
const noteMarker = `learn-workflow-${nonce}`;
const requestMarker = `learn-workflow-${nonce}`;
const mutable = {
  planId: '',
  proPlanId: '',
  proRunDraft: null,
  noteWritten: false,
  readWritten: false,
};
const harness = createWorkflowHarness({ config, nonce, requestMarker });
const { errorDetails, ok } = harness;
const ctx = { ...harness, config, mutable, nonce, noteMarker, requestMarker };

async function cleanupLearnerWorkflow({ apiRequest, mutable }) {
  const failures = [];
  if (mutable.proPlanId) {
    try {
      await apiRequest('pro', `/api/prep-plans/${encodeURIComponent(mutable.proPlanId)}`, {
        method: 'DELETE',
      });
      await apiRequest('pro', `/api/prep-plans/${encodeURIComponent(mutable.proPlanId)}`, {
        expected: 404,
      });
    } catch (error) {
      failures.push(error);
    }
  }
  if (mutable.proRunDraft) {
    try {
      await deleteProWorkflowDraft(apiRequest, mutable.proRunDraft);
    } catch (error) {
      failures.push(error);
    }
  }
  if (mutable.planId) {
    try {
      await apiRequest('pro', `/api/prep-plans/${encodeURIComponent(mutable.planId)}`, {
        method: 'DELETE',
      });
    } catch (error) {
      failures.push(error);
    }
  }
  if (mutable.noteWritten) {
    try {
      await apiRequest('pro', '/api/notes/binary-search?kind=note', { method: 'DELETE' });
    } catch (error) {
      failures.push(error);
    }
  }
  if (mutable.readWritten) {
    try {
      await apiRequest('pro', `/api/reads/${encodeURIComponent(WORKFLOW_READ_ITEM_ID)}`, {
        method: 'DELETE',
        expected: [200, 404],
      });
    } catch (error) {
      failures.push(error);
    }
  }
  if (!failures.length && (mutable.noteWritten || mutable.readWritten || mutable.planId)) {
    try {
      const [notes, reads] = await Promise.all([
        apiRequest('pro', '/api/notes'),
        apiRequest('pro', '/api/reads'),
      ]);
      if (
        listField(notes.body, 'notes').some(
          (row) => row.itemId === 'binary-search' && row.kind === 'note',
        ) ||
        listField(reads.body, 'reads').some((row) => row.itemId === WORKFLOW_READ_ITEM_ID)
      ) {
        throw new Error('deleted learner state is still present');
      }
      if (mutable.planId) {
        await apiRequest('pro', `/api/prep-plans/${encodeURIComponent(mutable.planId)}`, {
          expected: 404,
        });
      }
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, 'learner workflow cleanup failed');
}

let mainError;
try {
  assertAdminRegistryCoverage(STEPS);
  for (const step of selectWorkflowSteps(STEPS, parseOnlyFlags(process.argv.slice(2)))) {
    await ok(step.label, () => step.run(ctx));
  }
} catch (error) {
  mainError = error;
} finally {
  try {
    await cleanupLearnerWorkflow(ctx);
    if (
      mutable.noteWritten ||
      mutable.readWritten ||
      mutable.planId ||
      mutable.proPlanId ||
      mutable.proRunDraft
    ) {
      console.log('ok   disposable learner state cleanup');
    }
  } catch (cleanupError) {
    mainError = mainError
      ? new AggregateError([mainError, cleanupError], 'workflow audit and cleanup failed')
      : cleanupError;
  }
}

if (mainError) {
  console.error(
    `FAIL learn workflow audit: ${redactSecrets(errorDetails(mainError).join(' | '), secretValues)}`,
  );
  process.exitCode = 1;
} else {
  console.log('PASS learn workflow audit');
}
