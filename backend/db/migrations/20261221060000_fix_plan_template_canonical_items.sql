-- Rewrite 5 pre-alias item_ids inserted by 20261217120000_study_lists_and_flagship_plans.sql
-- to their canonical targets in public.item_aliases so every published plan template item
-- resolves to a published, non-archived item.
WITH rewrites(template_id, old_item_id, new_item_id) AS (
  VALUES
    ('linearbits-75',  'prep-arrays-trap-rain-water',                'prep-stacks-queues-trapping-rain-water'),
    ('linearbits-150', 'prep-arrays-trap-rain-water',                'prep-stacks-queues-trapping-rain-water'),
    ('linearbits-150', 'prep-matrices-print-matrix-in-spiral-order', 'prep-matrices-spiral-matrix'),
    ('linearbits-150', 'prep-matrices-longest-increasing-path',      'prep-matrices-longest-increasing-path-in-a-matrix'),
    ('linearbits-150', 'prep-trees-serialize-and-deserialize',       'prep-trees-serialize-and-deserialize-binary-tree')
)
UPDATE public.plan_template_items ti
SET item_id = r.new_item_id
FROM rewrites r
WHERE ti.template_id = r.template_id
  AND ti.item_id = r.old_item_id
  AND NOT EXISTS (
    SELECT 1 FROM public.plan_template_items dup
    WHERE dup.template_id = r.template_id
      AND dup.item_id = r.new_item_id
  );

DELETE FROM public.plan_template_items ti
USING (
  VALUES
    ('linearbits-75',  'prep-arrays-trap-rain-water',                'prep-stacks-queues-trapping-rain-water'),
    ('linearbits-150', 'prep-arrays-trap-rain-water',                'prep-stacks-queues-trapping-rain-water'),
    ('linearbits-150', 'prep-matrices-print-matrix-in-spiral-order', 'prep-matrices-spiral-matrix'),
    ('linearbits-150', 'prep-matrices-longest-increasing-path',      'prep-matrices-longest-increasing-path-in-a-matrix'),
    ('linearbits-150', 'prep-trees-serialize-and-deserialize',       'prep-trees-serialize-and-deserialize-binary-tree')
) AS r(template_id, old_item_id, new_item_id)
WHERE ti.template_id = r.template_id
  AND ti.item_id = r.old_item_id
  AND EXISTS (
    SELECT 1 FROM public.plan_template_items dup
    WHERE dup.template_id = r.template_id
      AND dup.item_id = r.new_item_id
  );
