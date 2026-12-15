/**
 * Reads the lab's marker lines back out of stdout. Every marker carries the
 * build's random token and ends its line, but learner output written past the
 * silenced stream (a saved `System.out`, `sys.stdout.write`,
 * `process.stdout.write`) can land between markers or glue onto the front of
 * one, so markers are accepted wherever they appear. The single end line names
 * the run's token; only samples carrying it count. A second end line, or
 * samples out of order, makes the whole run untrustworthy.
 */
import { MAX_ERROR_CHARS } from './constants';
import type { PerfLabOutput, PerfSample } from './types';

type Stop = 'budget' | 'cap' | 'error';

const STOPS = new Set(['budget', 'cap', 'error']);
const PREFIX = '__LBPERF_';
const MARKER = /^__LBPERF_([0-9a-f]{16})(_END)?__(\{.*\})$/;
/** What is left of a marker the sandbox cut off mid-write. */
const CUT_MARKER = /^__LBPERF_[0-9a-f]{0,16}(?:_.*)?$/;

const UNTRUSTED = 'The program printed its own lab markers, so these timings cannot be trusted.';
const OUT_OF_ORDER = 'The lab output was out of order, so these timings cannot be trusted.';

interface Marker {
  /** Where the marker starts in its line; anything before it is learner output. */
  at: number;
  token: string;
  sample?: PerfSample;
  end?: { stop: Stop; error?: string };
}

function jsonObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value != null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function sampleRecord(record: Record<string, unknown>): PerfSample | null {
  const keys = Object.keys(record);
  if (keys.length !== 3 || !['n', 'ns', 'reps'].every((key) => keys.includes(key))) return null;
  const { n, ns, reps } = record;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1) return null;
  if (typeof ns !== 'number' || !Number.isFinite(ns) || ns < 0) return null;
  if (typeof reps !== 'number' || !Number.isSafeInteger(reps) || reps < 1) return null;
  return { n, ns, reps };
}

function endRecord(record: Record<string, unknown>): Marker['end'] | null {
  const keys = Object.keys(record);
  if (!keys.includes('stop') || keys.some((key) => key !== 'stop' && key !== 'error')) return null;
  const { stop, error } = record;
  if (typeof stop !== 'string' || !STOPS.has(stop)) return null;
  if (error !== undefined && typeof error !== 'string') return null;
  return {
    stop: stop as Stop,
    ...(typeof error === 'string' && error.trim()
      ? { error: error.trim().slice(0, MAX_ERROR_CHARS) }
      : {}),
  };
}

/** The earliest well-formed marker that runs to the end of the line. */
function findMarker(line: string): Marker | null {
  for (let at = line.indexOf(PREFIX); at >= 0; at = line.indexOf(PREFIX, at + 1)) {
    const match = MARKER.exec(line.slice(at));
    if (!match) continue;
    const record = jsonObject(match[3]!);
    if (!record) continue;
    if (match[2]) {
      const end = endRecord(record);
      if (end) return { at, token: match[1]!, end };
    } else {
      const sample = sampleRecord(record);
      if (sample) return { at, token: match[1]!, sample };
    }
  }
  return null;
}

function increasing(samples: readonly PerfSample[]): boolean {
  return samples.every((sample, index) => index === 0 || sample.n > samples[index - 1]!.n);
}

export function parsePerfLabOutput(stdout: string): PerfLabOutput {
  const raw = stdout.split('\n');
  const markers = raw.map((line) => findMarker(line.replace(/\r$/, '')));
  /** stdout without any marker (or a cut-off one): each marker leaves with its line break. */
  const clean = (cut?: { line: number; at: number }) =>
    raw
      .map((line, index) => {
        const marker = markers[index];
        if (marker) return line.slice(0, marker.at);
        const kept = cut?.line === index ? line.slice(0, cut.at) : line;
        return index < raw.length - 1 ? `${kept}\n` : kept;
      })
      .join('');
  const samplesOf = (token: string) =>
    markers.flatMap((marker, line) =>
      marker?.sample && marker.token === token ? [{ line, sample: marker.sample }] : [],
    );

  const ends = markers.flatMap((marker, line) => (marker?.end ? [{ line, ...marker }] : []));
  if (ends.length > 1) {
    return { samples: [], stop: 'error', error: UNTRUSTED, cleanStdout: clean() };
  }

  if (ends.length === 1) {
    const end = ends[0]!;
    const own = samplesOf(end.token);
    const samples = own.map((item) => item.sample);
    if (own.some((item) => item.line > end.line) || !increasing(samples)) {
      return { samples: [], stop: 'error', error: OUT_OF_ORDER, cleanStdout: clean() };
    }
    return {
      samples,
      stop: end.end!.stop,
      ...(end.end!.error ? { error: end.end!.error } : {}),
      cleanStdout: clean(),
    };
  }

  // No end line: the run was killed mid-ladder. A marker cut off mid-write on
  // the last line is dropped too. Samples count only when they share one token.
  let last = raw.length - 1;
  while (last > 0 && raw[last]!.trim() === '') last -= 1;
  let cut: { line: number; at: number } | undefined;
  const tail = raw[last]!.replace(/\r$/, '');
  const at = tail.lastIndexOf(PREFIX);
  if (!markers[last] && at >= 0 && CUT_MARKER.test(tail.slice(at))) cut = { line: last, at };
  const tokens = new Set(markers.flatMap((marker) => (marker?.sample ? [marker.token] : [])));
  const samples = tokens.size === 1 ? samplesOf([...tokens][0]!).map((item) => item.sample) : [];
  return {
    samples: increasing(samples) ? samples : [],
    stop: 'missing',
    cleanStdout: clean(cut),
  };
}
