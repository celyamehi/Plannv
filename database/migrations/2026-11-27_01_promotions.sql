-- =====================================================================
-- PROMOTIONS SUR LES PRESTATIONS
-- À exécuter UNE fois dans Supabase > SQL Editor, AVANT de mettre en ligne
-- la nouvelle version du site (sinon l'enregistrement des prestations échoue).
-- =====================================================================

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS promo_price   NUMERIC(10, 2),  -- prix réduit (vide = pas de promo)
  ADD COLUMN IF NOT EXISTS promo_ends_at DATE;            -- fin de la promo (vide = sans limite)

-- Un prix promo doit être positif et inférieur au prix normal
ALTER TABLE services DROP CONSTRAINT IF EXISTS services_promo_price_check;
ALTER TABLE services
  ADD CONSTRAINT services_promo_price_check
  CHECK (promo_price IS NULL OR (promo_price >= 0 AND promo_price < price));

-- Vérification
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'services' AND column_name IN ('promo_price', 'promo_ends_at');
