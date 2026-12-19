package learning

import (
	"math"
	"testing"
)

func TestClampNonNegInt32(t *testing.T) {
	tests := []struct {
		name string
		in   int
		want int32
	}{
		{name: "negative clamps to zero", in: -5, want: 0},
		{name: "zero stays zero", in: 0, want: 0},
		{name: "typical value", in: 42, want: 42},
		{name: "max int32 stays max", in: math.MaxInt32, want: math.MaxInt32},
		{name: "overflow clamps instead of wrapping negative", in: math.MaxInt32 + 1000, want: math.MaxInt32},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := clampNonNegInt32(tt.in); got != tt.want {
				t.Fatalf("clampNonNegInt32(%d) = %d, want %d", tt.in, got, tt.want)
			}
		})
	}
}
