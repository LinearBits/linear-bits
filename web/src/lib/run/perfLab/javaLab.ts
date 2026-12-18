/**
 * Java lab: the entry method's body opens with
 * `if (__LbPerf.claim()) __LbPerf.run(new __LbPerfCase(args…));`. The case
 * class is generated from the method's declared parameter types and times
 * fresh receivers on scaled copies (System.out and System.err muted);
 * the original call then proceeds untouched.
 */
import { inputArgs, splitTopLevel } from '../harness/callables';
import { MAX_ERROR_CHARS, MAX_SIZES, endMarker, sampleMarker } from './constants';
import { jsonShape, ladderNumbers } from './ladder';
import { braceDepth, escapeRegExp, maskCLike, matchingClose } from './source';

type Instrumented =
  | { ok: true; code: string; params: string[]; scaled: string[] }
  | { ok: false; reason: string };

interface JavaPlan {
  /** Parameter type as declared (whitespace normalized). */
  field: string;
  /** Present when the parameter can grow with n. */
  scaled?: (v: string) => string;
  base?: (v: string) => string;
  cells?: (v: string) => string;
  gen?: (v: string) => string;
  /** Present for mutable values: a fresh copy for one call (null-safe). */
  copy?: (x: string) => string;
  /** Staged copies live in an ArrayList (generic element type). */
  generic?: boolean;
  /** Deep equality of a staged copy with its base: false means the call mutated it. */
  equal?: (x: string, y: string) => string;
  /** How the example JSON for this parameter looks when it scales. */
  grows?: (json: unknown) => boolean;
}

const INT = 'Integer.MIN_VALUE, Integer.MAX_VALUE';
const LONG = 'Long.MIN_VALUE, Long.MAX_VALUE';
const clone = (x: string) => `(${x} == null ? null : ${x}.clone())`;
const listCopy = (x: string) => `(${x} == null ? null : new java.util.ArrayList<>(${x}))`;
const oneD = (json: unknown) => jsonShape(json) === 'array';
const twoD = (json: unknown) =>
  jsonShape(json) === 'grid' ||
  (Array.isArray(json) &&
    json.length > 0 &&
    json.every(
      (row) => typeof row === 'string' && row.length > 0 && row.length === json[0].length,
    ));

const SCALARS = new Set([
  'int',
  'long',
  'double',
  'float',
  'short',
  'byte',
  'char',
  'boolean',
  'Integer',
  'Long',
  'Double',
  'Float',
  'Short',
  'Byte',
  'Character',
  'Boolean',
]);

function javaPlan(type: string): JavaPlan | null {
  const t = type.replace(/\bjava\.(?:util|lang)\./g, '');
  const array1 = (gen: (v: string) => string): JavaPlan => ({
    field: type,
    scaled: (v) => `${v} != null`,
    base: (v) => `${v}.length`,
    cells: () => 'n',
    gen,
    copy: clone,
    equal: (x, y) => `java.util.Arrays.equals(${x}, ${y})`,
    grows: oneD,
  });
  const grid = (gen: (v: string) => string): JavaPlan => ({
    field: type,
    scaled: (v) => `__LbPerf.rect(${v})`,
    base: (v) => `${v}.length`,
    cells: (v) => `__LbPerf.cells2(${v}.length, ${v}[0].length, n)`,
    gen,
    copy: (x) => `__LbPerf.copy(${x})`,
    equal: (x, y) => `java.util.Arrays.deepEquals(${x}, ${y})`,
    grows: twoD,
  });
  const list = (gen: (v: string) => string): JavaPlan => ({
    field: type,
    scaled: (v) => `${v} != null`,
    base: (v) => `${v}.size()`,
    cells: () => 'n',
    gen,
    copy: listCopy,
    generic: true,
    equal: (x, y) => `java.util.Objects.equals(${x}, ${y})`,
    grows: oneD,
  });
  switch (t) {
    case 'int[]':
      return array1((v) => `__LbPerf.I(__LbPerf.nums(__LbPerf.L(${v}), n, ${INT}, r))`);
    case 'long[]':
      return array1((v) => `__LbPerf.nums(${v}.clone(), n, ${LONG}, r)`);
    case 'double[]':
      return array1((v) => `__LbPerf.dbls(${v}, n, r)`);
    case 'String[]':
      return array1((v) => `__LbPerf.words(${v}, n, r)`);
    case 'char[]':
      return {
        ...array1((v) => `__LbPerf.rep(new String(${v}), n).toCharArray()`),
        scaled: (v) => `${v} != null && ${v}.length > 0`,
        grows: (json) => jsonShape(json) === 'string' || jsonShape(json) === 'array',
      };
    case 'String':
      return {
        field: type,
        scaled: (v) => `${v} != null && !${v}.isEmpty()`,
        base: (v) => `${v}.length()`,
        cells: () => 'n',
        gen: (v) => `__LbPerf.rep(${v}, n)`,
        grows: (json) => jsonShape(json) === 'string',
      };
    case 'int[][]':
      return grid((v) => `__LbPerf.I2(__LbPerf.grid(__LbPerf.L2(${v}), n, ${INT}, r))`);
    case 'long[][]':
      return grid((v) => `__LbPerf.grid(__LbPerf.L2(${v}), n, ${LONG}, r)`);
    case 'char[][]':
      return grid((v) => `__LbPerf.cgrid(${v}, n, r)`);
    case 'List<Integer>':
    case 'ArrayList<Integer>':
      return list((v) => `__LbPerf.BI(__LbPerf.nums(__LbPerf.LI(${v}), n, ${INT}, r))`);
    case 'List<Long>':
    case 'ArrayList<Long>':
      return list((v) => `__LbPerf.BL(__LbPerf.nums(__LbPerf.LI(${v}), n, ${LONG}, r))`);
    case 'List<String>':
    case 'ArrayList<String>':
      return list(
        (v) =>
          `new java.util.ArrayList<>(java.util.Arrays.asList(__LbPerf.words(${v}.toArray(new String[0]), n, r)))`,
      );
    case 'List<List<Integer>>':
      return {
        field: type,
        scaled: (v) => `__LbPerf.rectL(${v})`,
        base: (v) => `${v}.size()`,
        cells: (v) => `__LbPerf.cells2(${v}.size(), ${v}.get(0).size(), n)`,
        gen: (v) => `__LbPerf.B2(__LbPerf.grid(__LbPerf.LL2(${v}), n, ${INT}, r))`,
        copy: (x) => `__LbPerf.copyLL(${x})`,
        generic: true,
        equal: (x, y) => `java.util.Objects.equals(${x}, ${y})`,
        grows: twoD,
      };
    default:
      return SCALARS.has(t) ? { field: type } : null;
  }
}

const JAVA_RUNTIME = (cells: number, warmNs: number, token: string) => {
  const L = ladderNumbers({ cells, warmNs });
  return String.raw`
final class __LbPerf {
  static boolean on;
  static volatile int h;
  interface Case {
    int scaled();
    int base();
    long cells(int n);
    long copied(int n);
    boolean fresh();
    void prep(int n, java.util.Random r) throws Throwable;
    void stage(int k, boolean shared) throws Throwable;
    boolean same();
    void call(int k) throws Throwable;
    void drop();
  }
  static boolean claim() { if (on) return false; on = true; return true; }
  static void sink(Object o) { h ^= System.identityHashCode(o); }
  static void sink(long v) { h ^= (int) (v ^ (v >>> 32)); }
  static void sink(double v) { sink(Double.doubleToLongBits(v)); }
  static void sink(boolean v) { h ^= v ? 1 : 2; }
  static void run(Case c) {
    java.io.PrintStream real = System.out, realErr = System.err;
    long started = System.nanoTime();
    String stop = "cap", error = "";
    int[] cur = {0};
    System.setOut(new java.io.PrintStream(java.io.OutputStream.nullOutputStream()));
    System.setErr(new java.io.PrintStream(java.io.OutputStream.nullOutputStream()));
    try {
      if (c.scaled() == 0) { stop = "error"; error = "No input could be scaled."; }
      else {
        long cap = Math.max(1L << 10, Math.min(${L.CELLS}L, Runtime.getRuntime().maxMemory() / 128));
        int lo = 0, hi = ${L.MAX_N};
        while (lo < hi) { int mid = (lo + hi + 1) >>> 1; if (c.cells(mid) <= cap) lo = mid; else hi = mid - 1; }
        int n0 = 8;
        while (n0 < c.base()) n0 *= 2;
        if (n0 > lo) stop = "cap";
        else {
          // Warm-up only primes the JIT; an error there is met again, after samples, below.
          try { ladder(c, true, n0, Math.min(lo, Math.max(n0, 4096)), cap, started, real, cur); } catch (Throwable ignored) {}
          stop = ladder(c, false, n0, lo, cap, started, real, cur);
        }
      }
    } catch (Throwable e) {
      stop = "error";
      error = msg(e, cur[0]);
    } finally {
      c.drop();
      System.setOut(real);
      System.setErr(realErr);
    }
    real.println("${endMarker(token)}{\"stop\":\"" + stop + "\"" + (error.isEmpty() ? "" : ",\"error\":" + quote(error)) + "}");
    real.flush();
  }
  static String ladder(Case c, boolean warm, int n0, int maxN, long cap, long started, java.io.PrintStream real, int[] cur) throws Throwable {
    long from = warm ? System.nanoTime() : started;
    long limit = warm ? ${L.WARM}L : ${L.BUDGET}L, callLimit = warm ? ${L.WARM_CALL}L : ${L.PER_CALL}L, rep = warm ? ${L.REP / 4}L : ${L.REP}L;
    int n = n0, pn = 0, sizes = 0;
    double pt = 0;
    while (true) {
      cur[0] = n;
      java.util.Random r = new java.util.Random(n * 7919L + 17);
      long p0 = System.nanoTime();
      c.prep(n, r);
      long prep = System.nanoTime() - p0;
      int kCap = (int) Math.max(1, Math.min(65536, cap / Math.max(1, c.copied(n))));
      if (!warm && n >= 4096) System.gc();
      long total = 0, reps = 0, sizeStart = System.nanoTime();
      int k = 1, batches = 0;
      boolean over = false, shared = false, checked = false;
      double best = -1;
      long first = 0;
      while (true) {
        int kk = Math.min(k, shared ? 65536 : kCap);
        if (c.fresh()) kk = Math.min(kk, 16);
        c.stage(kk, shared);
        long a = System.nanoTime();
        c.call(kk);
        long dt = System.nanoTime() - a;
        total += dt;
        reps += kk;
        batches++;
        if (batches == 1) first = dt;
        else if (dt >= ${L.MIN_BATCH}L && (best < 0 || (double) dt / kk < best)) best = (double) dt / kk;
        if (!checked) { checked = true; shared = c.same(); }
        if (kk == 1 && dt > callLimit) { over = true; break; }
        if (System.nanoTime() - from > limit) break;
        if (total >= rep && batches >= 3) break;
        if (System.nanoTime() - sizeStart > ${L.SIZE_WALL}L) break;
        k = kk * 2;
      }
      c.drop();
      double t = batches < 2 ? first : best >= 0 ? best : (double) (total - first) / (reps - 1);
      if (!warm) {
        real.println("${sampleMarker(token)}{\"n\":" + n + ",\"ns\":" + Math.round(t) + ",\"reps\":" + reps + "}");
        real.flush();
      }
      sizes++;
      long elapsed = System.nanoTime() - from;
      if (over || elapsed > limit) return "budget";
      if (n >= maxN || sizes >= ${MAX_SIZES}) return "cap";
      long nn = next(n, t, pn, pt, prep, limit - elapsed, callLimit, rep);
      if (nn < 0) return "budget";
      pn = n;
      pt = t;
      n = (int) Math.min(nn, maxN);
    }
  }
  static long next(int n, double t, int pn, double pt, long prep, long remaining, long callLimit, long rep) {
    if (t < ${L.TINY}) return prep * 3 + rep * 2 + t * 4 <= remaining ? 2L * n : -1;
    boolean expo = true;
    double p = 4, lnb = Math.log(16) / Math.max(1, n / 2.0);
    if (pn > 0) {
      double r0 = Math.max(1, t / Math.max(pt, 1));
      p = Math.log(r0) / Math.log((double) n / pn);
      expo = p > 3.5;
      lnb = Math.log(r0) / (n - pn);
    }
    int[] steps = {n, n >> 1, n >> 2, n >> 3, n >> 4, 1};
    for (int d : steps) {
      if (d < 1) continue;
      long m = (long) n + d;
      double ratio = expo ? Math.exp(lnb * d) : Math.pow((double) m / n, Math.max(p, 1));
      if (ratio > 9 && d > 1) continue;
      if (!expo && d < n >> 4) continue;
      double call = t * ratio * 2;
      if (call > callLimit) continue;
      if (prep * ((double) m / n) * 1.5 + Math.max(call, rep) * 2 > remaining) continue;
      return m;
    }
    return -1;
  }
  static String msg(Throwable e, int n) {
    String m = e.getMessage();
    String s = e.getClass().getSimpleName() + (m == null || m.isEmpty() ? "" : ": " + m) + " at n=" + n;
    return s.length() > ${MAX_ERROR_CHARS} ? s.substring(0, ${MAX_ERROR_CHARS}) : s;
  }
  static String quote(String s) {
    StringBuilder b = new StringBuilder("\"");
    for (int i = 0; i < s.length(); i++) {
      char ch = s.charAt(i);
      if (ch == '"' || ch == '\\') b.append('\\').append(ch);
      else if (ch < 0x20) b.append(' ');
      else b.append(ch);
    }
    return b.append('"').toString();
  }
  static long[] cat(long[] a, long[] b) {
    long[] o = java.util.Arrays.copyOf(a, a.length + b.length);
    System.arraycopy(b, 0, o, a.length, b.length);
    return o;
  }
  static boolean asc(long[] a) {
    for (int i = 1; i < a.length; i++) if (a[i - 1] > a[i]) return false;
    return a.length >= 2;
  }
  static boolean distinct(long[] a) {
    long[] s = a.clone();
    java.util.Arrays.sort(s);
    for (int i = 1; i < s.length; i++) if (s[i] == s[i - 1]) return false;
    return true;
  }
  static long uni(long lo, long hi, java.util.Random r) {
    double w = (double) hi - (double) lo + 1;
    return (long) Math.min((double) hi, lo + Math.floor(r.nextDouble() * w));
  }
  static void shuffle(long[] g, java.util.Random r) {
    for (int i = g.length - 1; i > 0; i--) { int j = r.nextInt(i + 1); long t = g[i]; g[i] = g[j]; g[j] = t; }
  }
  static long[] nums(long[] ex, int n, long tmin, long tmax, java.util.Random r) {
    int L = ex.length, m = Math.max(0, n - L);
    long lo = 0, hi = 100;
    if (L > 0) { lo = ex[0]; hi = ex[0]; for (long v : ex) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    boolean srt = asc(ex);
    long[] g = new long[m];
    // Repeated flags or colours ({0,1}, {0,1,2}) and all-equal examples keep their
    // values; anything else gets fresh distinct values beside the example's, so a
    // repeat in it stays the only one and an early exit cannot fire early.
    if (L <= 1 || distinct(ex) || !(lo == hi || (lo == 0 && hi <= 2))) {
      long d = (long) Math.max(1, ((double) hi - (double) lo + 1) / Math.max(L, 1));
      double below = (double) lo - (double) m * d, above = (double) hi + 1 + (double) m * d;
      // Grow upward: only an example that already holds negatives may grow below its minimum.
      boolean canBelow = below >= (lo < 0 ? (double) tmin : 0), canAbove = above <= tmax;
      boolean useBelow = canBelow && ((srt && lo < 0) || !canAbove);
      if (useBelow || canAbove) {
        long start = useBelow ? lo - (long) m * d : hi + 1;
        for (int i = 0; i < m; i++) g[i] = start + (long) i * d + (d > 1 ? (long) (r.nextDouble() * d) : 0);
        if (srt) return useBelow ? cat(g, ex) : cat(ex, g);
        shuffle(g, r);
        return cat(g, ex);
      }
    }
    for (int i = 0; i < m; i++) g[i] = uni(lo, hi, r);
    long[] out = cat(g, ex);
    if (srt) java.util.Arrays.sort(out);
    return out;
  }
  static double[] dbls(double[] ex, int n, java.util.Random r) {
    int L = ex.length, m = Math.max(0, n - L);
    double lo = 0, hi = 100;
    if (L > 0) { lo = ex[0]; hi = ex[0]; for (double v : ex) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    if (hi <= lo) hi = lo + 1;
    boolean srt = L >= 2;
    for (int i = 1; i < L; i++) if (ex[i - 1] > ex[i]) srt = false;
    double[] out = new double[m + L];
    for (int i = 0; i < m; i++) out[i] = lo + r.nextDouble() * (hi - lo);
    System.arraycopy(ex, 0, out, m, L);
    if (srt) java.util.Arrays.sort(out);
    return out;
  }
  static String chars(char[][] rows, int column) {
    StringBuilder b = new StringBuilder();
    boolean[] seen = new boolean[65536];
    for (char[] row : rows) for (int c = 0; c < row.length; c++) {
      if (column >= 0 && c != column) continue;
      if (!seen[row[c]]) { seen[row[c]] = true; b.append(row[c]); }
    }
    return b.length() > 0 ? b.toString() : "abcdefghijklmnopqrstuvwxyz";
  }
  static String[] words(String[] ex, int n, java.util.Random r) {
    int L = ex.length, m = Math.max(0, n - L), a = Integer.MAX_VALUE, b = 0;
    char[][] rows = new char[L][];
    boolean srt = L >= 2;
    for (int i = 0; i < L; i++) {
      String w = ex[i] == null ? "" : ex[i];
      rows[i] = w.toCharArray();
      a = Math.min(a, w.length());
      b = Math.max(b, w.length());
      if (i > 0 && (ex[i - 1] == null || ex[i] == null || ex[i - 1].compareTo(ex[i]) > 0)) srt = false;
    }
    if (a > b) { a = 1; b = 5; }
    String set = chars(rows, -1);
    String[] out = new String[m + L];
    char[] buf = new char[Math.max(1, b)];
    for (int i = 0; i < m; i++) {
      int len = a + r.nextInt(b - a + 1);
      for (int j = 0; j < len; j++) buf[j] = set.charAt(r.nextInt(set.length()));
      out[i] = new String(buf, 0, len);
    }
    System.arraycopy(ex, 0, out, m, L);
    if (srt) java.util.Arrays.sort(out);
    return out;
  }
  static String rep(String ex, int n) {
    String s = ex;
    while (s.length() < n) s = s + s;
    return s.substring(0, n);
  }
  static int cols(int R, int C, int n) { return (int) Math.max(1, Math.round((double) n * C / R)); }
  static long cells2(int R, int C, int n) { return C <= 3 && R > C ? (long) n * C : (long) n * cols(R, C, n); }
  static long[][] grid(long[][] ex, int n, long tmin, long tmax, java.util.Random r) {
    int R = ex.length, C = ex[0].length;
    if (C <= 3 && R > C) {
      int m = Math.max(0, n - R);
      long widen = (n + R - 1) / R;
      long[] lo = new long[C], hi = new long[C];
      for (int c = 0; c < C; c++) {
        long[] col = new long[R];
        for (int i = 0; i < R; i++) col[i] = ex[i][c];
        long l = col[0], u = col[0];
        for (long v : col) { l = Math.min(l, v); u = Math.max(u, v); }
        if (distinct(col)) { double w = (double) l + ((double) u - l + 1) * widen - 1; u = w > tmax ? tmax : (long) w; }
        lo[c] = l;
        hi[c] = u;
      }
      boolean rowAsc = C >= 2, rowsAsc = true;
      for (int i = 0; i < R; i++) {
        if (C >= 2 && !asc(ex[i])) rowAsc = false;
        if (i > 0 && java.util.Arrays.compare(ex[i - 1], ex[i]) > 0) rowsAsc = false;
      }
      long[][] out = new long[m + R][];
      for (int i = 0; i < m; i++) {
        long[] row = new long[C];
        for (int c = 0; c < C; c++) row[c] = uni(lo[c], hi[c], r);
        if (rowAsc) java.util.Arrays.sort(row);
        out[i] = row;
      }
      for (int i = 0; i < R; i++) out[m + i] = ex[i].clone();
      if (rowsAsc) java.util.Arrays.sort(out, java.util.Arrays::compare);
      return out;
    }
    int w = cols(R, C, n);
    long[] flat = new long[R * C];
    for (int i = 0; i < R; i++) System.arraycopy(ex[i], 0, flat, i * C, C);
    long lo = flat[0], hi = flat[0];
    for (long v : flat) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (flat.length > 1 && distinct(flat)) {
      double widen = Math.ceil((double) n * w / flat.length);
      double top = (double) lo + ((double) hi - lo + 1) * widen - 1;
      hi = top > tmax ? tmax : (long) top;
    }
    long[] cells = new long[n * w];
    for (int i = 0; i < cells.length; i++) cells[i] = uni(lo, hi, r);
    if (asc(flat)) java.util.Arrays.sort(cells);
    long[][] out = new long[n][w];
    for (int i = 0; i < n; i++) System.arraycopy(cells, i * w, out[i], 0, w);
    return out;
  }
  static char[][] cgrid(char[][] ex, int n, java.util.Random r) {
    int R = ex.length, C = ex[0].length;
    if (C <= 3 && R > C) {
      int m = Math.max(0, n - R);
      String[] sets = new String[C];
      for (int c = 0; c < C; c++) sets[c] = chars(ex, c);
      char[][] out = new char[m + R][];
      for (int i = 0; i < m; i++) {
        char[] row = new char[C];
        for (int c = 0; c < C; c++) row[c] = sets[c].charAt(r.nextInt(sets[c].length()));
        out[i] = row;
      }
      for (int i = 0; i < R; i++) out[m + i] = ex[i].clone();
      return out;
    }
    int w = cols(R, C, n);
    String set = chars(ex, -1);
    char[][] out = new char[n][w];
    for (int i = 0; i < n; i++) for (int j = 0; j < w; j++) out[i][j] = set.charAt(r.nextInt(set.length()));
    return out;
  }
  static long[] L(int[] a) { long[] o = new long[a.length]; for (int i = 0; i < a.length; i++) o[i] = a[i]; return o; }
  static int[] I(long[] a) { int[] o = new int[a.length]; for (int i = 0; i < a.length; i++) o[i] = (int) a[i]; return o; }
  static long[] LI(java.util.List<? extends Number> a) {
    long[] o = new long[a.size()];
    int i = 0;
    for (Number x : a) o[i++] = x == null ? 0 : x.longValue();
    return o;
  }
  static java.util.ArrayList<Integer> BI(long[] a) {
    java.util.ArrayList<Integer> o = new java.util.ArrayList<>(a.length);
    for (long v : a) o.add((int) v);
    return o;
  }
  static java.util.ArrayList<Long> BL(long[] a) {
    java.util.ArrayList<Long> o = new java.util.ArrayList<>(a.length);
    for (long v : a) o.add(v);
    return o;
  }
  static long[][] L2(int[][] a) { long[][] o = new long[a.length][]; for (int i = 0; i < a.length; i++) o[i] = L(a[i]); return o; }
  static long[][] L2(long[][] a) { long[][] o = new long[a.length][]; for (int i = 0; i < a.length; i++) o[i] = a[i].clone(); return o; }
  static long[][] LL2(java.util.List<? extends java.util.List<? extends Number>> a) {
    long[][] o = new long[a.size()][];
    int i = 0;
    for (java.util.List<? extends Number> row : a) o[i++] = LI(row);
    return o;
  }
  static int[][] I2(long[][] a) { int[][] o = new int[a.length][]; for (int i = 0; i < a.length; i++) o[i] = I(a[i]); return o; }
  static java.util.ArrayList<java.util.List<Integer>> B2(long[][] a) {
    java.util.ArrayList<java.util.List<Integer>> o = new java.util.ArrayList<>(a.length);
    for (long[] row : a) o.add(BI(row));
    return o;
  }
  static int[][] copy(int[][] a) {
    if (a == null) return null;
    int[][] o = new int[a.length][];
    for (int i = 0; i < a.length; i++) o[i] = a[i] == null ? null : a[i].clone();
    return o;
  }
  static long[][] copy(long[][] a) {
    if (a == null) return null;
    long[][] o = new long[a.length][];
    for (int i = 0; i < a.length; i++) o[i] = a[i] == null ? null : a[i].clone();
    return o;
  }
  static char[][] copy(char[][] a) {
    if (a == null) return null;
    char[][] o = new char[a.length][];
    for (int i = 0; i < a.length; i++) o[i] = a[i] == null ? null : a[i].clone();
    return o;
  }
  static java.util.ArrayList<java.util.List<Integer>> copyLL(java.util.List<java.util.List<Integer>> a) {
    if (a == null) return null;
    java.util.ArrayList<java.util.List<Integer>> o = new java.util.ArrayList<>(a.size());
    for (java.util.List<Integer> row : a) o.add(row == null ? null : new java.util.ArrayList<>(row));
    return o;
  }
  static boolean rect(int[][] a) {
    if (a == null || a.length == 0 || a[0] == null || a[0].length == 0) return false;
    for (int[] row : a) if (row == null || row.length != a[0].length) return false;
    return true;
  }
  static boolean rect(long[][] a) {
    if (a == null || a.length == 0 || a[0] == null || a[0].length == 0) return false;
    for (long[] row : a) if (row == null || row.length != a[0].length) return false;
    return true;
  }
  static boolean rect(char[][] a) {
    if (a == null || a.length == 0 || a[0] == null || a[0].length == 0) return false;
    for (char[] row : a) if (row == null || row.length != a[0].length) return false;
    return true;
  }
  static boolean rectL(java.util.List<? extends java.util.List<?>> a) {
    if (a == null || a.isEmpty() || a.get(0) == null || a.get(0).isEmpty()) return false;
    for (java.util.List<?> row : a) {
      if (row == null || row.size() != a.get(0).size()) return false;
      for (Object x : row) if (x == null) return false;
    }
    return true;
  }
}
`;
};

/** JVM heap under a 128 MiB sandbox is ~32 MiB, so the runtime also caps by maxMemory. */
const JAVA_LIMITS = { cells: 1 << 20, warmNs: 150_000_000 };

const JAVA_KEYWORDS_BEFORE_CALL = new Set([
  'new',
  'return',
  'throw',
  'else',
  'case',
  'assert',
  'yield',
  'do',
  'instanceof',
]);

interface JavaDeclaration {
  start: number;
  modifiers: string;
  returnType: string;
  paramsOpen: number;
  paramsClose: number;
  bodyOpen: number;
}

function javaDeclarations(code: string, masked: string, name: string): JavaDeclaration[] {
  const found: JavaDeclaration[] = [];
  for (const match of masked.matchAll(new RegExp(`\\b${escapeRegExp(name)}\\s*\\(`, 'g'))) {
    // A declaration's name follows its return type (an identifier, `]` or `>`),
    // never `.`, an operator, or a keyword like `return`.
    let cursor = match.index - 1;
    while (cursor >= 0 && /\s/.test(masked[cursor]!)) cursor -= 1;
    const previous = masked[cursor];
    if (!previous || !/[\w$\]>]/.test(previous)) continue;
    if (previous === '>' && masked[cursor - 1] === '-') continue;
    const word = /([A-Za-z_$][\w$]*)$/.exec(masked.slice(0, cursor + 1))?.[1];
    if (word && JAVA_KEYWORDS_BEFORE_CALL.has(word)) continue;
    const paramsOpen = match.index + match[0].length - 1;
    const paramsClose = matchingClose(masked, paramsOpen);
    if (paramsClose < 0) continue;
    const after = /^\s*(?:throws\s+[\w$.,\s<>]+?)?\s*([{;])/.exec(masked.slice(paramsClose + 1));
    if (!after) continue;
    const headerStart = Math.max(
      masked.lastIndexOf(';', match.index),
      masked.lastIndexOf('{', match.index),
      masked.lastIndexOf('}', match.index),
    );
    const header = code
      .slice(headerStart + 1, match.index)
      .replace(/@[A-Za-z_$][\w$.]*(?:\([^)]*\))?/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
    const modifierMatch =
      /^((?:(?:public|protected|private|static|final|synchronized|abstract|native|strictfp|default)\s+)*)([\s\S]*)$/.exec(
        header,
      )!;
    found.push({
      start: headerStart + 1,
      modifiers: modifierMatch[1] ?? '',
      returnType: (modifierMatch[2] ?? '').trim(),
      paramsOpen,
      paramsClose,
      bodyOpen: after[1] === '{' ? paramsClose + 1 + after[0].length - 1 : -1,
    });
  }
  return found;
}

interface JavaClass {
  name: string;
  kind: string;
  header: string;
  open: number;
  close: number;
  depth: number;
}

function javaTypes(masked: string): JavaClass[] {
  const types: JavaClass[] = [];
  for (const match of masked.matchAll(
    /\b(class|interface|enum|record)\s+([A-Za-z_$][\w$]*)([^{;]*)\{/g,
  )) {
    const open = match.index + match[0].length - 1;
    types.push({
      name: match[2]!,
      kind: match[1]!,
      header: match[3] ?? '',
      open,
      close: matchingClose(masked, open),
      depth: braceDepth(masked, match.index),
    });
  }
  return types;
}

/** True when `new Owner()` compiles: no constructors, or a non-private no-arg one. */
function hasNoArgConstructor(masked: string, owner: JavaClass): boolean {
  let constructors = 0;
  const pattern = new RegExp(`\\b${escapeRegExp(owner.name)}\\s*\\(`, 'g');
  pattern.lastIndex = owner.open + 1;
  const body = masked.slice(0, owner.close);
  for (let match = pattern.exec(body); match; match = pattern.exec(body)) {
    if (braceDepth(masked, match.index) !== 1) continue;
    const before = masked.slice(Math.max(owner.open + 1, match.index - 40), match.index);
    if (
      /(?:\bnew|[.\w$\]>])\s*$/.test(before) &&
      !/(?:^|[\s;{}])(?:public|protected|private)\s*$/.test(before)
    ) {
      continue;
    }
    const open = match.index + match[0].length - 1;
    const close = matchingClose(masked, open);
    if (close < 0 || !/^\s*(?:throws\s+[\w$.,\s<>]+?)?\s*\{/.test(masked.slice(close + 1)))
      continue;
    constructors += 1;
    if (!masked.slice(open + 1, close).trim() && !/\bprivate\s*$/.test(before)) return true;
  }
  return constructors === 0;
}

function normalizeType(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\s*([<>,[\]])\s*/g, '$1')
    .replace(/,/g, ', ')
    .trim();
}

/**
 * `arity` is the argument count of the harness's call. Helpers that share the
 * entry's name (`total(nums)` delegating to `total(nums, 0)`) are told apart by
 * it; only declarations the harness call could equally mean are ambiguous.
 */
export function instrumentJava(
  code: string,
  entrypoint: string,
  exampleInput: unknown,
  token: string,
  arity: number | null,
): Instrumented {
  const masked = maskCLike(code, false);
  const found = javaDeclarations(code, masked, entrypoint);
  if (found.length === 0) {
    return {
      ok: false,
      reason: `The performance lab could not find the ${entrypoint} method to time.`,
    };
  }
  const declarations =
    found.length > 1 && arity !== null
      ? found.filter(
          (item) =>
            splitTopLevel(code.slice(item.paramsOpen + 1, item.paramsClose)).length === arity,
        )
      : found;
  if (declarations.length !== 1) {
    return {
      ok: false,
      reason: `The performance lab cannot time ${entrypoint} because it is overloaded or declared more than once.`,
    };
  }
  const declaration = declarations[0]!;
  if (declaration.bodyOpen < 0) {
    return { ok: false, reason: `The performance lab needs ${entrypoint} to have a method body.` };
  }
  if (declaration.returnType.startsWith('<')) {
    return { ok: false, reason: 'The performance lab cannot time generic methods yet.' };
  }
  const owner = javaTypes(masked)
    .filter((type) => type.open < declaration.start && type.close > declaration.bodyOpen)
    .sort((a, b) => b.open - a.open)[0];
  const ownerReason = {
    ok: false as const,
    reason: `The performance lab needs ${entrypoint} on a top-level class with a no-argument constructor.`,
  };
  if (
    !owner ||
    owner.kind !== 'class' ||
    owner.depth !== 0 ||
    owner.header.trim().startsWith('<') ||
    braceDepth(masked, declaration.paramsOpen) !== 1
  ) {
    return ownerReason;
  }
  const isStatic = /\bstatic\b/.test(declaration.modifiers);
  if (!isStatic && !hasNoArgConstructor(masked, owner)) return ownerReason;

  const names: string[] = [];
  const types: string[] = [];
  for (const raw of splitTopLevel(
    code.slice(declaration.paramsOpen + 1, declaration.paramsClose),
  )) {
    const cleaned = raw
      .replace(/@[A-Za-z_$][\w$.]*(?:\([^)]*\))?\s*/g, '')
      .replace(/^final\s+/, '')
      .trim();
    if (cleaned.includes('...')) {
      return { ok: false, reason: 'The performance lab cannot time varargs methods yet.' };
    }
    const match = /^([\s\S]+?)\s*\b([A-Za-z_$][\w$]*)\s*((?:\[\s*\])*)$/.exec(cleaned);
    if (!match) {
      return {
        ok: false,
        reason: `The performance lab could not read the ${entrypoint} signature.`,
      };
    }
    names.push(match[2]!);
    types.push(normalizeType(`${match[1]}${(match[3] ?? '').replace(/\s+/g, '')}`));
  }
  const plans: JavaPlan[] = [];
  for (const type of types) {
    const plan = javaPlan(type);
    if (!plan) {
      return {
        ok: false,
        reason: /Node\b/.test(type)
          ? 'The performance lab cannot generate linked lists or trees yet.'
          : `The performance lab cannot generate inputs of type ${type} yet.`,
      };
    }
    plans.push(plan);
  }
  const examples = inputArgs(exampleInput, names);
  const scaled = names.filter((_, index) => plans[index]!.grows?.(examples[index]) ?? false);
  if (scaled.length === 0) {
    return {
      ok: false,
      reason: 'None of this problem’s inputs grow with n, so there is nothing to time.',
    };
  }

  const returnsValue = declaration.returnType !== 'void';
  const indexes = plans.map((_, index) => index);
  const growing = indexes.filter((index) => plans[index]!.scaled);
  const any = (items: string[], fallback: string) => (items.length ? items.join(' ') : fallback);
  const stagedType = (plan: JavaPlan) =>
    plan.generic ? `java.util.ArrayList<${plan.field}>` : `${plan.field}[]`;
  const stagedNew = (plan: JavaPlan) => {
    if (plan.generic) return 'new java.util.ArrayList<>(k)';
    const dims = /(\[\])*$/.exec(plan.field)![0];
    return `new ${plan.field.slice(0, plan.field.length - dims.length)}[k]${dims}`;
  };
  const copied = indexes.filter((index) => plans[index]!.copy);
  const args = indexes.map((index) => {
    const plan = plans[index]!;
    if (plan.copy) return plan.generic ? `c${index}.get(j)` : `c${index}[j]`;
    return plan.scaled ? `(s${index} ? b${index} : v${index})` : `v${index}`;
  });
  const invocation = isStatic
    ? `${owner.name}.${entrypoint}(${args.join(', ')})`
    : `in[j].${entrypoint}(${args.join(', ')})`;
  const caseClass = [
    'final class __LbPerfCase implements __LbPerf.Case {',
    ...indexes.map((index) => `  final ${plans[index]!.field} v${index};`),
    ...growing.map((index) => `  final boolean s${index};`),
    ...growing.map((index) => `  ${plans[index]!.field} b${index};`),
    ...copied.map((index) => `  ${stagedType(plans[index]!)} c${index};`),
    ...(isStatic ? [] : [`  ${owner.name}[] in;`]),
    `  __LbPerfCase(${indexes.map((index) => `${plans[index]!.field} v${index}`).join(', ')}) {`,
    ...indexes.map((index) => `    this.v${index} = v${index};`),
    ...growing.map((index) => `    this.s${index} = ${plans[index]!.scaled!(`v${index}`)};`),
    '  }',
    `  public int scaled() { int c = 0; ${growing.map((index) => `if (s${index}) c++;`).join(' ')} return c; }`,
    `  public int base() { int m = 0; ${growing.map((index) => `if (s${index}) m = Math.max(m, ${plans[index]!.base!(`v${index}`)});`).join(' ')} return m; }`,
    `  public long cells(int n) { long m = 0; ${growing.map((index) => `if (s${index}) m = Math.max(m, ${plans[index]!.cells!(`v${index}`)});`).join(' ')} return m; }`,
    `  public long copied(int n) { long m = 0; ${growing
      .filter((index) => plans[index]!.copy)
      .map((index) => `if (s${index}) m += ${plans[index]!.cells!(`v${index}`)};`)
      .join(' ')} return m; }`,
    `  public boolean fresh() { return ${isStatic ? 'false' : 'true'}; }`,
    `  public void prep(int n, java.util.Random r) throws Throwable { ${any(
      growing.map((index) => `if (s${index}) b${index} = ${plans[index]!.gen!(`v${index}`)};`),
      '',
    )} }`,
    '  public void stage(int k, boolean shared) throws Throwable {',
    ...copied.map((index) => `    c${index} = ${stagedNew(plans[index]!)};`),
    ...(isStatic ? [] : [`    in = new ${owner.name}[k];`]),
    '    for (int j = 0; j < k; j++) {',
    ...copied.map((index) => {
      const plan = plans[index]!;
      const value = plan.scaled
        ? `s${index} ? (shared ? b${index} : ${plan.copy!(`b${index}`)}) : ${plan.copy!(`v${index}`)}`
        : plan.copy!(`v${index}`);
      return plan.generic ? `      c${index}.add(${value});` : `      c${index}[j] = ${value};`;
    }),
    ...(isStatic ? [] : [`      in[j] = new ${owner.name}();`]),
    '    }',
    '  }',
    `  public boolean same() { return true${growing
      .filter((index) => plans[index]!.copy)
      .map((index) => {
        const plan = plans[index]!;
        const staged = plan.generic ? `c${index}.get(0)` : `c${index}[0]`;
        return ` && (!s${index} || ${plan.equal!(staged, `b${index}`)})`;
      })
      .join('')}; }`,
    `  public void call(int k) throws Throwable { for (int j = 0; j < k; j++) ${
      returnsValue ? `__LbPerf.sink(${invocation})` : invocation
    }; }`,
    `  public void drop() { ${[...copied.map((index) => `c${index} = null;`), ...(isStatic ? [] : ['in = null;'])].join(' ')} }`,
    '}',
  ].join('\n');

  const prologue = ` if (__LbPerf.claim()) __LbPerf.run(new __LbPerfCase(${names.join(', ')}));`;
  const instrumented = `${code.slice(0, declaration.bodyOpen + 1)}${prologue}${code.slice(
    declaration.bodyOpen + 1,
  )}\n${JAVA_RUNTIME(JAVA_LIMITS.cells, JAVA_LIMITS.warmNs, token)}\n${caseClass}\n`;
  return { ok: true, code: instrumented, params: names, scaled };
}
