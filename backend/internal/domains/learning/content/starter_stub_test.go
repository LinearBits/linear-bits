package content

import (
	"strings"
	"testing"
)

func TestStarterStubForStripsReferenceBodies(t *testing.T) {
	t.Run("go keeps signature and public structs without answer body", func(t *testing.T) {
		src := `package main

type Pair struct {
	Key int
	Val string
}

func twoSum(nums []int, target int) []int {
	seen := map[int]int{}
	for i, n := range nums {
		if j, ok := seen[target-n]; ok {
			return []int{j, i}
		}
		seen[n] = i
	}
	return nil
}

func helperPair(p Pair) int {
	return p.Key
}`
		got := starterStubFor(src, "go")
		if !strings.Contains(got, "func twoSum(nums []int, target int) []int {") {
			t.Fatalf("missing signature in %q", got)
		}
		if !strings.Contains(got, "type Pair struct") {
			t.Fatalf("missing referenced struct in %q", got)
		}
		if strings.Contains(got, "seen[target-n]") {
			t.Fatalf("leaked solution body in %q", got)
		}
	})

	t.Run("python keeps class methods and strips body", func(t *testing.T) {
		src := `class Solution:
    def __init__(self, k: int) -> None:
        self.k = k

    def solve(self, nums: List[int]) -> int:
        return sum(nums) + self.k`
		got := starterStubFor(src, "python")
		if !strings.Contains(got, "def solve(self, nums: List[int]) -> int:") {
			t.Fatalf("missing python method in %q", got)
		}
		if strings.Contains(got, "sum(nums)") {
			t.Fatalf("leaked python body in %q", got)
		}
	})

	t.Run("java keeps class method and strips body", func(t *testing.T) {
		src := `class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> map = new HashMap<>();
        return new int[]{};
    }
}`
		got := starterStubFor(src, "java")
		if !strings.Contains(got, "public int[] twoSum(int[] nums, int target) {") {
			t.Fatalf("missing java signature in %q", got)
		}
		if strings.Contains(got, "new HashMap") {
			t.Fatalf("leaked java body in %q", got)
		}
	})

	t.Run("javascript and typescript", func(t *testing.T) {
		js := `function twoSum(nums, target) { return [0, 1]; }`
		if got := starterStubFor(js, "javascript"); !strings.Contains(got, "function twoSum(nums, target) {") || strings.Contains(got, "[0, 1]") {
			t.Fatalf("unexpected js starter: %q", got)
		}
		ts := `function twoSum(nums: number[], target: number): number[] { return [0, 1]; }`
		if got := starterStubFor(ts, "typescript"); !strings.Contains(got, "let result: any;") || strings.Contains(got, "[0, 1]") {
			t.Fatalf("unexpected ts starter: %q", got)
		}
	})
}

func TestContainsIdentifierAndJavaIdentifierBoundarySemantics(t *testing.T) {
	goCases := []struct {
		text  string
		ident string
		want  bool
	}{
		{"foo", "foo", true},
		{"fooBar", "foo", false},
		{"myFoo", "Foo", false},
		{"_foo", "foo", false},
		{"foo_", "foo", false},
		{"foo2", "foo", false},
		{"$foo", "foo", true}, // '$' is not a Go identifier char, matching \bfoo\b
		{"foo$", "foo", true},
		{"func solve(myfoo int, foo *Node) error", "foo", true},
		{"func solve(myFoo int, FooBar int, Foo int)", "Foo", true},
		{"aaab, aa", "aa", true}, // overlapping substring failure followed by valid match
		{"", "foo", false},
		{"foo", "", false},
	}
	for _, tc := range goCases {
		if got := containsIdentifier(tc.text, tc.ident); got != tc.want {
			t.Errorf("containsIdentifier(%q, %q) = %v, want %v", tc.text, tc.ident, got, tc.want)
		}
	}

	javaCases := []struct {
		text  string
		ident string
		want  bool
	}{
		{"foo", "foo", true},
		{"fooBar", "foo", false},
		{"myFoo", "Foo", false},
		{"_foo", "foo", false},
		{"foo_", "foo", false},
		{"$foo", "foo", false}, // '$' IS a Java identifier char
		{"foo$", "foo", false},
		{"$foo", "$foo", true},
		{"foo$", "foo$", true},
		{"a$foo", "$foo", false},
		{"List<$foo> items", "$foo", true},
		{"void run(myfoo a, foo$ b, foo c)", "foo", true},
		{"void run(myFoo a, $Foo b, Foo$ c, List<Foo> d)", "Foo", true},
		{"aaab, aa", "aa", true},
		{"", "foo", false},
		{"foo", "", false},
	}
	for _, tc := range javaCases {
		if got := containsJavaIdentifier(tc.text, tc.ident); got != tc.want {
			t.Errorf("containsJavaIdentifier(%q, %q) = %v, want %v", tc.text, tc.ident, got, tc.want)
		}
	}

	if allocs := testing.AllocsPerRun(100, func() {
		_ = containsIdentifier("func solve(myFoo int, Foo Pair) []Foo", "Foo")
		_ = containsJavaIdentifier("public List<Foo> solve(myFoo x, $Foo y, Foo z)", "Foo")
	}); allocs != 0 {
		t.Fatalf("expected 0 allocations in identifier scanners, got %v", allocs)
	}
}
