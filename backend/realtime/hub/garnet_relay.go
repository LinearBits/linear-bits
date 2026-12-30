package hub

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"
)

const hubRelayChannel = "lb:hub:broadcast"

// RelayBus is the minimal pub/sub transport required by GarnetRelay so the
// standalone realtime module does not import internal/platform/garnet.
type RelayBus interface {
	Publish(ctx context.Context, channel string, payload []byte) error
	Subscribe(ctx context.Context, channel string, onMessage func([]byte)) error
}

type hubRelayEnvelope struct {
	Origin  string `json:"origin"`
	Room    string `json:"room"`
	Payload []byte `json:"payload"`
}

// GarnetRelay broadcasts encoded room messages across hub replicas using
// Microsoft Garnet pub/sub while ignoring messages originating from this replica.
type GarnetRelay struct {
	client   RelayBus
	originID string
	onRemote func(roomID string, payload []byte)
}

// NewGarnetRelay constructs a cross-replica relay helper. Returns nil when client is nil.
func NewGarnetRelay(client RelayBus, originID string, onRemote func(roomID string, payload []byte)) *GarnetRelay {
	if client == nil {
		return nil
	}
	return &GarnetRelay{
		client:   client,
		originID: originID,
		onRemote: onRemote,
	}
}

// Publish sends payload to sibling replicas for roomID.
func (r *GarnetRelay) Publish(ctx context.Context, roomID string, payload []byte) {
	if r == nil || r.client == nil || roomID == "" || len(payload) == 0 {
		return
	}
	raw, err := json.Marshal(hubRelayEnvelope{
		Origin:  r.originID,
		Room:    roomID,
		Payload: payload,
	})
	if err != nil {
		return
	}
	if err := r.client.Publish(ctx, hubRelayChannel, raw); err != nil {
		slog.DebugContext(ctx, "hub garnet relay publish failed", "room", roomID, "error", err)
	}
}

// Run subscribes to hubRelayChannel until ctx is cancelled, retrying transient disconnects.
func (r *GarnetRelay) Run(ctx context.Context) {
	if r == nil || r.client == nil {
		return
	}
	for ctx.Err() == nil {
		err := r.client.Subscribe(ctx, hubRelayChannel, func(raw []byte) {
			var env hubRelayEnvelope
			if json.Unmarshal(raw, &env) != nil || env.Origin == r.originID || env.Room == "" {
				return
			}
			if r.onRemote != nil {
				r.onRemote(env.Room, env.Payload)
			}
		})
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			slog.WarnContext(ctx, "hub garnet relay subscribe error; retrying", "error", err)
		}
		timer := time.NewTimer(time.Second)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
	}
}
