import { recordedInputFrameCount } from '@/lib/canvas';
import { useEffect } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';

import { useCanvasStatic, Hint, Meter, Stat } from '@/surfaces/collaboration/canvas';
/** "Big-O race": operation count (frames) per sample input, current one highlighted. */
export function BigOPanelBody() {
  const { plugin, item, inputId, inputFrameCounts } = useCanvasStatic();
  useEffect(() => {
    recordEngagement('big_o_viewed', {
      section: 'visualize',
      feature: 'big_o',
      problemId: item.id,
      contentId: item.id,
    });
  }, [item.id]);
  const data = plugin.inputs.map((inp) => ({
    id: inp.id,
    label: inp.label,
    ops: recordedInputFrameCount(inputFrameCounts, inp.id),
  }));
  const max = Math.max(...data.map((d) => d.ops ?? 0), 1);
  return (
    <div className="viz-analytics-panel viz-analytics-panel--bigo flex flex-col gap-2">
      <Hint>Total steps each example takes — order examples by size to read the growth curve.</Hint>
      <div className="viz-analytics-list flex flex-col gap-1.5">
        {data.map((d) => {
          const cur = d.id === inputId;
          return (
            <div key={d.id} className="viz-analytics-row flex flex-col gap-0.5">
              <Stat
                k={d.label}
                v={d.ops == null ? (d.ops === null ? '—' : '…') : d.ops}
                tone={cur ? 'accent' : 'default'}
              />
              {typeof d.ops === 'number' ? (
                <Meter value={d.ops} max={max} tone={cur ? 'accent' : 'muted'} height={6} />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
