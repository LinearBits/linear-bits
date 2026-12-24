import { useState, type ReactNode } from 'react';
import { ReceiptIcon } from 'lucide-react';
import {
  AnimatedCounter,
  Btn,
  CountdownTimer,
  Meter,
  MetricCard,
  MetricCardContent,
  MetricCardDifferential,
  MetricCardHeader,
  MetricCardIcon,
  MetricCardLabel,
  MetricCardSparkline,
  MetricCardValue,
  MiniBarHistogramSvg,
  ProgressRingSvg,
  SegmentedBarSvg,
  SparkBar,
  SparklineSvg,
  StatusCode,
  TimestampInfo,
} from '@linearbits/sdk/ui';
import type { PartGroup } from './InterfacePartsKit';

const ORDERS_BY_DAY = [12, 18, 15, 22, 19, 27, 31] as const;
const EXAMPLE_TIME = '2026-03-02T15:30:00Z';

function PackingProgress() {
  const [packed, setPacked] = useState(3);
  return (
    <div className="grid w-full gap-2">
      <Meter value={packed} max={8} label="Example packing progress" showValue />
      <div className="flex items-center gap-2">
        <Btn
          size="sm"
          variant="ghost"
          disabled={packed === 8}
          onClick={() => setPacked((current) => Math.min(8, current + 1))}
        >
          Pack one
        </Btn>
        <span className="text-[12px] tabular-nums text-ink3">{packed} of 8 packed</span>
      </div>
    </div>
  );
}

function RollingTotal() {
  const [total, setTotal] = useState(1240);
  return (
    <>
      <AnimatedCounter
        value={total}
        format={{ style: 'currency', currency: 'USD', maximumFractionDigits: 0 }}
        className="self-center text-xl font-semibold text-ink"
      />
      <Btn size="sm" variant="ghost" onClick={() => setTotal((current) => current + 185)}>
        Add a sale
      </Btn>
    </>
  );
}

function PickupCountdown() {
  const [target] = useState(() => Date.now() + 2 * 60 * 60 * 1000);
  return (
    <div className="grid gap-3">
      <CountdownTimer target={target} label="Time until the example pickup" />
      <CountdownTimer target={target} label="Time until the example pickup, short" compact />
    </div>
  );
}

function Captioned({
  caption,
  children,
}: {
  readonly caption: string;
  readonly children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-ink2">
      {children}
      {caption}
    </span>
  );
}

export const NUMBER_PARTS: PartGroup = {
  title: 'Progress and numbers',
  parts: [
    {
      name: 'Meter',
      files: ['Meter', 'feedback'],
      rule: 'How far a task has come. For how much of a limit is used, use SparkBar.',
      example: <PackingProgress />,
    },
    {
      name: 'SparkBar',
      files: ['SparkBar'],
      rule: 'How much of a limit is used. It turns amber and then red as the limit gets close.',
      example: (
        <div className="grid w-full gap-3">
          <SparkBar value={4.2} max={8} label="Photo storage" valueLabel="4.2 of 8 GB" />
          <SparkBar value={7.6} max={8} label="Video storage" valueLabel="7.6 of 8 GB" />
        </div>
      ),
    },
    {
      name: 'MetricCard',
      files: ['TelemetryPrimitives'],
      rule: 'One number that matters, with its change and its recent line. For a number in a sentence or a row, use plain text.',
      example: (
        <MetricCard className="w-full max-w-xs">
          <MetricCardHeader>
            <MetricCardIcon>
              <ReceiptIcon />
            </MetricCardIcon>
            <MetricCardLabel>Orders this week</MetricCardLabel>
          </MetricCardHeader>
          <MetricCardContent orientation="horizontal">
            <MetricCardValue>144</MetricCardValue>
            <MetricCardDifferential variant="positive">+12%</MetricCardDifferential>
          </MetricCardContent>
          <MetricCardSparkline values={ORDERS_BY_DAY} />
        </MetricCard>
      ),
    },
    {
      name: 'Small charts',
      files: ['MicroViz', 'feedback'],
      rule: 'SparklineSvg, MiniBarHistogramSvg, ProgressRingSvg and SegmentedBarSvg sit in a row or a card. Screen readers skip them, so write the number beside each.',
      example: (
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Captioned caption="31 orders today">
            <SparklineSvg values={ORDERS_BY_DAY} />
          </Captioned>
          <Captioned caption="27 on average">
            <MiniBarHistogramSvg values={ORDERS_BY_DAY} />
          </Captioned>
          <Captioned caption="65% packed">
            <ProgressRingSvg value={65} max={100} />
          </Captioned>
          <Captioned caption="5 paid, 2 due, 1 late">
            <SegmentedBarSvg
              segments={[
                { value: 5, tone: 'good', label: 'Paid' },
                { value: 2, tone: 'warn', label: 'Due' },
                { value: 1, tone: 'bad', label: 'Late' },
              ]}
            />
          </Captioned>
        </div>
      ),
    },
    {
      name: 'AnimatedCounter',
      files: ['AnimatedCounter'],
      rule: 'A total that changes while someone watches it. A number that is only read stays plain text.',
      example: <RollingTotal />,
    },
    {
      name: 'CountdownTimer',
      files: ['CountdownTimer'],
      rule: 'The time left until a real deadline. Use compact inside a row.',
      example: <PickupCountdown />,
    },
    {
      name: 'TimestampInfo',
      files: ['TelemetryPrimitives'],
      rule: 'A time in a log or a record. Click it for UTC, local and relative time, each ready to copy.',
      example: (
        <div className="flex flex-wrap gap-4">
          <TimestampInfo value={EXAMPLE_TIME} />
          <TimestampInfo value={EXAMPLE_TIME} displayAs="utc" />
          <TimestampInfo value={EXAMPLE_TIME} displayAs="relative" />
        </div>
      ),
    },
    {
      name: 'StatusCode',
      files: ['TelemetryPrimitives'],
      rule: 'The answer code of a request in a log, colored by what it means.',
      example: (
        <>
          <StatusCode code={200} />
          <StatusCode code={404} />
          <StatusCode code={500} />
        </>
      ),
    },
  ],
};
