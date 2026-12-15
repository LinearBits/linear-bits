package games

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"time"
)

const (
	dateLayout           = "2006-01-02"
	dailyChallengeRounds = 5
	dailyRoundPoints     = maxDailyChallengeScore / dailyChallengeRounds
)

// DailyAttempt is a server-issued ticket for one profile, one challenge date,
// one grading pass.
type DailyAttempt struct {
	ProfileID string
	Date      string
	Consumed  bool
}

// DailyScoreResult is what grading one ticket did.
//
// The day's first scored play is the leaderboard entry. Later tickets stay
// playable for practice: they are graded and consumed, but the standing score
// does not move, since the rounds are deterministic per seed and a replay
// could otherwise be played to a perfect score.
type DailyScoreResult struct {
	// Scored is false when the ticket had already been consumed.
	Scored bool
	// Counted is true when this play set the day's leaderboard score.
	Counted bool
	// Standing is the profile's leaderboard score for the day.
	Standing int
}

// dailyRound is a question the client renders. The expected answer never leaves
// the server — the client sends answers and the server does the scoring.
type dailyRound struct {
	Index  int    `json:"index"`
	Prompt string `json:"prompt"`
}

// dailyRoundSpec is the seeded question the server grades against.
type dailyRoundSpec struct {
	prompt string
	answer int
}

// dailyRoundSpecs derives the day's questions from the challenge seed, so every
// player on a given date is graded on the same puzzle and the server can
// recompute the answers without storing them.
func dailyRoundSpecs(seed string) []dailyRoundSpec {
	specs := make([]dailyRoundSpec, dailyChallengeRounds)
	for i := range specs {
		digest := sha256.Sum256([]byte(seed + ":" + strconv.Itoa(i)))
		left := int(digest[0])%50 + 1
		right := int(digest[1])%50 + 1
		switch digest[2] % 3 {
		case 0:
			specs[i] = dailyRoundSpec{prompt: prompt(left, "+", right), answer: left + right}
		case 1:
			specs[i] = dailyRoundSpec{prompt: prompt(left, "-", right), answer: left - right}
		default:
			specs[i] = dailyRoundSpec{prompt: prompt(left, "*", right), answer: left * right}
		}
	}
	return specs
}

func prompt(left int, op string, right int) string {
	return strconv.Itoa(left) + " " + op + " " + strconv.Itoa(right)
}

func dailyRounds(seed string) []dailyRound {
	specs := dailyRoundSpecs(seed)
	out := make([]dailyRound, len(specs))
	for i, spec := range specs {
		out[i] = dailyRound{Index: i, Prompt: spec.prompt}
	}
	return out
}

// scoreDailyAnswers grades submitted answers against the seed. Missing answers
// score nothing rather than failing the submission.
func scoreDailyAnswers(seed string, answers []int) (score, correct int) {
	for i, spec := range dailyRoundSpecs(seed) {
		if i < len(answers) && answers[i] == spec.answer {
			correct++
		}
	}
	return correct * dailyRoundPoints, correct
}

func newAttemptNonce() (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

func validChallengeDate(date string) bool {
	parsed, err := time.Parse(dateLayout, date)
	return err == nil && parsed.Format(dateLayout) == date
}
