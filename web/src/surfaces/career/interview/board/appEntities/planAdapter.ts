/**
 * Study plans: the viewer's own prep plans with live progress (done / total).
 * Plans are private: a guest sees the sign-in lock, and anyone who is not the
 * owner gets nothing back, so their card says the plan is private.
 */
import { ListChecksIcon } from 'lucide-react';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { parsePlansHash, plansHashBody } from '@/lib/navigation/plansRoute';
import { currentAccountSession } from '@/lib/session/accountSession';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { AppEntityAdapter } from './appEntityTypes';
import { rankByText } from './appEntityText';

const loadApi = () => import('@/platform/api/prepPlansApi');
const PREP_PLANS_SEARCH_KEY = ['career', 'prep-plans-search'] as const;

export const planAdapter: AppEntityAdapter = {
  type: 'plan',
  label: 'Plan',
  icon: ListChecksIcon,
  color: 'sky',
  missingLine: 'This plan is private to its owner, or was deleted.',
  load: async (id) => {
    const { getPrepPlan } = await loadApi();
    const result = await getPrepPlan(id);
    // A guest's request is refused before it reaches the plan: the card asks them to sign in.
    if (!result.ok && result.status === 401) {
      return {
        view: { title: 'Study plan', subtitle: 'Plan' },
        gate: { type: 'fixed', reason: 'sign-in' },
      };
    }
    if (!result.ok) {
      if (result.status === 403 || result.status === 404) return null;
      throw new Error(result.error);
    }
    const plan = result.data;
    if (!plan) return null;
    const total = plan.items.length;
    const done = plan.items.filter((item) => item.completed).length;
    return {
      view: {
        title: plan.title,
        subtitle:
          plan.origin === 'generated'
            ? 'Plan · generated session'
            : plan.origin === 'template'
              ? 'Plan · from a template'
              : 'Plan',
        blurb: plan.notes.trim() || undefined,
        facts: [
          total ? `${done} / ${total} done` : 'Empty',
          total ? `${Math.round((done / total) * 100)}%` : '',
          plan.generationParams?.budgetMinutes ? `${plan.generationParams.budgetMinutes} min` : '',
        ].filter(Boolean),
      },
      gate: { type: 'fixed', reason: 'sign-in' },
    };
  },
  href: (id) => buildAppUrl('plans', plansHashBody(id)),
  search: async (query, limit, runtime = currentAppRuntime()) => {
    const session = currentAccountSession();
    // Prep plans are private per signed-in account: skip fetching for guests/signed-out visitors.
    if (!session.accountId) return [];
    const plans = await runtime.queryClient.fetchQuery({
      queryKey: [...PREP_PLANS_SEARCH_KEY, session.identityEpoch],
      staleTime: 30_000,
      retry: false,
      queryFn: async () => {
        const { listPrepPlans } = await loadApi();
        const result = await listPrepPlans();
        return result.ok && result.data ? result.data : [];
      },
    });
    return rankByText(plans, query, (plan) => [plan.title], limit).map((plan) => ({
      type: 'plan' as const,
      id: plan.id,
      title: plan.title,
      detail: `${plan.completedCount} / ${plan.itemCount} done`,
    }));
  },
  // `/learn/plans#plan/{planId}`
  parseUrl: (url) => parsePlansHash(url.hash, url.pathname)?.planId ?? null,
};
