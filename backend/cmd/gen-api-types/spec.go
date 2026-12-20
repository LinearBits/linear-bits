package main

// direction says which side produces the JSON a struct describes.
//
// response: the server marshals it, so the TypeScript says exactly what
// encoding/json emits. request: the client writes it, so the TypeScript says
// what json.Unmarshal accepts.
type direction int

const (
	response direction = iota
	request
)

type root struct {
	Name string
	Dir  direction
}

// wirePackage is one Go package and the wire types generated from it. Struct
// types a root refers to are generated too, so only the entry points are named.
type wirePackage struct {
	// Dir is relative to backend/.
	Dir   string
	Roots []root
}

var wirePackages = []wirePackage{
	{
		Dir: "internal/domains/learning/content",
		Roots: []root{
			{"ContentItem", response},
			{"ContentItemRevision", response},
			{"ContentCheckpoint", response},
			{"ContentTopic", response},
			{"ContentCourse", response},
			{"ContentCatalogSummary", response},
			{"ContentSolution", response},
			{"ContentChoice", response},
			{"ContentQuestion", response},
			{"ContentPatternQuest", response},
			{"ContentProblem", response},
			{"ProblemAnimation", response},
			{"PatternCard", response},
			// GET /api/content/catalog?view=index, the learner app's catalog read.
			{"catalogIndexCourse", response},
			{"CourseInput", request},
			{"TopicInput", request},
			{"ItemInput", request},
			{"ProblemInput", request},
			{"ReorderItemInput", request},
			{"QuestionInput", request},
			{"PatternCardInput", request},
		},
	},
	{
		Dir: "internal/domains/commerce/entitlement",
		Roots: []root{
			{"Catalog", response},
			{"Service", response},
			{"EntitlementDef", response},
			{"Plan", response},
			{"PlanPrice", response},
			{"PlanAllowance", response},
			{"Offer", response},
			{"PricingContext", response},
			{"TokenPrice", response},
		},
	},
	{
		Dir: "internal/domains/commerce/billing",
		Roots: []root{
			// /api/enterprise and /api/admin/enterprise.
			{"enterprisePricingView", response},
			{"companyPageView", response},
			{"staffPricingView", response},
			{"staffCompaniesView", response},
			{"ownerInvitedView", response},
		},
	},
	{
		Dir: "internal/platform/entitlementkit",
		Roots: []root{
			{"UnlockHint", response},
		},
	},
	{
		Dir: "internal/domains/learning/learning",
		Roots: []root{
			{"Assignment", response},
			{"LearnerSharing", response},
			{"CoachingPeer", response},
			{"LearnerSkillSnapshot", response},
			{"LearnerSnapshot", response},
			{"LearningEvidence", response},
			{"CoachingNote", response},
			{"EducatorLearnerDetail", response},
			// Authored by the client and validated on ingest.
			{"LearningEvent", request},
			{"LearningRecommendation", response},
		},
	},
	{
		Dir: "internal/platform/identitykit",
		Roots: []root{
			{"Profile", response},
		},
	},
}

// nonNilFields lists response slice and map fields that never marshal as JSON
// null. A nil slice without omitempty marshals as null, so the generator types
// such a field `T[] | null` unless it is named here, keyed
// "<package>.<GoType>.<GoField>" with where the value is made non-nil.
//
// A field left out on purpose (the server does send null):
// content.ContentItem.SkillIDs and .LearningObjectives (cloneItem turns an empty
// slice into nil; the paywall blanks objectives), content.ContentProblem.Tags,
// .Solutions, .Quiz and .Animations (stripProblemGatedFields and
// stripProblemForRead), entitlement.Catalog.Services (appended onto a nil slice).
var nonNilFields = map[string]string{
	"content.ContentTopic.Items":          "every literal sets []ContentItem{}; cloneTopic uses make",
	"content.ContentCourse.Topics":        "every literal sets []ContentTopic{}; cloneCourse uses make",
	"content.catalogIndexTopic.Items":     "catalogIndexOf uses make",
	"content.catalogIndexCourse.Topics":   "catalogIndexOf uses make",
	"content.ContentCheckpoint.Questions": "checkpoint.go builds it with make",
	"content.ContentQuestion.Choices":     "[]ContentChoice{} at every literal; loadQuestionChoices uses make",

	"billing.enterprisePricingView.Prices": "handlePricing starts from an empty slice",
	"billing.companyPageView.Members":      "companyPage starts from an empty slice",
	"billing.companyPageView.Invitations":  "companyPage starts from an empty slice",
	"billing.staffPricingView.Prices":      "handleStaffPricing starts from an empty slice",
	"billing.staffCompaniesView.Companies": "handleStaffCompanies starts from an empty slice",

	"entitlement.Catalog.Entitlements": "catalogFromSnapshot uses make",
	"entitlement.Catalog.Plans":        "catalogFromSnapshot uses make",
	"entitlement.Catalog.Offers":       "catalogFromSnapshot uses make",
	"entitlement.Plan.Features":        "planFlagFeatures starts from make([]string, 0)",
	"entitlement.Plan.Allowances":      "planMeterAllowances starts from a map literal",

	"learning.Assignment.ItemIDs":                     "item_ids text[] not null, scanned by scanAssignment",
	"learning.LearnerSharing.Scopes":                  "scopes text[] not null default '{}'",
	"learning.LearnerSnapshot.CompletedItemIDs":       "coaching_repository.go initialises it to an empty slice",
	"learning.LearnerSnapshot.Skills":                 "coaching_repository.go initialises it to an empty slice",
	"learning.LearnerSnapshot.EvidenceTimeline":       "coaching_repository.go initialises it to an empty slice",
	"learning.EducatorLearnerDetail.Assignments":      "[]Assignment{} or listAssignmentsPage (make)",
	"learning.EducatorLearnerDetail.CoachingNotes":    "[]CoachingNote{} or listCoachingNotesPage (make)",
	"learning.LearningRecommendation.FeedbackOptions": "recommendations.go sets a four-element literal",
}

// typeOverrides gives the JSON shape of types that marshal themselves. A type
// with MarshalJSON or MarshalText that is not listed here stops generation: its
// wire shape cannot be read off its fields, and guessing would publish a lie.
var typeOverrides = map[string]tsRef{
	"time.Time":                {ts: "string", kind: kindStruct},
	"encoding/json.RawMessage": {ts: "unknown", kind: kindAny},
}
