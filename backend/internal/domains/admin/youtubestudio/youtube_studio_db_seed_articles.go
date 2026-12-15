package youtubestudio

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type youtubeEditorialScript struct {
	ID             string          `json:"id"`
	CategoryID     string          `json:"categoryId"`
	Title          string          `json:"title"`
	Series         string          `json:"series"`
	Pattern        string          `json:"pattern"`
	Difficulty     string          `json:"difficulty"`
	KeyConcept     string          `json:"keyConcept"`
	ThumbnailIdea  string          `json:"thumbnailIdea"`
	YouTubeDesc    string          `json:"youtubeDesc"`
	DurationLabel  string          `json:"durationLabel"`
	Transcript     string          `json:"transcript"`
	ChaptersJSON   json.RawMessage `json:"chapters"`
	BaselineDigest string          `json:"baselineDigest"`
}

var youtubeEditorialScriptsCache struct {
	mu      sync.Mutex
	path    string
	modTime time.Time
	size    int64
	scripts []youtubeEditorialScript
}

func loadYouTubeEditorialScripts() []youtubeEditorialScript {
	path := filepath.Join(youtubeStudioRootDir(), "data", "editorial-scripts.json")
	info, statErr := os.Stat(path)
	if statErr != nil {
		return nil
	}
	youtubeEditorialScriptsCache.mu.Lock()
	if youtubeEditorialScriptsCache.path == path &&
		youtubeEditorialScriptsCache.size == info.Size() &&
		youtubeEditorialScriptsCache.modTime.Equal(info.ModTime()) &&
		youtubeEditorialScriptsCache.scripts != nil {
		cached := make([]youtubeEditorialScript, len(youtubeEditorialScriptsCache.scripts))
		copy(cached, youtubeEditorialScriptsCache.scripts)
		youtubeEditorialScriptsCache.mu.Unlock()
		return cached
	}
	youtubeEditorialScriptsCache.mu.Unlock()

	data, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	var manifest struct {
		SchemaVersion int                      `json:"schemaVersion"`
		Scripts       []youtubeEditorialScript `json:"scripts"`
	}
	if err := json.Unmarshal(data, &manifest); err != nil || manifest.SchemaVersion != 1 {
		return nil
	}

	youtubeEditorialScriptsCache.mu.Lock()
	youtubeEditorialScriptsCache.path = path
	youtubeEditorialScriptsCache.size = info.Size()
	youtubeEditorialScriptsCache.modTime = info.ModTime()
	youtubeEditorialScriptsCache.scripts = make([]youtubeEditorialScript, len(manifest.Scripts))
	copy(youtubeEditorialScriptsCache.scripts, manifest.Scripts)
	youtubeEditorialScriptsCache.mu.Unlock()

	return manifest.Scripts
}

func youtubeEditorialBaselineDigest(rec *YouTubeScriptRecord, version YouTubeScriptVersion) string {
	fields := []string{rec.Title, rec.KeyConcept, rec.ThumbnailIdea, rec.YouTubeDesc, version.Transcript}
	sum := sha256.Sum256([]byte(strings.Join(fields, "\x00")))
	return hex.EncodeToString(sum[:])
}

// youtubeEditorialNotes marks a version the editorial manifest wrote.
const youtubeEditorialNotes = "Adapted from the saved conversation archive. First-person narration is reconstructed, not a verbatim user transcript; human editorial review is pending."

// youtubeEditorialDigest names one manifest draft. The reconcile records it in
// the script's metadata once applied, because an operator may then edit that
// version in place and no version would match the manifest text any more.
func youtubeEditorialDigest(item youtubeEditorialScript) string {
	sum := sha256.Sum256([]byte(item.Transcript))
	return hex.EncodeToString(sum[:])
}

func scriptEditorialDigest(rec *YouTubeScriptRecord) string {
	var meta struct {
		EditorialDigest string `json:"editorialDigest"`
	}
	_ = json.Unmarshal(rec.MetadataJSON, &meta)
	return meta.EditorialDigest
}

func withEditorialDigest(raw json.RawMessage, digest string) json.RawMessage {
	meta := make(map[string]any)
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &meta)
	}
	meta["editorialDigest"] = digest
	b, err := json.Marshal(meta)
	if err != nil {
		return raw
	}
	return b
}

func reconcileYouTubeEditorialScript(existing *YouTubeScriptRecord, item youtubeEditorialScript, now time.Time) (*YouTubeScriptRecord, bool) {
	if item.ID == "" || item.Title == "" || item.Transcript == "" || !json.Valid(item.ChaptersJSON) {
		return existing, false
	}
	digest := youtubeEditorialDigest(item)
	words := countSpokenWords(item.Transcript)
	seconds := estimateSecondsFromWords(words)
	version := YouTubeScriptVersion{
		ScriptID:       item.ID,
		Stage:          "edited",
		SourceScriptID: item.ID,
		Title:          item.Title,
		DurationLabel:  firstNonEmpty(item.DurationLabel, formatDurationLabel(seconds)),
		EstSeconds:     seconds,
		SpokenWords:    words,
		Transcript:     item.Transcript,
		BlocksJSON:     json.RawMessage("[]"),
		ChaptersJSON:   item.ChaptersJSON,
		Notes:          youtubeEditorialNotes,
		CreatedAt:      now,
	}
	if existing == nil {
		version.ID = item.ID + ":v1"
		version.VersionNumber = 1
		version.VersionLabel = "v1 · Editorial Draft"
		version.Stage = "raw"
		rec := &YouTubeScriptRecord{
			ID:                  item.ID,
			Title:               item.Title,
			CategoryID:          item.CategoryID,
			Series:              item.Series,
			Pattern:             item.Pattern,
			Difficulty:          item.Difficulty,
			ProductionStatus:    "draft",
			ActiveVersionID:     version.ID,
			ActiveVersionNumber: 1,
			KeyConcept:          item.KeyConcept,
			ThumbnailIdea:       item.ThumbnailIdea,
			YouTubeDesc:         item.YouTubeDesc,
			VisualCuesJSON:      json.RawMessage("[]"),
			SlidesJSON:          json.RawMessage("[]"),
			ReviewJSON:          json.RawMessage("{}"),
			MetadataJSON:        withEditorialDigest(nil, digest),
			Versions:            []YouTubeScriptVersion{version},
			Tags:                []YouTubeScriptTag{{ID: item.ID + ":tag:" + item.CategoryID, ScriptID: item.ID, Tag: item.CategoryID, Color: "violet", CreatedAt: now}},
			Bookmarks:           []YouTubeScriptBookmark{},
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		archiveSeedScript(rec)
		return rec, true
	}
	if len(existing.Versions) == 0 {
		return existing, false
	}
	applied := scriptEditorialDigest(existing)
	if applied == digest {
		return existing, false
	}
	maxVersion := 0
	for _, previous := range existing.Versions {
		if previous.Transcript == item.Transcript {
			return existing, false
		}
		// A row reconciled before the digest was recorded: its editorial
		// version is there, edited in place since.
		if applied == "" && previous.Notes == youtubeEditorialNotes {
			return existing, false
		}
		if previous.VersionNumber > maxVersion {
			maxVersion = previous.VersionNumber
		}
	}
	version.VersionNumber = maxVersion + 1
	version.ID = fmt.Sprintf("%s:v%d", item.ID, version.VersionNumber)
	version.VersionLabel = fmt.Sprintf("v%d · Canonical Editorial Draft", version.VersionNumber)
	next := *existing
	next.Versions = append(append([]YouTubeScriptVersion(nil), existing.Versions...), version)
	next.MetadataJSON = withEditorialDigest(existing.MetadataJSON, digest)
	next.UpdatedAt = now
	if len(existing.Versions) == 1 && existing.Versions[0].VersionNumber == 1 &&
		existing.ActiveVersionID == existing.Versions[0].ID && existing.ActiveVersionNumber == 1 &&
		item.BaselineDigest != "" && youtubeEditorialBaselineDigest(existing, existing.Versions[0]) == item.BaselineDigest {
		next.ActiveVersionID = version.ID
		next.ActiveVersionNumber = version.VersionNumber
		next.Title = item.Title
		next.KeyConcept = item.KeyConcept
		next.ThumbnailIdea = item.ThumbnailIdea
		next.YouTubeDesc = item.YouTubeDesc
		next.ProductionStatus = "review"
	}
	return &next, true
}

func parseJSArrayAssignment(filePath string) ([]map[string]any, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}
	content := strings.TrimSpace(string(data))
	eqIdx := strings.Index(content, "=")
	if eqIdx == -1 {
		return nil, fmt.Errorf("no assignment in %s", filePath)
	}
	jsonPart := strings.TrimSpace(content[eqIdx+1:])
	jsonPart = strings.TrimSuffix(jsonPart, ";")
	jsonPart = strings.TrimSpace(jsonPart)
	var out []map[string]any
	if err := json.Unmarshal([]byte(jsonPart), &out); err != nil {
		return nil, err
	}
	return out, nil
}

func parseJSObjectAssignment(filePath string) (map[string]any, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}
	content := strings.TrimSpace(string(data))
	eqIdx := strings.Index(content, "=")
	if eqIdx == -1 {
		return nil, fmt.Errorf("no assignment in %s", filePath)
	}
	jsonPart := strings.TrimSpace(content[eqIdx+1:])
	jsonPart = strings.TrimSuffix(jsonPart, ";")
	jsonPart = strings.TrimSpace(jsonPart)
	var out map[string]any
	if err := json.Unmarshal([]byte(jsonPart), &out); err != nil {
		return nil, err
	}
	return out, nil
}

func asMapSlice(v any) []map[string]any {
	arr, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]map[string]any, 0, len(arr))
	for _, elem := range arr {
		if m, ok := elem.(map[string]any); ok {
			out = append(out, m)
		}
	}
	return out
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func asString(v any, def string) string {
	if s, ok := v.(string); ok && strings.TrimSpace(s) != "" {
		return strings.TrimSpace(s)
	}
	return def
}

func asStringSlice(v any) []string {
	arr, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(arr))
	for _, item := range arr {
		if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
			out = append(out, strings.TrimSpace(s))
		}
	}
	return out
}

func buildSeedArticlesFromDisk() []*StudioArticleRecord {
	root := youtubeStudioRootDir()
	// The Studio shell ships in source builds without the private script bundle.
	if _, err := os.Stat(filepath.Join(root, "js", "views", "tools-views.js")); err != nil {
		return nil
	}
	now := time.Now().UTC()
	seedDefs := []struct {
		slug        string
		title       string
		subtitle    string
		status      string
		category    string
		difficulty  string
		pattern     string
		readMinutes int
		featured    bool
		bookmarked  bool
		staged      bool
		stagedNote  string
		summary     string
		invariant   string
		tags        []string
	}{
		{
			slug: "why-you-remember-the-road", title: "Why You Remember the Road After the Detour",
			subtitle: "How navigation, prediction error, and spatial anchors turn fragile facts into durable paths.",
			status:   "published", category: "Memory science", difficulty: "Foundational", pattern: "Spatial Navigation",
			readMinutes: 8, featured: true, bookmarked: true, staged: true,
			stagedNote: "Lead Spatial Mind essay — verifying stops & narration alignment",
			summary:    "Your brain was built to remember places before it was asked to remember syntax.",
			invariant:  "Place-anchored retrieval cues survive interference far longer than flat rote lists.",
			tags:       []string{"spatial-memory", "hippocampus", "method-of-loci"},
		},
		{
			slug: "your-mind-is-a-map", title: "Your Mind Is a Map, Not a Filing Cabinet",
			subtitle: "Place cells, grid cells, and why cognitive maps organize abstract concepts just like physical rooms.",
			status:   "published", category: "Memory science", difficulty: "Foundational", pattern: "Cognitive Maps",
			readMinutes: 9, featured: true, bookmarked: false,
			summary:   "How hippocampal place cells and entorhinal grid cells map both physical rooms and abstract conceptual spaces.",
			invariant: "Every concept has coordinates in a relational graph; learning is building the edges between landmarks.",
			tags:      []string{"cognitive-map", "place-cells", "grid-cells"},
		},
		{
			slug: "what-stress-does-to-recall", title: "What Stress Does to Recall Under the Clock",
			subtitle: "Why high-pressure interviews collapse working memory — and how spatial cues bypass the bottleneck.",
			status:   "published", category: "Cognitive psychology", difficulty: "Intermediate", pattern: "Working Memory",
			readMinutes: 7, featured: true, bookmarked: false,
			summary:   "Under time pressure, prefrontal working memory narrows; spatial landmarks offload state to durable episodic retrieval.",
			invariant: "Externalize the invariant first so working memory only tracks one pointer transition at a time.",
			tags:      []string{"interview-stress", "working-memory", "retrieval"},
		},
		{
			slug: "why-stories-outlive-outlines", title: "Why Stories Outlive Outlines",
			subtitle: "Causal chains vs bullet lists: why your mind retains conflict and state transitions.",
			status:   "published", category: "Learning science", difficulty: "Foundational", pattern: "Causal Chains",
			readMinutes: 8, featured: false, bookmarked: false,
			summary:   "Outlines group items by category; stories bind items by cause and effect, making every step pull the next into memory.",
			invariant: "Each room in a sequence must answer what broke in the previous room.",
			tags:      []string{"narrative", "causal-binding", "retention"},
		},
		{
			slug: "the-forgetting-curve-is-not-a-law", title: "The Forgetting Curve Is Not a Law",
			subtitle: "Ebbinghaus measured nonsense syllables. Rich encodings change the slope entirely.",
			status:   "published", category: "Memory science", difficulty: "Intermediate", pattern: "Spaced Retrieval",
			readMinutes: 9, featured: false, bookmarked: true,
			summary:   "Decay is a function of encoding depth and retrieval structure, not an immutable timer.",
			invariant: "Meaningful structural invariants decay orders of magnitude slower than arbitrary token pairs.",
			tags:      []string{"ebbinghaus", "spaced-repetition", "encoding"},
		},
		{
			slug: "the-map-is-not-only-for-places", title: "The Map Is Not Only for Places",
			subtitle: "How the same neural navigation machinery traverses social hierarchies, state machines, and code.",
			status:   "published", category: "Memory science", difficulty: "Intermediate", pattern: "Relational Graphs",
			readMinutes: 8, featured: false, bookmarked: false,
			summary:   "Constantinescu, Behrens, and Tolman showed that grid-like coding generalizes to non-spatial conceptual dimensions.",
			invariant: "Any state transition with a clear invariant can be walked like a physical corridor.",
			tags:      []string{"abstract-navigation", "state-space", "cognitive-map"},
		},
		{
			slug: "the-ancient-walk-through-the-hall", title: "The Ancient Walk Through the Hall",
			subtitle: "From Simonides of Ceos to modern memory athletes: the engineering rules of a memory palace.",
			status:   "published", category: "Method of loci", difficulty: "Foundational", pattern: "Memory Palace",
			readMinutes: 10, featured: true, bookmarked: false,
			summary:   "How ordered architectural loci turn sequential recall into a deterministic walk.",
			invariant: "Fixed locus order + vivid causal interaction = O(1) indexed recall.",
			tags:      []string{"simonides", "method-of-loci", "memory-palace"},
		},
		{
			slug: "engineering-memory-scenes", title: "Engineering Memory Scenes That Don't Blur",
			subtitle: "Why generic icons fade while concrete, tactile physical interactions lock invariants in place.",
			status:   "published", category: "Method of loci", difficulty: "Intermediate", pattern: "Scene Design",
			readMinutes: 9, featured: false, bookmarked: false,
			summary:   "Distinctiveness, physical tension, and clear lighting prevent adjacent memory rooms from colliding.",
			invariant: "One room, one invariant, one physical action that proves why the rule holds.",
			tags:      []string{"scene-grammar", "distinctiveness", "encoding"},
		},
		{
			slug: "learning-by-moving", title: "Learning by Moving Through the Problem",
			subtitle: "Embodied cognition, active traversal, and why stepping through state beats passive reading.",
			status:   "published", category: "Learning science", difficulty: "Foundational", pattern: "Active Traversal",
			readMinutes: 8, featured: false, bookmarked: false,
			summary:   "Active agency — choosing the next doorway and predicting the state change — doubles retention over passive watching.",
			invariant: "Predict the next state before advancing the pointer.",
			tags:      []string{"embodied-cognition", "active-learning", "prediction"},
		},
		{
			slug: "palaces-for-abstract-material", title: "Palaces for Abstract Material",
			subtitle: "Translating invariants, recursion trees, and pointer boundaries into physical architecture.",
			status:   "published", category: "Method of loci", difficulty: "Advanced", pattern: "Structural Mapping",
			readMinutes: 10, featured: false, bookmarked: false,
			summary:   "Abstract formulas fail in memory when they lack a physical constraint; architecture makes boundaries visible.",
			invariant: "Map the boundary condition to a physical threshold that cannot be crossed without satisfying the guard.",
			tags:      []string{"abstract-palace", "invariants", "recursion"},
		},
		{
			slug: "how-to-build-a-room-that-holds", title: "How to Build a Room That Holds Under Pressure",
			subtitle: "Designing four-stop memory walks for algorithms, systems, and technical interviews.",
			status:   "published", category: "Method of loci", difficulty: "Intermediate", pattern: "Four-Stop Walk",
			readMinutes: 9, featured: true, bookmarked: false,
			summary:   "A four-stop room walk (Trap, Invariant, Dry Run, Boundary) gives you a repeatable blueprint for any algorithm.",
			invariant: "Anchor the failure mode at the threshold and the invariant at the center table.",
			tags:      []string{"four-stop-walk", "interview-prep", "memory-room"},
		},
		{
			slug: "from-the-perceptron-to-the-winter", title: "From the Perceptron to the First AI Winter",
			subtitle: "Rosenblatt'sMark I Perceptron, linear separability, and why XOR froze neural network research.",
			status:   "published", category: "AI history", difficulty: "Foundational", pattern: "Linear Separability",
			readMinutes: 9, featured: false, bookmarked: false,
			summary:   "A single hyperplane can separate linearly separable classes, but fails when parity requires a folded representation.",
			invariant: "Without hidden representations, a single linear threshold cannot separate XOR.",
			tags:      []string{"perceptron", "xor", "ai-history"},
		},
		{
			slug: "the-quiet-return-of-backpropagation", title: "The Quiet Return of Backpropagation",
			subtitle: "How the chain rule of calculus unlocked multi-layer representations and credit assignment.",
			status:   "published", category: "AI history", difficulty: "Intermediate", pattern: "Credit Assignment",
			readMinutes: 10, featured: false, bookmarked: false,
			summary:   "Backpropagation routes error gradients backward through composed functions so hidden layers learn useful features.",
			invariant: "Local gradient × upstream signal = exact blame assignment across depth.",
			tags:      []string{"backpropagation", "chain-rule", "representations"},
		},
		{
			slug: "how-convolutions-learned-to-see", title: "How Convolutions Learned to See",
			subtitle: "Hubel & Wiesel's visual cortex, weight sharing, and translation invariance in LeNet and AlexNet.",
			status:   "published", category: "AI history", difficulty: "Intermediate", pattern: "Spatial Inductives",
			readMinutes: 9, featured: false, bookmarked: false,
			summary:   "By sliding shared local filters across space, convolutional networks bake translation invariance into the architecture.",
			invariant: "A feature detector that matters in one corner of an image matters everywhere.",
			tags:      []string{"cnn", "weight-sharing", "computer-vision"},
		},
		{
			slug: "the-bottleneck-that-broke-recurrence", title: "The Bottleneck That Broke Recurrence",
			subtitle: "Why squashing an entire sentence into one fixed-size vector starved long-range dependencies.",
			status:   "published", category: "AI history", difficulty: "Intermediate", pattern: "Information Bottleneck",
			readMinutes: 8, featured: false, bookmarked: false,
			summary:   "Sequential RNNs and encoder-decoder bottlenecks forced early tokens to survive dozens of matrix multiplications.",
			invariant: "Fixed-width recurrent state loses fidelity linearly with sequence distance unless direct lookup exists.",
			tags:      []string{"rnn", "seq2seq", "bottleneck"},
		},
		{
			slug: "attention-eliminated-the-wait", title: "Attention Eliminated the Wait",
			subtitle: "Queries, keys, values, and how Transformers turned sequential recurrence into parallel content lookup.",
			status:   "published", category: "AI history", difficulty: "Intermediate", pattern: "Self-Attention",
			readMinutes: 10, featured: true, bookmarked: false,
			summary:   "Self-attention lets every token query every other token in O(1) path length, trading sequential wait for parallel matrix math.",
			invariant: "Direct content-addressable lookup (Q·Kᵀ) replaces fragile step-by-step state relay.",
			tags:      []string{"transformers", "self-attention", "qkv"},
		},
		{
			slug: "when-scale-unlocked-emergence", title: "When Scale Unlocked Emergence",
			subtitle: "Scaling laws, next-token prediction, and why predicting the next word forces a world model.",
			status:   "published", category: "AI history", difficulty: "Advanced", pattern: "Scaling Laws",
			readMinutes: 10, featured: false, bookmarked: false,
			summary:   "Compressing trillions of tokens under a next-token objective forces networks to internalize syntax, logic, and causal structure.",
			invariant: "Optimal compression of a causal text stream requires learning the underlying generator.",
			tags:      []string{"scaling-laws", "in-context-learning", "llms"},
		},
		{
			slug: "two-sum-complement-lens", title: "Two Sum: The Complement Ledger Invariant",
			subtitle: "Why checking the hash map before inserting the current element eliminates self-pairing and O(n²) scans.",
			status:   "published", category: "Arrays & Hashing", difficulty: "Foundational", pattern: "Hash Map Lookup",
			readMinutes: 6, featured: true, bookmarked: true, staged: true,
			stagedNote: "Companion article for Flagship #01 Two Sum — synced with v4 script",
			summary:    "Instead of searching forward for a partner, record what you have seen and ask whether your complement is already waiting.",
			invariant:  "At index i, seen maps every value in nums[0..i-1] to its index; check target - nums[i] BEFORE inserting nums[i].",
			tags:       []string{"two-sum", "hash-map", "complement-invariant"},
		},
		{
			slug: "two-sum-sorted-pincer", title: "Two Sum II: The Sorted Pincer Proof",
			subtitle: "How monotonic order lets two opposite-end pointers eliminate an entire row or column on every comparison.",
			status:   "published", category: "Two Pointers", difficulty: "Foundational", pattern: "Opposite-Ends Pointers",
			readMinutes: 7, featured: true, bookmarked: false,
			summary:   "When the array is sorted, the sum of the extremes tells you with 100% certainty which boundary cannot be part of the answer.",
			invariant: "All pairs outside [L, R] have been provably eliminated; if nums[L] + nums[R] > target, R cannot pair with any index >= L.",
			tags:      []string{"two-pointers", "sorted-array", "elimination-proof"},
		},
		{
			slug: "three-sum-sort-pin-squeeze", title: "3Sum: Sort, Pin, Squeeze & Skip Duplicates",
			subtitle: "Reducing k-sum to Two Sum II while guaranteeing zero duplicate triplets in O(1) auxiliary space.",
			status:   "review", category: "Two Pointers", difficulty: "Intermediate", pattern: "Sort + Two Pointers",
			readMinutes: 9, featured: true, bookmarked: true,
			summary:   "By sorting once and pinning index i, 3Sum collapses into a Two Sum II pincer scan on i+1..n-1 with deterministic duplicate skipping.",
			invariant: "For fixed i (with nums[i] != nums[i-1]), L and R sweep [i+1..n-1] for -nums[i] and advance past identical values after each match.",
			tags:      []string{"3sum", "two-pointers", "duplicate-skipping"},
		},
		{
			slug: "bfs-wavefront-invariant", title: "Shortest Reach: The Two-Distance Wavefront Queue",
			subtitle: "Why a FIFO queue guarantees minimum-edge paths in unweighted graphs and grid mazes.",
			status:   "unpublished", category: "Graphs & BFS", difficulty: "Intermediate", pattern: "Breadth-First Search",
			readMinutes: 8, featured: false, bookmarked: false,
			summary:   "Breadth-first search expands in concentric rings; the FIFO queue holds at most two adjacent distance layers at any moment.",
			invariant: "Every node in the queue is at distance d or d+1, with all distance-d nodes ahead of all distance-(d+1) nodes.",
			tags:      []string{"bfs", "graphs", "shortest-path"},
		},
	}

	out := make([]*StudioArticleRecord, 0, len(seedDefs))
	for _, d := range seedDefs {
		tagsBytes, _ := json.Marshal(d.tags)
		artMeta := map[string]any{
			"slug":     d.slug,
			"title":    d.title,
			"subtitle": d.subtitle,
		}
		if d.staged {
			artMeta["isStaged"] = true
			artMeta["stagedNote"] = d.stagedNote
		}
		artBytes, _ := json.Marshal(artMeta)
		var pubAt *time.Time
		if d.status == "published" {
			t := now
			pubAt = &t
		}
		ver := StudioArticleVersion{
			ID:            d.slug + ":v1",
			ArticleSlug:   d.slug,
			VersionNumber: 1,
			VersionLabel:  "v1 · Canonical Studio Edition",
			Status:        d.status,
			Title:         d.title,
			ArticleJSON:   artBytes,
			Notes:         "Seeded from LinearBits Articles Studio catalog",
			CreatedAt:     now,
		}
		out = append(out, &StudioArticleRecord{
			Slug:                d.slug,
			Title:               d.title,
			Subtitle:            d.subtitle,
			Status:              d.status,
			Category:            d.category,
			Difficulty:          d.difficulty,
			Pattern:             d.pattern,
			ReadMinutes:         d.readMinutes,
			Featured:            d.featured,
			IsBookmarked:        d.bookmarked,
			IsStaged:            d.staged,
			StagedNote:          d.stagedNote,
			Summary:             d.summary,
			Invariant:           d.invariant,
			ActiveVersionNumber: 1,
			TagsJSON:            tagsBytes,
			ArticleJSON:         artBytes,
			ReviewNotes:         "Seeded canonical studio article",
			PublishedAt:         pubAt,
			Versions:            []StudioArticleVersion{ver},
			CreatedAt:           now,
			UpdatedAt:           now,
		})
	}
	return out
}

func sortedKeys(m map[string]map[string]any) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

func ensureMemStoreSeeded() {
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	if globalYouTubeMemStore.seeded && len(globalYouTubeMemStore.scripts) > 0 {
		return
	}
	for _, s := range buildSeedScriptsFromDisk() {
		if _, deleted := globalYouTubeMemStore.scriptTombstones[s.ID]; deleted {
			continue
		}
		globalYouTubeMemStore.scripts[s.ID] = s
	}
	for _, item := range loadYouTubeEditorialScripts() {
		if _, deleted := globalYouTubeMemStore.scriptTombstones[item.ID]; deleted {
			continue
		}
		if rec, changed := reconcileYouTubeEditorialScript(globalYouTubeMemStore.scripts[item.ID], item, time.Now().UTC()); changed {
			globalYouTubeMemStore.scripts[item.ID] = rec
		}
	}
	if len(globalYouTubeMemStore.articles) == 0 {
		for _, a := range buildSeedArticlesFromDisk() {
			if _, deleted := globalYouTubeMemStore.articleTombstones[a.Slug]; deleted {
				continue
			}
			globalYouTubeMemStore.articles[a.Slug] = a
		}
	}
	globalYouTubeMemStore.seeded = true
}
