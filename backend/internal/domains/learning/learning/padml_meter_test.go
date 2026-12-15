package learning

import (
	"testing"
	"time"
)

func TestPadMLProfileMeterCapsDailyRequests(t *testing.T) {
	var meter padMLProfileMeter
	const limit = 3
	for i := 0; i < limit; i++ {
		if !meter.consumeUpTo("owner", limit) {
			t.Fatalf("request %d should be allowed", i+1)
		}
	}
	if meter.consumeUpTo("owner", limit) {
		t.Fatal("expected daily pad-ML cap")
	}
	if !meter.consumeUpTo("other", limit) {
		t.Fatal("a different profile should have its own bucket")
	}
}

func TestPadMLProfileMeterDropsIdlePreviousDay(t *testing.T) {
	var meter padMLProfileMeter
	if !meter.consumeUpTo("owner", 1) {
		t.Fatal("first request should be allowed")
	}
	s := meter.meterState()
	s.mu.Lock()
	day := s.day
	s.scheduleResetLocked(day, time.Now().Add(10*time.Millisecond))
	s.mu.Unlock()

	deadline := time.Now().Add(2 * time.Second)
	for {
		s.mu.Lock()
		cleared := s.used == nil && s.day == "" && s.resetTimer == nil
		s.mu.Unlock()
		if cleared {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("meter retained the previous day's owners while idle")
		}
		time.Sleep(time.Millisecond)
	}
	if !meter.consumeUpTo("owner", 1) {
		t.Fatal("owner should receive a fresh daily budget after reset")
	}
}
