package app

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
)

// mlAnomalySource narrows learning's anomaly scanner to the opsalert worker's
// AnomalySource, so neither package imports the other.
type mlAnomalySource struct{ scanner *learning.MLAnomalyScanner }

func (s mlAnomalySource) ScanDay(ctx context.Context, day time.Time) (opsalert.AnomalyScan, error) {
	scan, err := s.scanner.ScanDay(ctx, day)
	if err != nil {
		return opsalert.AnomalyScan{}, err
	}
	out := opsalert.AnomalyScan{Scored: scan.Scored, Failed: scan.Failed}
	for _, f := range scan.Findings {
		out.Findings = append(out.Findings, opsalert.MetricAnomaly{
			Metric: f.Metric, Day: f.Day, Value: f.Value, Expected: f.Expected, Z: f.Z, Direction: f.Direction,
		})
	}
	return out, nil
}
