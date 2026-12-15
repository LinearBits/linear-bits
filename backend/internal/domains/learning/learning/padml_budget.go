package learning

import (
	"sync"
	"time"
)

// padMLProfileMeter is a per-profile daily cap on optional pad-ML HTTP calls,
// so a single account cannot fan out to the ML service without bound. The
// meter is process-local (pad has no Redis). The midnight timer holds state
// separately so it does not retain an old Handler.
type padMLProfileMeter struct {
	once  sync.Once
	state *padMLMeterState
}

type padMLMeterState struct {
	mu         sync.Mutex
	day        string
	used       map[string]int
	resetTimer *time.Timer
	resetGen   uint64
}

func (m *padMLProfileMeter) meterState() *padMLMeterState {
	m.once.Do(func() { m.state = &padMLMeterState{} })
	return m.state
}

func (s *padMLMeterState) scheduleResetLocked(day string, at time.Time) {
	s.resetGen++
	gen := s.resetGen
	if s.resetTimer != nil {
		s.resetTimer.Stop()
	}
	s.resetTimer = time.AfterFunc(max(time.Until(at), time.Millisecond), func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.resetGen != gen {
			return
		}
		s.resetTimer = nil
		if s.day == day {
			s.used = nil
			s.day = ""
		}
	})
}

// Model insights and code tools are cheap, small-payload predictions that a
// dashboard or problem page can ask for several at a time.
const maxMLGatewayRequestsPerProfileDay = 240

func (m *padMLProfileMeter) consumeUpTo(ownerID string, limit int) bool {
	if ownerID == "" {
		return false
	}
	now := time.Now().UTC()
	day := now.Format("2006-01-02")
	s := m.meterState()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.used == nil || s.day != day {
		s.day = day
		s.used = map[string]int{}
		s.scheduleResetLocked(day, now.Truncate(24*time.Hour).Add(24*time.Hour))
	}
	if s.used[ownerID] >= limit {
		return false
	}
	s.used[ownerID]++
	return true
}
