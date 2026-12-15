package padml

import (
	"encoding/json"
	"errors"
)

// ErrCapabilityRetired marks operations that depended on local models.
var ErrCapabilityRetired = errors.New("padml: local model capability retired")

// SupportsCapability lists operations that can run without local models.
func SupportsCapability(module string) bool {
	switch module {
	case "anomaly", "codelang", "education", "feedback_triage", "fsrs", "jobdigest",
		"neardup", "plan_pacing", "roles", "sentiment", "skills", "study_time":
		return true
	default:
		return false
	}
}

// retiredRequest refuses a supported operation's request shape that still
// needs a retired model: near-duplicate text scoring relied on embeddings.
func retiredRequest(module string, body []byte) error {
	if module != "neardup" {
		return nil
	}
	var request struct {
		Text json.RawMessage `json:"text"`
	}
	if err := json.Unmarshal(body, &request); err != nil {
		return err
	}
	if request.Text != nil {
		return ErrCapabilityRetired
	}
	return nil
}
