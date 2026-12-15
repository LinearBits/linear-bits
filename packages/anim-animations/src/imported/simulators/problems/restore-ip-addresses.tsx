import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';

interface IPInput {
  digits: string;
}

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: 'active' | 'explored' | 'accepted' | 'rejected';
}

interface IPState {
  digits: string;
  octets: string[]; // octets committed so far (0..4)
  cursor: number; // index into digits where the next octet starts
  consider: string | null; // slice currently being tested
  pending: boolean; // consider is a rejected slice that was never placed
  results: string[];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function validOctet(part: string): boolean {
  if (part.length === 0 || part.length > 3) return false;
  if (part.length > 1 && part[0] === '0') return false;
  return Number(part) <= 255;
}

function record({ digits }: IPInput): Frame<IPState>[] {
  const octets: string[] = [];
  const results: string[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: digits, depth: 0, status: 'active' },
  ];
  // Settling a decision looks it up by id; a scan per settle made recording quadratic.
  const trailById = new Map<string, DecisionTrailNode>();
  for (const node of decisionTrail) {
    if (!trailById.has(node.id)) trailById.set(node.id, node);
  }
  const pushTrail = (node: DecisionTrailNode) => {
    decisionTrail.push(node);
    if (!trailById.has(node.id)) trailById.set(node.id, node);
  };
  const setTrailStatus = (id: string, status: DecisionTrailNode['status']) => {
    const item = trailById.get(id);
    if (item && item.status !== 'accepted' && item.status !== 'rejected') item.status = status;
  };

  const { emit, frames } = createRecorder<IPState>(() => ({
    digits: digits,
    octets: octets.slice(),
    results: results.slice(),
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    cursor: 0,
    consider: null,
    pending: false,
    done: false,
  }));

  emit(
    'INIT',
    `"${digits}"`,
    `Split the ${digits.length} digits of "${digits}" into 4 octets, each 0-255 with no leading zeros (a lone "0" is fine). Cut octets 1-3 at lengths 1-3 and recurse; whatever remains must be octet 4. Backtrack to try the next length.`,
    { cursor: 0, consider: null },
  );

  const backtrack = (start: number, depth: number, parentId: string) => {
    if (depth === 3) {
      // Octet 4 is not cut: it is the whole remainder, exactly as in the reference.
      const rest = digits.slice(start);
      const id = `${parentId}/${start}-rest`;
      if (validOctet(rest)) {
        octets.push(rest);
        const addr = octets.join('.');
        results.push(addr);
        pushTrail({
          id,
          parentId,
          label: `octet 4: ${rest}`,
          depth: 4,
          status: 'accepted',
        });
        setTrailStatus(parentId, 'accepted');
        emit(
          'RECORD',
          `+${addr}`,
          `Octet 4 is the rest, "${rest}" — a legal octet, so every digit is used: record ${addr} (${results.length} so far).`,
          { cursor: digits.length, consider: null },
          'good',
        );
        octets.pop();
      } else {
        const why =
          rest.length === 0
            ? 'no digits are left for it'
            : rest.length > 3
              ? `"${rest}" is ${rest.length} digits long`
              : rest[0] === '0'
                ? `"${rest}" has a leading zero`
                : `"${rest}" is > 255`;
        pushTrail({
          id,
          parentId,
          label: rest ? `${rest} invalid` : 'nothing left',
          depth: 4,
          status: 'rejected',
        });
        setTrailStatus(parentId, 'rejected');
        emit(
          'PRUNE',
          rest ? `✗ ${rest}` : 'nothing left',
          `Octet 4 must be the rest, but ${why} — dead end, backtrack.`,
          { cursor: start, consider: rest || null, pending: true },
        );
      }
      return;
    }
    for (let len = 1; len <= 3 && start + len <= digits.length; len++) {
      const part = digits.slice(start, start + len);
      const id = `${parentId}/${start}-${len}`;
      if (!validOctet(part)) {
        pushTrail({
          id,
          parentId,
          label: `${part} invalid`,
          depth: depth + 1,
          status: 'rejected',
        });
        emit(
          'REJECT',
          `✗ ${part}`,
          `Octet ${depth + 1}: "${part}" is invalid (${part.length > 1 && part[0] === '0' ? 'leading zero' : '> 255'}) — skip this length.`,
          { cursor: start, consider: part, pending: true },
        );
        if (part.length > 1 && part[0] === '0') break;
        continue;
      }
      octets.push(part);
      setTrailStatus(parentId, 'explored');
      pushTrail({
        id,
        parentId,
        label: `octet ${depth + 1}: ${part}`,
        depth: depth + 1,
        status: 'active',
      });
      emit(
        'CHOOSE',
        `${part}`,
        `Octet ${depth + 1}: take "${part}" (valid, 0-255). Recurse on the remaining digits.`,
        { cursor: start + len, consider: part },
      );
      backtrack(start + len, depth + 1, id);
      setTrailStatus(id, 'explored');
      octets.pop();
      const longer = len < 3 && start + len < digits.length;
      emit(
        'BACKTRACK',
        `undo ${part}`,
        longer
          ? `Backtrack: drop octet "${part}" and try a longer slice for octet ${depth + 1}.`
          : `Backtrack: drop octet "${part}" — no longer slice is left for octet ${depth + 1}, so ${depth === 0 ? 'the search is over' : `return to octet ${depth}`}.`,
        { cursor: start, consider: part },
      );
    }
  };

  if (digits.length > 12) {
    setTrailStatus('root', 'rejected');
    emit(
      'PRUNE',
      'too long',
      `${digits.length} digits cannot fit: 4 octets of at most 3 digits hold at most 12, so no address exists — stop before the first cut.`,
      { cursor: 0, consider: null },
    );
  } else {
    backtrack(0, 0, 'root');
  }
  setTrailStatus('root', 'explored');
  emit(
    'DONE',
    `${results.length} address${results.length === 1 ? '' : 'es'}`,
    `All splits explored — ${results.length} valid IP address${results.length === 1 ? '' : 'es'} for "${digits}".`,
    { cursor: digits.length, consider: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<IPState>) {
  const s = frame.state;
  const placed = s.octets.join('.');
  // A rejected slice is shown struck through after the placed octets; a chosen or dropped
  // slice is already reflected in `octets`, so it is not repeated.
  const tried = s.pending && s.consider !== null ? (placed ? '.' : '') + s.consider : '';
  const rest = s.digits.slice(
    s.cursor + (s.pending && s.consider !== null ? s.consider.length : 0),
  );
  const rail = (
    <>
      <RailStack
        label="results"
        items={s.results.map(String)}
        highlightEnd="bottom"
        topLabel="latest"
      />
      <RailGroup label="scan">
        <RailStat k="octets" v={s.octets.length} />
        <RailStat k="cursor" v={s.cursor} />
        <RailStat k="try" v={s.consider ?? '—'} tone="accent" />
      </RailGroup>
      {s.done && (
        <RailResult
          label="found"
          value={s.results.length}
          tone={s.results.length > 0 ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        digits = <span className="font-mono text-ink">{s.digits}</span>
      </div>
      <div className={cn('mt-2 text-ink3', vizText.sm)}>
        partial address
        <div className={cn('mt-1 font-mono text-ink', vizText.cell)}>
          {placed || (!tried && <span className="text-ink3">·</span>)}
          {tried && <span className="text-ink3 line-through">{tried}</span>}
          {rest && <span className="text-ink3"> | {rest}</span>}
        </div>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<IPState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="digits" v={s.digits} />
      <VizStatRow k="octets placed" v={s.octets.length} />
      <VizStatRow k="cursor" v={s.cursor} />
      <VizStatRow k="found" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-40-restore-ip-addresses';
export const title = 'Restore IP Addresses';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: '25525511135', label: '"25525511135"', value: { digits: '25525511135' } },
    { id: '0000', label: '"0000"', value: { digits: '0000' } },
    {
      id: '101023',
      label: '"101023"',
      value: { digits: '101023' },
      hint: '5 addresses: 1.0.10.23, 1.0.102.3, 10.1.0.23, 10.10.2.3 and 101.0.2.3. A 0 may stand alone as an octet but never lead a longer one, so 1.01.0.23 and 10.1.02.3 are not answers.',
    },
  ] satisfies SampleInput<IPInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as IPState | undefined;
    const n = s ? s.results.length : 0;
    return { ok: true, label: `${n} address${n === 1 ? '' : 'es'}` };
  },
};
