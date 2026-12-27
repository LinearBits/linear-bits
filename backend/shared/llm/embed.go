package llm

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/LinearBits/linear-bits/shared/config"
)

type embeddingRequest struct {
	Model string   `json:"model"`
	Input []string `json:"input"`
}

type embeddingResponse struct {
	Data []struct {
		Index     *int      `json:"index"`
		Embedding []float64 `json:"embedding"`
	} `json:"data"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
	Usage *usageBlock `json:"usage"`
}

// EmbeddingModel reports the configured model name used by Embed so persisted
// vectors remain traceable and can be rebuilt after a model change.
func (c *Client) EmbeddingModel() string {
	model := config.LoadOpenAI().EmbeddingModel
	if model == "" {
		model = defaultEmbeddingModel
	}
	return model
}

// Embed returns one embedding vector per input string via the OpenAI-compatible
// embeddings endpoint. Callers should treat an error as "semantic layer
// unavailable" and fall back to deterministic scoring.
func (c *Client) Embed(ctx context.Context, input []string) ([][]float64, error) {
	if !c.Enabled() {
		return nil, errNotConfigured()
	}
	if c.embeddingPath == "" {
		return nil, fmt.Errorf("embeddings not supported by %s", c.provider)
	}
	if len(input) == 0 {
		return nil, nil
	}
	if err := c.allow(ctx); err != nil {
		return nil, err
	}
	model := c.EmbeddingModel()
	body, err := json.Marshal(embeddingRequest{Model: model, Input: input})
	if err != nil {
		return nil, err
	}
	raw, err := c.doPost(ctx, c.baseURL+c.embeddingPath, body)
	if err != nil {
		return nil, err
	}
	var out embeddingResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	c.meterUsage(ctx, "embedding", model, out.Usage)
	if out.Error != nil && out.Error.Message != "" {
		return nil, fmt.Errorf("%s returned an error response", c.provider)
	}
	if len(out.Data) != len(input) {
		return nil, fmt.Errorf("%s: embedding count mismatch (got %d, want %d)", c.provider, len(out.Data), len(input))
	}
	vecs := make([][]float64, len(out.Data))
	indexed := out.Data[0].Index != nil
	dimensions := len(out.Data[0].Embedding)
	for i, d := range out.Data {
		if dimensions == 0 || len(d.Embedding) != dimensions {
			return nil, fmt.Errorf("%s: invalid embedding dimensions", c.provider)
		}
		if (d.Index != nil) != indexed {
			return nil, fmt.Errorf("%s: inconsistent embedding indices", c.provider)
		}
		if indexed {
			i = *d.Index
		}
		if i < 0 || i >= len(vecs) || vecs[i] != nil {
			return nil, fmt.Errorf("%s: invalid embedding index %d", c.provider, i)
		}
		vecs[i] = d.Embedding
	}
	return vecs, nil
}
