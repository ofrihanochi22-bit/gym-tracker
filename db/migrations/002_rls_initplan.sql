-- Wrap auth.user_id() in a sub-select so Postgres evaluates it once per query instead of once per row
-- (the form recommended in Neon's Data API access-control docs). Behaviour is unchanged.
-- Note: "GRANT USAGE ON SCHEMA auth TO authenticated" was also attempted and is a no-op (the schema is owned by
-- Neon's cloud_admin). It is not needed: Data API requests evaluate the policies correctly (verified end to end).

ALTER POLICY own_rows ON public.workouts
  USING ((select auth.user_id()) = user_id) WITH CHECK ((select auth.user_id()) = user_id);
ALTER POLICY own_rows ON public.exercise_logs
  USING ((select auth.user_id()) = user_id) WITH CHECK ((select auth.user_id()) = user_id);
ALTER POLICY own_rows ON public.user_settings
  USING ((select auth.user_id()) = user_id) WITH CHECK ((select auth.user_id()) = user_id);
