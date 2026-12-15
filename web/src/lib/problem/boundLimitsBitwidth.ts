import {
  INT32_MAX,
  INT32_MIN,
  INT64_MAX,
  INT64_MIN,
  plainEnglishMagnitude,
  type BoundLimitsAnalysis,
} from './boundLimitsFormat';
import { buildLanguageMatrixForNumeric, checkpointForMagnitude } from './boundLimitsNumeric';

export function analyzeBitwidthOrModuloChip(
  chip: string,
  siblingMaxSize?: bigint,
): BoundLimitsAnalysis | null {
  const lower = chip.toLowerCase();

  // Modulo 10^9 + 7
  if (/modulo\s*10\s*(?:\^9|⁹)\s*\+\s*7/i.test(chip)) {
    const mod = 1_000_000_007n;
    const singleCp = checkpointForMagnitude('single', 'Modulus (M)', '10⁹ + 7', 0n, mod);
    const sumCp = checkpointForMagnitude('sum', 'Add (a + b)', '2·M − 2', 0n, mod * 2n - 2n);
    const prodCp = checkpointForMagnitude(
      'product',
      'Mul (a × b)',
      '(M − 1)²',
      0n,
      (mod - 1n) * (mod - 1n),
    );

    return {
      chip,
      category: 'bitwidth',
      badgeLabel: 'Modulo 10⁹ + 7 Arithmetic',
      subject: 'MOD = 10⁹ + 7',
      rangeLabel: '[0, 1,000,000,006]',
      plainEnglishScale: plainEnglishMagnitude(mod),
      signed: false,
      bitsRequired: 31,
      bitsLabel: '31 bits (signed)',
      scaleCards: [
        {
          label: 'Modulus M',
          value: '1,000,000,007',
          hint: 'Prime just under 2³⁰ (46.6% of INT32_MAX)',
          tone: 'good',
        },
        {
          label: 'Add (a + b) % M',
          value: '≤ 2.00B',
          hint: '2M − 2 = 2,000,000,012 (barely fits 32-bit int!)',
          tone: 'warn',
        },
        {
          label: 'Mul (a × b) % M',
          value: '≤ 10¹⁸ before %',
          hint: '(M−1)² ≈ 10¹⁸ overflows 32-bit! Cast to 64-bit first',
          tone: 'bad',
        },
      ],
      checkpoints: [singleCp, sumCp, prodCp],
      languages: buildLanguageMatrixForNumeric({
        singleCheckpoint: singleCp,
        sumCheckpoint: sumCp,
        prodCheckpoint: prodCp,
        signed: false,
        min: 0n,
        max: mod,
        category: 'bitwidth',
      }),
      smartBanner: {
        tone: 'warn',
        text: 'a + b fits in 32-bit int (≤ 2×10⁹), but a * b reaches 10¹⁸ before % M — always multiply in 64-bit (long / int64)!',
      },
    };
  }

  // Explicit 32-bit or 64-bit guarantee
  const is64 = /64-bit/i.test(lower);
  const is32 = /32-bit/i.test(lower);
  if (!is32 && !is64) return null;

  const min = is64 ? INT64_MIN : INT32_MIN;
  const max = is64 ? INT64_MAX : INT32_MAX;
  const n = siblingMaxSize ?? 100_000n;
  void n;

  const singleCp = checkpointForMagnitude(
    'single',
    is64 ? '64-bit Target' : '32-bit Target',
    is64 ? '[−2⁶³, 2⁶³−1]' : '[−2³¹, 2³¹−1]',
    min,
    max,
  );
  const sumCp = checkpointForMagnitude(
    'sum',
    'Unclamped a + b',
    is64 ? '2 × 2⁶³' : '2 × 2³¹',
    min * 2n,
    max * 2n,
  );
  const prodCp = checkpointForMagnitude(
    'product',
    'Unclamped a × b',
    is64 ? '(2⁶³)²' : '(2³¹)²',
    -(max * max),
    max * max,
  );

  return {
    chip,
    category: 'bitwidth',
    badgeLabel: is64 ? '64-Bit Integer Guarantee' : '32-Bit Integer Guarantee',
    subject: /product/i.test(chip) ? 'product' : /answer|result/i.test(chip) ? 'answer' : 'value',
    rangeLabel: is64 ? '[−9.22×10¹⁸, 9.22×10¹⁸]' : '[−2,147,483,648, 2,147,483,647]',
    plainEnglishScale: plainEnglishMagnitude(max),
    signed: true,
    bitsRequired: is64 ? 64 : 32,
    bitsLabel: is64 ? '64 bits (signed)' : '32 bits (signed)',
    scaleCards: [
      {
        label: is64 ? '64-Bit Ceiling' : '32-Bit Ceiling',
        value: is64 ? '9.22 × 10¹⁸' : '2,147,483,647',
        hint: is64 ? '2⁶³ − 1 (~9.22 quintillion)' : '2³¹ − 1 (~2.15 billion)',
        tone: 'good',
      },
      {
        label: 'Signed Floor',
        value: is64 ? '−9.22 × 10¹⁸' : '−2,147,483,648',
        hint: is64 ? '−2⁶³ (8 bytes in RAM)' : '−2³¹ (4 bytes in RAM)',
        tone: 'neutral',
      },
      {
        label: 'Intermediate Math',
        value: is64 ? 'Fits long / int64' : 'Watch a + b / a × b',
        hint: is64
          ? 'Guaranteed not to exceed signed 64-bit'
          : 'Final value fits 32-bit, but intermediate steps near 2B can still wrap!',
        tone: is64 ? 'good' : 'warn',
      },
    ],
    checkpoints: [singleCp, sumCp, prodCp],
    languages: buildLanguageMatrixForNumeric({
      singleCheckpoint: singleCp,
      sumCheckpoint: is32 && /every .* fits in a 32-bit/i.test(chip) ? singleCp : sumCp,
      prodCheckpoint: is32 && /product .* fits in a 32-bit/i.test(chip) ? singleCp : prodCp,
      signed: true,
      min,
      max,
      category: 'bitwidth',
    }),
    smartBanner: {
      tone: 'good',
      text: is64
        ? 'Problem guarantees all values fit inside a signed 64-bit integer (Java long / Go int64).'
        : 'Problem guarantees the result fits in a signed 32-bit integer (±2,147,483,647).',
    },
  };
}
