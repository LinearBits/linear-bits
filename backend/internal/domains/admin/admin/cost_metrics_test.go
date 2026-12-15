package admin

import (
	"strings"
	"testing"
)

func TestComputeCostsMarginUsesEveryDeclaredLine(t *testing.T) {
	env := costEnv{
		fixed:   costFixed{RailwayCents: 2000, LinodeCents: 1200, DomainsCents: 150, OtherCents: 50},
		resendK: 100, // $1 per thousand sends
		feeBps:  290,
		feeFix:  30,
	}
	// MRR $170 from 10 payers; 2,500 sends; $3.21 of AI.
	got := computeCosts(env, 17000, 10, 321.4, 2500, true)
	if !got.Available || len(got.Missing) != 0 {
		t.Fatalf("available=%v missing=%v", got.Available, got.Missing)
	}
	if got.FixedCents != 3400 {
		t.Fatalf("fixed = %d", got.FixedCents)
	}
	// 17000 * 290 / 10000 = 493 + 10 * 30 = 793.
	if got.Variable.StripeFeeCents != 793 {
		t.Fatalf("stripe fees = %d", got.Variable.StripeFeeCents)
	}
	if got.Variable.MailCents != 250 || got.Variable.OpenAICents != 321 {
		t.Fatalf("mail=%d openai=%d", got.Variable.MailCents, got.Variable.OpenAICents)
	}
	if got.VariableCents != 793+250+321 {
		t.Fatalf("variable = %d", got.VariableCents)
	}
	if want := int64(17000 - 3400 - (793 + 250 + 321)); got.MarginCents != want {
		t.Fatalf("margin = %d, want %d", got.MarginCents, want)
	}
	if got.Inputs.PayingActive != 10 || got.Inputs.SendsMTD != 2500 || !got.UsageAvailable {
		t.Fatalf("inputs %+v usage=%v", got.Inputs, got.UsageAvailable)
	}
}

func TestComputeCostsIsUnavailableUntilFixedCostsAreDeclared(t *testing.T) {
	env := costEnv{missing: []string{envRailwayMonthlyCents}, feeBps: 290, feeFix: 30}
	got := computeCosts(env, 17000, 10, 0, 0, true)
	if got.Available || got.MarginCents != 0 {
		t.Fatalf("a missing fixed line must not produce a margin: %+v", got)
	}
	if got.Variable.StripeFeeCents != 793 {
		t.Fatal("variable costs are still reported while unavailable")
	}
	if got.Missing[0] != envRailwayMonthlyCents {
		t.Fatalf("missing = %v", got.Missing)
	}
}

func TestReadCostEnvDefaultsAndValidation(t *testing.T) {
	for _, name := range []string{envRailwayMonthlyCents, envLinodeMonthlyCents, envDomainsMonthlyCents, envOtherFixedCents, envResendCentsPerK, envStripeFeeBps, envStripeFeeFixedCents} {
		t.Setenv(name, "")
	}
	env := readCostEnv()
	if len(env.missing) != 4 || env.feeBps != defaultStripeFeeBps || env.feeFix != defaultStripeFeeFixed {
		t.Fatalf("defaults %+v", env)
	}
	t.Setenv(envRailwayMonthlyCents, "2000")
	t.Setenv(envLinodeMonthlyCents, "-5")
	t.Setenv(envDomainsMonthlyCents, "abc")
	t.Setenv(envOtherFixedCents, "0")
	t.Setenv(envStripeFeeBps, "250")
	env = readCostEnv()
	if env.fixed.RailwayCents != 2000 || env.fixed.OtherCents != 0 || env.feeBps != 250 {
		t.Fatalf("parsed %+v", env)
	}
	if strings.Join(env.missing, ",") != envLinodeMonthlyCents+","+envDomainsMonthlyCents {
		t.Fatalf("invalid values must count as missing: %v", env.missing)
	}
}

func TestCostUsageQueryReadsBothLedgersInOneStatement(t *testing.T) {
	if strings.Contains(stripSQLComments(costUsageQuery), ";") {
		t.Fatal("cost usage must be one statement")
	}
	for _, table := range []string{"public.ai_usage_ledger", "public.mail_send_days"} {
		if !strings.Contains(costUsageQuery, table) {
			t.Fatalf("query lacks %s", table)
		}
	}
}

// The metrics handler must expose the block without adding a per-metric
// round trip to metrics.go (the ledger read lives in cost_metrics.go).
func TestMetricsHandlerExposesCosts(t *testing.T) {
	src := readMetricsSource(t)
	if !strings.Contains(src, `"costs":`) {
		t.Fatal("metrics payload lacks the costs block")
	}
}
