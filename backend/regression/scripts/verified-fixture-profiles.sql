DO $$
BEGIN
  IF current_database() !~ '^linear_pad_(bruno|stress)_' THEN
    RAISE EXCEPTION 'verified fixtures require a disposable regression or stress database';
  END IF;
END $$;

CREATE FUNCTION public.verify_local_regression_fixture()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF lower(NEW.email) ~ '^(bruno-learner-|bruno-educator-|stress-)[a-z0-9-]+@example[.]invalid$' THEN
    NEW.email_verified_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER verify_local_regression_fixture
BEFORE INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.verify_local_regression_fixture();
