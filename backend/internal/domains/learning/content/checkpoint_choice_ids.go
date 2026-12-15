package content

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"slices"
)

// checkpointChoiceIDScheme names how a checkpoint's choice ids are derived and
// in what order its choices are listed. It is folded into every checkpoint
// content version, so a payload fetched under another scheme (the original
// scheme named choices `<questionId>#<authoredIndex>`) is refused by the
// grader's content-version check, and by the unknown-choice check behind it,
// instead of being graded as wrong answers. Change it whenever the derivation
// or the listing order changes.
const checkpointChoiceIDScheme = "ids2"
const patternDrawScheme = "shapes1"

// choiceIDBytes is how much of a choice's digest becomes its public id (hex
// encoded, so 16 characters). The id only has to be unique among the 2 to 8
// choices of one question; it is not a secret and not a capability.
const choiceIDBytes = 8

// checkpointContentVersion is the version a checkpoint is served and graded
// under: the authored version plus the id scheme.
func checkpointContentVersion(authored string) string {
	return authored + "+" + checkpointChoiceIDScheme
}

func checkpointServedVersion(authored, questKind string) string {
	version := checkpointContentVersion(authored)
	if questKind == "pattern" {
		return version + "+" + patternDrawScheme
	}
	return version
}

// authoredCheckpointVersion picks the authored version of a checkpoint: the
// item's own, then the version declared inside its body, then "1".
func authoredCheckpointVersion(itemVersion, bodyVersion string) string {
	if itemVersion != "" {
		return itemVersion
	}
	if bodyVersion != "" {
		return bodyVersion
	}
	return "1"
}

// choiceArrangement says how one question's choices are published.
type choiceArrangement struct {
	// IDs is the public id of each choice, indexed by authored position.
	IDs []string
	// Order lists authored positions in the order the choices are served.
	Order []int
}

// arrangeChoices is the single derivation behind everything a learner sees of
// a checkpoint's choices and everything the grader accepts: the checkpoint
// endpoint, the quiz body of the item endpoint and the grade key all call it.
//
// A choice's id is derived from the item id, the served content version, the
// question id and the choice's own text. It does not depend on where the
// choice was authored, on its siblings, or on whether it is correct, so the id
// reveals nothing but the text it was derived from. A choice with an explicit
// authored id keeps it verbatim.
//
// Choices are served in digest order, which is a function of the same inputs
// and nothing else: stable for one version of an item, unrelated to the
// authored order, and not correlated with which choice is right. (Authors
// habitually put the right answer first; that habit must not be readable from
// either the order or the ids.)
//
// The id is a bare content hash rather than a MAC under a server secret. The
// ids are public by design and carry no correctness information, so a key adds
// no protection, while tying them to a secret that is rotated, or that differs
// between replicas mid-deploy, would make honest learners' answers stop
// matching.
//
// labels must already be trimmed; explicitIDs holds the trimmed authored id or
// "" for each choice. Identically worded choices (an authoring slip) are told
// apart by their order of appearance, which is the only place authored order
// still matters.
func arrangeChoices(itemID, version, questionID string, explicitIDs, labels []string) choiceArrangement {
	digests := make([][sha256.Size]byte, len(labels))
	seen := make(map[string]int, len(labels))
	for i, label := range labels {
		digests[i] = choiceDigest(itemID, version, questionID, label, seen[label])
		seen[label]++
	}
	order := make([]int, len(labels))
	for i := range order {
		order[i] = i
	}
	slices.SortFunc(order, func(a, b int) int { return bytes.Compare(digests[a][:], digests[b][:]) })
	ids := make([]string, len(labels))
	for i := range ids {
		if explicitIDs[i] != "" {
			ids[i] = explicitIDs[i]
			continue
		}
		ids[i] = hex.EncodeToString(digests[i][:choiceIDBytes])
	}
	return choiceArrangement{IDs: ids, Order: order}
}

func choiceDigest(itemID, version, questionID, label string, occurrence int) [sha256.Size]byte {
	h := sha256.New()
	// Length-prefix every field so ("ab","c") and ("a","bc") cannot collide.
	field := func(s string) {
		var n [8]byte
		binary.BigEndian.PutUint64(n[:], uint64(len(s)))
		h.Write(n[:])
		h.Write([]byte(s))
	}
	field("linear-pad/checkpoint-choice/" + checkpointChoiceIDScheme)
	field(itemID)
	field(version)
	field(questionID)
	field(label)
	var n [8]byte
	binary.BigEndian.PutUint64(n[:], uint64(occurrence))
	h.Write(n[:])
	var sum [sha256.Size]byte
	h.Sum(sum[:0])
	return sum
}
