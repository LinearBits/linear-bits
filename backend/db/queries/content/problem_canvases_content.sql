-- name: CatalogItemExists :one
select exists (select 1 from public.items where id = sqlc.arg(item_id)::text);
