import type { InputBuilderKind } from '@linear-anim/runtime/core/effectTypes';
import type { ComponentType } from 'react';
import { PadGridBuilder } from './PadGridBuilder';
import { BeatMachineBuilder } from './BeatMachineBuilder';
import { CustomInputBuilder } from './CustomInputBuilder';
import { ArpeggiatorBuilder } from './ArpeggiatorBuilder';
import { PolyrhythmBuilder } from './PolyrhythmBuilder';

export const INPUT_BUILDERS: Record<
  InputBuilderKind,
  ComponentType<{ onApply: (v: unknown) => void; playheadCol?: number }>
> = {
  pad: PadGridBuilder as ComponentType<{ onApply: (v: unknown) => void; playheadCol?: number }>,
  beat: BeatMachineBuilder as ComponentType<{ onApply: (v: unknown) => void }>,
  custom: CustomInputBuilder,
  arpeggiator: ArpeggiatorBuilder as ComponentType<{ onApply: (v: unknown) => void }>,
  polyrhythm: PolyrhythmBuilder as ComponentType<{ onApply: (v: unknown) => void }>,
};
