CREATE OR REPLACE FUNCTION public.sync_profile_to_erp_users()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    previous_bypass text;
    erp_schema text;
BEGIN
    IF NEW.email IS DISTINCT FROM OLD.email OR NEW.display_name IS DISTINCT FROM OLD.display_name THEN
        erp_schema := CASE WHEN to_regclass('kernel.users') IS NULL THEN 'public' ELSE 'kernel' END;
        previous_bypass := current_setting('app.bypass_rls', true);
        PERFORM set_config('app.bypass_rls', 'true', true);
        EXECUTE format(
            'UPDATE %I.users
                SET full_name = COALESCE(NULLIF(btrim($2), ''''), full_name),
                    updated_at = now()
              WHERE pad_profile_id = $1 AND deleted_at IS NULL',
            erp_schema
        ) USING NEW.id, NEW.display_name;
        PERFORM set_config('app.bypass_rls', COALESCE(previous_bypass, ''), true);
    END IF;
    RETURN NULL;
END;
$function$;
