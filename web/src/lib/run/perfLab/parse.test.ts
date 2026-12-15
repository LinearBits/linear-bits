import { describe, expect, it } from 'vitest';
import { parsePerfLabOutput, type PerfLabOutput } from './index';

const TOKEN = '0123456789abcdef';
const OTHER = 'fedcba9876543210';

const sample = (n: number, ns: number, reps = 3, token = TOKEN) =>
  `__LBPERF_${token}__${JSON.stringify({ n, ns, reps })}`;
const end = (record: Record<string, unknown>, token = TOKEN) =>
  `__LBPERF_${token}_END__${JSON.stringify(record)}`;

describe('parsePerfLabOutput', () => {
  it('reads the samples and strips them from stdout', () => {
    const stdout = [
      'module-level print',
      sample(8, 120, 400),
      sample(16, 260, 200),
      sample(32, 515, 100),
      end({ stop: 'budget' }),
      '[0,1]',
      '',
    ].join('\n');
    const out: PerfLabOutput = parsePerfLabOutput(stdout);
    expect(out.stop).toBe('budget');
    expect(out.error).toBeUndefined();
    expect(out.samples).toEqual([
      { n: 8, ns: 120, reps: 400 },
      { n: 16, ns: 260, reps: 200 },
      { n: 32, ns: 515, reps: 100 },
    ]);
    expect(out.cleanStdout).toBe('module-level print\n[0,1]\n');
  });

  it('carries the error of an error stop and clips it', () => {
    const long = 'x'.repeat(400);
    const out = parsePerfLabOutput(
      `${sample(8, 10)}\n${end({ stop: 'error', error: `StackOverflowError ${long}` })}\n6`,
    );
    expect(out.stop).toBe('error');
    expect(out.samples).toHaveLength(1);
    expect(out.error?.startsWith('StackOverflowError')).toBe(true);
    expect(out.error!.length).toBeLessThanOrEqual(160);
    expect(out.cleanStdout).toBe('6');
  });

  it('accepts cap stops and CRLF line endings', () => {
    const out = parsePerfLabOutput(
      `${sample(8, 10)}\r\n${sample(16, 20)}\r\n${end({ stop: 'cap' })}\r\nok\r\n`,
    );
    expect(out.stop).toBe('cap');
    expect(out.samples.map((item) => item.n)).toEqual([8, 16]);
    expect(out.cleanStdout).toBe('ok\r\n');
  });

  it('reads markers that learner output interleaves with or glues onto', () => {
    const stdout = [
      'visiting',
      sample(8, 10),
      `....${sample(16, 22)}`,
      'a whole learner line',
      `..${sample(32, 45)}`,
      `.${end({ stop: 'budget' })}`,
      '6',
    ].join('\n');
    const out = parsePerfLabOutput(stdout);
    expect(out.stop).toBe('budget');
    expect(out.samples.map((item) => item.n)).toEqual([8, 16, 32]);
    // A marker leaves with the line break it ended with, so glued output rejoins.
    expect(out.cleanStdout).toBe('visiting\n....a whole learner line\n...6');
  });

  it('reports a killed run as missing and keeps the samples printed so far', () => {
    const out = parsePerfLabOutput(
      `hello\n${sample(8, 10)}\n${sample(16, 22)}\n__LBPERF_${TOKEN}__{"n":32,"ns":4`,
    );
    expect(out.stop).toBe('missing');
    expect(out.samples.map((item) => item.n)).toEqual([8, 16]);
    expect(out.cleanStdout).toBe('hello\n');
  });

  it('drops a marker cut off inside its token', () => {
    const out = parsePerfLabOutput(`${sample(8, 10)}\nans: __LBPERF_0123`);
    expect(out.samples.map((item) => item.n)).toEqual([8]);
    expect(out.cleanStdout).toBe('ans: ');
  });

  it('reports missing with no samples when the lab never printed', () => {
    const out = parsePerfLabOutput('Traceback: boom\n');
    expect(out).toEqual({ samples: [], stop: 'missing', cleanStdout: 'Traceback: boom\n' });
  });

  it('keeps malformed, untokened and decorated marker lines as learner output', () => {
    const forged = [
      '__LBPERF__{"n":8,"ns":1,"reps":1}',
      '__LBPERF_END__{"stop":"cap"}',
      `__LBPERF_${TOKEN.toUpperCase()}__{"n":8,"ns":1,"reps":1}`,
      `__LBPERF_${TOKEN.slice(1)}__{"n":8,"ns":1,"reps":1}`,
      `__LBPERF_${TOKEN}__{"n":8,"ns":1,"reps":1} trailing`,
      `__LBPERF_${TOKEN}__{"n":8,"ns":1,"reps":1,"extra":true}`,
      `__LBPERF_${TOKEN}__{"n":"8","ns":1,"reps":1}`,
      `__LBPERF_${TOKEN}__{"n":8.5,"ns":1,"reps":1}`,
      `__LBPERF_${TOKEN}__{"n":8,"ns":-1,"reps":1}`,
      `__LBPERF_${TOKEN}__{"n":8,"ns":1,"reps":0}`,
      `__LBPERF_${TOKEN}__[8,1,1]`,
    ];
    const out = parsePerfLabOutput([...forged, sample(64, 900), end({ stop: 'cap' })].join('\n'));
    expect(out.stop).toBe('cap');
    expect(out.samples).toEqual([{ n: 64, ns: 900, reps: 3 }]);
    expect(out.cleanStdout).toBe(`${forged.join('\n')}\n`);
  });

  it('counts only samples carrying the end line’s token and strips the others', () => {
    const out = parsePerfLabOutput(
      [
        sample(1_000_000, 1, 1, OTHER),
        sample(8, 10),
        `x${sample(9, 1, 1, OTHER)}`,
        sample(16, 21),
        end({ stop: 'cap' }),
        'answer',
      ].join('\n'),
    );
    expect(out.stop).toBe('cap');
    expect(out.samples.map((item) => item.n)).toEqual([8, 16]);
    expect(out.cleanStdout).toBe('xanswer');
  });

  it('rejects a forged end line instead of choosing between two runs', () => {
    for (const token of [TOKEN, OTHER]) {
      const stdout = [
        sample(8, 10),
        end({ stop: 'cap' }),
        sample(8, 1, 3, token),
        sample(1 << 20, 1, 3, token),
        end({ stop: 'cap' }, token),
        'answer',
      ].join('\n');
      const out = parsePerfLabOutput(stdout);
      expect(out.stop).toBe('error');
      expect(out.samples).toEqual([]);
      expect(out.error).toMatch(/cannot be trusted/);
      expect(out.cleanStdout).toBe('answer');
    }
  });

  it('ignores samples of mixed tokens when no end line arrived', () => {
    const out = parsePerfLabOutput([sample(8, 10), sample(16, 20, 3, OTHER)].join('\n'));
    expect(out.stop).toBe('missing');
    expect(out.samples).toEqual([]);
    expect(out.cleanStdout).toBe('');
  });

  it('rejects samples whose sizes do not increase or that follow the end line', () => {
    for (const lines of [
      [sample(16, 10), sample(8, 10), end({ stop: 'cap' })],
      [sample(8, 10), end({ stop: 'cap' }), sample(16, 10)],
    ]) {
      const out = parsePerfLabOutput(lines.join('\n'));
      expect(out.stop).toBe('error');
      expect(out.error).toMatch(/out of order/);
      expect(out.samples).toEqual([]);
    }
  });

  it('ignores end lines with unknown stops or extra keys', () => {
    for (const line of [
      end({ stop: 'missing' }),
      end({ stop: 'cap', n: 3 }),
      end({ stop: 'error', error: 42 }),
    ]) {
      const out = parsePerfLabOutput(`${sample(8, 10)}\n${line}`);
      expect(out.stop).toBe('missing');
    }
  });
});
