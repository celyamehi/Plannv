-- Salons préinscrits : la gérante crée son compte (étape 1), puis Kalendo valide avant d'activer le salon.
-- À exécuter une fois dans Supabase > SQL Editor. Sans risque si relancé.

-- Compte de la personne qui demande le salon (rempli dès la demande)
ALTER TABLE public.establishment_claims
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Premier arrivé : une seule demande avec compte en attente par salon
CREATE UNIQUE INDEX IF NOT EXISTS establishment_claims_one_pending_per_salon
  ON public.establishment_claims (establishment_id)
  WHERE status = 'pending' AND user_id IS NOT NULL;

-- Un compte ne peut attendre la validation que d'un seul salon à la fois
CREATE UNIQUE INDEX IF NOT EXISTS establishment_claims_one_pending_per_user
  ON public.establishment_claims (user_id)
  WHERE status = 'pending' AND user_id IS NOT NULL;
