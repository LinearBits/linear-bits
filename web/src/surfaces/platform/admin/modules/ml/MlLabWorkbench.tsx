import { chordHint } from '@/lib/utils/keyboard';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ActivityIcon, FlaskConicalIcon, RefreshCwIcon, TestTubeDiagonalIcon } from 'lucide-react';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useIsPlatformOwner } from '@admin/shell/useAdminPermission';
import { MlAnomaliesPanel, parseSpan } from './MlAnomaliesPanel';
import { MlPlaygroundPanel, parsePlaygroundModule } from './MlPlaygroundPanel';

type MlLabTab = 'playground' | 'anomalies';

function parseTab(value: string | null): MlLabTab {
  return value === 'anomalies' ? value : 'playground';
}

const ML_LAB_TABS: readonly AdminTabOption<MlLabTab>[] = [
  {
    id: 'playground',
    label: 'Playground',
    icon: TestTubeDiagonalIcon,
    info: {
      summary: 'Try a rule-based endpoint with its sample payload.',
      points: [
        `Pick an endpoint, edit the JSON, and run it (${chordHint('⌘↵')}).`,
        'Inspect the result and raw JSON.',
      ],
      note: 'Use synthetic data in ad-hoc requests.',
    },
  },
  {
    id: 'anomalies',
    label: 'Anomalies',
    icon: ActivityIcon,
    info: {
      summary:
        'Daily signups, attempts, submissions, active learners, client errors and feedback, each checked for unusual days and level shifts.',
      points: [
        'The shaded band is the expected range; ringed dots are anomalous days.',
        'Switch the window between 30, 90 and 180 days.',
      ],
      note: 'Weekday seasonality plus a rolling median trend; robust z-scores flag single days and CUSUM flags level shifts.',
    },
  },
];

/** Params that belong to one tab and must not leak into the next. */
const PANEL_PARAMS = ['module', 'limit', 'days'];

export function MlLabWorkbench() {
  const isOwner = useIsPlatformOwner();
  const [searchParams, setSearchParams] = useSearchParams();
  const visibleTabs = isOwner ? ML_LAB_TABS : ML_LAB_TABS.filter((item) => item.id !== 'anomalies');
  const requestedTab = parseTab(searchParams.get('tab'));
  const tab: MlLabTab = !isOwner && requestedTab === 'anomalies' ? 'playground' : requestedTab;
  const [reload, setReload] = useState(0);

  const update = useCallback(
    (patch: Record<string, string | null>) =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  const setTab = useCallback(
    (next: MlLabTab) =>
      update({
        ...Object.fromEntries(PANEL_PARAMS.map((key) => [key, null])),
        tab: next === 'playground' ? null : next,
      }),
    [update],
  );

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="ml"
    >
      <ModuleHeader
        icon={FlaskConicalIcon}
        title="ML Lab"
        subtitle="Rule-based tools and anomaly reports"
        accent="#e879f9"
        tabs={
          <AdminTabs
            id="ml-view"
            label="ML Lab views"
            tabs={visibleTabs}
            value={tab}
            onValueChange={(next) => setTab(next)}
          />
        }
        actions={
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => setReload((n) => n + 1)}
          >
            <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        }
      />
      <div
        role="tabpanel"
        id={`ml-view-panel-${tab}`}
        aria-labelledby={`ml-view-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {tab === 'playground' ? (
          <MlPlaygroundPanel
            key={reload}
            module={parsePlaygroundModule(searchParams.get('module'))}
            onModuleChange={(module) => update({ module })}
          />
        ) : (
          <MlAnomaliesPanel
            days={parseSpan(searchParams.get('days'))}
            onDaysChange={(days) => update({ days: days === 90 ? null : String(days) })}
            reload={reload}
          />
        )}
      </div>
    </div>
  );
}
