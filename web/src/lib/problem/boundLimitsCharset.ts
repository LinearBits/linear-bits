import {
  INT32_MAX,
  INT64_MAX,
  formatExactInt,
  type BoundLimitsAnalysis,
} from './boundLimitsFormat';
import { checkpointForMagnitude } from './boundLimitsNumeric';

export function analyzeCharsetOrDomainChip(chip: string): BoundLimitsAnalysis | null {
  const lower = chip.toLowerCase();

  // Skip if the chip also has an explicit numeric inequality (handled by numeric parser first)
  if (/[≤≥<>]|<=|>=/.test(chip)) return null;

  // 1. Binary domain: `cells ∈ {0, 1}`, `cells ∈ {"1","0"}`, `s[i] ∈ {0, 1}`, `mat[i][j] is 0 or 1`, `grid[i][j] is 0 or 1`, `0/1 string`, `chars ∈ ab`, `chars ∈ ()`
  if (
    /\{0,\s*1\}|\{"1",\s*"0"\}|\bis 0 or 1\b|\bis 0 \([^)]+\) or 1\b|^0\/1 string$|\bchars\s*∈\s*(?:ab|\(\))/i.test(
      chip,
    )
  ) {
    const isParen = /chars\s*∈\s*\(\)/.test(chip);
    const isAb = /chars\s*∈\s*ab/.test(chip);
    const domainName = isParen ? "'(' | ')'" : isAb ? "'a' | 'b'" : '{0, 1}';
    return {
      chip,
      category: 'charset',
      badgeLabel: 'Binary 2-State Domain',
      subject: domainName,
      rangeLabel: `2 states (${domainName})`,
      plainEnglishScale: '2 possible states (1 bit of information per element)',
      signed: false,
      bitsRequired: 1,
      bitsLabel: '1 bit / state',
      scaleCards: [
        {
          label: 'Cardinality',
          value: '2 states',
          hint: `${domainName} — 1 bit of entropy per item`,
          tone: 'good',
        },
        {
          label: 'Direct Storage',
          value: 'bool / byte (1 B)',
          hint: 'Or pack 64 states into a single 64-bit integer',
          tone: 'good',
        },
        {
          label: 'Counter / State',
          value: 'int[2] or +1 / −1',
          hint: 'Can track balance with a single running integer counter',
          tone: 'neutral',
        },
      ],
      checkpoints: [
        checkpointForMagnitude('single', 'Single state', '1 bit', 0n, 1n),
        checkpointForMagnitude('sum', '32-state mask', '1 << 31', 0n, 1n << 30n),
        checkpointForMagnitude('product', '64-state bitset', '1 << 62', 0n, 1n << 62n),
      ],
      charsetRegister: {
        totalBits: 32,
        usedBits: 2,
        cardinality: 2,
        slotLabel: `2 of 32 bits (${domainName})`,
        exampleExpr: isParen ? "bal += (c == '(' ? 1 : -1)" : 'bit = val & 1',
      },
      languages: [
        {
          lang: 'java',
          label: 'Java',
          singleType: 'boolean / byte / char',
          singleBitsLabel: '1 byte slot',
          accumType: 'int (balance) / long (64b mask)',
          accumLabel: 'Count / Bitset',
          fitStatus: 'safe',
          fitBadge: '1-bit state',
          limitConstant: 'BitSet / 1L << i',
          gotcha:
            'boolean[] uses 1 byte per element in JVM; use long bitmask or BitSet for compact packing.',
        },
        {
          lang: 'go',
          label: 'Go',
          singleType: 'bool / byte / uint8',
          singleBitsLabel: '1 byte slot',
          accumType: 'int / uint64',
          accumLabel: 'Count / Bitset',
          fitStatus: 'safe',
          fitBadge: '1-bit state',
          limitConstant: 'uint64(1) << i',
          gotcha:
            '[]byte or []bool uses 1 byte/cell; pack into uint64 when bit-parallel speed matters.',
        },
        {
          lang: 'python',
          label: 'Python',
          singleType: 'int (0/1) / bool',
          singleBitsLabel: 'unbounded mask',
          accumType: 'int (bitmask or counter)',
          accumLabel: 'Count / Bitset',
          fitStatus: 'safe',
          fitBadge: 'Unbounded bitset',
          limitConstant: '1 << i',
          gotcha:
            'A single Python int can act as an arbitrary-length bitset (`mask |= 1 << i`) of any size!',
        },
      ],
      smartBanner: {
        tone: 'good',
        text: 'Only 2 states exist — you can replace hash maps with a +1/−1 prefix balance, a 2-slot array, or bit manipulation.',
      },
    };
  }

  // 2. Lowercase or Uppercase 26-letter alphabet (`a–z only`, `lowercase English letters`, `uppercase letter A–Z`)
  const isLower26 =
    /\ba[–-]z\b|\blowercase\b/i.test(chip) &&
    !/a[–-]z\s*\/\s*a[–-]z|digits|spaces|symbols/i.test(lower);
  const isUpper26 = /\buppercase\b|\ba–z\b/i.test(chip) && /\bA[–-]Z\b/.test(chip) && !isLower26;

  if (isLower26 || isUpper26) {
    const baseChar = isUpper26 ? "'A'" : "'a'";
    const asciiSpan = isUpper26 ? 'ASCII 65–90' : 'ASCII 97–122';
    return {
      chip,
      category: 'charset',
      badgeLabel: '26-Letter Alphabet Bound',
      subject: isUpper26 ? 'A–Z (26 letters)' : 'a–z (26 letters)',
      rangeLabel: `26 symbols (${asciiSpan})`,
      plainEnglishScale: `26 distinct characters (fits in a 26-slot array or 26-bit integer mask)`,
      signed: false,
      bitsRequired: 26,
      bitsLabel: '26-bit mask / 1B char',
      scaleCards: [
        {
          label: 'Alphabet Size',
          value: '26 letters',
          hint: `${asciiSpan} (offset: c − ${baseChar} ∈ 0..25)`,
          tone: 'good',
        },
        {
          label: 'Frequency Array',
          value: 'int[26] (104 B)',
          hint: 'Fixed O(1) array beats HashMap in speed & memory',
          tone: 'good',
        },
        {
          label: 'Bitmask Set',
          value: '26 of 32 bits',
          hint: `1 << (c − ${baseChar}) packs letter presence into one int32!`,
          tone: 'good',
        },
      ],
      checkpoints: [
        checkpointForMagnitude('single', 'Char code', asciiSpan, 0n, 122n),
        checkpointForMagnitude(
          'sum',
          '26-bit Presence Mask',
          `1 << 26 (${formatExactInt(1n << 26n)})`,
          0n,
          (1n << 26n) - 1n,
        ),
        checkpointForMagnitude('product', '32-bit Int Limit', '2³¹ − 1', 0n, INT32_MAX),
      ],
      charsetRegister: {
        totalBits: 32,
        usedBits: 26,
        cardinality: 26,
        slotLabel: '26 of 32 bits used (6 bits spare in int32)',
        exampleExpr: `idx := c - ${baseChar}  // 0..25   |   mask |= 1 << (c - ${baseChar})`,
      },
      languages: [
        {
          lang: 'java',
          label: 'Java',
          singleType: 'char / byte',
          singleBitsLabel: 'ASCII 0..127',
          accumType: 'int[26] / int mask',
          accumLabel: 'Freq / Bitmask',
          fitStatus: 'safe',
          fitBadge: 'int[26] or 32b mask',
          limitConstant: `c - ${baseChar} (0..25)`,
          gotcha: `Use new int[26] with index c - ${baseChar}, or an int bitmask (mask |= 1 << (c - ${baseChar})) instead of HashMap<Character, Integer>.`,
        },
        {
          lang: 'go',
          label: 'Go',
          singleType: 'byte (uint8) / rune',
          singleBitsLabel: '1 byte ASCII',
          accumType: '[26]int / uint32',
          accumLabel: 'Freq / Bitmask',
          fitStatus: 'safe',
          fitBadge: '[26]int (stack)',
          limitConstant: `s[i] - ${baseChar} (0..25)`,
          gotcha: `[26]int is a value type in Go — you can use it directly as a map[[26]int]int key (e.g., Group Anagrams) with zero heap allocation!`,
        },
        {
          lang: 'python',
          label: 'Python',
          singleType: 'str (len 1)',
          singleBitsLabel: 'ord(c) 97..122',
          accumType: '[0] * 26 / int mask',
          accumLabel: 'Freq / Bitmask',
          fitStatus: 'safe',
          fitBadge: 'tuple([0]*26) / mask',
          limitConstant: `ord(c) - ord(${baseChar})`,
          gotcha: `Use [0] * 26 with ord(c) - ord(${baseChar}) or Counter(s); tuple(counts) is hashable as a dict key.`,
        },
      ],
      smartBanner: {
        tone: 'good',
        text: `26 letters fit inside a fixed [26]int array (104 bytes) or a single 32-bit integer bitmask (1 << (c - ${baseChar})).`,
      },
    };
  }

  // 3. Digits only (`0–9`, `digits only`, `digits[i] ∈ '2'–'9'`)
  if (
    /\bdigits only\b|\bdigits 0[–-]9\b|\b0[–-]9\b|'2'[–-]'9'|\bdigit strings\b|\bonly digits\b|\bonly the digits\b/i.test(
      chip,
    )
  ) {
    return {
      chip,
      category: 'charset',
      badgeLabel: '10-Digit Numeric Charset',
      subject: "Digits '0'–'9'",
      rangeLabel: "10 symbols ('0'..'9', ASCII 48–57)",
      plainEnglishScale: "10 decimal digits (convert char to 0..9 via c − '0')",
      signed: false,
      bitsRequired: 10,
      bitsLabel: '10-bit mask / 4b val',
      scaleCards: [
        {
          label: 'Digit Domain',
          value: '10 digits (0–9)',
          hint: "ASCII 48–57 (value = c − '0')",
          tone: 'good',
        },
        {
          label: 'Lookup Table',
          value: 'int[10] (40 B)',
          hint: 'Direct 10-slot array or 10-bit mask (0..1023)',
          tone: 'good',
        },
        {
          label: 'String Length Trap',
          value: '> 19 digits → > 64b',
          hint: '20+ digit strings overflow 64-bit long/int64! Parse digit-by-digit',
          tone: 'warn',
        },
      ],
      checkpoints: [
        checkpointForMagnitude('single', 'Single digit', "c − '0' (0..9)", 0n, 9n),
        checkpointForMagnitude('sum', '9-digit int', '999,999,999', 0n, 999_999_999n),
        checkpointForMagnitude('product', '19-digit int64', '~9.22 × 10¹⁸', 0n, INT64_MAX),
      ],
      charsetRegister: {
        totalBits: 32,
        usedBits: 10,
        cardinality: 10,
        slotLabel: '10 of 32 bits used for digit presence mask',
        exampleExpr: "digit := c - '0'  // 0..9   |   mask |= 1 << (c - '0')",
      },
      languages: [
        {
          lang: 'java',
          label: 'Java',
          singleType: "int (c - '0')",
          singleBitsLabel: '0..9 (4 bits)',
          accumType: 'int (≤9 dig) / long (≤18 dig)',
          accumLabel: 'Parsed Number',
          fitStatus: 'upgrade',
          fitBadge: '≤9 dig int · ≤18 long',
          limitConstant: "c - '0'",
          gotcha:
            'Java int holds up to 9 digits (2.14B); long holds up to 18 digits (9.22e18). Longer digit strings need digit-by-digit math!',
        },
        {
          lang: 'go',
          label: 'Go',
          singleType: "int(s[i] - '0')",
          singleBitsLabel: '0..9 (4 bits)',
          accumType: 'int64 (≤18 dig) / []byte',
          accumLabel: 'Parsed Number',
          fitStatus: 'upgrade',
          fitBadge: '≤18 dig int64',
          limitConstant: "s[i] - '0'",
          gotcha:
            'int64 holds up to 18 full decimal digits; for 100+ digit strings, keep digits in []byte and simulate carry.',
        },
        {
          lang: 'python',
          label: 'Python',
          singleType: "ord(c) - ord('0')",
          singleBitsLabel: '0..9 (4 bits)',
          accumType: 'int',
          accumLabel: 'Parsed Number',
          fitStatus: 'safe',
          fitBadge: 'Arbitrary digits',
          limitConstant: 'ord(c) - 48',
          gotcha:
            'Python handles multi-hundred-digit ints natively, though interviews still expect digit-by-digit carry logic.',
        },
      ],
      smartBanner: {
        tone: 'warn',
        text: '32-bit int holds ~9 decimal digits (2.14×10⁹) and 64-bit holds ~18 digits (9.22×10¹⁸) — longer digit strings overflow native ints!',
      },
    };
  }

  // 4. Case-sensitive letters (`a–z / A–Z`, `English letters`) or Printable ASCII (`printable ASCII`, `letters, digits`, `English letters, digits, symbols`)
  if (
    /\ba[–-]z\s*\/\s*A[–-]Z\b|\bprintable ASCII\b|\bASCII text\b|\bEnglish letters\b|\bletters\s*(?:,|&|and)\s*digits\b|\bdigits,\s*\+/i.test(
      chip,
    )
  ) {
    const is52 = /\ba[–-]z\s*\/\s*A[–-]Z\b|\bEnglish letters \(case-sensitive\)/i.test(chip);
    const count = is52 ? 52 : 128;
    return {
      chip,
      category: 'charset',
      badgeLabel: is52 ? '52-Letter Mixed-Case Bound' : '128-Char ASCII Bound',
      subject: is52 ? 'a–z, A–Z (52 letters)' : 'ASCII (0–127)',
      rangeLabel: is52 ? '52 letters (ASCII 65–90, 97–122)' : '128 ASCII codes (0–127)',
      plainEnglishScale: is52
        ? '52 case-sensitive letters (fits in a 64-bit bitmask or int[128] table)'
        : '128 standard ASCII characters (1 byte per char · int[128] frequency table)',
      signed: false,
      bitsRequired: is52 ? 52 : 7,
      bitsLabel: is52 ? '52-bit mask / 1B char' : '7-bit ASCII (1 byte)',
      scaleCards: [
        {
          label: 'Charset Span',
          value: is52 ? '52 letters' : '128 ASCII chars',
          hint: is52 ? '26 upper + 26 lower' : 'Codes 0..127 (printable 32..126)',
          tone: 'good',
        },
        {
          label: 'Direct Array',
          value: 'int[128] (512 B)',
          hint: 'Index directly by char code without offset math',
          tone: 'good',
        },
        {
          label: 'Bitmask Set',
          value: is52 ? '52 of 64 bits' : '2 × uint64 (128b)',
          hint: is52 ? 'Fits inside one 64-bit long / uint64!' : 'Or use [128]bool (128 bytes)',
          tone: 'good',
        },
      ],
      checkpoints: [
        checkpointForMagnitude('single', 'ASCII code', '0..127', 0n, 127n),
        checkpointForMagnitude(
          'sum',
          is52 ? '52-bit Letter Mask' : 'Table [128]int',
          is52 ? '1 << 52' : '128 slots',
          0n,
          is52 ? (1n << 52n) - 1n : 128n,
        ),
        checkpointForMagnitude('product', '64-bit Limit', '2⁶³ − 1', 0n, INT64_MAX),
      ],
      charsetRegister: {
        totalBits: 64,
        usedBits: is52 ? 52 : 64,
        cardinality: count,
        slotLabel: is52
          ? '52 of 64 bits used in uint64 / long mask'
          : '128 ASCII slots → [128]int (512 B)',
        exampleExpr: 'freq[c]++  // direct ASCII index 0..127',
      },
      languages: [
        {
          lang: 'java',
          label: 'Java',
          singleType: 'char / byte',
          singleBitsLabel: 'ASCII 0..127',
          accumType: is52 ? 'int[128] / long mask' : 'int[128]',
          accumLabel: 'Freq / Lookup',
          fitStatus: 'safe',
          fitBadge: 'int[128] (512 B)',
          limitConstant: 'new int[128]',
          gotcha:
            'Use new int[128] indexed directly by s.charAt(i) — avoids HashMap boxing and offset branching.',
        },
        {
          lang: 'go',
          label: 'Go',
          singleType: 'byte (uint8)',
          singleBitsLabel: '1 byte ASCII',
          accumType: is52 ? '[128]int / uint64' : '[128]int',
          accumLabel: 'Freq / Lookup',
          fitStatus: 'safe',
          fitBadge: '[128]int (stack)',
          limitConstant: '[128]int{}',
          gotcha: 'Index s[i] directly as a byte (0..127) into a stack-allocated [128]int array.',
        },
        {
          lang: 'python',
          label: 'Python',
          singleType: 'str (ord 0..127)',
          singleBitsLabel: 'ASCII code',
          accumType: '[0] * 128 / dict',
          accumLabel: 'Freq / Lookup',
          fitStatus: 'safe',
          fitBadge: '[0] * 128',
          limitConstant: 'ord(c)',
          gotcha: 'Use [0] * 128 indexed by ord(c) for fixed O(1) window tracking.',
        },
      ],
      smartBanner: {
        tone: 'good',
        text: 'All characters are standard ASCII (0–127) — use a flat 128-slot array indexed by character code for O(1) lookups.',
      },
    };
  }

  return null;
}
