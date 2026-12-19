package engagement

import (
	"regexp"
	"sort"
	"strings"
	"time"
)

type feedbackReference struct {
	ID        string `json:"id"`
	Reference string `json:"reference"`
}

type feedbackSignal struct {
	Topic               string              `json:"topic"`
	Feature             string              `json:"feature"`
	Kind                string              `json:"kind"`
	Count               int                 `json:"count"`
	PreviousCount       int                 `json:"previousCount"`
	UnresolvedCount     int                 `json:"unresolvedCount"`
	Severity            string              `json:"severity"`
	PotentiallyCritical bool                `json:"potentiallyCritical"`
	References          []feedbackReference `json:"references"`
}

type feedbackRecord struct {
	ID          string
	Reference   string
	Kind        string
	Severity    string
	Status      string
	TargetType  string
	TargetID    string
	TargetLabel string
	Subject     string
	Message     string
	Tags        []string
	CreatedAt   time.Time
}

type feedbackTopicRule struct {
	Topic   string
	Pattern *regexp.Regexp
}

var feedbackFeatureRules = []feedbackTopicRule{
	{"Memory Rooms", regexp.MustCompile(`(?i)\b(memory rooms?|palace|mnemonic|3d rooms?)\b`)},
	{"Animations", regexp.MustCompile(`(?i)\b(animations?|visuali[sz]ations?|playback|frames?)\b`)},
	{"Dojo", regexp.MustCompile(`(?i)\b(dojo|quiz|game exercises?)\b`)},
	{"Similarity", regexp.MustCompile(`(?i)\b(similar problems?|recommendations?|related problems?)\b`)},
	{"Code Explanations", regexp.MustCompile(`(?i)\b(explanations?|type.along|walkthroughs?)\b`)},
	{"Code Editor", regexp.MustCompile(`(?i)\b(code editor|compiler|compile|run code|submit|test cases?|runtime)\b`)},
	{"Collaboration", regexp.MustCompile(`(?i)\b(collaboration|collaborative|shared board|invite|teammate)\b`)},
	{"Interviews", regexp.MustCompile(`(?i)\b(interviews?|mock assessment|interviewer)\b`)},
	{"Learning Plans", regexp.MustCompile(`(?i)\b(learning plans?|study plans?|plan progress|plan template)\b`)},
	{"Scheduling", regexp.MustCompile(`(?i)\b(scheduling|schedule|booking|calendar|reminder)\b`)},
	{"Onboarding", regexp.MustCompile(`(?i)\b(onboarding|sign.?up|getting started|first visit)\b`)},
	{"Library", regexp.MustCompile(`(?i)\b(library|lesson|article|course|big o|complexity|alphabet)\b`)},
}

var feedbackConcernRules = []feedbackTopicRule{
	{"Performance", regexp.MustCompile(`(?i)\b(slow|slowly|sluggish|laggy|lag|load|loads|loading|freeze|frozen|timeout|performance)\b`)},
	{"Navigation", regexp.MustCompile(`(?i)\b(navigation|navigate|menu|sidebar|broken link|back button|can't find|cannot find)\b`)},
	{"Accessibility", regexp.MustCompile(`(?i)\b(accessibility|screen reader|keyboard|contrast|focus)\b`)},
	{"Billing", regexp.MustCompile(`(?i)\b(billing|payment|subscription|checkout|refund|pricing)\b`)},
}

var criticalFeedbackPattern = regexp.MustCompile(`(?i)\b(data loss|lost my (work|progress)|account takeover|security breach|payment charged twice|cannot sign in|can't sign in)\b`)

func feedbackFeature(record feedbackRecord) string {
	parts := make([]string, 0, 4+len(record.Tags))
	parts = append(parts, record.TargetType, record.TargetLabel, record.Subject, record.Message)
	parts = append(parts, record.Tags...)
	text := strings.Join(parts, " ")
	for _, rule := range feedbackFeatureRules {
		if rule.Pattern.MatchString(text) {
			return rule.Topic
		}
	}
	switch record.TargetType {
	case "problem":
		return "Coding Problems"
	case "plan":
		return "Learning Plans"
	case "room", "memory_room":
		return "Memory Rooms"
	case "article", "lesson", "course":
		return "Library"
	}
	return "General"
}

func feedbackTopic(record feedbackRecord, feature string) string {
	parts := make([]string, 0, 2+len(record.Tags))
	parts = append(parts, record.Subject, record.Message)
	parts = append(parts, record.Tags...)
	text := strings.Join(parts, " ")
	for _, rule := range feedbackConcernRules {
		if rule.Pattern.MatchString(text) {
			return rule.Topic
		}
	}
	return feature
}

func feedbackSignalKind(kind string) string {
	switch kind {
	case "bug":
		return "Bug"
	case "idea", "improvement":
		return "Request"
	case "praise":
		return "Positive"
	default:
		return "Other"
	}
}

func feedbackSeverityRank(severity string) int {
	switch severity {
	case "critical":
		return 4
	case "high":
		return 3
	case "medium":
		return 2
	case "low":
		return 1
	default:
		return 0
	}
}

func feedbackTopics(records []feedbackRecord, from, to time.Time) ([]feedbackCount, []feedbackSignal, []feedbackAction) {
	themes := map[string]int{}
	signals := map[string]*feedbackSignal{}
	for _, record := range records {
		if record.CreatedAt.Before(from.Add(-(to.Sub(from)))) || !record.CreatedAt.Before(to) {
			continue
		}
		feature := feedbackFeature(record)
		topic := feedbackTopic(record, feature)
		kind := feedbackSignalKind(record.Kind)
		key := kind + "\x00" + topic + "\x00" + feature
		signal := signals[key]
		if signal == nil {
			signal = &feedbackSignal{Topic: topic, Feature: feature, Kind: kind, References: []feedbackReference{}}
			signals[key] = signal
		}
		if record.CreatedAt.Before(from) {
			signal.PreviousCount++
			continue
		}
		themes[topic]++
		signal.Count++
		if record.Status != "resolved" && record.Status != "declined" && record.Status != "duplicate" {
			signal.UnresolvedCount++
			if feedbackSeverityRank(record.Severity) > feedbackSeverityRank(signal.Severity) {
				signal.Severity = record.Severity
			}
			if record.Kind == "bug" && criticalFeedbackPattern.MatchString(record.Subject+" "+record.Message) {
				signal.PotentiallyCritical = true
			}
		}
		if len(signal.References) < 5 {
			signal.References = append(signal.References, feedbackReference{ID: record.ID, Reference: record.Reference})
		}
	}
	outThemes := make([]feedbackCount, 0, len(themes))
	for topic, count := range themes {
		outThemes = append(outThemes, feedbackCount{Label: topic, Count: count})
	}
	sort.Slice(outThemes, func(i, j int) bool {
		if outThemes[i].Count != outThemes[j].Count {
			return outThemes[i].Count > outThemes[j].Count
		}
		return outThemes[i].Label < outThemes[j].Label
	})
	if len(outThemes) > 30 {
		outThemes = outThemes[:30]
	}
	outSignals := make([]feedbackSignal, 0, len(signals))
	for _, signal := range signals {
		if signal.Count > 0 {
			outSignals = append(outSignals, *signal)
		}
	}
	sort.Slice(outSignals, func(i, j int) bool {
		if outSignals[i].Count != outSignals[j].Count {
			return outSignals[i].Count > outSignals[j].Count
		}
		if outSignals[i].Kind != outSignals[j].Kind {
			return outSignals[i].Kind < outSignals[j].Kind
		}
		if outSignals[i].Topic != outSignals[j].Topic {
			return outSignals[i].Topic < outSignals[j].Topic
		}
		return outSignals[i].Feature < outSignals[j].Feature
	})
	actions := make([]feedbackAction, 0, 10)
	for _, signal := range outSignals {
		if (signal.Kind != "Bug" && signal.Kind != "Request") || signal.UnresolvedCount == 0 {
			continue
		}
		if (signal.Count < 2 || signal.Topic == "General") && feedbackSeverityRank(signal.Severity) < 3 && !signal.PotentiallyCritical {
			continue
		}
		priority := "Low"
		if signal.Count >= 2 || feedbackSeverityRank(signal.Severity) >= 2 {
			priority = "Medium"
		}
		if signal.Count >= 5 || feedbackSeverityRank(signal.Severity) >= 3 || signal.PotentiallyCritical {
			priority = "High"
		}
		recommendation := "Review linked reports, reproduce the affected flow, and verify impact before assigning a fix."
		if signal.Kind == "Request" {
			recommendation = "Review linked requests with affected learners, then assess reach and implementation cost."
		}
		references := make([]string, 0, len(signal.References))
		for _, reference := range signal.References {
			references = append(references, reference.Reference)
		}
		impact := signal.Severity
		if signal.PotentiallyCritical {
			impact = "Potentially critical language; verify immediately"
		} else if impact == "" {
			impact = "Not assessed"
		}
		actions = append(actions, feedbackAction{
			Issue:    signal.Kind + " reports about " + signal.Topic + " in " + signal.Feature,
			Category: signal.Feature, Frequency: signal.Count, Impact: impact,
			Priority: priority, Recommendation: recommendation,
			Evidence: strings.Join(references, ", "), References: signal.References,
			RootCause: "Unverified; investigate the linked reports and product path.",
		})
	}
	priorityRank := map[string]int{"High": 3, "Medium": 2, "Low": 1}
	sort.Slice(actions, func(i, j int) bool {
		if priorityRank[actions[i].Priority] != priorityRank[actions[j].Priority] {
			return priorityRank[actions[i].Priority] > priorityRank[actions[j].Priority]
		}
		if actions[i].Frequency != actions[j].Frequency {
			return actions[i].Frequency > actions[j].Frequency
		}
		return actions[i].Issue < actions[j].Issue
	})
	if len(actions) > 10 {
		actions = actions[:10]
	}
	if len(outSignals) > 30 {
		outSignals = outSignals[:30]
	}
	return outThemes, outSignals, actions
}
