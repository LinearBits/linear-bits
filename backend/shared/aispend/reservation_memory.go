package aispend

import (
	"context"
	"errors"
	"time"
)

func (m *MemoryLedger) Reserve(_ context.Context, u Usage, cost float64, ceiling int64, at time.Time) (int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail != nil {
		return 0, m.fail
	}
	month := monthStart(at)
	var spent float64
	for _, row := range m.rows {
		if !row.at.Before(month) && row.at.Before(month.AddDate(0, 1, 0)) {
			spent += row.cost
		}
	}
	if ceiling > 0 && spent+cost > float64(ceiling) {
		return 0, ErrSpendCeiling
	}
	m.rows = append(m.rows, memoryRow{at: at, cost: cost, u: u, status: "reserved"})
	return int64(len(m.rows)), nil
}

func (m *MemoryLedger) Settle(_ context.Context, id int64, u Usage, cost float64, known bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail != nil {
		return m.fail
	}
	if id < 1 || id > int64(len(m.rows)) {
		return errors.New("reservation not found")
	}
	row := &m.rows[id-1]
	if row.status == "recorded" {
		return nil
	}
	if !known {
		row.status = "uncertain"
		return nil
	}
	row.u, row.cost, row.status = u, cost, "recorded"
	return nil
}
