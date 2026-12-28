package app

import (
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

func TestOpenJobsSubsystemWithoutRegisteredProvider(t *testing.T) {
	restore := jobcontract.SwapProviderForTest(nil)
	defer restore()

	t.Run("auto mode degrades gracefully when no provider is compiled", func(t *testing.T) {
		b, err := openJobsSubsystem(nil, config.Config{JobsEnabledMode: "auto"}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b == nil || b.Mounted() {
			t.Fatalf("bridge = %+v, want unmounted bridge", b)
		}
	})

	t.Run("true mode fails closed with ErrNotCompiled", func(t *testing.T) {
		b, err := openJobsSubsystem(nil, config.Config{JobsEnabledMode: "true"}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
		if !errors.Is(err, jobcontract.ErrNotCompiled) {
			t.Fatalf("err = %v, want jobcontract.ErrNotCompiled", err)
		}
		if b != nil {
			t.Fatalf("bridge = %+v, want nil", b)
		}
	})

	t.Run("false mode stays off without error", func(t *testing.T) {
		b, err := openJobsSubsystem(nil, config.Config{JobsEnabledMode: "false"}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b == nil || b.Mounted() {
			t.Fatalf("bridge = %+v, want unmounted bridge", b)
		}
	})
}

func TestJobsFileStoreAdapter_CanReleaseDatabaseCopy(t *testing.T) {
	t.Parallel()

	local := storage.NewLocalStorage(t.TempDir(), "/uploads", "")
	s3Store := &storage.S3Storage{}

	tests := []struct {
		name  string
		store storage.Storage
		want  bool
	}{
		{name: "nil store", store: nil, want: false},
		{name: "local store", store: local, want: false},
		{name: "s3 store", store: s3Store, want: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			adapter := jobsFileStoreAdapter{store: tt.store}
			if got := adapter.CanReleaseDatabaseCopy(); got != tt.want {
				t.Fatalf("CanReleaseDatabaseCopy() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestJobsProfileLookupPortHidesTxMethods(t *testing.T) {
	t.Parallel()
	var port jobcontract.ProfileLookupPort = jobsProfileLookupPortAdapter{}
	if _, ok := port.(jobcontract.ProfileLookup); ok {
		t.Fatal("separate-DB ProfileLookupPort must not expose same-DB LockProfileSummaryTx")
	}
	var filePort jobcontract.UserFileStorePort = jobsUserFileStorePortAdapter{}
	if _, ok := filePort.(jobcontract.UserFileStore); ok {
		t.Fatal("separate-DB UserFileStorePort must not expose same-DB *Tx methods")
	}
}
