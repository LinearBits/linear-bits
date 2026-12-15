package safe

import (
	"bytes"
	"context"
	"errors"
	"io"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestGoRecoversPanicAndNotifiesHandler(t *testing.T) {
	t.Cleanup(func() { SetPanicHandler(nil) })

	done := make(chan struct{})
	var gotName string
	var gotVal any
	var gotStack []byte
	SetPanicHandler(func(_ context.Context, name string, recovered any, stack []byte) {
		gotName = name
		gotVal = recovered
		gotStack = stack
		close(done)
	})

	Go(context.Background(), "test.worker", func(context.Context) {
		panic("boom")
	})

	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("panic handler was not invoked")
	}
	if gotName != "test.worker" {
		t.Fatalf("got name %q, want test.worker", gotName)
	}
	if gotVal != "boom" {
		t.Fatalf("got panic %v, want boom", gotVal)
	}
	if len(gotStack) == 0 {
		t.Fatal("expected non-empty stack trace")
	}
}

func TestGoWGCompletesOnPanic(t *testing.T) {
	t.Cleanup(func() { SetPanicHandler(nil) })
	var called atomic.Bool
	SetPanicHandler(func(context.Context, string, any, []byte) {
		called.Store(true)
	})

	var wg sync.WaitGroup
	GoWG(context.Background(), &wg, "wg.worker", func(context.Context) {
		panic("wg boom")
	})
	wg.Wait()
	if !called.Load() {
		t.Fatal("expected panic handler to be called")
	}
}

func TestSleepContextCancelsImmediately(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	start := time.Now()
	err := SleepContext(ctx, 5*time.Second)
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want context.Canceled", err)
	}
	if elapsed := time.Since(start); elapsed > 200*time.Millisecond {
		t.Fatalf("SleepContext took %v after cancel", elapsed)
	}
}

func TestSleepContextCompletes(t *testing.T) {
	if err := SleepContext(context.Background(), 5*time.Millisecond); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestSleepOrDoneStopsOnDoneChannel(t *testing.T) {
	done := make(chan struct{})
	close(done)
	if SleepOrDone(context.Background(), done, 5*time.Second) {
		t.Fatal("expected SleepOrDone to return false when done is closed")
	}
}

type boundedReader struct {
	r      io.Reader
	readN  int64
	closed bool
}

func (b *boundedReader) Read(p []byte) (int, error) {
	n, err := b.r.Read(p)
	b.readN += int64(n)
	return n, err
}

func (b *boundedReader) Close() error {
	b.closed = true
	return nil
}

func TestDrainAndCloseBoundsReads(t *testing.T) {
	rc := &boundedReader{r: bytes.NewReader(make([]byte, 1024))}
	if err := DrainAndClose(rc, 64); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !rc.closed {
		t.Fatal("expected Close to be called")
	}
	if rc.readN != 64 {
		t.Fatalf("read %d bytes, want 64", rc.readN)
	}
}
