-- Migration: erp_forecast_methods_and_ranges
-- Created by `npm run new-migration -- erp_forecast_methods_and_ranges`
--
-- Demand forecasting gains methods for trend (holt_linear), a repeating
-- season (holt_winters) and demand that arrives in occasional periods
-- (croston), an automatic choice between them (auto), and a range around
-- each prediction.
--
-- forecast_models: the settings the new methods read, the method an automatic
-- model settled on, and what training measured (fit_summary). A weekly model
-- can now look back two years (104 periods), which a yearly season needs.
-- forecast_predictions: the range each period's demand should fall in.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md). The statements sit in a DO
-- block because sqlc, which reads every migration and has no search_path,
-- cannot resolve an unqualified suite table in ALTER TABLE; it does not look
-- inside a DO body.

DO $erp$
BEGIN
    ALTER TABLE forecast_models
        ADD COLUMN IF NOT EXISTS smoothing_beta numeric(4,3) DEFAULT 0.1 NOT NULL,
        ADD COLUMN IF NOT EXISTS smoothing_gamma numeric(4,3) DEFAULT 0.1 NOT NULL,
        ADD COLUMN IF NOT EXISTS season_length integer DEFAULT 12 NOT NULL,
        ADD COLUMN IF NOT EXISTS coverage_percent integer DEFAULT 80 NOT NULL,
        ADD COLUMN IF NOT EXISTS selected_model_type text,
        ADD COLUMN IF NOT EXISTS fit_summary jsonb;

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_model_type_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_model_type_check
        CHECK (model_type = ANY (ARRAY['auto'::text, 'exponential_smoothing'::text, 'moving_average'::text,
                                       'holt_linear'::text, 'holt_winters'::text, 'croston'::text]));

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_history_periods_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_history_periods_check
        CHECK (history_periods >= 3 AND history_periods <= 104);

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_smoothing_beta_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_smoothing_beta_check
        CHECK (smoothing_beta > 0 AND smoothing_beta <= 1);

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_smoothing_gamma_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_smoothing_gamma_check
        CHECK (smoothing_gamma > 0 AND smoothing_gamma <= 1);

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_season_length_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_season_length_check
        CHECK (season_length >= 2 AND season_length <= 52);

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_coverage_percent_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_coverage_percent_check
        CHECK (coverage_percent >= 50 AND coverage_percent <= 99);

    -- The method that produced the predictions: never 'auto' itself.
    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_selected_model_type_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_selected_model_type_check
        CHECK (selected_model_type IS NULL
               OR selected_model_type = ANY (ARRAY['exponential_smoothing'::text, 'moving_average'::text,
                                                   'holt_linear'::text, 'holt_winters'::text, 'croston'::text]));

    ALTER TABLE forecast_models DROP CONSTRAINT IF EXISTS forecast_models_fit_summary_check;
    ALTER TABLE forecast_models ADD CONSTRAINT forecast_models_fit_summary_check
        CHECK (fit_summary IS NULL OR jsonb_typeof(fit_summary) = 'object'::text);

    ALTER TABLE forecast_predictions
        ADD COLUMN IF NOT EXISTS lower_bound numeric(14,4),
        ADD COLUMN IF NOT EXISTS upper_bound numeric(14,4);

    -- A prediction has both ends of its range or neither, and sits inside it.
    ALTER TABLE forecast_predictions DROP CONSTRAINT IF EXISTS forecast_predictions_range_check;
    ALTER TABLE forecast_predictions ADD CONSTRAINT forecast_predictions_range_check
        CHECK ((lower_bound IS NULL AND upper_bound IS NULL)
               OR (lower_bound >= 0 AND lower_bound <= predicted_value AND predicted_value <= upper_bound));
END
$erp$;
