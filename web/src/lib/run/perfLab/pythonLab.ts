/**
 * Python lab: one prologue line at the top of the entry function's body hands
 * the first call's arguments to `_lbperf_lab`, which times the function on
 * scaled copies (stdout and stderr silenced), prints the markers, and returns
 * so the original call proceeds untouched. The runtime follows the learner's code (a
 * `from __future__` import must stay first), so the prologue skips calls made
 * before it is defined: a leftover top-level debug call runs plainly and the
 * harness's example call is the one timed.
 */
import { splitTopLevel } from '../harness/callables';
import { MAX_ERROR_CHARS, MAX_SIZES, endMarker, sampleMarker } from './constants';
import { ladderNumbers } from './ladder';
import { escapeRegExp, maskPython, matchingClose } from './source';

type Instrumented =
  { ok: true; code: string; params: string[]; hints: string[] } | { ok: false; reason: string };

function indentWidth(text: string): number {
  return text.replace(/\t/g, '        ').length;
}

/** Class that directly owns the def on line `lineIndex`, if any. */
function enclosingClass(lines: readonly string[], lineIndex: number): string | null | 'nested' {
  const own = indentWidth(/^[ \t]*/.exec(lines[lineIndex]!)![0]);
  if (own === 0) return null;
  for (let index = lineIndex - 1; index >= 0; index -= 1) {
    const line = lines[index]!;
    if (!line.trim()) continue;
    const width = indentWidth(/^[ \t]*/.exec(line)![0]);
    if (width >= own) continue;
    const match = /^[ \t]*class\s+([A-Za-z_]\w*)/.exec(line);
    if (match && width === 0) return match[1]!;
    return 'nested';
  }
  return 'nested';
}

/**
 * True when the body (masked source from its first statement) yields at its own
 * level, not inside a nested def or class. A generator's body, prologue
 * included, runs only once the result is consumed, which the harness never does.
 */
function yieldsInBody(body: string, defWidth: number): boolean {
  const nested: number[] = [];
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    const width = indentWidth(/^[ \t]*/.exec(line)![0]);
    if (width <= defWidth) return false;
    while (nested.length && width <= nested[nested.length - 1]!) nested.pop();
    if (/^[ \t]*(?:async[ \t]+)?(?:def|class)\b/.test(line)) nested.push(width);
    else if (!nested.length && /\byield\b/.test(line)) return true;
  }
  return false;
}

const PY_RUNTIME = (cells: number, token: string) => {
  const L = ladderNumbers({ cells, warmNs: 0 });
  return String.raw`
import time as _lbperf_time
import random as _lbperf_random
import sys as _lbperf_sys
import json as _lbperf_json
import copy as _lbperf_copy
import math as _lbperf_math
from collections import deque as _lbperf_deque
_lbperf_state = [False]
class _LbPerfNull:
    encoding = 'utf-8'
    def __init__(self, binary=False): self.buffer = None if binary else _LbPerfNull(True)
    def write(self, s): return len(s)
    def writelines(self, lines): pass
    def flush(self): pass
    def isatty(self): return False
def _lbperf_isnum(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and _lbperf_math.isfinite(x)
def _lbperf_asc(a):
    return len(a) >= 2 and all(a[i] <= a[i + 1] for i in range(len(a) - 1))
def _lbperf_shape(v):
    if isinstance(v, str): return {'k': 'str', 'v': v, 'len': len(v)} if v else {'k': 'keep', 'v': v}
    if v is None or isinstance(v, (bool, int, float, complex, bytes, frozenset)): return {'k': 'keep', 'v': v}
    if isinstance(v, list):
        if v and all(isinstance(x, list) for x in v): return _lbperf_gridshape(v)
        if all(_lbperf_isnum(x) for x in v): return {'k': 'nums', 'v': v, 'len': len(v)}
        if all(isinstance(x, str) for x in v): return {'k': 'words', 'v': v, 'len': len(v)}
        if all(isinstance(x, bool) for x in v): return {'k': 'bools', 'v': v, 'len': len(v)}
    return {'k': 'copy', 'v': v}
def _lbperf_gridshape(v):
    R, C = len(v), len(v[0])
    if C == 0 or any(len(row) != C for row in v): return {'k': 'copy', 'v': v}
    flat = [x for row in v for x in row]
    num = all(_lbperf_isnum(x) for x in flat)
    if not num and not all(isinstance(x, str) for x in flat): return {'k': 'copy', 'v': v}
    return {'k': 'grid', 'v': v, 'len': R, 'R': R, 'C': C, 'num': num, 'tup': C <= 3 and R > C,
            'rowAsc': num and C >= 2 and all(_lbperf_asc(row) for row in v),
            'rowsAsc': _lbperf_asc(v), 'flatAsc': _lbperf_asc(flat)}
def _lbperf_scales(s): return s['k'] in ('str', 'nums', 'words', 'bools', 'grid')
def _lbperf_cols(s, n): return max(1, int(round(n * s['C'] / s['R'])))
def _lbperf_cells(s, n):
    if s['k'] == 'grid': return n * s['C'] if s['tup'] else n * _lbperf_cols(s, n)
    return n if _lbperf_scales(s) else 0
def _lbperf_nums(ex, n, r):
    L = len(ex); m = max(0, n - L)
    lo, hi = (min(ex), max(ex)) if L else (0, 100)
    srt = _lbperf_asc(ex)
    if not all(isinstance(x, int) for x in ex):
        if hi <= lo: hi = lo + 1
        out = [r.uniform(lo, hi) for _ in range(m)] + list(ex)
        if srt: out.sort()
        return out
    if len(set(ex)) == L or not (lo == hi or (lo == 0 and hi <= 2)):
        d = max(1, (hi - lo + 1) // max(L, 1))
        below = srt and lo < 0
        base = lo - m * d if below else hi + 1
        g = [base + i * d + r.randrange(d) for i in range(m)]
        if srt: return g + list(ex) if below else list(ex) + g
        r.shuffle(g)
        return g + list(ex)
    out = [r.randint(lo, hi) for _ in range(m)] + list(ex)
    if srt: out.sort()
    return out
def _lbperf_words(ex, n, r):
    L = len(ex)
    chars = sorted(set(''.join(ex))) or list('abcdefghijklmnopqrstuvwxyz')
    lens = [len(w) for w in ex] or [1, 5]
    a, b = min(lens), max(lens)
    out = [''.join(r.choices(chars, k=r.randint(a, b))) for _ in range(L, n)] + list(ex)
    if _lbperf_asc(ex): out.sort()
    return out
def _lbperf_pick(values, num, widen, r):
    if not num:
        opts = sorted(set(values))
        return lambda: opts[r.randrange(len(opts))]
    lo, hi = min(values), max(values)
    if not all(isinstance(x, int) for x in values):
        if hi <= lo: hi = lo + 1
        return lambda: r.uniform(lo, hi)
    if len(values) > 1 and len(set(values)) == len(values): hi = lo + (hi - lo + 1) * widen - 1
    return lambda: r.randint(lo, hi)
def _lbperf_grid(s, n, r):
    ex, R, C = s['v'], s['R'], s['C']
    if s['tup']:
        gens = [_lbperf_pick([row[c] for row in ex], s['num'], -(-n // R), r) for c in range(C)]
        out = []
        for _ in range(R, n):
            row = [g() for g in gens]
            if s['rowAsc']: row.sort()
            out.append(row)
        out.extend([list(row) for row in ex])
        if s['rowsAsc']: out.sort()
        return out
    w = _lbperf_cols(s, n); total = n * w
    g = _lbperf_pick([x for row in ex for x in row], s['num'], -(-total // (R * C)), r)
    cells = [g() for _ in range(total)]
    if s['flatAsc']: cells.sort()
    return [cells[i * w:(i + 1) * w] for i in range(n)]
def _lbperf_gen(s, n, r):
    k = s['k']
    if k == 'str':
        v = s['v']
        return (v * (n // len(v) + 1))[:n]
    if k == 'nums': return _lbperf_nums(s['v'], n, r)
    if k == 'words': return _lbperf_words(s['v'], n, r)
    if k == 'bools': return [r.random() < 0.5 for _ in range(len(s['v']), n)] + list(s['v'])
    return _lbperf_grid(s, n, r)
def _lbperf_copy_of(s, b):
    if s['k'] == 'str': return b
    if s['k'] == 'grid': return [list(row) for row in b]
    return list(b)
def _lbperf_fixed(s):
    return _lbperf_copy.deepcopy(s['v']) if s['k'] == 'copy' else s['v']
def _lbperf_msg(e, n):
    text = type(e).__name__ + (': ' + str(e) if str(e) else '') + ' at n=' + str(n)
    return text[:${MAX_ERROR_CHARS}]
def _lbperf_next(n, t, pn, pt, prep, remaining, call_limit, rep):
    if t < ${L.TINY}: return n * 2 if prep * 3 + rep * 2 + t * 4 <= remaining else -1
    expo, p, lnb = True, 4.0, _lbperf_math.log(16) / max(1, n / 2)
    if pn > 0:
        r0 = max(1.0, t / max(pt, 1))
        p = _lbperf_math.log(r0) / _lbperf_math.log(n / pn)
        expo = p > 3.5
        lnb = _lbperf_math.log(r0) / (n - pn)
    for d in (n, n >> 1, n >> 2, n >> 3, n >> 4, 1):
        if d < 1: continue
        m = n + d
        ratio = _lbperf_math.exp(min(lnb * d, 50)) if expo else (m / n) ** max(p, 1)
        if ratio > 9 and d > 1: continue
        if not expo and d < n >> 4: continue
        call = t * ratio * 2
        if call > call_limit: continue
        if prep * (m / n) * 1.5 + max(call, rep) * 2 > remaining: continue
        return m
    return -1
def _lbperf_lab(make, call, args):
    real, real_err = _lbperf_sys.stdout, _lbperf_sys.stderr
    wall_clock = _lbperf_time.perf_counter_ns
    cpu_clock = _lbperf_time.process_time_ns
    started = wall_clock()
    state = {'stop': 'cap', 'error': '', 'n': 0}
    def emit(line):
        real.write(line + '\n')
        real.flush()
    _lbperf_sys.stdout, _lbperf_sys.stderr = _LbPerfNull(), _LbPerfNull()
    try:
        specs = [_lbperf_shape(a) for a in args]
        scaled = [s for s in specs if _lbperf_scales(s)]
        has_copy = any(s['k'] == 'copy' for s in specs)
        base = max([s['len'] for s in scaled] + [0])
        def fits(m): return m <= ${L.MAX_N} and all(_lbperf_cells(s, m) <= ${L.CELLS} for s in specs)
        lo, hi = 0, ${L.MAX_N}
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if fits(mid): lo = mid
            else: hi = mid - 1
        max_n, n0 = lo, 8
        while n0 < base: n0 *= 2
        def ladder():
            limit, call_limit, rep = ${L.BUDGET}, ${L.PER_CALL}, ${L.REP}
            pn, pt, sizes, n = 0, 0, 0, n0
            while True:
                state['n'] = n
                r = _lbperf_random.Random(n * 7919 + 17)
                p0 = wall_clock()
                bases = [_lbperf_gen(s, n, r) if _lbperf_scales(s) else None for s in specs]
                prep = wall_clock() - p0
                copied = sum(_lbperf_cells(s, n) for s in specs if _lbperf_scales(s) and s['k'] != 'str')
                kcap = max(1, min(65536, ${L.CELLS} // max(1, copied)))
                total, reps, k, over, batches, best, first, shared, checked = 0, 0, 1, False, 0, -1, 0, False, False
                size_start = wall_clock()
                while True:
                    kk = min(k, 65536 if shared else kcap)
                    if make is not None: kk = min(kk, 16)
                    ins = [make() if make is not None else None for _ in range(kk)]
                    if shared and not has_copy:
                        argv = [[_lbperf_fixed(s) if b is None else b for s, b in zip(specs, bases)]] * kk
                    else:
                        argv = [[_lbperf_fixed(s) if b is None else (b if shared else _lbperf_copy_of(s, b)) for s, b in zip(specs, bases)] for _ in range(kk)]
                    wall_start = wall_clock()
                    c0 = cpu_clock()
                    for j in range(kk): call(ins[j], argv[j])
                    dt = cpu_clock() - c0
                    finished = wall_clock()
                    total += dt
                    reps += kk
                    batches += 1
                    if batches == 1: first = dt
                    elif dt >= ${L.MIN_BATCH} and (best < 0 or dt / kk < best): best = dt / kk
                    if not checked:
                        checked = True
                        shared = all(b is None or s['k'] == 'str' or argv[0][i] == b for i, (s, b) in enumerate(zip(specs, bases)))
                    if kk == 1 and finished - wall_start > call_limit:
                        over = True
                        break
                    if wall_clock() - started > limit: break
                    if total >= rep and batches >= 3: break
                    if wall_clock() - size_start > ${L.SIZE_WALL}: break
                    k = kk * 2
                t = first if batches < 2 else best if best >= 0 else (total - first) / (reps - 1)
                emit('${sampleMarker(token)}' + _lbperf_json.dumps({'n': n, 'ns': int(round(t)), 'reps': reps}, separators=(',', ':')))
                sizes += 1
                elapsed = wall_clock() - started
                if over or elapsed > limit: return 'budget'
                if n >= max_n or sizes >= ${MAX_SIZES}: return 'cap'
                nn = _lbperf_next(n, t, pn, pt, prep, limit - elapsed, call_limit, rep)
                if nn < 0: return 'budget'
                if pn == 0 or n > ${L.ANCHORED}: pn, pt = n, t
                n = min(nn, max_n)
        if not scaled:
            state['stop'], state['error'] = 'error', 'No input could be scaled.'
        elif n0 > max_n:
            state['stop'] = 'cap'
        else:
            # A generator (or other lazy iterator) does its work only when consumed:
            # one untimed probe call decides whether each timed call drains its result.
            try:
                got = call(make() if make is not None else None, [_lbperf_gen(s, n0, _lbperf_random.Random(1)) if _lbperf_scales(s) else _lbperf_fixed(s) for s in specs])
            except Exception:
                got = None
            if hasattr(type(got), '__next__'):
                lazy = call
                call = lambda i, a: _lbperf_deque(lazy(i, a), 0)
            state['stop'] = ladder()
    except Exception as e:
        state['stop'], state['error'] = 'error', _lbperf_msg(e, state['n'])
    finally:
        _lbperf_sys.stdout, _lbperf_sys.stderr = real, real_err
    end = {'stop': state['stop']}
    if state['error']: end['error'] = state['error']
    emit('${endMarker(token)}' + _lbperf_json.dumps(end, separators=(',', ':')))
`;
};

/** Pure Python is slow and lists of boxed ints are large; 2^18 keeps under 128 MiB. */
const PY_CELLS = 1 << 18;

const STAR_REASON =
  'The performance lab cannot time functions with *args, **kwargs, or keyword-only parameters.';

export function instrumentPython(code: string, entrypoint: string, token: string): Instrumented {
  const masked = maskPython(code);
  const [ownerName, methodName] = entrypoint.includes('.')
    ? (entrypoint.split('.') as [string, string])
    : [null, entrypoint];
  const pattern = new RegExp(
    `^([ \\t]*)(async[ \\t]+)?def[ \\t]+${escapeRegExp(methodName)}\\s*\\(`,
    'gm',
  );
  const maskedLines = masked.split('\n');
  const candidates: Array<{ index: number; async: boolean; indent: string }> = [];
  for (const match of masked.matchAll(pattern)) {
    const lineIndex = masked.slice(0, match.index).split('\n').length - 1;
    const owner = enclosingClass(maskedLines, lineIndex);
    if (owner !== ownerName) continue;
    candidates.push({ index: match.index, async: Boolean(match[2]), indent: match[1] ?? '' });
  }
  if (candidates.length === 0) {
    return {
      ok: false,
      reason: `The performance lab could not find the ${entrypoint} definition to time.`,
    };
  }
  if (candidates.length > 1) {
    return {
      ok: false,
      reason: `The performance lab cannot time ${entrypoint} because it is defined more than once.`,
    };
  }
  const found = candidates[0]!;
  if (found.async) {
    return { ok: false, reason: 'The performance lab cannot time async functions yet.' };
  }
  const lineIndex = masked.slice(0, found.index).split('\n').length - 1;
  for (let index = lineIndex - 1; index >= 0; index -= 1) {
    const line = maskedLines[index]!;
    if (!line.trim()) continue;
    if (line.trim().startsWith('@')) {
      return { ok: false, reason: 'The performance lab cannot time decorated functions yet.' };
    }
    break;
  }
  const open = masked.indexOf('(', found.index);
  const close = matchingClose(masked, open);
  if (close < 0) {
    return { ok: false, reason: `The performance lab could not read the ${entrypoint} signature.` };
  }
  let colon = close + 1;
  let depth = 0;
  for (; colon < masked.length; colon += 1) {
    const char = masked[colon]!;
    if (char === '[' || char === '(') depth += 1;
    else if (char === ']' || char === ')') depth -= 1;
    else if (char === ':' && depth === 0) break;
  }
  const lineEnd = masked.indexOf('\n', colon);
  if (colon >= masked.length || lineEnd < 0 || masked.slice(colon + 1, lineEnd).trim()) {
    return {
      ok: false,
      reason: `The performance lab needs ${entrypoint} to have an indented body on its own lines.`,
    };
  }
  // First real statement of the body (comments and docstrings are masked blank).
  let bodyStart = lineEnd + 1;
  let indent = '';
  while (bodyStart < masked.length) {
    const end = masked.indexOf('\n', bodyStart);
    const line = masked.slice(bodyStart, end < 0 ? masked.length : end);
    if (line.trim()) {
      indent = /^[ \t]*/.exec(code.slice(bodyStart, end < 0 ? masked.length : end))![0];
      break;
    }
    bodyStart = end < 0 ? masked.length : end + 1;
  }
  if (indentWidth(indent) <= indentWidth(found.indent)) {
    return {
      ok: false,
      reason: `The performance lab needs ${entrypoint} to have an indented body on its own lines.`,
    };
  }
  if (yieldsInBody(masked.slice(bodyStart), indentWidth(found.indent))) {
    return { ok: false, reason: 'The performance lab cannot time generator functions yet.' };
  }

  const params: string[] = [];
  const hints: string[] = [];
  let receiver: string | null = null;
  for (const [position, raw] of splitTopLevel(code.slice(open + 1, close)).entries()) {
    if (raw === '/') continue;
    if (raw.startsWith('*')) return { ok: false, reason: STAR_REASON };
    const withoutDefault = raw.split('=', 1)[0]!.trim();
    const separator = withoutDefault.indexOf(':');
    const name = (separator >= 0 ? withoutDefault.slice(0, separator) : withoutDefault).trim();
    if (!/^[A-Za-z_]\w*$/.test(name)) {
      return {
        ok: false,
        reason: `The performance lab could not read the ${entrypoint} signature.`,
      };
    }
    if (ownerName && position === 0) {
      receiver = name;
      continue;
    }
    params.push(name);
    hints.push(separator >= 0 ? withoutDefault.slice(separator + 1).trim() : '');
  }
  if (ownerName && !receiver) {
    return { ok: false, reason: `The performance lab could not read the ${entrypoint} signature.` };
  }

  const make = ownerName ? `lambda: type(${receiver})()` : 'None';
  const call = ownerName
    ? `lambda _lbperf_i, _lbperf_a: _lbperf_i.${methodName}(*_lbperf_a)`
    : `lambda _lbperf_i, _lbperf_a: ${methodName}(*_lbperf_a)`;
  const prologue = `${indent}if not globals().get('_lbperf_state', (True,))[0]: _lbperf_state[0] = True; _lbperf_lab(${make}, ${call}, [${params.join(', ')}])\n`;
  const instrumented = `${code.slice(0, bodyStart)}${prologue}${code.slice(bodyStart).replace(/\s+$/, '')}\n${PY_RUNTIME(PY_CELLS, token)}`;
  return { ok: true, code: instrumented, params, hints };
}
