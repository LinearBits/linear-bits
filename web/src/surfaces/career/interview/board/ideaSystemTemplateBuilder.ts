import type {
  SystemDesignElement,
  SystemNodeNoteTag,
  SystemNodeStatus,
  SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';

export type SystemDesignTemplateVersionId = 'v1' | 'v2' | 'v3';

export interface SystemDesignTemplateVersionSpec {
  id: SystemDesignTemplateVersionId;
  label: string;
  scaleTarget: string;
  summary: string;
  whatChanged: string[];
  elements: SystemDesignElement[];
  strokes: string[];
}

export interface SystemDesignDeepThoughts {
  capacityMath: { metric: string; formula: string; result: string }[];
  capTheorem: { classification: 'CP' | 'AP' | 'PACELC'; explanation: string };
  failureModes: { component: string; failure: string; mitigation: string }[];
  staffInsights: string[];
  interviewerProbes: { question: string; idealAnswer: string }[];
}

type SystemDesignTemplateCategory =
  | 'Social & Media'
  | 'Realtime & Mobility'
  | 'Core Infrastructure'
  | 'AI & Data'
  | 'FinTech & Commerce';

export interface SystemDesignTemplateSpec {
  id: string;
  name: string;
  subtitle: string;
  category: SystemDesignTemplateCategory;
  description: string;
  accentColor: string;
  keyMetrics: string;
  elements: SystemDesignElement[];
  strokes: string[];
  versions?: readonly SystemDesignTemplateVersionSpec[] | undefined;
  deepThoughts?: SystemDesignDeepThoughts | undefined;
  /** Architectural notes for board preset cards when spawned from the template gallery. */
  requirements: string[];
  tradeoffs: string[];
}

export interface ElTelemetryOpts {
  subLabel?: string;
  qps?: string;
  latency?: string;
  replicas?: number;
  protocol?: string;
  status?: SystemNodeStatus;
}

export function el(
  id: string,
  type: SystemPrimitiveType,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  note?: string,
  noteTag?: SystemNodeNoteTag,
  telemetry?: ElTelemetryOpts,
): SystemDesignElement {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    label,
    ...(note ? { note } : {}),
    ...(noteTag ? { noteTag } : {}),
    ...(telemetry?.subLabel ? { subLabel: telemetry.subLabel } : {}),
    ...(telemetry?.qps ? { qps: telemetry.qps } : {}),
    ...(telemetry?.latency ? { latency: telemetry.latency } : {}),
    ...(telemetry?.replicas ? { replicas: telemetry.replicas } : {}),
    ...(telemetry?.protocol ? { protocol: telemetry.protocol } : {}),
    ...(telemetry?.status ? { status: telemetry.status } : {}),
  };
}

export function arrow(
  from: readonly [number, number],
  to: readonly [number, number],
  color = '#475569',
  size = 2.5,
): string {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 6) {
    return `${color.toLowerCase()}|${size}|${x0},${y0} ${x1},${y1}`;
  }
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const head = Math.max(12, Math.min(28, len * 0.22));
  const a1 = angle - Math.PI / 6;
  const a2 = angle + Math.PI / 6;
  const w1x = Math.round(x1 - head * Math.cos(a1));
  const w1y = Math.round(y1 - head * Math.sin(a1));
  const w2x = Math.round(x1 - head * Math.cos(a2));
  const w2y = Math.round(y1 - head * Math.sin(a2));
  return `${color.toLowerCase()}|${size}|${x0},${y0} ${x1},${y1} ${w1x},${w1y} ${x1},${y1} ${w2x},${w2y}`;
}
