import { FlagIcon, GitCompareIcon, HistoryIcon, SendIcon, ShieldAlertIcon } from 'lucide-react';
import type { AdminChannelDef, AdminLayoutPreset } from '@admin/shell/console';

export const CHANNELS: AdminChannelDef[] = [
  {
    kind: 'switchboard',
    label: 'Switchboard',
    icon: FlagIcon,
    accent: '#22d3ee',
    weight: 1.2,
    fill: true,
  },
  { kind: 'staged', label: 'Staged changes', icon: SendIcon, accent: '#fbbf24', weight: 1 },
  {
    kind: 'overview',
    label: 'Fleet status',
    icon: ShieldAlertIcon,
    accent: '#34d399',
    weight: 0.7,
  },
  {
    kind: 'history',
    label: 'Change history',
    icon: HistoryIcon,
    accent: '#a78bfa',
    weight: 1,
    fill: true,
  },
  { kind: 'drift', label: 'Registry drift', icon: GitCompareIcon, accent: '#fb7185', weight: 0.6 },
];

const FLAGS_NOTE =
  'Values are what the API enforces, not this build. Changes need Flags manage, a reason, and publish as one batch: if someone else changed a flag first, nothing is written and each conflict is yours to resolve. Every change is audited.';

export const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'operate',
    label: 'Operate',
    info: {
      summary:
        'Flip flags: the switchboard beside the staged batch you are about to publish and the fleet status.',
      points: [
        'Switch a flag or reset it to its shipped default; it is staged, not live.',
        'Click a flag row for its dependencies, impact and history.',
        'Publish the staged batch with a reason, or stage a whole group off.',
      ],
      note: FLAGS_NOTE,
    },
    columns: [
      { kinds: ['switchboard'], weight: 0.55 },
      { kinds: ['staged', 'overview'], weight: 0.45 },
    ],
  },
  {
    id: 'audit',
    label: 'Audit',
    info: {
      summary:
        'Who changed what: the switchboard beside the change history and the registry drift between this console and the API.',
      points: [
        'Open a history entry for its operator, time and summary.',
        'Revert an entry: its earlier values are staged with a pre-filled reason.',
        'Read the drift report before trusting a switch the API may not know.',
      ],
      note: FLAGS_NOTE,
    },
    columns: [
      { kinds: ['switchboard'], weight: 0.5 },
      { kinds: ['history', 'drift'], weight: 0.5 },
    ],
  },
  {
    id: 'focus',
    label: 'Focus',
    info: {
      summary: 'The switchboard and the staged batch in one full-width column.',
      note: FLAGS_NOTE,
    },
    columns: [{ kinds: ['switchboard', 'staged'], weight: 1 }],
  },
];
