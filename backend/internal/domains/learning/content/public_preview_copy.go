package content

type canonicalPublicProblemCopy struct {
	Summary string
	Pattern string
	Caption string
	Cue     string
}

var canonicalPublicProblemCopyByID = map[string]canonicalPublicProblemCopy{
	"two-sum-sorted": {
		Summary: "Find two values in a sorted array whose sum matches a target.", Pattern: "Arrays",
		Caption: "The target balance has settled across Ness's shoulders as a yoke; its heavy end dips, sliding the jar under her right palm one bin inward.",
		Cue:     "sum too big, right steps in",
	},
	"valid-palindrome-core": {
		Summary: "Decide whether text reads the same forward and backward after normalization.", Pattern: "Strings",
		Caption: "The rail shortens from both ends — each Buffer's prints run on into empty air where rail was, the end vanishing under Bruno's flat hand",
		Cue:     "Ends match, step both inward",
	},
	"frequency-counts-core": {
		Summary: "Build counts that show how often each value appears.", Pattern: "Hash Maps",
		Caption: "The second 2-tag climbs the pegboard by itself toward hook 2, nosing under the lens rim to stack on its twin.",
		Cue:     "Same value, same hook, pile",
	},
	"reverse-linked-list": {
		Summary: "Reverse the direction of a singly linked list.", Pattern: "Linked Lists",
		Caption: "the old tail link has unhooked itself and glides along the beam toward her hands to become the head, the old head's clip swinging open",
		Cue:     "old tail becomes the head",
	},
	"validate-parentheses-core": {
		Summary: "Determine whether brackets are balanced and correctly nested.", Pattern: "Stacks & Queues",
		Caption: "A column of wood grain stands in empty air between the lifted square plate and the square lid in Buffer's hands — cut from one block",
		Cue:     "Closer must match the top",
	},
	"tree-traversals": {
		Summary: "Visit every node of a tree in a defined traversal order.", Pattern: "Trees",
		Caption: "The flights behind Badger's boots flatten into one straight corridor while Gigabyte's ring keeps folding the same treads back into landings.",
		Cue:     "Deep first, or level first.",
	},
	"trie-methods-core": {
		Summary: "Implement prefix-tree operations for inserting and finding words.", Pattern: "Tries",
		Caption: "Under the lens the closed box springs open and the drawer around it re-nests into a second word sharing every drawer so far.",
		Cue:     "Shared prefix means shared drawers.",
	},
	"heap-operations": {
		Summary: "Maintain priority order while adding and removing heap values.", Pattern: "Heaps",
		Caption: "Under Tya's hand a single column of the shelf swaps itself upward trophy by trophy, while every other column stands dead still.",
		Cue:     "Repair one ancestor path only.",
	},
	"sorted-matrix-search-core": {
		Summary: "Locate a target in a matrix whose rows and columns are ordered.", Pattern: "Matrices",
		Caption: "Every row she rules out slides bodily under the wall like a closing drawer, the floor shrinking between her locked arms.",
		Cue:     "Each step deletes a line.",
	},
	"department-salaries-core": {
		Summary: "Return the highest distinct salaries within each department.", Pattern: "Database",
		Caption: "Under the lens the two equal figures throw one shared shadow, and every figure behind them steps back a rank without moving a boot.",
		Cue:     "Rank inside each department separately.",
	},
	"subsets": {
		Summary: "Generate every subset of a collection of distinct values.", Pattern: "Backtracking",
		Caption: "The baskets at the finished tunnel ends are filling with jars that are still standing in the pantry bins above.",
		Cue:     "take it or skip it",
	},
	"number-of-islands": {
		Summary: "Count connected land regions in a two-dimensional grid.", Pattern: "Graphs",
		Caption: "The island he finishes trenching folds its panels shut behind him and sinks flush into the floor, counted and gone.",
		Cue:     "Each new start counts one",
	},
	"topological-sort": {
		Summary: "Order directed-graph vertices so every prerequisite appears first.", Pattern: "Graphs",
		Caption: "The parts he mounts on the way up slide along the bench and turn about, the row rebuilding itself backwards.",
		Cue:     "Mount only after children finish",
	},
	"binary-search": {
		Summary: "Find a target in a sorted collection by repeatedly narrowing the search.", Pattern: "Binary Search",
		Caption: "Parallel grooves where earlier partitions stood scar the floor, each pair half as far apart as the last, the newest still cutting itself toward his boots.",
		Cue:     "Test middle; discard impossible half.",
	},
	"climbing-stairs": {
		Summary: "Count the distinct ways to reach the top when each move climbs one or two steps.", Pattern: "Dynamic Programming",
		Caption: "The two earlier jars tip forward on their own and pour their pebbles through the air into the empty jar in the current bin.",
		Cue:     "Each stair sums two below",
	},
	"edit-distance": {
		Summary: "Find the minimum edits needed to transform one word into another.", Pattern: "Dynamic Programming",
		Caption: "The chip under his finger is climbing the diagonal by itself, a new chip forming at every corner where the two rails' tiles match.",
		Cue:     "Equal letters take the diagonal",
	},
	"interval-scheduling": {
		Summary: "Choose the largest compatible set of non-overlapping intervals.", Pattern: "Greedy",
		Caption: "Every slat Ben's fist passes over slides right on its own until its start clears the gap he just made.",
		Cue:     "Earliest finish leaves most room.",
	},
	"minimum-window-substring-core": {
		Summary: "Find the shortest substring containing every required character.", Pattern: "Sliding Window",
		Caption: "The three stacked tiles in the type case pull the frame's left upright inward under Ness's hand, one compartment emptying each time it moves.",
		Cue:     "Shrink left while still valid.",
	},
	"three-sum-core": {
		Summary: "Find unique triples whose values sum to zero.", Pattern: "Sorting",
		Caption: "A pan scale hangs in the air between her stretched hands and swings itself level the instant the third stone joins the pair.",
		Cue:     "Sorted, two hands converge inward.",
	},
	"merge-intervals-core": {
		Summary: "Combine overlapping intervals into disjoint ranges.", Pattern: "Intervals",
		Caption: "The slat under his thumbs has already swallowed a third booking that touches neither of the two — three made one.",
		Cue:     "Overlapping bookings fuse into one.",
	},
	"subarray-sum-k-core": {
		Summary: "Count contiguous subarrays whose values sum to a target.", Pattern: "Prefix Sum",
		Caption: "The stacked tags under the lens spring apart and pull a taut line back to two shelf jars that level themselves to exactly the same fill.",
		Cue:     "The complement prefix already hangs.",
	},
	"powx-n-core": {
		Summary: "Compute a base raised to an integer exponent.", Pattern: "Math",
		Caption: "The smallest gear, stamped 1, is driving the whole tower upward — each wheel doubling the one beneath it, the great wheel turning last.",
		Cue:     "square the half, halve exponent",
	},
	"file-line-iterator-core": {
		Summary: "Design an iterator that returns a text file one line at a time.", Pattern: "Streams & I/O",
		Caption: "Under the lens the next parcel unfolds itself into a line of text, then refolds the instant Leo's brush comes near.",
		Cue:     "Each Next serves one line.",
	},
	"lru-cache-core": {
		Summary: "Design a bounded key-value cache that evicts the least recently used entry.", Pattern: "System Design",
		Caption: "The link he re-clips drags the whole miniature chain forward on its own, the far link tipping itself into the bin",
		Cue:     "Touched key jumps to front",
	},
	// The hash-map Two Sum: the twentieth Free problem, toured beside its
	// sorted sibling. Caption and cue are the room's own (memory_room_seed.sql).
	"prep-arrays-two-sum": {
		Summary: "Find two values in an unsorted array whose sum matches a target.", Pattern: "Arrays",
		Caption: "The tied 2 and 7 tags swing up together and tap Quest's magnifying lens, the stored 2 found the moment the 7 arrives.",
		Cue:     "complement already on its hook",
	},
}
