package mail

import (
	"net/url"
	"strings"
	"sync/atomic"
)

// Email art is drawn as SVG and rasterized by
// web/scripts/generators/build-email-art.mjs, then served by the hub
// from /assets/email/<version>/. Mail references the rasters only: Gmail,
// Outlook and most webmail strip inline <svg> and refuse SVG image sources.
// Heroes are JPEG because v2 paints a BigO City cast member into most of them;
// everything flat is PNG.
//
// The directory is immutable once shipped. A redraw bumps EmailArtVersion here
// and VERSION in the generator together, so mail already delivered keeps the
// art it was sent with. TestEmailArtFilesExist pins every key to a file.
const EmailArtVersion = "v5"

const defaultAssetBaseURL = "https://linearbits.com"

// Sizes in CSS pixels; every raster is drawn at twice this.
const (
	heroWidth   = 600
	heroHeight  = 200
	sceneWidth  = 520
	sceneHeight = 292
	bandHeight  = 64
	avatarSize  = 56
	navIconSize = 20
)

var (
	assetBaseURL atomic.Value
	siteBaseURL  atomic.Value
)

// SetSiteBaseURL points the links the shell itself prints — the logo, Help
// center, the plain-text footer — at this deploy's app origin, so mail from a
// development deploy never sends a reader to production. Same rules as
// SetAssetBaseURL; it reports whether the value took.
func SetSiteBaseURL(base string) bool {
	origin, ok := safeOrigin(base)
	if ok {
		siteBaseURL.Store(origin)
	}
	return ok
}

func currentSiteBaseURL() string {
	if v, ok := siteBaseURL.Load().(string); ok && v != "" {
		return v
	}
	return defaultAssetBaseURL
}

// siteURL is an absolute link on this deploy's app.
func siteURL(path string) string { return currentSiteBaseURL() + path }

// SetAssetBaseURL points art at the origin that serves the hub's public
// assets (MAIL_ASSET_BASE_URL, else APP_BASE_URL) and reports whether it took.
// Only HTTPS origins are accepted, plus loopback http for local previews: a
// mail client warns on an http image, and a relative URL loads nothing.
func SetAssetBaseURL(base string) bool {
	origin, ok := safeOrigin(base)
	if ok {
		assetBaseURL.Store(origin)
	}
	return ok
}

// safeOrigin reduces a configured URL to scheme://host — an app URL may carry
// a path, and both art and shell links hang off the root — and accepts only
// HTTPS, or loopback http for local work.
func safeOrigin(base string) (string, bool) {
	u, err := url.Parse(strings.TrimSpace(base))
	if err != nil || u.Host == "" || u.User != nil || strings.ContainsAny(u.Host, "\"'<> ") {
		return "", false
	}
	origin := u.Scheme + "://" + u.Host
	if u.Scheme != "https" && !isLoopbackHTTP(origin) {
		return "", false
	}
	return origin, true
}

func isLoopbackHTTP(base string) bool {
	for _, host := range []string{"http://localhost", "http://127.0.0.1"} {
		if base == host || strings.HasPrefix(base, host+":") {
			return true
		}
	}
	return false
}

func currentAssetBaseURL() string {
	if v, ok := assetBaseURL.Load().(string); ok && v != "" {
		return v
	}
	return defaultAssetBaseURL
}

// Hero banners, one per kind of message. The key is the file stem after
// "hero-".
const (
	HeroSecurity   = "security"
	HeroCode       = "code"
	HeroWelcome    = "welcome"
	HeroGift       = "gift"
	HeroBilling    = "billing"
	HeroAlert      = "alert"
	HeroJobs       = "jobs"
	HeroDigest     = "digest"
	HeroSupport    = "support"
	HeroCalendar   = "calendar"
	HeroLearn      = "learn"
	HeroProgress   = "progress"
	HeroUpdate     = "update"
	HeroReport     = "report"
	HeroWhiteboard = "whiteboard"
	HeroChallenge  = "challenge"
	HeroMemory     = "memory"
	HeroDojo       = "dojo"
	HeroMilestone  = "milestone"
	HeroSimilarity = "similarity"
	HeroCharacters = "characters"
	HeroAnimation  = "animation"
	HeroRoom       = "room"
)

// Inline handcrafted diorama and Memory Language illustration plates (16:9).
const (
	SceneTwoSumRoom      = "two-sum-room"
	SceneLinkedListCycle = "linked-list-cycle"
	SceneTrapRainWater   = "trap-rain-water"
	SceneLCATree         = "lca-tree"
	SceneSlidingWindow   = "sliding-window"
	SceneMorrisInorder   = "morris-inorder"
	SceneComplexityLogN  = "complexity-logn"
	SceneBFSGigabyte     = "bfs-gigabyte"
)

// heroAlt is what a recipient with images off reads in the banner's place. It
// describes the picture, never carries copy the message depends on. Security,
// codes and money stay character-free on purpose: those mails are read for
// trust, not warmth.
var heroAlt = map[string]string{
	HeroSecurity: "Secure account access", HeroCode: "Your verification code",
	HeroWelcome: "Build skills for your next career step", HeroGift: "Your learning access",
	HeroBilling: "Your subscription details", HeroAlert: "An account update needs attention",
	HeroJobs: "Explore your next career opportunity", HeroDigest: "Your job shortlist",
	HeroSupport: "Support for your next step", HeroCalendar: "Your upcoming conversation",
	HeroLearn: "Practice, explain, and solve", HeroProgress: "Your learning progress",
	HeroUpdate: "LinearBits update", HeroReport: "Your platform report",
	HeroWhiteboard: "Live system design and interview canvas", HeroChallenge: "Interactive coding interview challenge",
	HeroMemory: "Spatial memory rooms for algorithm patterns", HeroDojo: "Rapid pattern drills and blindspot quiz",
	HeroMilestone:  "Celebrating your learning milestone",
	HeroSimilarity: "Dex visualizing pattern similarity connections", HeroCharacters: "Leo, Ness, and Bruno Uno from Big O City",
	HeroAnimation: "Leo guiding frame-by-frame algorithm animations", HeroRoom: "Handcrafted Two Sum II Memory Room miniature diorama",
}

var sceneAlt = map[string]string{
	SceneTwoSumRoom:      "Handcrafted miniature diorama of the Two Sum II sorted array room with brass clamps targeting 9",
	SceneLinkedListCycle: "Leo, Ness, and Bruno Uno inside the Linked List Cycle workshop with clockwork hare and tortoise pointers",
	SceneTrapRainWater:   "LinearBits Memory Room for Trapping Rain Water showing Leo and Ness measuring water between wooden blocks",
	SceneLCATree:         "Bruno Uno tying blue and pink yarn threads at node 5 on a wooden binary tree for Lowest Common Ancestor",
	SceneSlidingWindow:   "Leo and Buffer inspecting a wooden sliding window over A, B, C, A letter tiles",
	SceneMorrisInorder:   "Handcrafted wooden pegs and teal yarn on corkboard illustrating Morris Inorder Traversal in constant space",
	SceneComplexityLogN:  "Professor Quest leaping exponentially spaced stone platforms to illustrate O(log n) binary search",
	SceneBFSGigabyte:     "Gigabyte expanding glowing breadth-first search rings across Big O City",
}

// HeroKeys lists every hero banner, for tests and the preview gallery.
func HeroKeys() []string {
	return []string{
		HeroSecurity, HeroCode, HeroWelcome, HeroGift, HeroBilling, HeroAlert,
		HeroJobs, HeroDigest, HeroSupport, HeroCalendar, HeroLearn, HeroProgress,
		HeroUpdate, HeroReport, HeroWhiteboard, HeroChallenge, HeroMemory, HeroDojo, HeroMilestone,
		HeroSimilarity, HeroCharacters, HeroAnimation, HeroRoom,
	}
}

// SceneKeys lists every inline handcrafted illustration plate, for tests and previews.
func SceneKeys() []string {
	return []string{
		SceneTwoSumRoom, SceneLinkedListCycle, SceneTrapRainWater, SceneLCATree,
		SceneSlidingWindow, SceneMorrisInorder, SceneComplexityLogN, SceneBFSGigabyte,
	}
}

// validScene returns key when it names an illustration plate, otherwise "".
func validScene(key string) string {
	key = strings.TrimSpace(key)
	if _, ok := sceneAlt[key]; ok {
		return key
	}
	return ""
}

func sceneURL(key string) string { return artURL("scene-" + key + ".jpg") }

// validHero returns key when it names a banner, otherwise "".
func validHero(key string) string {
	key = strings.TrimSpace(key)
	if _, ok := heroAlt[key]; ok {
		return key
	}
	return ""
}

func artURL(file string) string {
	return currentAssetBaseURL() + "/assets/email/" + EmailArtVersion + "/" + file
}

func heroURL(key string) string { return artURL("hero-" + key + ".jpg") }

func markURL() string { return artURL("mark.png") }

func bandURL() string { return artURL("band-city.png") }

func avatarURL(id string) string { return artURL("avatar-" + id + ".png") }

func navIconURL(key string) string { return artURL("nav-" + key + ".png") }

// Capability is one thing LinearBits does, shown as an icon tile in the
// capability showcase. Copy states only what every account can see today;
// Pro-only parts say so.
type Capability struct {
	Key   string
	Icon  string
	Title string
	Body  string
}

const (
	CapabilityMemoryRooms = "memory_rooms"
	CapabilityReplay      = "visual_replay"
	CapabilitySandbox     = "code_sandbox"
	CapabilityReview      = "spaced_review"
	CapabilityDebug       = "debug_traces"
	CapabilityCity        = "bigo_city"
	CapabilityInterview   = "interview_canvas"
	CapabilityDojo        = "problem_dojo"
)

var capabilities = map[string]Capability{
	CapabilityMemoryRooms: {Key: CapabilityMemoryRooms, Icon: "cap-rooms", Title: "Memory rooms", Body: "Each pattern lives in a scene you walk through, so it comes back when you need it."},
	CapabilityReplay:      {Key: CapabilityReplay, Icon: "cap-replay", Title: "Visual replay", Body: "Step through an algorithm frame by frame and watch the data move."},
	CapabilitySandbox:     {Key: CapabilitySandbox, Icon: "cap-sandbox", Title: "Code in the browser", Body: "Write and run a solution against test cases with nothing to install."},
	CapabilityReview:      {Key: CapabilityReview, Icon: "cap-review", Title: "Spaced review", Body: "Recall prompts come back on a schedule, so what you learn stays learned."},
	CapabilityDebug:       {Key: CapabilityDebug, Icon: "cap-debug", Title: "Debug traces", Body: "Pro shows every step of your own run, line by line."},
	CapabilityCity:        {Key: CapabilityCity, Icon: "cap-city", Title: "BigO City", Body: "A map of the whole subject, so you always know where a topic sits."},
	CapabilityInterview:   {Key: CapabilityInterview, Icon: "cap-interview", Title: "Interview canvas", Body: "Practice out loud on a shared board, the way the real round runs."},
	CapabilityDojo:        {Key: CapabilityDojo, Icon: "cap-dojo", Title: "Problem dojo", Body: "Short games and recall quizzes that drill one problem until it sticks."},
}

// DefaultCapabilities is the showcase the welcome and gift mail use.
var DefaultCapabilities = []string{CapabilitySandbox, CapabilityReplay, CapabilityInterview, CapabilityDebug}

// CapabilityKeys lists every capability tile.
func CapabilityKeys() []string {
	return []string{
		CapabilityMemoryRooms, CapabilityReplay, CapabilitySandbox, CapabilityReview,
		CapabilityDebug, CapabilityCity, CapabilityInterview, CapabilityDojo,
	}
}

// resolveCapabilities keeps known keys in order, drops repeats and unknowns,
// and caps the grid at six tiles — past that the showcase is a wall.
func resolveCapabilities(keys []string) []Capability {
	out := make([]Capability, 0, len(keys))
	seen := map[string]bool{}
	for _, key := range keys {
		c, ok := capabilities[strings.TrimSpace(key)]
		if !ok || seen[c.Key] {
			continue
		}
		seen[c.Key] = true
		out = append(out, c)
		if len(out) == 6 {
			break
		}
	}
	return out
}
