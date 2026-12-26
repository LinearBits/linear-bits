package db

import "embed"

//go:embed migrations/*/*.sql
var Migrations embed.FS

//go:embed seeds/content_seed.sql
var ContentSeedSQL []byte

//go:embed seeds/enrichment_seed.sql
var EnrichmentSeedSQL []byte

// Derived Memory Room spec digest + neighbour graph (migration 189). Generated
// by linear-learn's `npm run export-memory-room-specs-sql`; carries no operator
// data, so re-applying it can never destroy anything hand-made.
//
//go:embed seeds/memory_room_seed.sql
var MemoryRoomSeedSQL []byte

//go:embed seeds/achievement_seed.sql
var AchievementSeedSQL []byte

//go:embed seeds/jobtrace_seed.sql
var JobtraceSeedSQL []byte
