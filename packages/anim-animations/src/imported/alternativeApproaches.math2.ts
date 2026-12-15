import type { AlternativeApproach } from './alternativeApproaches';

export const MATH_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-math-add-binary': [
    {
      id: 'arbitrary-precision-sum',
      label: 'Arbitrary-precision sum',
      goFile: 'arbitrary-precision-sum.go',
      go: `import "math/big"

func addBinary(a string, b string) string {
	left := new(big.Int)
	right := new(big.Int)
	left.SetString(a, 2)
	right.SetString(b, 2)
	return new(big.Int).Add(left, right).Text(2)
}
`,
      python: `def addBinary(a: str, b: str) -> str:
    return format(int(a, 2) + int(b, 2), "b")
`,
      java: `import java.math.BigInteger;

class Solution {
    String addBinary(String a, String b) {
        return new BigInteger(a, 2).add(new BigInteger(b, 2)).toString(2);
    }
}
`,
    },
  ],
  'prep-math-cinema-seat-allocation': [
    {
      id: 'reserved-seat-sets',
      label: 'Reserved seat sets',
      goFile: 'reserved-seat-sets.go',
      go: `func maxNumberOfFamilies(n int, reservedSeats [][]int) int {
	rows := map[int]map[int]bool{}
	for _, reservation := range reservedSeats {
		row := reservation[0]
		if rows[row] == nil {
			rows[row] = map[int]bool{}
		}
		rows[row][reservation[1]] = true
	}
	available := func(seats map[int]bool, group []int) bool {
		for _, seat := range group {
			if seats[seat] {
				return false
			}
		}
		return true
	}
	families := 2 * n
	for _, seats := range rows {
		left := available(seats, []int{2, 3, 4, 5})
		right := available(seats, []int{6, 7, 8, 9})
		middle := available(seats, []int{4, 5, 6, 7})
		if left && right {
			continue
		}
		if left || right || middle {
			families--
		} else {
			families -= 2
		}
	}
	return families
}
`,
      python: `from typing import List

def maxNumberOfFamilies(n: int, reservedSeats: List[List[int]]) -> int:
    rows: dict[int, set[int]] = {}
    for row, seat in reservedSeats:
        rows.setdefault(row, set()).add(seat)

    def available(seats: set[int], group: tuple[int, ...]) -> bool:
        return all(seat not in seats for seat in group)
    families = 2 * n
    for seats in rows.values():
        left = available(seats, (2, 3, 4, 5))
        right = available(seats, (6, 7, 8, 9))
        middle = available(seats, (4, 5, 6, 7))
        if left and right:
            continue
        families -= 1 if left or right or middle else 2
    return families
`,
      java: `import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

class Solution {
    public int maxNumberOfFamilies(int n, int[][] reservedSeats) {
        Map<Integer, Set<Integer>> rows = new HashMap<>();
        for (int[] reservation : reservedSeats) {
            rows.computeIfAbsent(reservation[0], ignored -> new HashSet<>()).add(reservation[1]);
        }
        int families = 2 * n;
        for (Set<Integer> seats : rows.values()) {
            boolean left = available(seats, 2, 3, 4, 5);
            boolean right = available(seats, 6, 7, 8, 9);
            boolean middle = available(seats, 4, 5, 6, 7);
            if (left && right) {
                continue;
            }
            families -= left || right || middle ? 1 : 2;
        }
        return families;
    }

    private boolean available(Set<Integer> seats, int... group) {
        for (int seat : group) {
            if (seats.contains(seat)) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-math-convert-decimal-to-base-n': [
    {
      id: 'recursive-remainder-builder',
      label: 'Recursive remainder builder',
      goFile: 'recursive-remainder-builder.go',
      go: `func convertDecimalToBaseN(n int, base int) string {
	const digits = "0123456789ABCDEF"
	if n == 0 {
		return "0"
	}
	negative := n < 0
	if n > 0 {
		n = -n
	}
	out := make([]byte, 0)
	var appendDigits func(int)
	appendDigits = func(value int) {
		quotient := value / base
		if quotient != 0 {
			appendDigits(quotient)
		}
		out = append(out, digits[-(value%base)])
	}
	appendDigits(n)
	if negative {
		return "-" + string(out)
	}
	return string(out)
}
`,
      python: `def convert_decimal_to_base_n(n: int, base: int) -> str:
    digits = "0123456789ABCDEF"
    if n == 0:
        return "0"
    negative = n < 0
    out = []
    def append_digits(value: int) -> None:
        quotient, remainder = divmod(value, base)
        if quotient:
            append_digits(quotient)
        out.append(digits[remainder])
    append_digits(abs(n))
    return ("-" if negative else "") + "".join(out)
`,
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
        appendDigits(n, base, digits, out);
        return negative ? "-" + out.toString() : out.toString();
    }

    private static void appendDigits(long value, long base, String digits, StringBuilder out) {
        long quotient = value / base;
        if (quotient != 0) {
            appendDigits(quotient, base, digits, out);
        }
        out.append(digits.charAt((int) -(value % base)));
    }
}
`,
    },
  ],
  'prep-math-is-palindromic-number': [
    {
      id: 'decimal-string-mirror',
      label: 'Decimal string mirror',
      goFile: 'decimal-string-mirror.go',
      go: `import "strconv"

func isPalindromicNumber(n int) bool {
	text := strconv.Itoa(n)
	for left, right := 0, len(text)-1; left < right; left, right = left+1, right-1 {
		if text[left] != text[right] {
			return false
		}
	}
	return true
}
`,
      python: `def is_palindromic_number(n: int) -> bool:
    text = str(n)
    return text == text[::-1]
`,
      java: `class Solution {
    boolean isPalindromicNumber(long n) {
        String text = Long.toString(n);
        for (int left = 0, right = text.length() - 1; left < right; left++, right--) {
            if (text.charAt(left) != text.charAt(right)) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-math-prime-number': [
    {
      id: 'six-k-wheel-check',
      label: '6k wheel check',
      goFile: 'six-k-wheel-check.go',
      go: `func primeNumber(n int) bool {
	if n <= 3 {
		return n >= 2
	}
	if n%2 == 0 || n%3 == 0 {
		return false
	}
	for divisor := 5; divisor <= n/divisor; divisor += 6 {
		if n%divisor == 0 || n%(divisor+2) == 0 {
			return false
		}
	}
	return true
}
`,
      python: `def prime_number(n: int) -> bool:
    if n <= 3:
        return n >= 2
    if n % 2 == 0 or n % 3 == 0:
        return False
    divisor = 5
    while divisor * divisor <= n:
        if n % divisor == 0 or n % (divisor + 2) == 0:
            return False
        divisor += 6
    return True
`,
      java: `class Solution {
    boolean primeNumber(long n) {
        if (n <= 3) {
            return n >= 2;
        }
        if (n % 2 == 0 || n % 3 == 0) {
            return false;
        }
        for (long divisor = 5; divisor <= n / divisor; divisor += 6) {
            if (n % divisor == 0 || n % (divisor + 2) == 0) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-math-reverse-number': [
    {
      id: 'string-digit-reversal',
      label: 'String digit reversal',
      goFile: 'string-digit-reversal.go',
      go: `import "strconv"

func reverseNumber(n int) int {
	text := strconv.Itoa(n)
	sign := ""
	if text[0] == '-' {
		sign = "-"
		text = text[1:]
	}
	digits := []byte(text)
	for left, right := 0, len(digits)-1; left < right; left, right = left+1, right-1 {
		digits[left], digits[right] = digits[right], digits[left]
	}
	value, err := strconv.Atoi(sign + string(digits))
	if err != nil {
		return 0
	}
	return value
}
`,
      python: `def reverse_number(n: int) -> int:
    text = str(n)
    sign = -1 if text.startswith("-") else 1
    digits = text[1:] if sign < 0 else text
    value = sign * int(digits[::-1])
    return value if -(1 << 63) <= value < (1 << 63) else 0
`,
      java: `class Solution {
    long reverseNumber(long n) {
        String text = Long.toString(n);
        boolean negative = text.charAt(0) == '-';
        String digits = negative ? text.substring(1) : text;
        String reversed = new StringBuilder(digits).reverse().toString();
        try {
            return Long.parseLong((negative ? "-" : "") + reversed);
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }
}
`,
    },
  ],
};
