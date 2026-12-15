import type { AlternativeApproach } from './alternativeApproaches';

export const STACK_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-stacks-queues-calculate-infix': [
    {
      id: 'recursive-descent-precedence',
      label: 'Recursive-descent precedence parser',
      goFile: 'recursive-descent-precedence.go',
      go: `type infixExpressionParser struct {
	expression string
	index      int
}

func (p *infixExpressionParser) skipSpaces() {
	for p.index < len(p.expression) && p.expression[p.index] == ' ' {
		p.index++
	}
}

func (p *infixExpressionParser) parseNumber() int64 {
	p.skipSpaces()
	value := int64(0)
	for p.index < len(p.expression) {
		character := p.expression[p.index]
		if character < '0' || character > '9' {
			break
		}
		value = value*10 + int64(character-'0')
		p.index++
	}
	return value
}

func (p *infixExpressionParser) parseTerm() int64 {
	value := p.parseNumber()
	for {
		p.skipSpaces()
		if p.index == len(p.expression) || (p.expression[p.index] != '*' && p.expression[p.index] != '/') {
			return value
		}
		operator := p.expression[p.index]
		p.index++
		right := p.parseNumber()
		if operator == '*' {
			value *= right
		} else {
			value /= right
		}
	}
}

func (p *infixExpressionParser) parseExpression() int64 {
	value := p.parseTerm()
	for {
		p.skipSpaces()
		if p.index == len(p.expression) || (p.expression[p.index] != '+' && p.expression[p.index] != '-') {
			return value
		}
		operator := p.expression[p.index]
		p.index++
		right := p.parseTerm()
		if operator == '+' {
			value += right
		} else {
			value -= right
		}
	}
}

func calculateInfix(exp string) int64 {
	parser := infixExpressionParser{expression: exp}
	return parser.parseExpression()
}
`,
      python: `class _InfixExpressionParser:
    def __init__(self, expression: str):
        self.expression = expression
        self.index = 0

    def _skip_spaces(self) -> None:
        while self.index < len(self.expression) and self.expression[self.index] == " ":
            self.index += 1

    def _number(self) -> int:
        self._skip_spaces()
        value = 0
        while self.index < len(self.expression) and self.expression[self.index].isdigit():
            value = value * 10 + int(self.expression[self.index])
            self.index += 1
        return value

    def _term(self) -> int:
        value = self._number()
        while True:
            self._skip_spaces()
            if self.index == len(self.expression) or self.expression[self.index] not in "*/":
                return value
            operator = self.expression[self.index]
            self.index += 1
            right = self._number()
            value = value * right if operator == "*" else _truncate_division(value, right)

    def parse_expression(self) -> int:
        value = self._term()
        while True:
            self._skip_spaces()
            if self.index == len(self.expression) or self.expression[self.index] not in "+-":
                return value
            operator = self.expression[self.index]
            self.index += 1
            right = self._term()
            value = value + right if operator == "+" else value - right

def _truncate_division(left: int, right: int) -> int:
    quotient = abs(left) // abs(right)
    return -quotient if (left < 0) != (right < 0) else quotient

def calculate_infix(exp: str) -> int:
    return _InfixExpressionParser(exp).parse_expression()
`,
      java: `class Solution {
    private static final class Parser {
        private final String expression;
        private int index;
        Parser(String expression) {
            this.expression = expression;
        }

        private void skipSpaces() {
            while (index < expression.length() && expression.charAt(index) == ' ') {
                index++;
            }
        }

        private long parseNumber() {
            skipSpaces();
            long value = 0;
            while (index < expression.length()) {
                char character = expression.charAt(index);
                if (character < '0' || character > '9') {
                    break;
                }
                value = value * 10 + character - '0';
                index++;
            }
            return value;
        }

        private long parseTerm() {
            long value = parseNumber();
            while (true) {
                skipSpaces();
                if (index == expression.length()) {
                    return value;
                }
                char operator = expression.charAt(index);
                if (operator != '*' && operator != '/') {
                    return value;
                }
                index++;
                long right = parseNumber();
                value = operator == '*' ? value * right : value / right;
            }
        }

        long parseExpression() {
            long value = parseTerm();
            while (true) {
                skipSpaces();
                if (index == expression.length()) {
                    return value;
                }
                char operator = expression.charAt(index);
                if (operator != '+' && operator != '-') {
                    return value;
                }
                index++;
                long right = parseTerm();
                value = operator == '+' ? value + right : value - right;
            }
        }
    }

    static long calculateInfix(String exp) {
        return new Parser(exp).parseExpression();
    }
}
`,
    },
  ],
  'prep-stacks-queues-find-moving-average-in-sliding': [
    {
      id: 'fixed-circular-buffer',
      label: 'Fixed circular buffer',
      goFile: 'fixed-circular-buffer.go',
      go: `type MovingAverage struct {
	values []int
	head   int
	count  int
	sum    float64
}

func NewMovingAverage(size int) *MovingAverage {
	return &MovingAverage{values: make([]int, size)}
}

func (m *MovingAverage) Next(val int) float64 {
	if len(m.values) == 0 {
		return 0
	}
	if m.count < len(m.values) {
		index := (m.head + m.count) % len(m.values)
		m.values[index] = val
		m.count++
	} else {
		m.sum -= float64(m.values[m.head])
		m.values[m.head] = val
		m.head = (m.head + 1) % len(m.values)
	}
	m.sum += float64(val)
	return m.sum / float64(m.count)
}

func findMovingAverageInSliding(size int) *MovingAverage {
	return NewMovingAverage(size)
}
`,
      python: `class MovingAverage:
    def __init__(self, size: int):
        self.values = [0] * size
        self.head = 0
        self.count = 0
        self.total = 0.0

    def next(self, val: int) -> float:
        if not self.values:
            return 0.0
        if self.count < len(self.values):
            index = (self.head + self.count) % len(self.values)
            self.values[index] = val
            self.count += 1
        else:
            self.total -= self.values[self.head]
            self.values[self.head] = val
            self.head = (self.head + 1) % len(self.values)
        self.total += val
        return self.total / self.count

def find_moving_average_in_sliding(size: int) -> MovingAverage:
    return MovingAverage(size)
`,
      java: `class Solution {
    static final class MovingAverage {
        private final long[] values;
        private int head;
        private int count;
        private double total;
        MovingAverage(int size) {
            values = new long[size];
        }

        double next(long value) {
            if (values.length == 0) {
                return 0;
            }
            if (count < values.length) {
                int index = (head + count) % values.length;
                values[index] = value;
                count++;
            } else {
                total -= values[head];
                values[head] = value;
                head = (head + 1) % values.length;
            }
            total += value;
            return total / count;
        }
    }

    static MovingAverage findMovingAverageInSliding(int size) {
        return new MovingAverage(size);
    }
}
`,
    },
  ],
  'prep-stacks-queues-implement-queue-with-max': [
    {
      id: 'linear-max-scan',
      label: 'Linear maximum scan',
      goFile: 'linear-max-scan.go',
      go: `type QueueWithMax struct {
	values []int
	head   int
}

func (q *QueueWithMax) Enqueue(val int) {
	q.values = append(q.values, val)
}

func (q *QueueWithMax) Dequeue() int {
	if q.head == len(q.values) {
		return 0
	}
	value := q.values[q.head]
	q.head++
	if q.head*2 >= len(q.values) {
		copy(q.values, q.values[q.head:])
		q.values = q.values[:len(q.values)-q.head]
		q.head = 0
	}
	return value
}

func (q *QueueWithMax) Max() int {
	if q.head == len(q.values) {
		return 0
	}
	best := q.values[q.head]
	for _, value := range q.values[q.head+1:] {
		if value > best {
			best = value
		}
	}
	return best
}

func implementQueueWithMax() *QueueWithMax {
	return &QueueWithMax{}
}
`,
      python: `from collections import deque

class QueueWithMax:
    def __init__(self):
        self.values = deque()

    def enqueue(self, val: int) -> None:
        self.values.append(val)

    def dequeue(self) -> int:
        return self.values.popleft() if self.values else 0

    def max(self) -> int:
        return max(self.values) if self.values else 0

def implement_queue_with_max() -> QueueWithMax:
    return QueueWithMax()
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    static final class QueueWithMax {
        private final Deque<Long> values = new ArrayDeque<>();
        void enqueue(long value) {
            values.addLast(value);
        }

        long dequeue() {
            return values.isEmpty() ? 0 : values.removeFirst();
        }

        long max() {
            if (values.isEmpty()) {
                return 0;
            }
            long best = values.peekFirst();
            for (long value : values) {
                best = Math.max(best, value);
            }
            return best;
        }
    }

    static QueueWithMax implementQueueWithMax() {
        return new QueueWithMax();
    }
}
`,
    },
  ],
  'prep-stacks-queues-implement-stack-with-min': [
    {
      id: 'parallel-minimum-stack',
      label: 'Parallel minimum stack',
      goFile: 'parallel-minimum-stack.go',
      go: `type MinStack struct {
	values   []int
	minimums []int
}

func (s *MinStack) Push(val int) {
	s.values = append(s.values, val)
	minimum := val
	if len(s.minimums) > 0 && s.minimums[len(s.minimums)-1] < minimum {
		minimum = s.minimums[len(s.minimums)-1]
	}
	s.minimums = append(s.minimums, minimum)
}

func (s *MinStack) Pop() int {
	if len(s.values) == 0 {
		return 0
	}
	last := len(s.values) - 1
	value := s.values[last]
	s.values = s.values[:last]
	s.minimums = s.minimums[:last]
	return value
}

func (s *MinStack) Min() int {
	if len(s.minimums) == 0 {
		return 0
	}
	return s.minimums[len(s.minimums)-1]
}

func implementStackWithMin() *MinStack {
	return &MinStack{}
}
`,
      python: `class MinStack:
    def __init__(self):
        self.values: list[int] = []
        self.minimums: list[int] = []

    def push(self, val: int) -> None:
        self.values.append(val)
        minimum = val if not self.minimums else min(val, self.minimums[-1])
        self.minimums.append(minimum)

    def pop(self) -> int:
        if not self.values:
            return 0
        self.minimums.pop()
        return self.values.pop()

    def min(self) -> int:
        return self.minimums[-1] if self.minimums else 0

def implement_stack_with_min() -> MinStack:
    return MinStack()
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static final class MinStack {
        private final List<Long> values = new ArrayList<>();
        private final List<Long> minimums = new ArrayList<>();
        void push(long value) {
            values.add(value);
            long minimum = minimums.isEmpty() ? value : Math.min(value, minimums.get(minimums.size() - 1));
            minimums.add(minimum);
        }

        long pop() {
            if (values.isEmpty()) {
                return 0;
            }
            minimums.remove(minimums.size() - 1);
            return values.remove(values.size() - 1);
        }

        long min() {
            return minimums.isEmpty() ? 0 : minimums.get(minimums.size() - 1);
        }
    }

    static MinStack implementStackWithMin() {
        return new MinStack();
    }
}
`,
    },
  ],
  'prep-stacks-queues-infix-to-postfix': [
    {
      id: 'recursive-descent-emission',
      label: 'Recursive-descent postfix emission',
      goFile: 'recursive-descent-emission.go',
      go: `type postfixExpressionParser struct {
	expression string
	index      int
}

func (p *postfixExpressionParser) skipSpaces() {
	for p.index < len(p.expression) && p.expression[p.index] == ' ' {
		p.index++
	}
}

func (p *postfixExpressionParser) parseFactor() string {
	p.skipSpaces()
	if p.index == len(p.expression) {
		return ""
	}
	token := p.expression[p.index]
	p.index++
	return string(token)
}

func (p *postfixExpressionParser) parseTerm() string {
	value := p.parseFactor()
	for {
		p.skipSpaces()
		if p.index == len(p.expression) || (p.expression[p.index] != '*' && p.expression[p.index] != '/') {
			return value
		}
		operator := p.expression[p.index]
		p.index++
		value += p.parseFactor() + string(operator)
	}
}

func (p *postfixExpressionParser) parseExpression() string {
	value := p.parseTerm()
	for {
		p.skipSpaces()
		if p.index == len(p.expression) || (p.expression[p.index] != '+' && p.expression[p.index] != '-') {
			return value
		}
		operator := p.expression[p.index]
		p.index++
		value += p.parseTerm() + string(operator)
	}
}

func infixToPostfix(exp string) string {
	parser := postfixExpressionParser{expression: exp}
	return parser.parseExpression()
}
`,
      python: `class _PostfixExpressionParser:
    def __init__(self, expression: str):
        self.expression = expression
        self.index = 0

    def _skip_spaces(self) -> None:
        while self.index < len(self.expression) and self.expression[self.index] == " ":
            self.index += 1

    def _factor(self) -> str:
        self._skip_spaces()
        if self.index == len(self.expression):
            return ""
        token = self.expression[self.index]
        self.index += 1
        return token

    def _term(self) -> str:
        value = self._factor()
        while True:
            self._skip_spaces()
            if self.index == len(self.expression) or self.expression[self.index] not in "*/":
                return value
            operator = self.expression[self.index]
            self.index += 1
            value += self._factor() + operator

    def expression_value(self) -> str:
        value = self._term()
        while True:
            self._skip_spaces()
            if self.index == len(self.expression) or self.expression[self.index] not in "+-":
                return value
            operator = self.expression[self.index]
            self.index += 1
            value += self._term() + operator

def infixToPostfix(exp: str) -> str:
    return _PostfixExpressionParser(exp).expression_value()
`,
      java: `class Solution {
    private static final class Parser {
        private final String expression;
        private int index;
        Parser(String expression) {
            this.expression = expression;
        }

        private void skipSpaces() {
            while (index < expression.length() && expression.charAt(index) == ' ') {
                index++;
            }
        }

        private String parseFactor() {
            skipSpaces();
            if (index == expression.length()) {
                return "";
            }
            return Character.toString(expression.charAt(index++));
        }

        private String parseTerm() {
            String value = parseFactor();
            while (true) {
                skipSpaces();
                if (index == expression.length()) {
                    return value;
                }
                char operator = expression.charAt(index);
                if (operator != '*' && operator != '/') {
                    return value;
                }
                index++;
                value += parseFactor() + operator;
            }
        }

        String parseExpression() {
            String value = parseTerm();
            while (true) {
                skipSpaces();
                if (index == expression.length()) {
                    return value;
                }
                char operator = expression.charAt(index);
                if (operator != '+' && operator != '-') {
                    return value;
                }
                index++;
                value += parseTerm() + operator;
            }
        }
    }

    static String infixToPostfix(String exp) {
        return new Parser(exp).parseExpression();
    }
}
`,
    },
  ],
  'prep-stacks-queues-prefix-to-postfix': [
    {
      id: 'recursive-prefix-parser',
      label: 'Recursive prefix parser',
      goFile: 'recursive-prefix-parser.go',
      go: `type prefixPostfixParser struct {
	expression string
	index      int
}

func (p *prefixPostfixParser) nextToken() byte {
	for p.index < len(p.expression) && p.expression[p.index] == ' ' {
		p.index++
	}
	token := p.expression[p.index]
	p.index++
	return token
}

func isPrefixOperator(token byte) bool {
	return token == '+' || token == '-' || token == '*' || token == '/'
}

func (p *prefixPostfixParser) parse() string {
	token := p.nextToken()
	if !isPrefixOperator(token) {
		return string(token)
	}
	left := p.parse()
	right := p.parse()
	return left + right + string(token)
}

func prefixToPostfix(exp string) string {
	parser := prefixPostfixParser{expression: exp}
	return parser.parse()
}
`,
      python: `def prefix_to_postfix(expression: str) -> str:
    index = 0
    operators = {"+", "-", "*", "/"}

    def next_token() -> str:
        nonlocal index
        while expression[index] == " ":
            index += 1
        token = expression[index]
        index += 1
        return token

    def parse() -> str:
        token = next_token()
        if token not in operators:
            return token
        left = parse()
        right = parse()
        return left + right + token
    return parse()
`,
      java: `class Solution {
    private String expression;
    private int index;
    private char nextToken() {
        while (expression.charAt(index) == ' ') {
            index++;
        }
        return expression.charAt(index++);
    }

    private String parse() {
        char token = nextToken();
        if (token != '+' && token != '-' && token != '*' && token != '/') {
            return String.valueOf(token);
        }
        String left = parse();
        String right = parse();
        return left + right + token;
    }

    String prefixToPostfix(String expression) {
        this.expression = expression;
        this.index = 0;
        return parse();
    }
}
`,
    },
  ],
  'prep-stacks-queues-simplify-path': [
    {
      id: 'manual-segment-scanner',
      label: 'Manual segment scanner',
      goFile: 'manual-segment-scanner.go',
      go: `import "strings"

func simplifyPath(path string) string {
	segments := []string{}
	start := 0
	for index := 0; index <= len(path); index++ {
		if index < len(path) && path[index] != '/' {
			continue
		}
		segment := path[start:index]
		start = index + 1
		if segment == "" || segment == "." {
			continue
		}
		if segment == ".." {
			if len(segments) > 0 {
				segments = segments[:len(segments)-1]
			}
			continue
		}
		segments = append(segments, segment)
	}
	var simplified strings.Builder
	simplified.WriteByte('/')
	for index, segment := range segments {
		if index > 0 {
			simplified.WriteByte('/')
		}
		simplified.WriteString(segment)
	}
	return simplified.String()
}
`,
      python: `def simplify_path(path: str) -> str:
    segments: list[str] = []
    characters: list[str] = []
    for character in path + "/":
        if character != "/":
            characters.append(character)
            continue
        segment = "".join(characters)
        characters.clear()
        if segment == "" or segment == ".":
            continue
        if segment == "..":
            if segments:
                segments.pop()
        else:
            segments.append(segment)
    return "/" + "/".join(segments)
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public String simplifyPath(String path) {
        Deque<String> segments = new ArrayDeque<>();
        StringBuilder segment = new StringBuilder();
        for (int index = 0; index <= path.length(); index++) {
            if (index < path.length() && path.charAt(index) != '/') {
                segment.append(path.charAt(index));
                continue;
            }
            String value = segment.toString();
            segment.setLength(0);
            if (value.isEmpty() || value.equals(".")) {
                continue;
            }
            if (value.equals("..")) {
                if (!segments.isEmpty()) {
                    segments.removeLast();
                }
            } else {
                segments.addLast(value);
            }
        }
        return "/" + String.join("/", segments);
    }
}
`,
    },
  ],
  'prep-stacks-queues-validate-parentheses': [
    {
      id: 'iterative-pair-elimination',
      label: 'Iterative pair elimination',
      goFile: 'iterative-pair-elimination.go',
      go: `import "strings"

func validateParentheses(str string) bool {
	var brackets strings.Builder
	for _, character := range str {
		if character == '(' || character == ')' ||
			character == '[' || character == ']' ||
			character == '{' || character == '}' {
			brackets.WriteRune(character)
		}
	}
	remaining := brackets.String()
	for {
		next := strings.ReplaceAll(remaining, "()", "")
		next = strings.ReplaceAll(next, "[]", "")
		next = strings.ReplaceAll(next, "{}", "")
		if next == remaining {
			return next == ""
		}
		remaining = next
	}
}
`,
      python: `def validate_parentheses(s: str) -> bool:
    remaining = "".join(character for character in s if character in "()[]{}")
    while True:
        reduced = remaining.replace("()", "").replace("[]", "").replace("{}", "")
        if reduced == remaining:
            return reduced == ""
        remaining = reduced
`,
      java: `class Solution {
    public boolean validateParentheses(String str) {
        StringBuilder brackets = new StringBuilder();
        for (int index = 0; index < str.length(); index++) {
            char character = str.charAt(index);
            if ("()[]{}".indexOf(character) >= 0) {
                brackets.append(character);
            }
        }
        String remaining = brackets.toString();
        while (true) {
            String reduced = remaining.replace("()", "").replace("[]", "").replace("{}", "");
            if (reduced.equals(remaining)) {
                return reduced.isEmpty();
            }
            remaining = reduced;
        }
    }
}
`,
    },
  ],
  'prep-math-basic-calculator-ii': [
    {
      id: 'running-term-accumulator',
      label: 'Running term accumulator',
      goFile: 'running-term-accumulator.go',
      go: `func calculate(s string) int {
	total := 0
	term := 0
	number := 0
	operation := byte('+')
	for index := 0; index <= len(s); index++ {
		if index < len(s) && s[index] == ' ' {
			continue
		}
		if index < len(s) && s[index] >= '0' && s[index] <= '9' {
			number = number*10 + int(s[index]-'0')
			continue
		}
		switch operation {
		case '+':
			total += term
			term = number
		case '-':
			total += term
			term = -number
		case '*':
			term *= number
		case '/':
			term /= number
		}
		number = 0
		if index < len(s) {
			operation = s[index]
		}
	}
	return total + term
}
`,
      python: `def _truncate_division(left: int, right: int) -> int:
    quotient = abs(left) // abs(right)
    return -quotient if (left < 0) != (right < 0) else quotient

def calculate(s: str) -> int:
    total = 0
    term = 0
    number = 0
    operation = "+"
    for index in range(len(s) + 1):
        if index < len(s) and s[index] == " ":
            continue
        if index < len(s) and s[index].isdigit():
            number = number * 10 + int(s[index])
            continue
        if operation == "+":
            total += term
            term = number
        elif operation == "-":
            total += term
            term = -number
        elif operation == "*":
            term *= number
        else:
            term = _truncate_division(term, number)
        number = 0
        if index < len(s):
            operation = s[index]
    return total + term
`,
      java: `class Solution {
    public long calculate(String s) {
        long total = 0;
        long term = 0;
        long number = 0;
        char operation = '+';
        for (int index = 0; index <= s.length(); index++) {
            if (index < s.length() && s.charAt(index) == ' ') {
                continue;
            }
            if (index < s.length() && Character.isDigit(s.charAt(index))) {
                number = number * 10 + s.charAt(index) - '0';
                continue;
            }
            switch (operation) {
                case '+':
                    total += term;
                    term = number;
                    break;
                case '-':
                    total += term;
                    term = -number;
                    break;
                case '*':
                    term *= number;
                    break;
                default:
                    term /= number;
                    break;
            }
            number = 0;
            if (index < s.length()) {
                operation = s.charAt(index);
            }
        }
        return total + term;
    }
}
`,
    },
  ],
  'prep-strings-minimum-remove-to-make-valid-parentheses': [
    {
      id: 'bidirectional-balance-filter',
      label: 'Bidirectional balance filter',
      goFile: 'bidirectional-balance-filter.go',
      go: `func minRemoveToMakeValid(s string) string {
	forward := make([]byte, 0, len(s))
	unmatchedOpen := 0
	for index := 0; index < len(s); index++ {
		character := s[index]
		if character == '(' {
			unmatchedOpen++
			forward = append(forward, character)
		} else if character == ')' {
			if unmatchedOpen == 0 {
				continue
			}
			unmatchedOpen--
			forward = append(forward, character)
		} else {
			forward = append(forward, character)
		}
	}
	reversed := make([]byte, 0, len(forward))
	for index := len(forward) - 1; index >= 0; index-- {
		character := forward[index]
		if character == '(' && unmatchedOpen > 0 {
			unmatchedOpen--
			continue
		}
		reversed = append(reversed, character)
	}
	for left, right := 0, len(reversed)-1; left < right; left, right = left+1, right-1 {
		reversed[left], reversed[right] = reversed[right], reversed[left]
	}
	return string(reversed)
}
`,
      python: `def min_remove_to_make_valid(s: str) -> str:
    forward: list[str] = []
    unmatched_open = 0
    for character in s:
        if character == "(":
            unmatched_open += 1
            forward.append(character)
        elif character == ")":
            if unmatched_open == 0:
                continue
            unmatched_open -= 1
            forward.append(character)
        else:
            forward.append(character)
    reversed_result: list[str] = []
    for character in reversed(forward):
        if character == "(" and unmatched_open > 0:
            unmatched_open -= 1
            continue
        reversed_result.append(character)
    return "".join(reversed(reversed_result))
`,
      java: `class Solution {
    public String minRemoveToMakeValid(String s) {
        StringBuilder forward = new StringBuilder();
        int unmatchedOpen = 0;
        for (int index = 0; index < s.length(); index++) {
            char character = s.charAt(index);
            if (character == '(') {
                unmatchedOpen++;
                forward.append(character);
            } else if (character == ')') {
                if (unmatchedOpen == 0) {
                    continue;
                }
                unmatchedOpen--;
                forward.append(character);
            } else {
                forward.append(character);
            }
        }
        StringBuilder reversed = new StringBuilder();
        for (int index = forward.length() - 1; index >= 0; index--) {
            char character = forward.charAt(index);
            if (character == '(' && unmatchedOpen > 0) {
                unmatchedOpen--;
                continue;
            }
            reversed.append(character);
        }
        return reversed.reverse().toString();
    }
}
`,
    },
  ],
};
