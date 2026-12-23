import { ExternalLinkIcon, FilterIcon } from 'lucide-react';
import { pagePath } from '@/lib/navigation/appRoute';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { type EngagementReport } from './engagementApi';

export const FEATURE_NAMES = [
  ['Memory rooms', 'room_opened'],
  ['Animations', 'animation_started'],
  ['Dojo', 'dojo_started'],
  ['Similarity', 'similarity_opened'],
  ['Code explanations', 'explanation_requested'],
  ['3D rooms', 'room_3d_activated'],
  ['Collaboration', 'collaboration_started'],
  ['Interviews', 'interview_started'],
  ['Scheduling', 'schedule_viewed'],
  ['Library', 'library_viewed'],
  ['Big O', 'big_o_viewed'],
  ['Memory alphabets', 'alphabet_viewed'],
] as const;

export function feature(rows: EngagementReport['features'], name: string, action = '') {
  const found = rows.find((row) => row.name === name && row.action === (action || '*'));
  return {
    uses: found?.uses ?? 0,
    users: found?.users ?? 0,
    eligibleUsers: found?.eligibleUsers ?? 0,
    eligibleAdopters: found?.eligibleAdopters ?? 0,
  };
}

/** The server's definition of a metric, or the console's own wording when it sends none. */
export function definition(report: EngagementReport, key: string, fallback: string): string {
  return report.definitions?.[key] || fallback;
}

/** `room_3d_activated` → `room 3d activated`. */
export function words(name: string): string {
  return name.replaceAll('_', ' ');
}

export function ratio(value: number, total: number): string {
  return total > 0 ? (value / total).toFixed(1) : '—';
}

export function problemHref(id: string): string {
  return `${pagePath('workspace')}?item=${encodeURIComponent(id)}&focus=problem`;
}

/** "Filter the whole report to this" — the sidebar's main action on a content row. */
export function FilterButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button tabIndex={0} type="button" className={btnCls} onClick={onClick}>
      <FilterIcon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

export function IdButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      tabIndex={0}
      type="button"
      className="text-left text-accent hover:underline"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export function OpenProblemLink({ id }: { id: string }) {
  return (
    <a href={problemHref(id)} target="_blank" rel="noreferrer" className={btnCls}>
      <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
      Open problem
    </a>
  );
}
