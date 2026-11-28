-- ============================================================================
-- 015_meal_slots_snack.sql
-- Breakfast, lunch, dinner, and snack are independent slots per day.
-- Dinner stays in `title`, now optional; a row needs at least one slot.
-- Special meals (any future date). Safe to re-run.
-- ============================================================================

ALTER TABLE public.meal_plans
  ADD COLUMN IF NOT EXISTS snack_title text;

COMMENT ON COLUMN public.meal_plans.snack_title IS
  'Optional household snack for this day.';

ALTER TABLE public.meal_plans
  ALTER COLUMN title DROP NOT NULL;

COMMENT ON COLUMN public.meal_plans.title IS
  'Dinner for this day (optional since 015).';

ALTER TABLE public.meal_plans
  DROP CONSTRAINT IF EXISTS meal_plans_has_a_meal;

ALTER TABLE public.meal_plans
  ADD CONSTRAINT meal_plans_has_a_meal CHECK (
    coalesce(nullif(trim(title), ''),
             nullif(trim(breakfast_title), ''),
             nullif(trim(lunch_title), ''),
             nullif(trim(snack_title), '')) IS NOT NULL
  );

-- Everyday meals plan 7 days ahead; special meals (Thanksgiving, a birthday) can be set any
-- future date. The slots listed here are special: AI week plans never replace them.
ALTER TABLE public.meal_plans
  ADD COLUMN IF NOT EXISTS special_slots text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.meal_plans
  DROP CONSTRAINT IF EXISTS meal_plans_special_slots_check;

ALTER TABLE public.meal_plans
  ADD CONSTRAINT meal_plans_special_slots_check CHECK (
    special_slots <@ ARRAY['breakfast', 'lunch', 'dinner', 'snack']::text[]
  );

CREATE INDEX IF NOT EXISTS idx_meal_plans_special
  ON public.meal_plans (family_id, plan_date)
  WHERE special_slots <> '{}';

-- Groceries remember which planned meal they were added for,
-- so removing that meal can take its unbought items off the list.
ALTER TABLE public.list_items
  ADD COLUMN IF NOT EXISTS meal_plan_date date,
  ADD COLUMN IF NOT EXISTS meal_slot text;

ALTER TABLE public.list_items
  DROP CONSTRAINT IF EXISTS list_items_meal_slot_check;

ALTER TABLE public.list_items
  ADD CONSTRAINT list_items_meal_slot_check CHECK (
    meal_slot IS NULL OR meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack')
  );

CREATE INDEX IF NOT EXISTS idx_list_items_meal
  ON public.list_items (family_id, meal_plan_date, meal_slot)
  WHERE meal_plan_date IS NOT NULL;
