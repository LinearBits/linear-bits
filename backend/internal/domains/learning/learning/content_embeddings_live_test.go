package learning

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/padml"
)

func TestLivePadSkillExtraction(t *testing.T) {
	if os.Getenv("LINEAR_ML_PAD_LIVE") != "1" {
		t.Skip("set LINEAR_ML_PAD_LIVE=1 to use a running Python gateway")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	client := padml.New(padml.ConfigFromEnv())
	hits, err := client.PredictSkills(ctx, "Python and Go software engineering")
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) < 2 {
		t.Fatalf("expected both skills, got %+v", hits)
	}
}
