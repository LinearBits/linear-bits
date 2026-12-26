package storage

import "testing"

func TestIsDurable(t *testing.T) {
	t.Parallel()

	local := NewLocalStorage(t.TempDir(), "/uploads", "")
	s3Store := &S3Storage{}

	tests := []struct {
		name  string
		store any
		want  bool
	}{
		{name: "nil store", store: nil, want: false},
		{name: "local disk store", store: local, want: false},
		{name: "s3 store", store: s3Store, want: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := IsDurable(tt.store); got != tt.want {
				t.Fatalf("IsDurable(%T) = %v, want %v", tt.store, got, tt.want)
			}
		})
	}
}
