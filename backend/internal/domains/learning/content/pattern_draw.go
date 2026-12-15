package content

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"sort"
	"strconv"
	"strings"
)

func checkpointQuestionOrder(cp *ContentCheckpoint, viewerID string) []int {
	order := make([]int, len(cp.Questions))
	for i := range order {
		order[i] = i
	}
	if cp.QuestKind != "pattern" || cp.DrawCount == nil || len(order) != 48 || *cp.DrawCount > 16 {
		return order
	}

	// Pattern Quest IDs 01..16, 17..32, and 33..48 are three variants of the
	// same sixteen shapes. Select one variant per shape before dealing repeats.
	var groups [16][3]int
	for shape := range groups {
		for variant := range groups[shape] {
			groups[shape][variant] = -1
		}
	}
	for index, question := range cp.Questions {
		marker := strings.LastIndex(question.ID, "-pq-")
		if marker < 0 {
			return order
		}
		ordinal, err := strconv.Atoi(question.ID[marker+4:])
		if err != nil || ordinal < 1 || ordinal > 48 {
			return order
		}
		shape, variant := (ordinal-1)%16, (ordinal-1)/16
		if groups[shape][variant] >= 0 {
			return order
		}
		groups[shape][variant] = index
	}

	seed := cp.ID + "\x00" + cp.ContentVersion + "\x00" + viewerID
	type rankedShape struct {
		index int
		hash  [sha256.Size]byte
	}
	ranked := make([]rankedShape, len(groups))
	for shape := range groups {
		ranked[shape] = rankedShape{
			index: shape,
			hash:  sha256.Sum256([]byte(seed + "\x00shape\x00" + strconv.Itoa(shape))),
		}
	}
	sort.Slice(ranked, func(i, j int) bool {
		return bytes.Compare(ranked[i].hash[:], ranked[j].hash[:]) < 0
	})

	selected := make([]bool, len(order))
	dealt := make([]int, 0, len(order))
	for _, shape := range ranked {
		hash := sha256.Sum256([]byte(seed + "\x00variant\x00" + strconv.Itoa(shape.index)))
		variant := int(binary.BigEndian.Uint64(hash[:8]) % 3)
		index := groups[shape.index][variant]
		if index < 0 {
			return order
		}
		dealt = append(dealt, index)
		selected[index] = true
	}
	for _, index := range order {
		if !selected[index] {
			dealt = append(dealt, index)
		}
	}
	return dealt
}
