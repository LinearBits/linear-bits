package techskills

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills/sqlcgen"
)

func TestQuestionSetPromptsOnly(t *testing.T) {
	skills := map[string]*Skill{
		"arrays": {ID: "arrays", InterviewQuestions: []CuratedInterviewQuestion{
			{ID: "first", Question: "What changes on resize?", DeepAnswer: "private answer", KeyPoints: []string{"private hint"}},
		}},
		"graphs": {ID: "graphs", InterviewAngles: []InterviewAngle{{Prompt: "How do you detect cycles?", Notes: "private notes"}}},
	}
	refs := []questionRef{{SkillID: "graphs", QuestionID: "graphs-angle-0"}, {SkillID: "arrays", QuestionID: "first"}}
	data, err := json.Marshal(resolvePrompts(skills, refs))
	if err != nil {
		t.Fatal(err)
	}
	want := `[{"skillId":"graphs","questionId":"graphs-angle-0","prompt":"How do you detect cycles?"},{"skillId":"arrays","questionId":"first","prompt":"What changes on resize?"}]`
	if string(data) != want {
		t.Fatalf("wrong snapshot %s", data)
	}
	for _, invalid := range [][]questionRef{
		{refs[0], refs[0]}, {{SkillID: "graphs", QuestionID: "first"}}, {{SkillID: "graphs", QuestionID: "graphs-angle-1"}},
	} {
		if resolvePrompts(skills, invalid) != nil {
			t.Errorf("accepted invalid selection %v", invalid)
		}
	}
}

func TestQuestionSetAnswerValidation(t *testing.T) {
	questions := []questionPrompt{{questionRef: questionRef{QuestionID: "first"}}, {questionRef: questionRef{QuestionID: "second"}}}
	audio := map[string]sqlcgen.InsertQuestionAudioParams{"second": {Recording: []byte("audio"), MediaType: "audio/webm"}}
	in := submissionInput{answers: []answerInput{{QuestionID: "second"}, {QuestionID: "first", Text: " explanation "}}, audio: audio}
	got := in.validate(questions)
	if len(got) != 2 || got[0].Text != "explanation" || got[1].AudioBytes != 5 {
		t.Fatalf("wrong answers %v", got)
	}
	for _, invalid := range [][]answerInput{
		{{QuestionID: "first", Text: "missing recording"}},
		{{QuestionID: "first", Text: "one"}, {QuestionID: "first", Text: "two"}},
		{{QuestionID: "first", Text: " "}, {QuestionID: "second"}},
		{{QuestionID: "first", Text: strings.Repeat("x", 12001)}, {QuestionID: "second"}},
	} {
		if (submissionInput{answers: invalid, audio: audio}).validate(questions) != nil {
			t.Error("accepted incomplete or invalid submission")
		}
	}
	if audioType("audio/webm", []byte("<script>alert(1)</script>")) != "" {
		t.Error("accepted an HTML recording")
	}
}
