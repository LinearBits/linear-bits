package mail

func init() {
	templateSpecs = append(templateSpecs, TemplateSpec{
		ID: TemplateCandidateLetter, Name: "Candidate correspondence", Category: CategoryJobs,
		Description: "The candidate's own application, reply, or new message to an employer. Preserves their words without platform marketing or a product signature.",
		DataType:    "mail.CandidateLetterData", SourcePath: "shared/mail/candidate.go",
		Variables: []TemplateVariable{{Name: "Body", Type: "string", Description: "Candidate-authored letter, escaped with line breaks preserved.", Required: true}},
		sample:    CandidateLetterData{Body: "Hello hiring team,\n\nI am interested in the software engineer role. My résumé is attached for your review.\n\nThank you,\nAda Lovelace"},
	})
	messageSpecs = append(messageSpecs, additionalMessages()...)
	messageSpecs = append(messageSpecs, messageVariants()...)
}

func additionalMessages() []MessageSpec {
	var messages = []MessageSpec{{ID: "admin_password_reset", Name: "Admin-requested password reset", Subject: "Reset your password", SourcePath: "internal/domains/identity/auth/admin_reset.go", Category: CategorySecurity, Audience: "customer", TemplateID: TemplatePasswordReset,
		Trigger: "An authorized admin requests a password-reset email for an eligible password account.", Notes: "Rejects suspended, anonymous, and provider-only accounts. The user chooses the password; the admin never receives the one-time link.", sample: PasswordResetData{UserName: "Ada", ResetURL: sampleOrigin + "/reset-password?token=sample-token", ExpiresIn: "1 hour"}}}
	plain := func(id, name, subject, source, trigger, body, hero string, category TemplateCategory, audience string) {
		messages = append(messages, PlainTextMessage(id, name, subject, source, trigger, body, hero, "", category, audience))
	}
	plain("learning_progress_summary", "Weekly learning progress", "Your LinearBits week: 3 active days", "internal/domains/learning/reminders/progress_summary_worker.go", "Monday after 09:00 in the opted-in learner's timezone, when the completed UTC week contains activity.",
		"Your learning week (completed week, UTC)\n\nActive days: 3\nCode runs recorded: 8\nPractice reviews: 4\nLearning introductions: 0\nVerified problems solved: 2\n\nContinue learning: https://linearbits.com/learn"+PracticeSuggestionsText(sampleOrigin)+"\nStop these weekly summaries: https://linearbits.com/api/learning-email/unsubscribe?token=sample", HeroProgress, CategoryAccount, "customer")
	plain("product_update", "Product update", "New ways to prepare for your next interview", "internal/domains/admin/engagement/product_updates.go", "An owner prepares a product-update campaign for recipients who opted in.",
		"Learning and career updates\nChoose a practice problem, explain your approach, and review your next application step.\n\n- Practice a technical interview topic.\n- Review your résumé for your target role.\n\nExplore LinearBits: https://linearbits.com/learn\n\nStop product updates: https://linearbits.com/api/learning-email/unsubscribe?token=sample", HeroUpdate, CategoryAccount, "customer")
	plain("admin_feedback_digest", "Feedback digest", "LinearBits weekly feedback digest", "internal/domains/admin/engagement/feedback_digest.go", "A weekly or monthly feedback period becomes due for configured platform-report recipients.",
		"Feedback summary\nReports: 12\nCritical: 1\nUnresolved: 4\n\nBy kind\n- Bug: 8\n- Suggestion: 4\n\nPrioritized action plan\n- Review the critical report and confirm its impact.\n- Group related feedback after checking the evidence.\n\nTopics are triage signals; root causes have not been verified.", "", CategoryInternal, "internal")
	plain("ops_alert", "Operational alert", "[LinearBits] Service health alert", "internal/platform/opsalert/sinks.go", "An operational alert passes its configured severity and cooldown gates.",
		"Service health alert\nSeverity: warning\nService: API\n\nA monitored threshold was exceeded. Inspect the current metrics and logs before taking action.", "", CategoryInternal, "internal")
	for _, state := range []struct{ id, title, body string }{
		{"planned", "It's on our plan", "We've looked at your report and planned the work for it."},
		{"in_progress", "We're working on it", "Someone on the team is working on your report now."},
		{"resolved", "Resolved", "We've resolved your report. Thank you for taking the time to send it."},
		{"declined", "We've decided not to act on this", "We read your report carefully and decided not to change this for now."},
		{"duplicate", "Already being tracked", "Someone reported the same thing, so we're tracking it in one place. You'll still hear from us when it's resolved."},
	} {
		messages = append(messages, MessageSpec{ID: "support_status_" + state.id, Name: "Support status: " + state.id, Subject: state.title + " · LB-1042", SourcePath: "internal/app/customer_mail.go", Category: CategorySupport, Audience: "customer", TemplateID: TemplateNotification,
			Trigger: "An operator changes a customer report to " + state.id + " with reporter notification enabled.", Notes: "Internal tasks do not mail; merged reporters follow the parent report. Optional operator resolution text is escaped.",
			sample: NotificationData{Label: "Support", Title: state.title + " · LB-1042", Message: state.body + "\n\nSupport reference: LB-1042", ActionURL: sampleOrigin + "/profile#support", ActionText: "View your report"}})
	}
	messages = append(messages, MessageSpec{ID: "referral_reward", Name: "Referral reward", Subject: "Your free Pro access is active", SourcePath: "internal/domains/admin/admin/referral_rewards.go", Category: CategoryAccount, Audience: "customer", TemplateID: TemplateCompGranted, Trigger: "An eligible referral reward or milestone grants free access.", Notes: "The grant persists before the courtesy email is attempted. Billing and reward eligibility gates remain authoritative.", sample: CompGrantedData{UserName: "Ada", Duration: "a free week", PlanName: "Pro", Until: "27 November 2026", Note: "Your referral reward is ready.", ActionURL: sampleOrigin + "/learn"}})
	return messages
}

func messageVariants() []MessageSpec {
	var out []MessageSpec
	for _, variant := range []struct{ base, id, name, title, body string }{
		{"learn_drip_day7", "learn_drip_day7_first_run", "Day seven: first run", "A week in: try one run", "Reading a solution feels productive, **running your own code against edge cases is what makes it stick.** Try browser-local JavaScript on a supported problem — zero install, instant feedback.\n\n- **Clarify the inputs** and constraints first.\n- **Test an edge case** before reading the reference.\n- **Explain time and space complexity** as you would to an interviewer."},
		{"learn_drip_day14", "learn_drip_day14_active", "Day fourteen: active learner", "Two weeks in: explain your solution with confidence", "Strong candidates do more than pass test cases — **they narrate the invariant, catch edge cases early, and compare trade-offs calmly.**\n\nPro adds hosted verification and debugging for the supported languages. Compare the current allowances on Pricing."},
	} {
		for _, base := range messageSpecs {
			if base.ID != variant.base {
				continue
			}
			base.ID, base.Name, base.Subject = variant.id, variant.name, variant.title
			sample := base.sample.(NotificationData)
			sample.Title = variant.title
			sample.Message = "Hi Ada,\n\n" + variant.body
			if variant.id == "learn_drip_day7_first_run" {
				sample.Preheader = "Zero install, instant feedback — run your first JavaScript solution right in the browser."
				sample.Problems = StarterPracticeProblems(sampleOrigin)
				sample.CalloutTitle, sample.CalloutBody = "", ""
				sample.StepsHeading = "Your 5-minute first run"
				sample.Steps = []Step{
					{Title: "Open a starter problem below", Body: "Start with `Binary Search` or `Reverse Linked List`."},
					{Title: "Watch the Visual Replay first", Body: "See how pointers move before writing your loop."},
					{Title: "Run against the tests in-browser", Body: "Verify edge cases immediately with zero local setup."},
				}
				sample.ActionURL = sampleOrigin + WithCampaign("/learn/memory/rooms", EmailDripCampaign)
				sample.ActionText = "Run your first problem"
			} else {
				sample.ActionURL = sampleOrigin + WithCampaign("/pricing", EmailDripCampaign)
				sample.ActionText = "Compare Free and Pro"
			}
			base.sample = sample
			out = append(out, base)
			break
		}
	}
	for _, variant := range []struct{ id, title, body string }{
		{"weekly", "Your weekly practice snapshot", "Here is your weekly practice snapshot.\nSynced review queue: 4 problems.\nDue now: 0 problems."},
		{"first_run", "Start your saved practice history", "No code run with a result has been saved to your account yet. Run an available practice problem to begin your saved practice history."},
		{"inactive", "Continue your interview practice", "Your saved practice is ready when you are. Choose a topic to practice or revisit."},
		{"streak", "Keep your practice going", "You have practiced 3 days in a row, and today is still open.\nA practice review or sandbox run before the end of your local day keeps the streak going."},
	} {
		out = append(out, MessageSpec{ID: "review_digest_" + variant.id, Name: "Review reminder: " + variant.id, Subject: variant.title, TemplateID: PlainTextMessageTemplate, Category: CategoryAccount, Audience: "customer", SourcePath: "internal/domains/learning/reminders/reviewdigest.go", Trigger: "The opted-in reminder worker selects the " + variant.id + " reason.", Notes: "Uses the same cadence, quiet-hours, preference, and synced-activity gates as the review digest. Sample counts are illustrative.", sample: plainTextSample{Title: variant.title, Hero: HeroLearn, Body: "Hello,\n\n" + variant.body + PracticeSuggestionsText(sampleOrigin) + "\n— LinearBits\nYou’re receiving this because review reminders are turned on.\nTurn off review reminders: https://linearbits.com/api/learning-reminders/unsubscribe?token=sample"}})
	}
	return out
}

// PlainTextMessage describes a message whose body is composed as plain text
// and wrapped in the shared text-mail layout; label is the banner label the
// sender sets, if any.
func PlainTextMessage(id, name, subject, source, trigger, body, hero, label string, category TemplateCategory, audience string) MessageSpec {
	return MessageSpec{ID: id, Name: name, Subject: subject, SourcePath: source, Trigger: trigger, Category: category, Audience: audience, TemplateID: PlainTextMessageTemplate,
		Notes:  "Rendered through the shared text-mail layout. Delivery uses the composing worker's recipient, preference, and retry rules; preview data is illustrative.",
		sample: plainTextSample{Title: subject, Body: body, Hero: hero, Label: label}}
}

// RegisterMessages adds the messages an embedded product sends (Jobs
// registers its own) to the catalog. Call it from an init function: the
// catalog is read without locks once the process serves requests.
func RegisterMessages(specs ...MessageSpec) {
	messageSpecs = append(messageSpecs, specs...)
}

// WithSample returns m with the data its preview renders through TemplateID.
func (m MessageSpec) WithSample(sample any) MessageSpec {
	m.sample = sample
	return m
}

// SampleOrigin is the origin catalog sample data is written against; previews
// are rebased onto the deploy's own origin.
const SampleOrigin = sampleOrigin
