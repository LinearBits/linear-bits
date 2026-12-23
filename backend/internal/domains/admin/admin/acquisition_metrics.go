package admin

import (
	"context"
	"time"
)

type cohortMetric struct {
	Eligible int     `json:"eligible"`
	Retained int     `json:"retained"`
	Rate     float64 `json:"rate"`
}

type conversionMetric struct {
	Eligible  int     `json:"eligible"`
	Converted int     `json:"converted"`
	Rate      float64 `json:"rate"`
}

type activityDaysDistribution struct {
	One         int `json:"one"`
	Two         int `json:"two"`
	ThreeToFive int `json:"threeToFive"`
	SixToTen    int `json:"sixToTen"`
	ElevenPlus  int `json:"elevenPlus"`
}

type acquisitionMetrics struct {
	WindowDays   int                      `json:"windowDays"`
	Activated    int                      `json:"activated"`
	ActivityDays activityDaysDistribution `json:"activityDays"`
	D1           cohortMetric             `json:"d1"`
	D7           cohortMetric             `json:"d7"`
	D30          cohortMetric             `json:"d30"`
	FreeToPro    conversionMetric         `json:"freeToPro"`
	PaidD30      cohortMetric             `json:"paidD30"`
}

func metricRate(numerator, denominator int) float64 {
	if denominator <= 0 {
		return 0
	}
	return float64(numerator) / float64(denominator)
}

func (h *Handler) acquisitionMetrics(ctx context.Context) (*acquisitionMetrics, error) {
	cached, err := acquisitionMetricsCache.get("", analyticsMetricsTTL, func() (acquisitionMetrics, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 20*time.Second)
		defer cancel()
		fresh, err := h.queryAcquisitionMetrics(loadCtx)
		if err != nil {
			return acquisitionMetrics{}, err
		}
		return *fresh, nil
	})
	if err != nil {
		return nil, err
	}
	return &cached, nil
}

func (h *Handler) queryAcquisitionMetrics(ctx context.Context) (*acquisitionMetrics, error) {
	if h.h1.Profiles == nil || h.h1.Auth == nil || h.h1.Billing == nil {
		return nil, errH1PortsUnavailable
	}
	if h.h2.Learning == nil {
		return nil, errH2PortsUnavailable
	}
	out := acquisitionMetrics{WindowDays: 90}
	now := time.Now().UTC()
	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return nil, err
	}
	earliestID, err := h.h1.Auth.EarliestIdentityCreatedAtMap(ctx)
	if err != nil {
		return nil, err
	}
	var memberIDs []string
	var memberCreated []time.Time
	for _, p := range profiles {
		if p.IsAnonymous || p.IsTest {
			continue
		}
		created := p.CreatedAt
		if p.RegisteredAt != nil {
			created = *p.RegisteredAt
		} else if idAt, ok := earliestID[p.ID]; ok {
			created = idAt
		}
		memberIDs = append(memberIDs, p.ID)
		memberCreated = append(memberCreated, created)
	}
	if len(memberIDs) == 0 {
		return &out, nil
	}
	proTimes, err := h.h1.Billing.ProEventTimesByProfiles(ctx, memberIDs)
	if err != nil {
		return nil, err
	}
	cohortRows, err := h.h2.Learning.QueryAcquisitionCohorts(ctx, memberIDs, memberCreated)
	if err != nil {
		return nil, err
	}
	for _, r := range cohortRows {
		pid := r.ProfileID
		actAt := r.ActivatedAt
		r1, r7, r30 := r.RetainedD1, r.RetainedD7, r.RetainedD30
		out.Activated++
		if !actAt.After(now.AddDate(0, 0, -2)) {
			out.D1.Eligible++
			if r1 {
				out.D1.Retained++
			}
		}
		if !actAt.After(now.AddDate(0, 0, -8)) {
			out.D7.Eligible++
			if r7 {
				out.D7.Retained++
			}
		}
		if !actAt.After(now.AddDate(0, 0, -31)) {
			out.D30.Eligible++
			if r30 {
				out.D30.Retained++
			}
		}
		ts := proTimes[pid]
		hadBefore, hadAfter := false, false
		for _, t := range ts {
			if !t.After(actAt) {
				hadBefore = true
			}
			if !t.Before(actAt) {
				hadAfter = true
			}
		}
		if !hadBefore {
			out.FreeToPro.Eligible++
			if hadAfter {
				out.FreeToPro.Converted++
			}
		}
	}

	var fpIDs []string
	var fpTimes []time.Time
	for _, id := range memberIDs {
		ts := proTimes[id]
		if len(ts) == 0 {
			continue
		}
		first := ts[0]
		if !first.Before(now.AddDate(0, 0, -90)) && !first.After(now.AddDate(0, 0, -31)) {
			fpIDs = append(fpIDs, id)
			fpTimes = append(fpTimes, first)
		}
	}
	if len(fpIDs) > 0 {
		out.PaidD30.Eligible, out.PaidD30.Retained, err = h.h2.Learning.QueryAcquisitionPaidD30(ctx, fpIDs, fpTimes)
		if err != nil {
			return nil, err
		}
	}

	out.ActivityDays.One, out.ActivityDays.Two, out.ActivityDays.ThreeToFive,
		out.ActivityDays.SixToTen, out.ActivityDays.ElevenPlus, err = h.h2.Learning.QueryAcquisitionActivityDays(ctx, memberIDs)
	if err != nil {
		return nil, err
	}
	out.D1.Rate = metricRate(out.D1.Retained, out.D1.Eligible)
	out.D7.Rate = metricRate(out.D7.Retained, out.D7.Eligible)
	out.D30.Rate = metricRate(out.D30.Retained, out.D30.Eligible)
	out.FreeToPro.Rate = metricRate(out.FreeToPro.Converted, out.FreeToPro.Eligible)
	out.PaidD30.Rate = metricRate(out.PaidD30.Retained, out.PaidD30.Eligible)
	return &out, nil
}
