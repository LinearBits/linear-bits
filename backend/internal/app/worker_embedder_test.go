package app

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/shared/llm"
)

func TestContentEmbeddingProviderRequiresConfiguredKey(t *testing.T) {
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("LINEAR_ML_PAD_BASE_URL", "http://python-gateway.invalid/pad")

	if meteredOpenAIClient(nil, "embeddings").Enabled() {
		t.Fatal("the Python gateway must not enable hosted embeddings")
	}
}

func TestJobsHostedEmbeddingsRequireOptInWhenReplacingPad(t *testing.T) {
	client := llm.NewClientWithKey("test-key")
	for _, tc := range []struct {
		name string
		mode string
		pad  bool
		want bool
	}{
		{"previously local", "auto", true, false},
		{"existing hosted", "auto", false, true},
		{"explicit hosted", "true", true, true},
		{"explicit disable", "false", false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			configured := jobsAIWithEmbeddingMode(client, tc.mode, tc.pad)
			if !configured.Enabled() || configured.SupportsEmbeddings() != tc.want {
				t.Fatalf("chat enabled = %v, embeddings supported = %v", configured.Enabled(), configured.SupportsEmbeddings())
			}
			if !tc.want {
				if _, err := configured.Embed(context.Background(), []string{"Go"}); err == nil {
					t.Fatal("disabled Jobs embeddings succeeded")
				}
			}
		})
	}
}
