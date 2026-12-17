package content

import (
	"encoding/json"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/contentmodel"
)

func init() {
	contentmodel.RegisterPublicLessonBody(PublicLessonBody)
}

// stripQuizAnswerKeys clears isCorrect on every choice so public JSON cannot
// leak answer keys. With omitempty on IsCorrect, false values are omitted.
func stripQuizAnswerKeys(quiz []ContentQuestion) {
	for qi := range quiz {
		stripChoiceAnswerKeys(quiz[qi].Choices)
	}
}

func stripChoiceAnswerKeys(choices []ContentChoice) {
	for i := range choices {
		choices[i].IsCorrect = false
	}
}

// redactItemLessonBodyForPublic strips answer keys from a quiz item's raw
// lessonBody and lists each question's choices the way the checkpoint endpoint
// does (same ids, same order). The item endpoint ships the whole body, so
// without this the checkpoint endpoint's redaction is one extra fetch away from
// being pointless: removing isCorrect is not enough when the authored order,
// which puts the right answer first, is still readable from the choices.
//
// Keys are matched the way checkpointFromItem reads them: encoding/json folds
// case, so "Choices" and "Correct" are a valid checkpoint the grader keys, and
// the redaction has to find them under every spelling it accepts.
func redactItemLessonBodyForPublic(item *ContentItem, viewerID string) {
	if item == nil || item.Kind != "quiz" || len(item.LessonBody) == 0 {
		return
	}
	var payload map[string]any
	if err := json.Unmarshal(item.LessonBody, &payload); err != nil {
		// A body we cannot parse is a body we cannot prove is key-free, so drop
		// it rather than ship it.
		item.LessonBody = nil
		return
	}
	bodyVersion, _ := jsonField(payload, "contentVersion").(string)
	authoredKind, _ := jsonField(payload, "questKind").(string)
	questKind := checkpointQuestKind(item.ID, authoredKind)
	version := checkpointServedVersion(authoredCheckpointVersion(
		strings.TrimSpace(item.ContentVersion), strings.TrimSpace(bodyVersion),
	), questKind)
	checkpoint, checkpointOK := checkpointFromItem(item)
	for _, questionsKey := range jsonFieldKeys(payload, "questions") {
		questions, _ := payload[questionsKey].([]any)
		if checkpointOK && len(checkpoint.Questions) == len(questions) {
			ordered := make([]any, len(questions))
			for position, index := range checkpointQuestionOrder(checkpoint, viewerID) {
				question, ok := questions[index].(map[string]any)
				if !ok {
					ordered[position] = questions[index]
					continue
				}
				question["sortOrder"] = position
				ordered[position] = question
			}
			questions = ordered
			payload[questionsKey] = ordered
		}
		for _, q := range questions {
			question, ok := q.(map[string]any)
			if !ok {
				continue
			}
			deleteJSONFields(question, "correctChoiceId", "correctIndex", "answer")
			questionID, _ := jsonField(question, "id").(string)
			for _, choicesKey := range jsonFieldKeys(question, "choices") {
				if listed, ok := publicChoiceList(item.ID, version, strings.TrimSpace(questionID), question[choicesKey]); ok {
					question[choicesKey] = listed
				}
			}
		}
	}
	redacted, err := json.Marshal(payload)
	if err != nil {
		item.LessonBody = nil
		return
	}
	item.LessonBody = redacted
}

// publicChoiceList strips the answer key from one question's choices and lists
// them under the ids and in the order the checkpoint endpoint serves. ok is
// false when the list is not all choice objects: there is nothing to derive ids
// from, but every choice object has still lost its answer key.
func publicChoiceList(itemID, version, questionID string, raw any) ([]any, bool) {
	choices, _ := raw.([]any)
	if len(choices) == 0 {
		return nil, false
	}
	objects := make([]map[string]any, 0, len(choices))
	for _, c := range choices {
		choice, ok := c.(map[string]any)
		if !ok {
			continue
		}
		deleteJSONFields(choice, "isCorrect", "is_correct", "correct")
		objects = append(objects, choice)
	}
	if len(objects) != len(choices) {
		return nil, false
	}
	labels := make([]string, len(objects))
	explicitIDs := make([]string, len(objects))
	for i, choice := range objects {
		label, _ := jsonField(choice, "label").(string)
		labels[i] = strings.TrimSpace(label)
		id, _ := jsonField(choice, "id").(string)
		explicitIDs[i] = strings.TrimSpace(id)
	}
	arranged := arrangeChoices(itemID, version, questionID, explicitIDs, labels)
	listed := make([]any, len(objects))
	for pos, ci := range arranged.Order {
		choice := objects[ci]
		// Served under "id" exactly as the grader keys it, whatever spelling
		// or padding the author used.
		deleteJSONFields(choice, "id")
		choice["id"] = arranged.IDs[ci]
		for _, key := range jsonFieldKeys(choice, "sortOrder") {
			// An authored sortOrder is the authored slot under another name.
			choice[key] = pos
		}
		listed[pos] = choice
	}
	return listed, true
}

// jsonFieldKeys lists the keys of m that encoding/json decodes into a struct
// field named name: the exact spelling and every case-folded one, sorted.
func jsonFieldKeys(m map[string]any, name string) []string {
	var keys []string
	for key := range m {
		if strings.EqualFold(key, name) {
			keys = append(keys, key)
		}
	}
	slices.Sort(keys)
	return keys
}

// jsonField is the value of field name in m, preferring the exact spelling.
func jsonField(m map[string]any, name string) any {
	if v, ok := m[name]; ok {
		return v
	}
	if keys := jsonFieldKeys(m, name); len(keys) > 0 {
		return m[keys[0]]
	}
	return nil
}

// deleteJSONFields removes every spelling of the named fields from m.
func deleteJSONFields(m map[string]any, names ...string) {
	for key := range m {
		for _, name := range names {
			if strings.EqualFold(key, name) {
				delete(m, key)
				break
			}
		}
	}
}

// PublicLessonBody is the lessonBody a learner is served for item: quiz answer
// keys and authored choice order removed, every other kind untouched. item is
// not modified.
func PublicLessonBody(item *ContentItem) json.RawMessage {
	if item == nil {
		return nil
	}
	cp := *item
	redactItemLessonBodyForPublic(&cp, "")
	return cp.LessonBody
}

// redactProblemForPublic removes quiz answer keys and replaces full solution
// implementations with non-secret metadata and starter stubs on public problem
// payloads. Callers needing solution code must use GET /problems/{id}/solutions,
// which records the solution view for certification integrity.
func redactProblemForPublic(p *ContentProblem) {
	if p == nil {
		return
	}
	stripQuizAnswerKeys(p.Quiz)
	if p.Locked {
		p.Solutions = nil
		p.SolutionMeta = nil
		return
	}
	if len(p.Solutions) > 0 {
		meta := make([]ContentSolutionMeta, 0, len(p.Solutions))
		for _, sol := range p.Solutions {
			meta = append(meta, ContentSolutionMeta{
				ID:                    sol.ID,
				Language:              sol.Language,
				File:                  sol.File,
				StarterCode:           starterStubFor(sol.Code, sol.Language),
				IsPrimary:             sol.IsPrimary,
				SortOrder:             sol.SortOrder,
				MethodSummary:         sol.MethodSummary,
				MethodTimeComplexity:  sol.MethodTimeComplexity,
				MethodSpaceComplexity: sol.MethodSpaceComplexity,
				ApproachID:            sol.ApproachID,
				ApproachLabel:         sol.ApproachLabel,
			})
		}
		p.SolutionMeta = meta
	} else {
		p.SolutionMeta = nil
	}
	p.Solutions = []ContentSolution{}
}
