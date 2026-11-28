-- Persistent kitchen rules for the household (gluten free, no peanuts, etc.).
-- Applied on every Luna / meal / week AI call so families don't retype them.

ALTER TABLE public.families
  ADD COLUMN IF NOT EXISTS kitchen_rules text;

COMMENT ON COLUMN public.families.kitchen_rules IS
  'Always-on diet and kitchen rules for AI meal help (short freeform).';
