-- Gym Tracker – initial schema (D23). Applied to Neon project "gym-tracker" (wild-math-27290729), branch main.
-- Every table is protected by RLS: a user can only read and write their own rows.
-- Deletion is soft (deleted_at), so the API role has no DELETE privilege.
-- updated_at is set by the server on every write and drives incremental sync pulls.

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TABLE public.workouts (
  id          uuid PRIMARY KEY,
  user_id     text NOT NULL DEFAULT (auth.user_id()),
  started_at  timestamptz NOT NULL,
  ended_at    timestamptz,
  regions     text[] NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

CREATE TABLE public.exercise_logs (
  id           uuid PRIMARY KEY,
  workout_id   uuid NOT NULL REFERENCES public.workouts(id),
  user_id      text NOT NULL DEFAULT (auth.user_id()),
  exercise_id  text NOT NULL,
  sets         integer NOT NULL CHECK (sets > 0),
  reps         integer NOT NULL CHECK (reps > 0),
  weight_kg    numeric(6,2) NOT NULL DEFAULT 0 CHECK (weight_kg >= 0),
  note         text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz
);

CREATE TABLE public.user_settings (
  user_id             text PRIMARY KEY DEFAULT (auth.user_id()),
  rest_timer_enabled  boolean NOT NULL DEFAULT false,
  rest_seconds        integer NOT NULL DEFAULT 90 CHECK (rest_seconds > 0),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX workouts_user_updated ON public.workouts (user_id, updated_at);
CREATE INDEX exercise_logs_user_updated ON public.exercise_logs (user_id, updated_at);
CREATE INDEX exercise_logs_workout ON public.exercise_logs (workout_id);

CREATE TRIGGER workouts_touch BEFORE INSERT OR UPDATE ON public.workouts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER exercise_logs_touch BEFORE INSERT OR UPDATE ON public.exercise_logs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER user_settings_touch BEFORE INSERT OR UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_rows ON public.workouts FOR ALL TO authenticated
  USING (user_id = auth.user_id()) WITH CHECK (user_id = auth.user_id());
CREATE POLICY own_rows ON public.exercise_logs FOR ALL TO authenticated
  USING (user_id = auth.user_id()) WITH CHECK (user_id = auth.user_id());
CREATE POLICY own_rows ON public.user_settings FOR ALL TO authenticated
  USING (user_id = auth.user_id()) WITH CHECK (user_id = auth.user_id());

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.workouts, public.exercise_logs, public.user_settings TO authenticated;
REVOKE ALL ON public.workouts, public.exercise_logs, public.user_settings FROM anonymous;
