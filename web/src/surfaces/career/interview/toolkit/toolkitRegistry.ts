/** Every Session Toolkit reducer the shared store folds. Order is cosmetic. */
import { CALIBRATION_TOOL } from './calibration/calibrationLogic';
import { NOTES_TOOL } from './notes/notesLogic';
import { PICKER_TOOL } from './picker/pickerLogic';
import { POLLS_TOOL } from './polls/pollsLogic';
import { PULSE_TOOL } from './pulse/pulseLogic';
import { RETRO_TOOL } from './retro/retroLogic';
import { TIMER_TOOL } from './timer/timerLogic';
import type { AnyToolDef } from './toolkitStore';

export const TOOLKIT_TOOLS: readonly AnyToolDef[] = [
  TIMER_TOOL,
  POLLS_TOOL,
  RETRO_TOOL,
  NOTES_TOOL,
  PULSE_TOOL,
  PICKER_TOOL,
  CALIBRATION_TOOL,
];
