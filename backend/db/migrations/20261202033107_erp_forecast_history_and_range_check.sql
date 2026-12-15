-- Migration: erp_forecast_history_and_range_check
-- Created by `npm run new-migration -- erp_forecast_history_and_range_check`
--
-- Two corrections to 20261201101357_erp_forecast_methods_and_ranges:
--
-- forecast_models: a weekly model may look back three years (156 periods),
-- not two. A yearly season needs two years to start from and a third to be
-- checked against: with exactly two there is nothing left to hold back.
--
-- forecast_predictions: the range check now names both ends NOT NULL. A
-- comparison with a missing end is unknown, and a CHECK lets unknown through,
-- so a prediction could be stored with one end of its range and not the other.
--
-- Suite tables are written unqualified in a DO block, as that migration does
-- (see docs/DATABASE.md).

DO $erp$
BEGIN
    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_history_periods_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_history_periods_check
        CHECK (history_periods >= 3 AND history_periods <= 156);

    -- A prediction stored with one end only has no range: clear the stray end
    -- so the stricter check can be added.
    UPDATE forecast_predictions SET lower_bound = NULL, upper_bound = NULL
        WHERE (lower_bound IS NULL) <> (upper_bound IS NULL);

    ALTER TABLE forecast_predictions DROP CONSTRAINT IF EXISTS forecast_predictions_range_check;
    ALTER TABLE forecast_predictions ADD CONSTRAINT forecast_predictions_range_check
        CHECK ((lower_bound IS NULL AND upper_bound IS NULL)
               OR (lower_bound IS NOT NULL AND upper_bound IS NOT NULL
                   AND lower_bound >= 0 AND lower_bound <= predicted_value AND predicted_value <= upper_bound));
END
$erp$;
