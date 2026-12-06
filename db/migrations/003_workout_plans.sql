-- Saved workouts (D28). Applied to Neon project "gym-tracker" (wild-math-27290729), branch main.
-- A plan is edited and synced as one unit, so its exercises live in a jsonb array, in run order:
--   [{"exercise_id": "...", "sets": 3, "reps": 10, "weight_kg": 40, "rest_seconds": 90 | null}]
-- workouts.plan_id records which plan a workout was started from. There is no foreign key on purpose:
-- sync pushes each table on its own, and plans are only ever soft-deleted.

CREATE TABLE public.workout_plans (
  id            uuid PRIMARY KEY,
  user_id       text NOT NULL DEFAULT (auth.user_id()),
  name          text NOT NULL CHECK (length(trim(name)) > 0),
  sort_order    integer NOT NULL DEFAULT 0,
  items         jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  last_used_at  timestamptz,
  created_at    timestamptz NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);

CREATE INDEX workout_plans_user_updated ON public.workout_plans (user_id, updated_at);

CREATE TRIGGER workout_plans_touch BEFORE INSERT OR UPDATE ON public.workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_rows ON public.workout_plans FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id) WITH CHECK ((select auth.user_id()) = user_id);

GRANT SELECT, INSERT, UPDATE ON public.workout_plans TO authenticated;
REVOKE ALL ON public.workout_plans FROM anonymous;

ALTER TABLE public.workouts ADD COLUMN plan_id uuid;
