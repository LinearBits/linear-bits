import { MAX_ERROR_CHARS, MAX_SIZES, endMarker, sampleMarker } from './constants';
import { ladderNumbers } from './ladder';

/** JVM heap under a 128 MiB sandbox is ~32 MiB, so the runtime also caps by maxMemory. */
export const JAVA_LIMITS = { cells: 1 << 20, warmNs: 150_000_000 };

export const JAVA_RUNTIME = (cells: number, warmNs: number, token: string) => {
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
      if (pn == 0 || n > ${L.ANCHORED}) { pn = n; pt = t; }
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
