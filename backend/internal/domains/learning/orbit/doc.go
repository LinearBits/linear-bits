// Package orbit stores how a problem landed for the people who met it: one
// recall reaction per person per entity, and short comments beneath it.
// The learn client draws the result as an atom — three electron shells, one per
// vote, with each reactor sitting on the shell they chose.
//
// # The vocabulary is the content reaction bar's
//
// Reactions are not free-form emoji and not review grades. They are the three
// votes the scene and animation bars already use: Clicks (locks-in), Over the
// Top (over-the-top), and Fuzzy (hard-to-picture). The allowed set lives in
// migration 296's CHECK constraint and in models.go; the two must move together.
//
// # One reaction per person
//
// orbit_reactions is keyed (entity_type, entity_id, profile_id). Reacting again
// moves you to another shell rather than adding a second vote — that is what
// lets the orbit rendering place each person exactly once.
//
// # Reads are public, writes need an account
//
// Anyone may read an orbit, including a guest deciding whether to sign up: the
// counts are the point of the surface. Writes require a real (non-anonymous)
// account so a Guest-XXXX profile never lands on a shell, and so a comment has
// a name and a face beside it. Comments are capped at 280 characters in the
// handler and in the column, are soft deleted (own or moderator), and the
// author column is nullable so an erased account leaves the thread readable.
//
// # Entities are opaque ids
//
// entity_id is a text id with no foreign key, the same convention as
// problem_submissions.problem_id. entity_type says which id space the id
// belongs to (a catalog item, a memory room, a plan template, an article slug,
// ...). Reads take any id, but a vote or a comment is refused with 404 unless
// Store.EntityVisible finds the id live in its space: a published catalog item
// (a memory room is keyed by its item), course, topic or plan template, or a
// published or bundled article. Scenes vote in content_reactions, so no orbit
// write lands on one.
//
// # One vote store per entity
//
// A memory room's toolbar chips and its comments share this package's
// orbit_reactions row (migration 320 moved the old content_reactions room votes
// here), so a room has one tally and a comment carries the vote its author cast
// on the chips. content_reactions keeps scenes, animations and games, which
// have no thread.
//
// The client decides where reactions are offered at all: a plan template or an
// article is comments only, and a signed-out viewer is never shown a vote it
// cannot cast.
//
// # The kill switch
//
// Every route closes on the `orbit` release flag — reads included, since a
// social surface is taken down for its content, not for its writes.
package orbit
