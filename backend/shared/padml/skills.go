package padml

import "context"

// SkillHit is one skill span from /predict/skills.
type SkillHit struct {
	Name  string `json:"name"`
	Start int    `json:"start"`
	End   int    `json:"end"`
}

// PredictSkills calls POST /predict/skills.
func (c *Client) PredictSkills(ctx context.Context, text string) ([]SkillHit, error) {
	var out struct {
		Skills []SkillHit `json:"skills"`
		Engine string     `json:"engine"`
	}
	if err := c.predict(ctx, "skills", map[string]any{"text": text}, &out); err != nil {
		return nil, err
	}
	return out.Skills, nil
}
