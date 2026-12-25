-- name: CatalogItemExists :one
select exists (select 1 from learn.items where id = sqlc.arg(item_id)::text);
