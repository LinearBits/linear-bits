import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  applyMove,
  awaitingDigit,
  canonicalToolKey,
  createState,
  currentOp,
  isComplete,
  type BitOp,
  type BitsLevel,
  type BitsMove,
  type BitsState,
} from './engine/bits';

export const BITS_GAME_ID = 'bitwise';

export type BitsGameContextValue = DojoGameContextValue<
  BitsLevel,
  {
    state: BitsState;
    op: BitOp | null;
    /** Tool key the canonical run would strike now, or null when a claim is due. */
    toolKey: '&' | '^' | '>' | null;
    /** True once the current op only waits for its number to be typed. */
    needsDigit: boolean;
  }
>;

const BitsGame = createDojoGameContext<BitsGameContextValue>('useBitsGame', 'BitsGameProvider');

export const useBitsGame = BitsGame.useGame;
export const useBitsBoard = BitsGame.useBoard;

/** Which identity the op runs on, for the wrong-tool teaching messages. */
function wrongToolMessage(op: BitOp | null): string {
  if (op?.kind === 'single') {
    return 'Pairs only cancel under XOR — fold the stream with ^ until one value remains.';
  }
  if (op?.kind === 'power') {
    return 'A power check is one & probe — n AND (n-1) darkens a lone lamp in a single strike.';
  }
  if (op?.kind === 'extract') {
    return 'Reading a bit is shifts then a mask — > slides it to lamp 0, then & isolates it.';
  }
  return 'This number runs on n AND (n-1) — strike & to snuff the lowest lit lamp.';
}

export function BitsGameProvider({
  children,
  gameId = BITS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<BitsLevel> & { children: ReactNode }) {
  const levelSet = useDojoLevelSet(levelList);
  const shell = useDojoGameShell({ gameId, ...levelSet });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    showIntro,
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [state, setState] = useLevelScopedState<BitsState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: BitsMove) => {
      const op = currentOp(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'wrongTool') {
          // Once the lamps hold the answer, re-teaching the tool would instruct
          // an illegal move — point at the settle instead.
          if (awaitingDigit(level, state)) {
            failAction('This op settles with a number — type the digit the lamps prove.');
          } else if (canonicalToolKey(level, state) === null) {
            failAction('The lamps already hold the verdict — settle this op with ↵ or -.');
          } else {
            failAction(wrongToolMessage(op));
          }
        } else if (result.reason === 'countSpent') {
          failAction('All lamps are dark — the strikes are spent. Type how many it took.');
        } else if (result.reason === 'stillGlowing') {
          failAction('Lamps still glow — keep striking & until n AND (n-1) leaves nothing.');
        } else if (result.reason === 'wrongCount') {
          failAction(
            'Not the count — every & strike snuffed exactly one lamp, so count the strikes.',
          );
        } else if (result.reason === 'alreadyProbed') {
          failAction('One probe is the whole test — the lamps already hold the verdict. ↵ or -.');
        } else if (result.reason === 'notProbed') {
          failAction('Probe first: strike & once and let n AND (n-1) testify before any verdict.');
        } else if (result.reason === 'notPower') {
          failAction('The probe left lamps glowing — more than one bit was set. Reject with -.');
        } else if (result.reason === 'isPower') {
          failAction(
            'The probe went fully dark — a lone lamp means a power of two. Claim it with ↵.',
          );
        } else if (result.reason === 'streamSpent') {
          failAction('The stream is spent — the pairs are gone. Type the survivor the lamps show.');
        } else if (result.reason === 'stillFolding') {
          failAction('Values remain in the stream — keep folding with ^ until the pairs cancel.');
        } else if (result.reason === 'wrongSurvivor') {
          failAction(
            'Not the survivor — XOR erased every pair, so the accumulator holds the answer.',
          );
        } else if (result.reason === 'shiftFirst') {
          failAction('The wanted bit is not at lamp 0 yet — shift it down with > before masking.');
        } else if (result.reason === 'noMoreShifts') {
          failAction(
            'The bit already sits at lamp 0 — mask it with & instead of shifting further.',
          );
        } else if (result.reason === 'alreadyMasked') {
          failAction('Already masked — one lamp holds the answer. Read it with ↵ or -.');
        } else if (result.reason === 'maskFirst') {
          failAction('No verdict before the mask — shift the bit to lamp 0 and isolate it with &.');
        } else if (result.reason === 'bitDark') {
          failAction('Lamp 0 is dark — that bit is 0. Reject it with -.');
        } else if (result.reason === 'bitLit') {
          failAction('Lamp 0 is lit — that bit is 1. Claim it with ↵.');
        } else if (result.reason === 'needDigit') {
          failAction('This op settles with a number — type the digit the lamps prove.');
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(
          spent,
          'The forge is quiet — every number yielded to the three honest identities.',
        );
        return;
      }
      if (result.settled) {
        if (result.opKind === 'count') {
          setMessage('Counted — the strikes themselves were the answer; no lamp was read twice.');
        } else if (result.opKind === 'power') {
          setMessage(
            result.kind === 'claim'
              ? 'Power of two — one lamp, and a single strike proved it.'
              : 'Not a power of two — the probe left light behind.',
          );
        } else if (result.opKind === 'single') {
          setMessage('Survivor named — XOR folded every pair back into darkness.');
        } else {
          setMessage(
            result.kind === 'claim'
              ? 'Bit read: lit — shifts and a mask, never a decimal detour.'
              : 'Bit read: dark — shifts and a mask, never a decimal detour.',
          );
        }
      } else if (result.kind === 'and') {
        if (result.opKind === 'count') {
          setMessage('Strike — n AND (n-1) snuffed exactly the lowest lit lamp.');
        } else if (result.opKind === 'power') {
          setMessage(
            result.state.register === 0
              ? 'The probe went dark — a lone lamp was all there was. Claim it with ↵.'
              : 'The probe left lamps lit — more than one bit. Reject with -.',
          );
        } else {
          setMessage(
            result.state.register === 1
              ? 'Masked — only lamp 0 remains, and it glows. Claim with ↵.'
              : 'Masked — only lamp 0 remains, and it is dark. Reject with -.',
          );
        }
      } else if (result.kind === 'xor') {
        setMessage('Folded — equal values cancel, and the lamps show the running XOR.');
      } else if (result.kind === 'shift') {
        setMessage('Shifted — the register halved and the wanted bit slid one lamp lower.');
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      // Digits are gameplay data (the popcount and survivor claims), so the
      // controls live on keys no claim can consume: Escape, [ and ].
      if (/^[0-9]$/.test(key)) {
        step({ kind: 'digit', digit: Number(key) });
      } else {
        switch (key) {
          case '&':
            step({ kind: 'and' });
            break;
          // The circumflex is a dead key on QWERTZ/AZERTY layouts — keydown
          // never delivers '^' there — so the fold has a plain-letter alias.
          case '^':
          case 'x':
            step({ kind: 'xor' });
            break;
          case '>':
            step({ kind: 'shift' });
            break;
          case 'Enter':
          case ' ':
            step({ kind: 'claim' });
            break;
          case '-':
            step({ kind: 'reject' });
            break;
          case 'Escape':
            resetLevel();
            break;
          case '[':
            stepLevel(-1);
            break;
          case ']':
            stepLevel(1);
            break;
          default:
            handled = false;
        }
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<BitsGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      op: currentOp(level, state),
      toolKey: canonicalToolKey(level, state),
      needsDigit: awaitingDigit(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <BitsGame.Provider value={value}>{children}</BitsGame.Provider>;
}
