package credential

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// chainSubmitTimeout bounds ChainAnchorer.Submit, called inside SaveAnchor
// while its per-candidate row locks are still held.
const chainSubmitTimeout = 30 * time.Second

// AnchoringEnabled reports whether the anchoring worker should run (opt-in).
func AnchoringEnabled() bool {
	v := strings.TrimSpace(os.Getenv("CREDENTIAL_ANCHORING_ENABLED"))
	return v == "1" || strings.EqualFold(v, "true")
}

func envInt64(name string, def int64) int64 {
	if v, err := strconv.ParseInt(strings.TrimSpace(os.Getenv(name)), 10, 64); err == nil && v > 0 {
		return v
	}
	return def
}

// NewAnchorWorkerFromEnv builds the worker from CREDENTIAL_ANCHOR_* env vars.
func NewAnchorWorkerFromEnv(repo *Repository, chain ChainAnchorer) *AnchorWorker {
	return NewAnchorWorker(repo, chain,
		envInt64("CREDENTIAL_ANCHOR_CHAIN_ID", 8453),
		int(envInt64("CREDENTIAL_ANCHOR_BATCH", 256)),
		time.Duration(envInt64("CREDENTIAL_ANCHOR_INTERVAL_SECONDS", 300))*time.Second,
	)
}

// ChainAnchorer publishes a Merkle root to a chain. It is optional: when nil, the
// worker still computes and stores roots + inclusion proofs (status "pending"),
// so proofs are servable immediately and on-chain publication is a separate,
// later "confirmed" step. A real implementation submits a transaction to an L2.
type ChainAnchorer interface {
	Submit(ctx context.Context, root []byte) (txHash []byte, err error)
}

type anchorCandidate struct {
	credentialID string
	evidenceHash []byte
}

// anchorLeaf is one persisted evidence revision with its inclusion proof.
type anchorLeaf struct {
	credentialID string
	evidenceHash []byte
	index        int
	proofHex     []string
}

// PendingForAnchor returns issued credentials whose current evidence revision is
// not yet in an anchor batch. Legacy NULL and older-revision links do not block.
func (r *Repository) PendingForAnchor(ctx context.Context, limit int) ([]anchorCandidate, error) {
	const q = `
		select c.id::text, ce.evidence_hash
		from public.credentials c
		join public.credential_evidence ce on ce.id = c.evidence_id
		where c.status = 'issued'
		  and not exists (
			select 1
			from public.credential_anchor_leaves cal
			where cal.credential_id = c.id
			  and cal.evidence_hash = ce.evidence_hash
		  )
		order by c.issued_at asc
		limit $1`
	rows, err := r.db.Pool().Query(ctx, q, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []anchorCandidate
	for rows.Next() {
		var c anchorCandidate
		if err := rows.Scan(&c.credentialID, &c.evidenceHash); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// SaveAnchor persists a batch: one anchor row plus its leaves and proofs.
// chain may be nil, in which case the batch is stored "pending" with no
// tx_hash for a later on-chain publication step.
//
// Publishing to chain happens INSIDE this function, after every candidate is
// locked and revalidated below, deliberately: a Merkle root is a commitment
// over its exact leaf set, so once it is submitted on-chain there is no way
// to drop a leaf that turned out stale without invalidating the root itself.
// Validating first — and holding the row locks through the Submit call, so a
// concurrent reissue blocks instead of racing past the check — means a stale
// candidate aborts the batch before any gas is spent or any root is wasted,
// rather than after.
func (r *Repository) SaveAnchor(ctx context.Context, root []byte, chainID int64, chain ChainAnchorer, leaves []anchorLeaf) (string, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)

	// PendingForAnchor runs before this transaction, so a reissue may have
	// changed evidence since, or another worker may be racing the same
	// candidate. Lock every credential row and revalidate the exact hash and
	// membership before submitting anything on-chain or persisting any part of
	// the batch. Issue takes the same row lock before committing a re-sign, so
	// either the prior revision commits first and remains historical, or this
	// stale batch observes the new hash here and aborts — before Submit runs.
	credentialUIDs := make([]pgtype.UUID, len(leaves))
	const lockCandidate = `
		select ce.evidence_hash
		from public.credentials c
		join public.credential_evidence ce on ce.id = c.evidence_id
		where c.id = $1 and c.status = 'issued'
		for update of c`
	const membershipExists = `
		select exists (
			select 1
			from public.credential_anchor_leaves
			where credential_id = $1 and evidence_hash = $2
		)`
	// Pipelined: a batch is up to hundreds of leaves, and one round trip per
	// statement kept every row lock held for the whole serial walk. The server
	// still runs them in leaf order, so lock order is unchanged.
	checks := &pgx.Batch{}
	for i, leaf := range leaves {
		credentialUIDs[i], err = database.ParseUUID(leaf.credentialID)
		if err != nil {
			return "", err
		}
		checks.Queue(lockCandidate, credentialUIDs[i])
		checks.Queue(membershipExists, credentialUIDs[i], leaf.evidenceHash)
	}
	if err := verifyAnchorCandidates(tx.SendBatch(ctx, checks), leaves); err != nil {
		return "", err
	}

	status := "pending"
	var txHash []byte
	if chain != nil {
		// Submit runs with the row locks above still held, on purpose (see the
		// comment on SaveAnchor) — but AnchorWorker.Run passes its own
		// long-lived, undeadlined context, so a stalled or slow chain RPC
		// would otherwise hold those locks and a pooled connection open
		// indefinitely. Bound it independently of the caller's context.
		submitCtx, cancel := context.WithTimeout(ctx, chainSubmitTimeout)
		submitted, submitErr := chain.Submit(submitCtx, root)
		cancel()
		if submitErr != nil {
			return "", submitErr
		}
		txHash = submitted
		status = "confirmed"
	}

	var confirmedAt pgtype.Timestamptz
	var tx32 []byte
	if len(txHash) == 32 {
		tx32 = txHash
	}
	if status == "confirmed" {
		confirmedAt = pgtype.Timestamptz{Time: time.Now().UTC(), Valid: true}
	}
	var anchorID string
	const insertAnchor = `
		insert into public.credential_anchors (merkle_root, chain_id, tx_hash, status, leaf_count, confirmed_at)
		values ($1, $2, $3, $4, $5, $6)
		returning id::text`
	if err := tx.QueryRow(ctx, insertAnchor, root, chainID, tx32, status, len(leaves), confirmedAt).Scan(&anchorID); err != nil {
		return "", err
	}
	anchorUID, err := database.ParseUUID(anchorID)
	if err != nil {
		return "", err
	}
	const insertLeaf = `
		insert into public.credential_anchor_leaves
			(anchor_id, credential_id, evidence_hash, leaf_index, proof)
		values ($1, $2, $3, $4, $5::jsonb)`
	inserts := &pgx.Batch{}
	for i, leaf := range leaves {
		proofJSON, err := json.Marshal(leaf.proofHex)
		if err != nil {
			return "", err
		}
		inserts.Queue(insertLeaf,
			anchorUID, credentialUIDs[i], leaf.evidenceHash, leaf.index, string(proofJSON),
		)
	}
	if err := tx.SendBatch(ctx, inserts).Close(); err != nil {
		return "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return anchorID, nil
}

// verifyAnchorCandidates reads the lock and membership results queued per leaf
// and closes the batch, so the transaction is usable again afterwards.
func verifyAnchorCandidates(results pgx.BatchResults, leaves []anchorLeaf) error {
	defer results.Close()
	for _, leaf := range leaves {
		var currentEvidenceHash []byte
		if err := results.QueryRow().Scan(&currentEvidenceHash); err != nil {
			if database.IsNoRows(err) {
				return fmt.Errorf("anchor candidate %s is no longer issued", leaf.credentialID)
			}
			return err
		}
		if len(leaf.evidenceHash) != 32 || !bytes.Equal(currentEvidenceHash, leaf.evidenceHash) {
			return fmt.Errorf("anchor candidate %s evidence changed", leaf.credentialID)
		}
		var alreadyAnchored bool
		if err := results.QueryRow().Scan(&alreadyAnchored); err != nil {
			return err
		}
		if alreadyAnchored {
			return fmt.Errorf("anchor candidate %s already has membership", leaf.credentialID)
		}
	}
	return results.Close()
}

// AnchorWorker batches un-anchored credentials into Merkle roots.
type AnchorWorker struct {
	repo     *Repository
	chain    ChainAnchorer
	chainID  int64
	batch    int
	interval time.Duration
}

// NewAnchorWorker builds a worker. chain may be nil (roots stored "pending").
func NewAnchorWorker(repo *Repository, chain ChainAnchorer, chainID int64, batch int, interval time.Duration) *AnchorWorker {
	if batch <= 0 {
		batch = 256
	}
	if interval <= 0 {
		interval = 5 * time.Minute
	}
	if chainID <= 0 {
		chainID = 8453 // Base mainnet — the intended anchoring chain
	}
	return &AnchorWorker{repo: repo, chain: chain, chainID: chainID, batch: batch, interval: interval}
}

// AnchorOnce processes a single batch and returns how many credentials it anchored.
func (w *AnchorWorker) AnchorOnce(ctx context.Context) (int, error) {
	candidates, err := w.repo.PendingForAnchor(ctx, w.batch)
	if err != nil {
		return 0, err
	}
	if len(candidates) == 0 {
		return 0, nil
	}
	leaves := make([][]byte, len(candidates))
	for i, c := range candidates {
		leaves[i] = credentialLeaf(c.credentialID, c.evidenceHash)
	}
	root, proofs := buildMerkleTree(leaves)

	anchorLeaves := make([]anchorLeaf, len(candidates))
	for i, c := range candidates {
		hexProof := make([]string, len(proofs[i]))
		for j, sib := range proofs[i] {
			hexProof[j] = hex.EncodeToString(sib)
		}
		anchorLeaves[i] = anchorLeaf{
			credentialID: c.credentialID,
			evidenceHash: c.evidenceHash,
			index:        i,
			proofHex:     hexProof,
		}
	}
	if _, err := w.repo.SaveAnchor(ctx, root, w.chainID, w.chain, anchorLeaves); err != nil {
		return 0, err
	}
	return len(candidates), nil
}

// Run loops AnchorOnce on the configured interval until ctx is cancelled.
func (w *AnchorWorker) Run(ctx context.Context) {
	ticker := time.NewTicker(w.interval)
	defer ticker.Stop()
	for {
		if n, err := w.AnchorOnce(ctx); err != nil {
			slog.Warn("credential anchor worker: batch failed", "error", err)
		} else if n > 0 {
			slog.Info("credential anchor worker: anchored batch", "credentials", n, "chain_id", w.chainID)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
