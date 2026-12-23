/**
 * JavaScript / TypeScript lab: a prologue at the top of the entry function's
 * body hands the first call's arguments to `__lbPerfLab.run`, which times the
 * function on scaled copies (console silenced), prints the markers, and
 * returns so the original call proceeds untouched. The runtime follows the
 * learner's code, so the prologue skips calls made before it is assigned: a
 * leftover top-level debug call runs plainly and the harness's example call is
 * the one timed.
 */
import { splitTopLevel } from '../harness/callables';
import { MAX_ERROR_CHARS, MAX_SIZES, endMarker, sampleMarker } from './constants';
import { ladderNumbers, type LadderLimits } from './ladder';
import { braceDepth, escapeRegExp, maskCLike, matchingClose } from './source';

type Instrumented = { ok: true; code: string; params: string[] } | { ok: false; reason: string };

interface ScriptEntry {
  bodyOpen: number;
  paramsText: string;
  owner?: string;
  isStatic: boolean;
}

function paramNames(raw: string): string[] | null {
  const names: string[] = [];
  for (const param of splitTopLevel(raw)) {
    if (/^(?:\.\.\.|[{[])/.test(param)) return null;
    const name = param.split(/[?:=]/, 1)[0]?.trim() ?? '';
    if (name === 'this') continue;
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) return null;
    names.push(name);
  }
  return names;
}

/** `{` that opens the body after a parameter list, skipping a TS return type. */
function bodyAfterParams(masked: string, close: number): number | 'arrow-expression' | null {
  let index = close + 1;
  while (index < masked.length && /\s/.test(masked[index]!)) index += 1;
  if (masked[index] === ':') {
    // Return annotation: runs until `{` or `=>` at bracket depth 0. A `{` where a
    // type is still expected (`): {`, `| {`, `=> {`, …) opens an object type
    // such as `{ a: number }`, so it is skipped whole; one that follows a
    // finished type (`number {`, `} {`, `[] {`, `> {`) opens the body.
    let depth = 0;
    let typeStart = true;
    index += 1;
    for (; index < masked.length; index += 1) {
      const char = masked[index]!;
      if (/\s/.test(char)) continue;
      if (char === '{' && typeStart) {
        const close = matchingClose(masked, index);
        if (close < 0) return null;
        index = close;
        typeStart = false;
        continue;
      }
      if (depth === 0 && (char === '{' || masked.startsWith('=>', index))) break;
      if (char === '<' || char === '(' || char === '[') depth += 1;
      else if (char === '>' && masked[index - 1] !== '=') depth = Math.max(0, depth - 1);
      else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
      else if (depth === 0 && char === ';') return null;
      typeStart = /[<([,|&:?]/.test(char) || (char === '>' && masked[index - 1] === '=');
    }
  }
  if (masked.startsWith('=>', index)) {
    index += 2;
    while (index < masked.length && /\s/.test(masked[index]!)) index += 1;
    return masked[index] === '{' ? index : 'arrow-expression';
  }
  return masked[index] === '{' ? index : null;
}

const ASYNC_REASON = 'The performance lab cannot time async or generator functions yet.';

function findScriptEntry(code: string, entrypoint: string): ScriptEntry | { reason: string } {
  const masked = maskCLike(code);
  const [ownerName, methodName] = entrypoint.includes('.')
    ? (entrypoint.split('.') as [string, string])
    : [undefined, entrypoint];
  const name = escapeRegExp(methodName);
  const found: ScriptEntry[] = [];
  const missing = {
    reason: `The performance lab could not find the ${entrypoint} declaration to time.`,
  };
  const blockBody = (close: number): number | { reason: string } => {
    const body = bodyAfterParams(masked, close);
    if (body === 'arrow-expression' || body === null) {
      return { reason: `The performance lab needs ${entrypoint} to have a block body { … }.` };
    }
    return body;
  };

  if (!ownerName) {
    const declaration = new RegExp(
      `(\\basync\\s+)?\\bfunction\\b\\s*(\\*)?\\s*${name}\\s*(?:<[^>{}()]*>)?\\s*\\(`,
      'g',
    );
    for (const match of masked.matchAll(declaration)) {
      if (braceDepth(masked, match.index) !== 0) continue;
      if (match[1] || match[2]) return { reason: ASYNC_REASON };
      const open = match.index + match[0].length - 1;
      const close = matchingClose(masked, open);
      if (close < 0) return missing;
      const body = blockBody(close);
      if (typeof body !== 'number') return body;
      found.push({ bodyOpen: body, paramsText: code.slice(open + 1, close), isStatic: false });
    }
    const binding = new RegExp(
      `\\b(?:const|let|var)\\s+${name}\\s*(?::[^=;]+)?=\\s*(async\\b\\s*)?(function\\b\\s*(\\*)?\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\(|\\(|([A-Za-z_$][\\w$]*)\\s*=>)`,
      'g',
    );
    for (const match of masked.matchAll(binding)) {
      if (braceDepth(masked, match.index) !== 0) continue;
      if (match[1] || match[3]) return { reason: ASYNC_REASON };
      if (match[4]) {
        const arrow = match.index + match[0].length - 2;
        const body = bodyAfterParams(masked, arrow - 1);
        if (typeof body !== 'number') return blockBody(arrow - 1) as { reason: string };
        found.push({ bodyOpen: body, paramsText: match[4], isStatic: false });
        continue;
      }
      const open = match.index + match[0].length - 1;
      const close = matchingClose(masked, open);
      if (close < 0) return missing;
      const body = blockBody(close);
      if (typeof body !== 'number') return body;
      found.push({ bodyOpen: body, paramsText: code.slice(open + 1, close), isStatic: false });
    }
  } else {
    const classPattern = new RegExp(`\\bclass\\s+${escapeRegExp(ownerName)}\\b[^{]*\\{`, 'g');
    for (const classMatch of masked.matchAll(classPattern)) {
      if (braceDepth(masked, classMatch.index) !== 0) continue;
      const classOpen = classMatch.index + classMatch[0].length - 1;
      const classClose = matchingClose(masked, classOpen);
      if (classClose < 0) return missing;
      const method = new RegExp(
        `(^|[\\s;}])((?:(?:public|private|protected|static|readonly|override|async|get|set)\\s+)*)(\\*\\s*)?${name}\\s*(?:<[^>{}()]*>)?\\s*\\(`,
        'g',
      );
      const body = masked.slice(0, classClose);
      method.lastIndex = classOpen + 1;
      for (let match = method.exec(body); match; match = method.exec(body)) {
        if (braceDepth(masked, match.index + match[1]!.length) !== 1) continue;
        const modifiers = match[2] ?? '';
        if (/\b(?:get|set)\b/.test(modifiers)) continue;
        if (/\basync\b/.test(modifiers) || match[3]) return { reason: ASYNC_REASON };
        const open = match.index + match[0].length - 1;
        const close = matchingClose(masked, open);
        if (close < 0) return missing;
        const bodyOpen = blockBody(close);
        if (typeof bodyOpen !== 'number') return bodyOpen;
        found.push({
          bodyOpen,
          paramsText: code.slice(open + 1, close),
          owner: ownerName,
          isStatic: /\bstatic\b/.test(modifiers),
        });
      }
    }
  }
  if (found.length === 0) return missing;
  if (found.length > 1) {
    return {
      reason: `The performance lab cannot time ${entrypoint} because it is declared more than once.`,
    };
  }
  return found[0]!;
}

function runtimeSource(ts: boolean, limits: LadderLimits, token: string): string {
  const L = ladderNumbers(limits);
  const A = ts ? ': any' : '';
  return String.raw`
var __lbPerfLab${A} = {
  on: false,
  sink: null,
  num: function (a${A}, b${A}) { return a - b; },
  strCmp: function (a${A}, b${A}) { return a < b ? -1 : a > b ? 1 : 0; },
  rowCmp: function (a${A}, b${A}) {
    for (var i = 0; i < a.length && i < b.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; }
    return a.length - b.length;
  },
  asc: function (a${A}, cmp${A}) {
    for (var i = 1; i < a.length; i++) if (cmp(a[i - 1], a[i]) > 0) return false;
    return a.length >= 2;
  },
  rng: function (seed${A}) {
    var s${A} = (seed % 2147483646) + 1;
    return function () { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
  },
  shuffle: function (g${A}, r${A}) {
    for (var i = g.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = g[i]; g[i] = g[j]; g[j] = t; }
  },
  isNum: function (x${A}) { return typeof x === 'number' && isFinite(x); },
  shape: function (v${A}) {
    var lab${A} = __lbPerfLab;
    if (typeof v === 'string') return v.length ? { k: 'str', v: v, len: v.length } : { k: 'keep', v: v };
    if (v === null || typeof v !== 'object') return { k: 'keep', v: v };
    if (!Array.isArray(v)) return { k: 'copy', v: v };
    var L${A} = v.length, allNum = true, allStr = true, allBool = true, allArr = L > 0;
    for (var i = 0; i < L; i++) {
      var x${A} = v[i];
      if (!lab.isNum(x)) allNum = false;
      if (typeof x !== 'string') allStr = false;
      if (typeof x !== 'boolean') allBool = false;
      if (!Array.isArray(x)) allArr = false;
    }
    if (allArr) return lab.gridShape(v);
    if (allNum) return { k: 'nums', v: v, len: L };
    if (allStr) return { k: 'words', v: v, len: L };
    if (allBool) return { k: 'bools', v: v, len: L };
    return { k: 'copy', v: v };
  },
  gridShape: function (v${A}) {
    var lab${A} = __lbPerfLab;
    var R${A} = v.length, C${A} = v[0].length, num = true, str = true, flat${A} = [], i${A}, j${A};
    if (!C) return { k: 'copy', v: v };
    for (i = 0; i < R; i++) {
      if (v[i].length !== C) return { k: 'copy', v: v };
      for (j = 0; j < C; j++) { var x${A} = v[i][j]; if (!lab.isNum(x)) num = false; if (typeof x !== 'string') str = false; flat.push(x); }
    }
    if (!num && !str) return { k: 'copy', v: v };
    var cmp${A} = num ? lab.num : lab.strCmp, rowAsc = num && C >= 2;
    for (i = 0; i < R && rowAsc; i++) if (!lab.asc(v[i], cmp)) rowAsc = false;
    return { k: 'grid', v: v, len: R, R: R, C: C, num: num, tup: C <= 3 && R > C, rowAsc: rowAsc, rowsAsc: lab.asc(v, lab.rowCmp), flatAsc: lab.asc(flat, cmp) };
  },
  scales: function (s${A}) { return s.k === 'str' || s.k === 'nums' || s.k === 'words' || s.k === 'bools' || s.k === 'grid'; },
  cols: function (s${A}, n${A}) { return Math.max(1, Math.round((n * s.C) / s.R)); },
  cells: function (s${A}, n${A}) {
    if (s.k === 'grid') return s.tup ? n * s.C : n * __lbPerfLab.cols(s, n);
    return __lbPerfLab.scales(s) ? n : 0;
  },
  nums: function (ex${A}, n${A}, r${A}) {
    var lab${A} = __lbPerfLab, L${A} = ex.length, m${A} = Math.max(0, n - L), i${A};
    var lo${A} = L ? ex[0] : 0, hi${A} = L ? ex[0] : 100, isInt = true, dist = true;
    for (i = 0; i < L; i++) { if (ex[i] < lo) lo = ex[i]; if (ex[i] > hi) hi = ex[i]; if (ex[i] % 1 !== 0) isInt = false; }
    var srt${A} = lab.asc(ex, lab.num), g${A} = [], out${A};
    if (!isInt) {
      if (hi <= lo) hi = lo + 1;
      for (i = 0; i < m; i++) g.push(lo + r() * (hi - lo));
      out = g.concat(ex);
      if (srt) out.sort(lab.num);
      return out;
    }
    if (L > 1) { var sorted${A} = ex.slice().sort(lab.num); for (i = 1; i < L; i++) if (sorted[i] === sorted[i - 1]) { dist = false; break; } }
    // Repeated flags or colours ({0,1}, {0,1,2}) and all-equal examples keep their
    // values; anything else gets fresh distinct values beside the example's.
    if (dist || !(lo === hi || (lo === 0 && hi <= 2))) {
      var d${A} = Math.max(1, Math.floor((hi - lo + 1) / Math.max(L, 1)));
      // Grow upward: only an example that already holds negatives grows below its minimum.
      var below${A} = srt && lo < 0, base${A} = below ? lo - m * d : hi + 1;
      for (i = 0; i < m; i++) g.push(base + i * d + Math.floor(r() * d));
      if (srt) return below ? g.concat(ex) : ex.concat(g);
      lab.shuffle(g, r);
      return g.concat(ex);
    }
    for (i = 0; i < m; i++) g.push(lo + Math.floor(r() * (hi - lo + 1)));
    out = g.concat(ex);
    if (srt) out.sort(lab.num);
    return out;
  },
  words: function (ex${A}, n${A}, r${A}) {
    var lab${A} = __lbPerfLab, L${A} = ex.length, chars = '', seen${A} = {}, a = 1e9, b = 0, i${A}, j${A};
    for (i = 0; i < L; i++) {
      var w${A} = ex[i];
      if (w.length < a) a = w.length;
      if (w.length > b) b = w.length;
      for (j = 0; j < w.length; j++) { var key = 'k' + w.charAt(j); if (!seen[key]) { seen[key] = 1; chars += w.charAt(j); } }
    }
    if (!chars) chars = 'abcdefghijklmnopqrstuvwxyz';
    if (a > b) { a = 1; b = 5; }
    var g${A} = [];
    for (i = L; i < n; i++) {
      var len = a + Math.floor(r() * (b - a + 1)), s = '';
      for (j = 0; j < len; j++) s += chars.charAt(Math.floor(r() * chars.length));
      g.push(s);
    }
    var out${A} = g.concat(ex);
    if (lab.asc(ex, lab.strCmp)) out.sort(lab.strCmp);
    return out;
  },
  pick: function (values${A}, num${A}, widen${A}, r${A}) {
    var i${A};
    if (!num) {
      var seen${A} = {}, opts${A} = [];
      for (i = 0; i < values.length; i++) { var key = 'k' + values[i]; if (!seen[key]) { seen[key] = 1; opts.push(values[i]); } }
      return function () { return opts[Math.floor(r() * opts.length)]; };
    }
    var lo${A} = values[0], hi${A} = values[0], isInt = true, dist = true;
    for (i = 0; i < values.length; i++) { if (values[i] < lo) lo = values[i]; if (values[i] > hi) hi = values[i]; if (values[i] % 1 !== 0) isInt = false; }
    if (!isInt) { if (hi <= lo) hi = lo + 1; return function () { return lo + r() * (hi - lo); }; }
    var sorted${A} = values.slice().sort(__lbPerfLab.num);
    for (i = 1; i < sorted.length; i++) if (sorted[i] === sorted[i - 1]) dist = false;
    if (dist && values.length > 1) hi = lo + (hi - lo + 1) * widen - 1;
    return function () { return lo + Math.floor(r() * (hi - lo + 1)); };
  },
  grid: function (s${A}, n${A}, r${A}) {
    var lab${A} = __lbPerfLab, ex${A} = s.v, R${A} = s.R, C${A} = s.C, i${A}, c${A}, out${A} = [];
    if (s.tup) {
      var gens${A} = [];
      for (c = 0; c < C; c++) { var col${A} = []; for (i = 0; i < R; i++) col.push(ex[i][c]); gens.push(lab.pick(col, s.num, Math.ceil(n / R), r)); }
      for (i = R; i < n; i++) { var row${A} = []; for (c = 0; c < C; c++) row.push(gens[c]()); if (s.rowAsc) row.sort(lab.num); out.push(row); }
      for (i = 0; i < R; i++) out.push(ex[i].slice());
      if (s.rowsAsc) out.sort(lab.rowCmp);
      return out;
    }
    var w${A} = lab.cols(s, n), total${A} = n * w, flat${A} = [], cells${A} = [];
    for (i = 0; i < R; i++) for (c = 0; c < C; c++) flat.push(ex[i][c]);
    var gen${A} = lab.pick(flat, s.num, Math.ceil(total / (R * C)), r);
    for (i = 0; i < total; i++) cells.push(gen());
    if (s.flatAsc) cells.sort(s.num ? lab.num : lab.strCmp);
    for (i = 0; i < n; i++) out.push(cells.slice(i * w, (i + 1) * w));
    return out;
  },
  gen: function (s${A}, n${A}, r${A}) {
    var lab${A} = __lbPerfLab;
    if (s.k === 'str') { var t${A} = s.v; while (t.length < n) t += t; return t.slice(0, n); }
    if (s.k === 'nums') return lab.nums(s.v, n, r);
    if (s.k === 'words') return lab.words(s.v, n, r);
    if (s.k === 'bools') { var b${A} = []; for (var i = s.v.length; i < n; i++) b.push(r() < 0.5); return b.concat(s.v); }
    return lab.grid(s, n, r);
  },
  copy: function (s${A}, b${A}) {
    if (s.k === 'str') return b;
    if (s.k === 'grid') { var rows${A} = []; for (var i = 0; i < b.length; i++) rows.push(b[i].slice()); return rows; }
    return b.slice();
  },
  fixed: function (s${A}) {
    if (s.k !== 'copy') return s.v;
    return s.v === undefined ? undefined : JSON.parse(JSON.stringify(s.v));
  },
  same: function (specs${A}, one${A}, bases${A}) {
    for (var a = 0; a < specs.length; a++) {
      var b${A} = bases[a], c${A} = one[a];
      if (b === null || specs[a].k === 'str') continue;
      if (b.length !== c.length) return false;
      for (var i = 0; i < b.length; i++) {
        if (specs[a].k !== 'grid') { if (b[i] !== c[i]) return false; continue; }
        if (b[i].length !== c[i].length) return false;
        for (var j = 0; j < b[i].length; j++) if (b[i][j] !== c[i][j]) return false;
      }
    }
    return true;
  },
  msg: function (e${A}, n${A}) {
    var text${A} = e && e.name && e.message !== undefined ? e.name + ': ' + e.message : String(e);
    text = text + ' at n=' + n;
    return text.length > ${MAX_ERROR_CHARS} ? text.slice(0, ${MAX_ERROR_CHARS}) : text;
  },
  next: function (n${A}, t${A}, pn${A}, pt${A}, prep${A}, remaining${A}, callLimit${A}, rep${A}) {
    if (t < ${L.TINY}) return prep * 3 + rep * 2 + t * 4 <= remaining ? n * 2 : -1;
    var expo = true, p = 4, lnb = Math.log(16) / Math.max(1, n / 2);
    if (pn > 0) {
      var r0 = Math.max(1, t / Math.max(pt, 1));
      p = Math.log(r0) / Math.log(n / pn);
      expo = p > 3.5;
      lnb = Math.log(r0) / (n - pn);
    }
    var steps${A} = [n, n >> 1, n >> 2, n >> 3, n >> 4, 1];
    for (var i = 0; i < steps.length; i++) {
      var d = steps[i];
      if (d < 1) continue;
      var m = n + d;
      var ratio = expo ? Math.exp(lnb * d) : Math.pow(m / n, Math.max(p, 1));
      if (ratio > 9 && d > 1) continue;
      if (!expo && d < n >> 4) continue;
      var call = t * ratio * 2;
      if (call > callLimit) continue;
      if (prep * (m / n) * 1.5 + Math.max(call, rep) * 2 > remaining) continue;
      return m;
    }
    return -1;
  },
  run: function (make${A}, call${A}, args${A}) {
    var lab${A} = __lbPerfLab, con${A} = console;
    // Every console method is muted while timing, stderr ones too: a leftover
    // console.error would otherwise repeat on every timed call.
    var names${A} = ['log', 'info', 'debug', 'warn', 'error', 'trace'], saved${A} = [], out${A} = con.log, q${A};
    var quiet${A} = function () {};
    // @ts-ignore
    var errOut${A} = typeof process !== 'undefined' && process && process.stderr && typeof process.stderr.write === 'function' ? process.stderr : null;
    var errWrite${A} = errOut ? errOut.write : null;
    // @ts-ignore
    var perf${A} = typeof performance !== 'undefined' && performance && typeof performance.now === 'function' ? performance : null;
    var now${A} = function () { return perf ? perf.now() * 1e6 : new Date().getTime() * 1e6; };
    var emit${A} = function (line${A}) { out.call(con, line); };
    var started${A} = now(), stop${A} = 'cap', error${A} = '', n${A} = 0;
    for (q = 0; q < names.length; q++) { saved.push(con[names[q]]); con[names[q]] = quiet; }
    if (errOut) errOut.write = function () { return true; };
    try {
      var specs${A} = [], base${A} = 0, scaled${A} = 0, i${A};
      for (i = 0; i < args.length; i++) {
        var s${A} = lab.shape(args[i]);
        specs.push(s);
        if (lab.scales(s)) { scaled++; if (s.len > base) base = s.len; }
      }
      var fits${A} = function (m${A}) {
        if (m > ${L.MAX_N}) return false;
        for (var q = 0; q < specs.length; q++) if (lab.cells(specs[q], m) > ${L.CELLS}) return false;
        return true;
      };
      var lo${A} = 0, hi${A} = ${L.MAX_N};
      while (lo < hi) { var mid${A} = Math.floor((lo + hi + 1) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
      var maxN${A} = lo, n0${A} = 8;
      while (n0 < base) n0 *= 2;
      var ladder${A} = function (warm${A}) {
        var from${A} = warm ? now() : started, limit${A} = warm ? ${L.WARM} : ${L.BUDGET};
        var callLimit${A} = warm ? ${L.WARM_CALL} : ${L.PER_CALL}, rep${A} = warm ? ${L.REP / 4} : ${L.REP};
        var pn${A} = 0, pt${A} = 0, sizes${A} = 0, a${A}, j${A};
        n = n0;
        for (;;) {
          var r${A} = lab.rng(n * 7919 + 17), p0${A} = now(), bases${A} = [], copied${A} = 0;
          for (a = 0; a < specs.length; a++) bases.push(lab.scales(specs[a]) ? lab.gen(specs[a], n, r) : null);
          var prep${A} = now() - p0;
          for (a = 0; a < specs.length; a++) if (lab.scales(specs[a]) && specs[a].k !== 'str') copied += lab.cells(specs[a], n);
          var kCap${A} = Math.max(1, Math.min(65536, Math.floor(${L.CELLS} / Math.max(1, copied))));
          var total${A} = 0, reps${A} = 0, k${A} = 1, over = false, batches = 0, best = -1, first = 0, shared = false, checked = false;
          var sizeStart${A} = now();
          for (;;) {
            var kk${A} = Math.min(k, shared ? 65536 : kCap), ins${A} = [], argv${A} = [];
            if (make) kk = Math.min(kk, 16);
            for (j = 0; j < kk; j++) {
              ins.push(make ? make() : null);
              var one${A} = [];
              for (a = 0; a < specs.length; a++) one.push(bases[a] === null ? lab.fixed(specs[a]) : shared ? bases[a] : lab.copy(specs[a], bases[a]));
              argv.push(one);
            }
            var c0${A} = now();
            for (j = 0; j < kk; j++) lab.sink = call(ins[j], argv[j]);
            var dt${A} = now() - c0;
            total += dt;
            reps += kk;
            batches++;
            if (batches === 1) first = dt;
            else if (dt >= ${L.MIN_BATCH} && (best < 0 || dt / kk < best)) best = dt / kk;
            if (!checked) { checked = true; shared = lab.same(specs, argv[0], bases); }
            if (kk === 1 && dt > callLimit) { over = true; break; }
            if (now() - from > limit) break;
            if (total >= rep && batches >= 3) break;
            if (now() - sizeStart > ${L.SIZE_WALL}) break;
            k = kk * 2;
          }
          var t${A} = batches < 2 ? first : best >= 0 ? best : (total - first) / (reps - 1);
          if (!warm) emit('${sampleMarker(token)}' + JSON.stringify({ n: n, ns: Math.round(t), reps: reps }));
          sizes++;
          var elapsed${A} = now() - from;
          if (over || elapsed > limit) return 'budget';
          if (n >= maxN || sizes >= ${MAX_SIZES}) return 'cap';
          var nn${A} = lab.next(n, t, pn, pt, prep, limit - elapsed, callLimit, rep);
          if (nn < 0) return 'budget';
          if (pn === 0 || n > ${L.ANCHORED}) { pn = n; pt = t; }
          n = Math.min(nn, maxN);
        }
      };
      if (!scaled) { stop = 'error'; error = 'No input could be scaled.'; }
      else if (n0 > maxN) stop = 'cap';
      else {
        // Warm-up only primes the JIT; an error there is met again, after samples, below.
        var fullN${A} = maxN;
        maxN = Math.min(maxN, Math.max(n0, 4096));
        try { ladder(true); } catch (ignored) {}
        maxN = fullN;
        stop = ladder(false);
      }
    } catch (e) {
      stop = 'error';
      error = lab.msg(e, n);
    } finally {
      for (q = 0; q < names.length; q++) con[names[q]] = saved[q];
      if (errOut) errOut.write = errWrite;
    }
    var end${A} = { stop: stop };
    if (error) end.error = error;
    emit('${endMarker(token)}' + JSON.stringify(end));
  }
};
`;
}

/** TS runs in the hosted sandbox, whose clock is fine-grained. */
const TS_LIMITS: LadderLimits = { cells: 1 << 20, warmNs: 40_000_000 };
/**
 * JS runs in a browser worker whose clock may tick every 100 µs–1 ms, so a
 * batch must run 20 ms to read cleanly. The worker kills a run at 5 s and then
 * returns no stdout at all; the ladder still ends inside the shared 1.2 s budget.
 */
const JS_LIMITS: LadderLimits = {
  ...TS_LIMITS,
  coarseClock: { minBatchNs: 20_000_000, repNs: 40_000_000, sizeWallNs: 100_000_000 },
};

export function instrumentScript(
  code: string,
  lang: 'javascript' | 'typescript',
  entrypoint: string,
  token: string,
): Instrumented {
  const entry = findScriptEntry(code, entrypoint);
  if ('reason' in entry) return { ok: false, reason: entry.reason };
  const params = paramNames(entry.paramsText);
  if (!params) {
    return {
      ok: false,
      reason: 'The performance lab cannot time functions with rest or destructured parameters.',
    };
  }
  const ts = lang === 'typescript';
  const A = ts ? ': any' : '';
  const method = entrypoint.split('.').pop()!;
  const make =
    entry.owner && !entry.isStatic
      ? ts
        ? `function () { return new (${entry.owner} as any)(); }`
        : `function () { return new ${entry.owner}(); }`
      : 'null';
  const target = !entry.owner
    ? ts
      ? `(${method} as any).apply(null, __lbA)`
      : `${method}.apply(null, __lbA)`
    : entry.isStatic
      ? ts
        ? `(${entry.owner} as any).${method}.apply(${entry.owner}, __lbA)`
        : `${entry.owner}.${method}.apply(${entry.owner}, __lbA)`
      : `__lbI.${method}.apply(__lbI, __lbA)`;
  const prologue = ` if (typeof __lbPerfLab === 'object' && __lbPerfLab && !__lbPerfLab.on) { __lbPerfLab.on = true; __lbPerfLab.run(${make}, function (__lbI${A}, __lbA${A}) { return ${target}; }, [${params.join(', ')}]); }`;
  const instrumented =
    code.slice(0, entry.bodyOpen + 1) +
    prologue +
    code.slice(entry.bodyOpen + 1) +
    '\n' +
    runtimeSource(ts, ts ? TS_LIMITS : JS_LIMITS, token);
  return { ok: true, code: instrumented, params };
}
