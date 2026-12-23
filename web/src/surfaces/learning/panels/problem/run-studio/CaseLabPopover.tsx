import { useMemo } from 'react';
import { DicesIcon, FlaskConicalIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { edgePresets, fuzzCase } from './caseLab';
import { ToolbarPopover } from '@/components/shared/ToolbarPopover';

/**
 * Case Lab: dice the selected input into randomized fuzz variants or deterministic edge
 * presets. Picking one drops it into the Custom testcase so it can be run immediately.
 */
export function CaseLabPopover({
  input,
  onPick,
}: {
  /** Shape source — the currently selected case's input (or parsed custom input). */
  input: unknown;
  onPick: (value: unknown) => void;
}) {
  return (
    <ToolbarPopover
      icon={<FlaskConicalIcon aria-hidden />}
      label="Case lab"
      title="Case lab · fuzz and edge-case inputs"
    >
      {(close) => <CaseLabPanel input={input} onPick={onPick} close={close} />}
    </ToolbarPopover>
  );
}

/**
 * Mounted only while the popover is open: the presets deep-copy the input (plus a
 * ~4,000-element tiled array per array), and building them in the trigger re-ran
 * that on every Custom-input keystroke with the panel closed.
 */
function CaseLabPanel({
  input,
  onPick,
  close,
}: {
  input: unknown;
  onPick: (value: unknown) => void;
  close: () => void;
}) {
  const presets = useMemo(() => edgePresets(input), [input]);
  const disabled = input === undefined || input === null;

  return (
    <div className="tal-run__lab">
      <span className="tal-run__lab-label">Case lab</span>
      <Tooltip label="Generate a randomized variant of the selected input" side="bottom">
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          className="tal-run__lab-fuzz"
          disabled={disabled}
          aria-label="Fuzz this case — generate a randomized variant of the selected input"
          onClick={() => {
            onPick(fuzzCase(input));
            close();
          }}
        >
          <DicesIcon aria-hidden />
          Fuzz this case
        </button>
      </Tooltip>
      {presets.length > 0 ? (
        <>
          <span className="tal-run__lab-sublabel">Edge presets</span>
          <div className="tal-run__lab-grid">
            {presets.map((preset) => (
              <Tooltip key={preset.id} label={preset.hint}>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    onPick(preset.value);
                    close();
                  }}
                >
                  {preset.label}
                </button>
              </Tooltip>
            ))}
          </div>
        </>
      ) : null}
      <span className="tal-run__lab-hint">Lands in the Custom testcase</span>
    </div>
  );
}
