export const PREP_REFERENCE_CODE_CORRECTIONS: Readonly<
  Record<string, Readonly<{ go?: string; python?: string; java?: string }>>
> = {
  'prep-math-convert-decimal-to-base-n': {
    go: `package main

func convertDecimalToBaseN(n int, base int) string {
    if n == 0 {
        return "0"
    }
    const digits = "0123456789ABCDEF"
    negative := n < 0
    if n > 0 {
        n = -n
    }
    out := make([]byte, 0)
    for n < 0 {
        out = append(out, digits[-(n%base)])
        n /= base
    }
    if negative {
        out = append(out, '-')
    }
    for left, right := 0, len(out)-1; left < right; left, right = left+1, right-1 {
        out[left], out[right] = out[right], out[left]
    }
    return string(out)
}`,
    java: `class Solution {
    static String convertDecimalToBaseN(long n, long base) {
        if (n == 0) {
            return "0";
        }
        final String digits = "0123456789ABCDEF";
        boolean negative = n < 0;
        if (n > 0) {
            n = -n;
        }
        StringBuilder out = new StringBuilder();
        while (n < 0) {
            out.append(digits.charAt((int) -(n % base)));
            n /= base;
        }
        if (negative) {
            out.append('-');
        }
        return out.reverse().toString();
    }
}`,
  },
  'prep-math-sum-of-digits': {
    go: `package main

func sumOfDigits(n int) int {
    total := 0
    for n != 0 {
        digit := n % 10
        if digit < 0 {
            digit = -digit
        }
        total += digit
        n /= 10
    }
    return total
}`,
    java: `class Solution {
    long sumOfDigits(long n) {
        long total = 0;
        while (n != 0) {
            long digit = n % 10;
            total += digit < 0 ? -digit : digit;
            n /= 10;
        }
        return total;
    }
}`,
  },
  'prep-math-reverse-number': {
    go: `package main

func reverseNumber(n int) int {
    maxInt := int(^uint(0) >> 1)
    minInt := -maxInt - 1
    reversed := 0
    for n != 0 {
        digit := n % 10
        if reversed > maxInt/10 || (reversed == maxInt/10 && digit > maxInt%10) {
            return 0
        }
        if reversed < minInt/10 || (reversed == minInt/10 && digit < minInt%10) {
            return 0
        }
        reversed = reversed*10 + digit
        n /= 10
    }
    return reversed
}`,
    python: `def reverse_number(n: int) -> int:
    negative = n < 0
    remaining = abs(n)
    limit = (1 << 63) if negative else (1 << 63) - 1
    reversed_value = 0
    while remaining:
        digit = remaining % 10
        if reversed_value > (limit - digit) // 10:
            return 0
        reversed_value = reversed_value * 10 + digit
        remaining //= 10
    return -reversed_value if negative else reversed_value`,
    java: `class Solution {
    long reverseNumber(long n) {
        long reversed = 0;
        while (n != 0) {
            long digit = n % 10;
            if (reversed > Long.MAX_VALUE / 10 ||
                (reversed == Long.MAX_VALUE / 10 && digit > Long.MAX_VALUE % 10)) {
                return 0;
            }
            if (reversed < Long.MIN_VALUE / 10 ||
                (reversed == Long.MIN_VALUE / 10 && digit < Long.MIN_VALUE % 10)) {
                return 0;
            }
            reversed = reversed * 10 + digit;
            n /= 10;
        }
        return reversed;
    }
}`,
  },
};
