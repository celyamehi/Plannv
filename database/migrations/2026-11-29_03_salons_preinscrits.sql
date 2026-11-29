-- =====================================================================
-- SALONS PRÉINSCRITS + REVENDICATION
-- À exécuter UNE fois dans Supabase > SQL Editor (tout le fichier).
-- Peut être relancé sans risque.
--
-- - Un salon peut exister sans propriétaire (owner_id vide) : fiche
--   « non revendiquée », visible dans la recherche, sans réservation.
-- - La gérante envoie une demande de revendication ; l'admin la valide ;
--   elle reçoit un lien personnel pour créer son compte et récupérer la fiche.
-- - L'admin peut aussi envoyer directement un lien d'invitation.
-- Toutes les écritures passent par le serveur (clé service), jamais par
-- le navigateur.
-- =====================================================================

-- 1. Fiches sans propriétaire
ALTER TABLE public.establishments ALTER COLUMN owner_id DROP NOT NULL;
ALTER TABLE public.establishments
  ADD COLUMN IF NOT EXISTS is_claimed  BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS claimed_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS source      TEXT,          -- 'admin', 'csv', 'signup'
  ADD COLUMN IF NOT EXISTS instagram   TEXT;

-- Les colonnes d'adresse obligatoires dans certains schémas : on les rend souples
DO $$ BEGIN
  BEGIN ALTER TABLE public.establishments ALTER COLUMN postal_code DROP NOT NULL; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TABLE public.establishments ALTER COLUMN address     DROP NOT NULL; EXCEPTION WHEN others THEN NULL; END;
END $$;

-- Cohérence : une fiche non revendiquée n'a pas de propriétaire et ne prend pas de réservation
ALTER TABLE public.establishments DROP CONSTRAINT IF EXISTS establishments_claim_owner_check;
ALTER TABLE public.establishments
  ADD CONSTRAINT establishments_claim_owner_check
  CHECK ((is_claimed AND owner_id IS NOT NULL) OR (NOT is_claimed AND owner_id IS NULL));

CREATE INDEX IF NOT EXISTS idx_establishments_unclaimed ON public.establishments (is_claimed) WHERE NOT is_claimed;


-- 2. Demandes de revendication / invitations
CREATE TABLE IF NOT EXISTS public.establishment_claims (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id UUID NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  kind             TEXT NOT NULL DEFAULT 'request' CHECK (kind IN ('request', 'invite')),
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed', 'expired')),
  first_name       TEXT,
  last_name        TEXT,
  email            TEXT,
  phone            TEXT,
  token            UUID UNIQUE,                 -- lien personnel (créé à la validation / l'invitation)
  token_expires_at TIMESTAMPTZ,
  reviewed_by      UUID,
  reviewed_at      TIMESTAMPTZ,
  completed_by     UUID,
  completed_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_claims_status ON public.establishment_claims (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claims_establishment ON public.establishment_claims (establishment_id);

-- Aucune lecture / écriture directe depuis le navigateur : uniquement via le serveur
ALTER TABLE public.establishment_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.establishment_claims FROM anon, authenticated;

-- Journal d'audit (si audit_logs_and_terms.sql a été exécuté)
DO $$ BEGIN
  IF to_regprocedure('public.audit_row_change()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS audit_establishment_claims ON public.establishment_claims;
    CREATE TRIGGER audit_establishment_claims AFTER INSERT OR UPDATE OR DELETE ON public.establishment_claims
      FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();
  END IF;
END $$;


-- 3. Vérification
SELECT name, city, is_claimed, owner_id IS NULL AS sans_proprietaire
FROM public.establishments
ORDER BY is_claimed, name
LIMIT 20;
