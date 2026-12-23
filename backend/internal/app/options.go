package app

import "github.com/LinearBits/linear-bits/internal/platform/media/storage"

type openConfig struct {
	collabRelayRevokeURL func() string
	mediaStore           storage.Storage
}

// OpenOption supplies host-owned transport dependencies to Open at construction time.
type OpenOption func(*openConfig)

// WithCollabRelayRevokeURL tells the collab handler where the embedded relay
// listens so a revocation reaches live connections immediately.
func WithCollabRelayRevokeURL(url func() string) OpenOption {
	return func(c *openConfig) { c.collabRelayRevokeURL = url }
}

// WithMediaStorage wires the shared media store into lesson media uploads and
// Jobs résumé original storage.
func WithMediaStorage(store storage.Storage) OpenOption {
	return func(c *openConfig) { c.mediaStore = store }
}
