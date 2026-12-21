package hub

import (
	"crypto/rand"
	"sync/atomic"
)

// GuestPIDPrefix namespaces the reconnect tokens that clients mint for
// themselves. A signed-in player is seated under their raw profile id, and
// profile ids are public (the leaderboards return them), so a token a client
// chose must never be able to equal one. The transport only ever emits the
// prefix for a caller with no session and strips every ':' from the token it
// is given, so a caller cannot forge a profile-bound value or another guest's.
const GuestPIDPrefix = "guest:"

// GuestPID namespaces a client-minted reconnect token. The empty token, which
// asks for no reconnect, stays empty so pid-less guests never share a seat.
func GuestPID(token string) string {
	if token == "" {
		return ""
	}
	return GuestPIDPrefix + token
}

// FreshCode returns a room code not currently in use. Codes avoid
// easily-confused characters so they read cleanly on a phone screen.
func (h *Hub) FreshCode() string {
	for i := 0; i < 64; i++ {
		code := randomCode(freshCodeLength)
		if h.getRoom(code) == nil {
			return code
		}
	}
	return randomCode(freshCodeLength)
}

const (
	codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // no I,O,0,1
	// MaxRoomCodeLength is exported so callers and tests assert the minted
	// length against one definition instead of a literal.
	MaxRoomCodeLength = 12
	maxRoomCodeLength = MaxRoomCodeLength
	// freshCodeLength is how long a minted code is. It used to be 4 — 20 bits,
	// enumerable outright — and the uniqueness check above only looks at rooms
	// that are live right now, so a code was recycled as soon as its room
	// emptied. The room's Yjs document is keyed by the code and outlives the
	// room, so a recycled or guessed code opened a stranger's saved canvas. 12
	// characters is 60 bits, matching the personal room codes the pad API mints,
	// and is the most NormalizeRoomCode will keep.
	freshCodeLength = maxRoomCodeLength
)

// NormalizeRoomCode matches the client: uppercase, strip characters outside
// codeAlphabet (so "AB-CD" and "ABCD" map to the same room), and cap length.
func NormalizeRoomCode(input string) string {
	out := make([]byte, 0, maxRoomCodeLength)
	for i := 0; i < len(input); i++ {
		c := input[i]
		if c >= 'a' && c <= 'z' {
			c -= 'a' - 'A'
		}
		for j := 0; j < len(codeAlphabet); j++ {
			if codeAlphabet[j] == c {
				out = append(out, c)
				break
			}
		}
		if len(out) >= maxRoomCodeLength {
			break
		}
	}
	return string(out)
}

var fallbackCodeSeq atomic.Uint64

func randomCode(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		// crypto/rand should never fail; synthesize a changing value so
		// FreshCodeFor cannot spin forever on a single constant code.
		seq := fallbackCodeSeq.Add(1)
		out := make([]byte, n)
		for i := range out {
			seq = seq*6364136223846793005 + 1442695040888963407
			out[i] = codeAlphabet[int((seq>>33)%uint64(len(codeAlphabet)))]
		}
		return string(out)
	}
	out := make([]byte, n)
	for i, x := range b {
		out[i] = codeAlphabet[int(x)%len(codeAlphabet)]
	}
	return string(out)
}
