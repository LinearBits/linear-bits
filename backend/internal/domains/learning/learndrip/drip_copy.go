package learndrip

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
)

// dripCopy is one calendar step's mail. ranCode steers the later steps: a
// learner who has run code sees the hosted options; others are invited to
// try a first run. No amount is ever quoted (the catalog on
// /pricing is the only price) and no number for the allowance either (it is
// a grant rule an operator retunes).
func dripCopy(step, displayName string, ranCode bool) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(displayName); name != "" {
		greeting = "Hi " + name + ","
	}
	switch step {
	case "day7":
		if ranCode {
			return "A week in: keep the runs coming",
				greeting + "\n\n" +
					"You have already tested code against the suite — **that active feedback loop is where real interview confidence comes from.** Keep practicing with browser-local JavaScript on supported problems.\n\n" +
					"Pro includes a daily allowance for hosted runs and verified submissions, plus a separate allowance for hosted debugging. See current allowances on Pricing.",
				mail.WithCampaign("/pricing", mail.EmailDripCampaign),
				"Compare Free and Pro"
		}
		return "A week in: try one run",
			greeting + "\n\n" +
				"Reading a solution feels productive, **running your own code against edge cases is what makes it stick.** Try browser-local JavaScript on a supported problem — zero install, instant feedback.\n\n- **Clarify the inputs** and constraints first.\n- **Test an edge case** before reading the reference.\n- **Explain time and space complexity** as you would to an interviewer.",
			mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
			"Run your first problem"
	case "day14":
		if ranCode {
			return "Two weeks in: explain your solution with confidence",
				greeting + "\n\n" +
					"Strong candidates do more than pass test cases — **they narrate the invariant, catch edge cases early, and compare trade-offs calmly.**\n\n" +
					"Pro adds hosted verification and debugging for the supported languages. Compare the current allowances on Pricing.",
				mail.WithCampaign("/pricing", mail.EmailDripCampaign),
				"Compare Free and Pro"
		}
		return "Two weeks in: your next coding challenge",
			greeting + "\n\n" +
				"Build confidence **one focused problem at a time.** Start with the requirements, watch a quick visual replay if you want the intuition, write a solution, then run it against the tests.",
			mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
			"Choose a practice problem"
	case "timeline":
		return "Keep your progress through your interview window",
			greeting + "\n\n" +
				"Your Free account saves practice across visits and supports browser-local JavaScript on supported problems.\n\n" +
				"If you need **hosted runs, verified submissions, or more live collaboration** for your interview prep, compare weekly, monthly, and yearly Pro on Pricing.",
			mail.WithCampaign("/pricing", mail.EmailDripCampaign),
			"Compare Free and Pro"
	default:
		return "Your next interview practice session",
			greeting + "\n\n" +
				"Pick one problem below and **work through it like a live technical interview:**\n\n" +
				"- **Ask clarifying questions** about inputs and bounds.\n" +
				"- **Compare a simple approach** with an efficient one.\n" +
				"- **Walk the interviewer** through your tests and complexity.\n\n" +
				"**Career step:** choose a target role and connect this practice to a skill in its job description.",
			mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
			"Explore practice problems"
	}
}

func yearOfferCopy(rec dripRecipient) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(rec.DisplayName); name != "" {
		greeting = "Hi " + name + ","
	}
	return "A yearly option for Weekly Pro",
		greeting + "\n\n" +
			"Your Weekly Pro subscription is approaching renewal. If a year fits your plans, the yearly plan includes the same hosted run and debug allowances.\n\n" +
			"See the yearly price on Pricing.",
		mail.WithCampaign("/pricing?offer=year", mail.EmailDripCampaign),
		"See the yearly plan"
}

func (w *Worker) sendYearOffers(ctx context.Context) error {
	const step = "year"
	if err := w.requirePorts(); err != nil {
		return err
	}
	now := w.now()
	candidates, err := w.profiles.ListYearOfferProfileCandidates(ctx, now, w.failures.held(step, now), w.limit()*4)
	if err != nil {
		return err
	}
	if len(candidates) == 0 {
		return nil
	}
	candIDs := make([]string, len(candidates))
	preloaded := make(map[string]ProfileCandidate, len(candidates))
	for i, c := range candidates {
		candIDs[i] = c.ID
		preloaded[c.ID] = c
	}
	rows, err := w.pool.Query(ctx,
		`select profile_id::text from public.learning_year_offer where profile_id = any($1::uuid[])`,
		candIDs)
	if err != nil {
		return err
	}
	alreadySent, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	sentSet := make(map[string]bool, len(alreadySent))
	for _, id := range alreadySent {
		sentSet[id] = true
	}
	unsent := make([]string, 0, len(candIDs))
	for _, id := range candIDs {
		if !sentSet[id] {
			unsent = append(unsent, id)
		}
	}
	eligible, err := w.filterEligibleProfiles(ctx, now, unsent, preloaded, false, false)
	if err != nil {
		return err
	}
	if len(eligible) > w.limit() {
		eligible = eligible[:w.limit()]
	}
	recipients := make([]dripRecipient, len(eligible))
	for i, p := range eligible {
		recipients[i] = dripRecipient{ProfileID: p.ID, Email: p.Email, DisplayName: p.DisplayName, RanCode: true}
	}
	return w.deliver(ctx, step, now, recipients, yearOfferCopy, `
insert into public.learning_year_offer (profile_id, sent_at)
values ($1::uuid, $2)
on conflict (profile_id) do nothing`)
}

// SendStepForTests delivers one due step immediately. Used by unit tests
// against a fake clock; returns pgx.ErrNoRows-shaped emptiness as nil.
func (w *Worker) SendStepForTests(ctx context.Context, step string) error {
	if w == nil {
		return errors.New("nil worker")
	}
	return w.sendStep(ctx, step)
}
