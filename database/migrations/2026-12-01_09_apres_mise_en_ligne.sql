-- =====================================================================
-- À EXÉCUTER APRÈS LA MISE EN LIGNE DU NOUVEAU SITE (et après 05 à 08).
-- Avant, l'ancien calendrier montrerait des créneaux pris comme libres
-- et les pages des salons n'afficheraient plus l'équipe.
-- Peut être relancé sans risque.
-- =====================================================================
DO $$ BEGIN
  IF to_regprocedure('public.staff_contacts(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Exécutez d''abord les migrations 05 à 08.';
  END IF;
END $$;

-- 1. Rendez-vous : la cliente concernée, le salon, l'admin. Plus rien pour les visiteurs.
DROP POLICY IF EXISTS "Anyone can view staff busy slots" ON public.appointments;
SELECT public.kalendo_restrict('appointments', 'SELECT', '(client_id = auth.uid() OR public.owns_salon(establishment_id))', NULL);
REVOKE ALL ON public.appointments FROM anon;
-- La recherche publique compte les rendez-vous : elle recevra simplement zéro ligne
GRANT SELECT (id, establishment_id, appointment_date, start_time, status) ON public.appointments TO anon;

-- 2. Équipe : email, téléphone et compte ne sont plus lisibles (le salon passe par staff_contacts)
REVOKE SELECT ON public.staff_members FROM anon, authenticated;
GRANT SELECT (id, establishment_id, first_name, last_name, avatar_url, title, bio, specialties,
              is_active, can_book_online, created_at, updated_at)
  ON public.staff_members TO anon, authenticated;

-- Vérification : aucune ligne attendue
SELECT grantee, column_name FROM information_schema.column_privileges
WHERE table_schema = 'public' AND table_name = 'staff_members' AND privilege_type = 'SELECT'
  AND grantee IN ('anon', 'authenticated') AND column_name IN ('email', 'phone', 'profile_id');
