/**
 * Study plans: the viewer's own prep plans with live progress (done / total).
 * Plans are private: a guest sees the sign-in lock, and anyone who is not the
 * owner gets nothing back, so their card says the plan is private.
 */
import { ListChecksIcon } from 'lucide-react';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { parsePlansHash, plansHashBody } from '@/lib/navigation/plansRoute';
import type { AppEntityAdapter } from './appEntityTypes';
import { rankByText } from './appEntityText';

const loadApi = () => import('@/platform/api/prepPlansApi');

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
  search: async (query, limit) => {
    const { listPrepPlans } = await loadApi();
    const result = await listPrepPlans();
    if (!result.ok || !result.data) return [];
    return rankByText(result.data, query, (plan) => [plan.title], limit).map((plan) => ({
      type: 'plan' as const,
      id: plan.id,
      title: plan.title,
      detail: `${plan.completedCount} / ${plan.itemCount} done`,
    }));
  },
  // `/learn/plans#plan/{planId}`
  parseUrl: (url) => parsePlansHash(url.hash, url.pathname)?.planId ?? null,
};
