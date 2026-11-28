-- AI cost controls: per-household daily credit counter + cached grocery ideas per meal.

-- 1) Daily AI credits (one row per household per household-local day)
CREATE TABLE IF NOT EXISTS public.ai_usage_daily (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  credits_used integer NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, usage_date)
);

COMMENT ON TABLE public.ai_usage_daily IS
  'AI requests per household per day. Written only via consume_ai_credit().';

ALTER TABLE public.ai_usage_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view household AI usage" ON public.ai_usage_daily;
CREATE POLICY "Members can view household AI usage"
  ON public.ai_usage_daily FOR SELECT
  USING (public.is_family_member(family_id));

-- Atomically spend p_cost credits if the household stays within p_limit for p_day.
-- Returns true when the credits were spent.
CREATE OR REPLACE FUNCTION public.consume_ai_credit(
  p_family_id uuid,
  p_day date,
  p_limit integer,
  p_cost integer DEFAULT 1
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_used integer;
BEGIN
  IF NOT public.is_family_member(p_family_id) THEN
    RETURN false;
  END IF;

  IF p_cost < 1 OR p_limit < p_cost THEN
    RETURN false;
  END IF;

  INSERT INTO public.ai_usage_daily AS u (family_id, usage_date, credits_used, updated_at)
  VALUES (p_family_id, p_day, p_cost, now())
  ON CONFLICT (family_id, usage_date) DO UPDATE
    SET credits_used = u.credits_used + p_cost,
        updated_at = now()
    WHERE u.credits_used + p_cost <= p_limit
  RETURNING credits_used INTO v_used;

  RETURN v_used IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_credit(uuid, date, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_ai_credit(uuid, date, integer, integer) TO authenticated;

-- 2) Grocery ideas cached per household + meal (so Today doesn't re-ask AI on every load)
CREATE TABLE IF NOT EXISTS public.meal_grocery_cache (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  meal_key text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, meal_key)
);

COMMENT ON TABLE public.meal_grocery_cache IS
  'AI grocery ideas per meal title (normalized). Filtered against the live shopping list at read time.';

ALTER TABLE public.meal_grocery_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view grocery cache" ON public.meal_grocery_cache;
CREATE POLICY "Members can view grocery cache"
  ON public.meal_grocery_cache FOR SELECT
  USING (public.is_family_member(family_id));

DROP POLICY IF EXISTS "Members can add grocery cache" ON public.meal_grocery_cache;
CREATE POLICY "Members can add grocery cache"
  ON public.meal_grocery_cache FOR INSERT
  WITH CHECK (public.is_family_member(family_id));

DROP POLICY IF EXISTS "Members can refresh grocery cache" ON public.meal_grocery_cache;
CREATE POLICY "Members can refresh grocery cache"
  ON public.meal_grocery_cache FOR UPDATE
  USING (public.is_family_member(family_id))
  WITH CHECK (public.is_family_member(family_id));
