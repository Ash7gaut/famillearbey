-- Affichage de la date de naissance choisi par chaque membre :
-- 'full' (avec l'année) ou 'day_month' (année masquée).
-- Sans effet si la colonne existe déjà.
ALTER TABLE family_members
  ADD COLUMN IF NOT EXISTS birth_date_display TEXT NOT NULL DEFAULT 'full'
  CHECK (birth_date_display IN ('day_month', 'full'));

-- Recharge le cache de schéma de l'API Supabase.
NOTIFY pgrst, 'reload schema';
