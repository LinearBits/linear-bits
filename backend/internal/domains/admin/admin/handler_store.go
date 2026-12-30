package admin

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type mcpTokenRevokerFunc = func(ctx context.Context, tx pgx.Tx, profileID string) (int64, error)

var (
	errPageNotFound          = errors.New("page not found")
	errPagePublished         = errors.New("page is published")
	errPageChanged           = errors.New("page changed")
	errPageInvalidContent    = errors.New("page content invalid")
	errPageCreateEmpty       = errors.New("page create returned nil")
	errPageAuditFailed       = errors.New("page audit failed")
	errPageQueryFailed       = errors.New("page query failed")
	errPageTransactionFailed = errors.New("page transaction failed")
)

func commitPageMutationWithMeta(
	ctx context.Context,
	tx pgx.Tx,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	entry auditEntry,
) error {
	if err := insertAuditWithMeta(ctx, tx, actor, meta, entry); err != nil {
		return errors.Join(errPageAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return errors.Join(errPageTransactionFailed, err)
	}
	return nil
}

func (h *Handler) createPageWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	in pageInput,
) (*PageRecord, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, errors.Join(errPageTransactionFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	page, err := createPage(ctx, tx, in)
	if err != nil {
		return nil, err
	}
	if page == nil {
		return nil, errPageCreateEmpty
	}
	entry := auditEntry{
		Action: auditCreate, Resource: "pages", RecordID: page.ID,
		Summary: "Created page /" + page.Slug, After: pageAuditState(page),
	}
	if err := commitPageMutationWithMeta(ctx, tx, actor, meta, entry); err != nil {
		return nil, err
	}
	return page, nil
}

func (h *Handler) updatePageWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	in pageInput,
) (*PageRecord, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, errors.Join(errPageTransactionFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	before, err := pageByIDForUpdate(ctx, tx, id)
	if err != nil {
		return nil, errors.Join(errPageQueryFailed, err)
	}
	if before == nil {
		return nil, errPageNotFound
	}
	if before.Published {
		return nil, errPagePublished
	}
	if !before.UpdatedAt.Equal(in.ExpectedUpdatedAt) {
		return nil, errPageChanged
	}
	page, err := updatePage(ctx, tx, id, in)
	if err != nil {
		return nil, err
	}
	if page == nil {
		return nil, errPageChanged
	}
	entry := auditEntry{
		Action: auditUpdate, Resource: "pages", RecordID: id,
		Summary: "Updated page /" + page.Slug,
		Before:  pageAuditState(before), After: pageAuditState(page),
	}
	if err := commitPageMutationWithMeta(ctx, tx, actor, meta, entry); err != nil {
		return nil, err
	}
	return page, nil
}

func (h *Handler) deletePageWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	expectedUpdatedAt time.Time,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return errors.Join(errPageTransactionFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	before, err := pageByIDForUpdate(ctx, tx, id)
	if err != nil {
		return errors.Join(errPageQueryFailed, err)
	}
	if before == nil {
		return errPageNotFound
	}
	if !before.UpdatedAt.Equal(expectedUpdatedAt) {
		return errPageChanged
	}
	deleted, err := deletePage(ctx, tx, id, expectedUpdatedAt)
	if err != nil {
		return errors.Join(errPageTransactionFailed, err)
	}
	if !deleted {
		return errPageChanged
	}
	entry := auditEntry{
		Action: auditDelete, Resource: "pages", RecordID: id,
		Summary: "Deleted page /" + before.Slug, Before: pageAuditState(before),
	}
	return commitPageMutationWithMeta(ctx, tx, actor, meta, entry)
}

func (h *Handler) setPagePublishedWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	published bool,
	expectedUpdatedAt time.Time,
) (*PageRecord, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, errors.Join(errPageTransactionFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	before, err := pageByIDForUpdate(ctx, tx, id)
	if err != nil {
		return nil, errors.Join(errPageQueryFailed, err)
	}
	if before == nil {
		return nil, errPageNotFound
	}
	if !before.UpdatedAt.Equal(expectedUpdatedAt) {
		return nil, errPageChanged
	}
	if published {
		if err := validatePageContent(before.Content); err != nil {
			return nil, errors.Join(errPageInvalidContent, err)
		}
	}
	page, err := setPagePublished(ctx, tx, id, published, expectedUpdatedAt)
	if err != nil {
		return nil, errors.Join(errPageTransactionFailed, err)
	}
	if page == nil {
		return nil, errPageChanged
	}
	action := auditPagePublish
	verb := "Published"
	if !published {
		action = auditPageUnpublish
		verb = "Unpublished"
	}
	entry := auditEntry{
		Action: action, Resource: "pages", RecordID: id,
		Summary: verb + " page /" + page.Slug,
		Before:  pageAuditState(before), After: pageAuditState(page),
	}
	if err := commitPageMutationWithMeta(ctx, tx, actor, meta, entry); err != nil {
		return nil, err
	}
	return page, nil
}
