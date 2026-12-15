import type { AlternativeApproach } from './alternativeApproaches';

export const MATH_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-math-add-two-big-string-numbers': [
    {
      id: 'fixed-width-digit-buffer',
      label: 'Fixed-width digit buffer',
      goFile: 'fixed-width-digit-buffer.go',
      go: `func addTwoBigStringNumbers(a string, b string) string {
	width := len(a)
	if len(b) > width {
		width = len(b)
	}
	digits := make([]byte, width+1)
	left, right, write := len(a)-1, len(b)-1, len(digits)-1
	carry := 0
	for left >= 0 || right >= 0 || carry > 0 {
		sum := carry
		if left >= 0 {
			sum += int(a[left] - '0')
			left--
		}
		if right >= 0 {
			sum += int(b[right] - '0')
			right--
		}
		digits[write] = byte('0' + sum%10)
		write--
		carry = sum / 10
	}
	return string(digits[write+1:])
}
`,
      python: `def add_two_big_string_numbers(a, b):
    digits = [""] * (max(len(a), len(b)) + 1)
    left = len(a) - 1
    right = len(b) - 1
    write = len(digits) - 1
    carry = 0
    while left >= 0 or right >= 0 or carry:
        total = carry
        if left >= 0:
            total += ord(a[left]) - ord("0")
            left -= 1
        if right >= 0:
            total += ord(b[right]) - ord("0")
            right -= 1
        digits[write] = chr(ord("0") + total % 10)
        write -= 1
        carry = total // 10
    return "".join(digits[write + 1:])
`,
      java: `class Solution {
    String addTwoBigStringNumbers(String a, String b) {
        int width = Math.max(a.length(), b.length()) + 1;
        char[] digits = new char[width];
        int left = a.length() - 1;
        int right = b.length() - 1;
        int write = width - 1;
        int carry = 0;
        while (left >= 0 || right >= 0 || carry > 0) {
            int total = carry;
            if (left >= 0) {
                total += a.charAt(left--) - '0';
            }
            if (right >= 0) {
                total += b.charAt(right--) - '0';
            }
            digits[write--] = (char) ('0' + total % 10);
            carry = total / 10;
        }
        return new String(digits, write + 1, width - write - 1);
    }
}
`,
    },
  ],
  'prep-math-base-26-encoding': [
    {
      id: 'recursive-column-encoding',
      label: 'Recursive column encoding',
      goFile: 'recursive-column-encoding.go',
      go: `func base26Encoding(n int) string {
	if n <= 0 {
		return ""
	}
	n--
	return base26Encoding(n/26) + string(rune('A'+n%26))
}
`,
      python: `def base26_encoding(n):
    if n <= 0:
        return ""
    n -= 1
    return base26_encoding(n // 26) + chr(ord("A") + n % 26)
`,
      java: `class Solution {
    String base26Encoding(long n) {
        if (n <= 0) {
            return "";
        }
        n--;
        return base26Encoding(n / 26) + (char) ('A' + (int) (n % 26));
    }
}
`,
    },
  ],
  'prep-math-convert-string-to-integer': [
    {
      id: 'negative-accumulator-parser',
      label: 'Negative accumulator parser',
      goFile: 'negative-accumulator-parser.go',
      go: `func convertStringToInteger(s string) int {
	index := 0
	for index < len(s) && s[index] == ' ' {
		index++
	}
	if index == len(s) {
		return 0
	}
	sign := 1
	if s[index] == '-' {
		sign = -1
		index++
	} else if s[index] == '+' {
		index++
	}
	const maxInt = 1<<31 - 1
	const minInt = -maxInt - 1
	limit := minInt
	if sign == 1 {
		limit = -maxInt
	}
	result := 0
	for index < len(s) && s[index] >= '0' && s[index] <= '9' {
		digit := int(s[index] - '0')
		if result < (limit+digit)/10 {
			if sign == 1 {
				return maxInt
			}
			return minInt
		}
		result = result*10 - digit
		index++
	}
	if sign == 1 {
		return -result
	}
	return result
}
`,
      python: `def convert_string_to_integer(s):
    data = s.encode("utf-8")
    index = 0
    while index < len(data) and data[index] == ord(" "):
        index += 1
    if index == len(data):
        return 0
    sign = 1
    if data[index] == ord("-"):
        sign = -1
        index += 1
    elif data[index] == ord("+"):
        index += 1
    max_int = (1 << 31) - 1
    min_int = -max_int - 1
    limit = -max_int if sign == 1 else min_int
    result = 0
    while index < len(data) and ord("0") <= data[index] <= ord("9"):
        digit = data[index] - ord("0")
        threshold = -((-(limit + digit)) // 10)
        if result < threshold:
            return max_int if sign == 1 else min_int
        result = result * 10 - digit
        index += 1
    return -result if sign == 1 else result
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    long convertStringToInteger(String s) {
        byte[] data = s.getBytes(StandardCharsets.UTF_8);
        int index = 0;
        while (index < data.length && data[index] == ' ') {
            index++;
        }
        if (index == data.length) {
            return 0;
        }
        int sign = 1;
        if (data[index] == '-') {
            sign = -1;
            index++;
        } else if (data[index] == '+') {
            index++;
        }
        long maxInt = Integer.MAX_VALUE;
        long minInt = Integer.MIN_VALUE;
        long limit = sign == 1 ? -maxInt : minInt;
        long result = 0;
        while (index < data.length && data[index] >= '0' && data[index] <= '9') {
            int digit = data[index] - '0';
            if (result < (limit + digit) / 10) {
                return sign == 1 ? maxInt : minInt;
            }
            result = result * 10 - digit;
            index++;
        }
        return sign == 1 ? -result : result;
    }
}
`,
    },
  ],
  'prep-math-fizzbuzz': [
    {
      id: 'label-composition',
      label: 'Label composition',
      goFile: 'label-composition.go',
      go: `import "strconv"

func fizzbuzz(n int) []string {
	out := make([]string, 0, n)
	for value := 1; value <= n; value++ {
		label := ""
		if value%3 == 0 {
			label += "Fizz"
		}
		if value%5 == 0 {
			label += "Buzz"
		}
		if label == "" {
			label = strconv.Itoa(value)
		}
		out = append(out, label)
	}
	return out
}
`,
      python: `def fizzbuzz(n):
    out = []
    for value in range(1, n + 1):
        label = ""
        if value % 3 == 0:
            label += "Fizz"
        if value % 5 == 0:
            label += "Buzz"
        out.append(label or str(value))
    return out
`,
      java: `class Solution {
    public String[] fizzbuzz(int n) {
        String[] out = new String[n];
        for (int value = 1; value <= n; value++) {
            String label = "";
            if (value % 3 == 0) {
                label += "Fizz";
            }
            if (value % 5 == 0) {
                label += "Buzz";
            }
            out[value - 1] = label.isEmpty() ? Integer.toString(value) : label;
        }
        return out;
    }
}
`,
    },
  ],
  'prep-math-is-binary': [
    {
      id: 'repeated-halving-check',
      label: 'Repeated halving check',
      goFile: 'repeated-halving-check.go',
      go: `func isBinary(n int) bool {
	if n <= 0 {
		return false
	}
	for n%2 == 0 {
		n /= 2
	}
	return n == 1
}
`,
      python: `def is_binary(n):
    if n <= 0:
        return False
    while n % 2 == 0:
        n //= 2
    return n == 1
`,
      java: `class Solution {
    boolean isBinary(long n) {
        if (n <= 0) {
            return false;
        }
        while (n % 2 == 0) {
            n /= 2;
        }
        return n == 1;
    }
}
`,
    },
  ],
  'prep-math-is-odd-number': [
    {
      id: 'remainder-parity-check',
      label: 'Remainder parity check',
      goFile: 'remainder-parity-check.go',
      go: `func isOddNumber(n int) bool {
	return n%2 != 0
}
`,
      python: `def is_odd_number(n):
    return n % 2 != 0
`,
      java: `class Solution {
    boolean isOddNumber(long n) {
        return n % 2 != 0;
    }
}
`,
    },
  ],
};
