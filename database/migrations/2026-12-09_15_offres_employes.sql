-- =====================================================================
-- OFFRES ET COMPTES EMPLOYÉS
-- À exécuter UNE fois dans Supabase > SQL Editor. Peut être relancé sans risque.
--
-- - offre : 'solo' (1 000 DA, une seule personne, pas d'employé) ou 'gerante'
--   (1 500 DA, la gérante + jusqu'à 3 employées ayant chacune un compte).
-- - staff_members.user_id : le compte de l'employée, une fois l'invitation acceptée.
-- - staff_invitations : lien d'invitation (copiable), valable 7 jours, à usage unique.
-- =====================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS offre TEXT NOT NULL DEFAULT 'solo' CHECK (offre IN ('solo', 'gerante'));

ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_members_user
  ON public.staff_members (user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.staff_invitations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id  UUID NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  staff_member_id   UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  email             TEXT NOT NULL,
  token             TEXT NOT NULL UNIQUE,
  expires_at        TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_est ON public.staff_invitations (establishment_id);

ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;

-- Seule la gérante du salon voit et gère ses invitations (le serveur, avec la clé service, accepte les invitations)
DROP POLICY IF EXISTS "staff_invitations_owner" ON public.staff_invitations;
CREATE POLICY "staff_invitations_owner" ON public.staff_invitations
  FOR ALL USING (public.owns_salon(establishment_id)) WITH CHECK (public.owns_salon(establishment_id));
