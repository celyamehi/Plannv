-- =====================================================================
-- ACCÈS EMPLOYÉE ET FICHE DE LA PROPRIÉTAIRE (offre solo)
-- À exécuter UNE fois dans Supabase > SQL Editor, après la migration 2026-12-09_15.
--
-- - L'employée connectée peut LIRE ses propres rendez-vous et ses propres créneaux.
--   Ces règles s'ajoutent aux règles existantes (elles ne retirent rien) : une employée
--   ne voit jamais les rendez-vous des autres collaboratrices.
-- - Offre solo : la propriétaire a automatiquement sa propre fiche collaboratrice.
-- =====================================================================

-- Fonction sûre : donne les fiches de la personne connectée (la colonne user_id n'est pas lisible directement)
CREATE OR REPLACE FUNCTION public.mes_collaboratrices()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.staff_members WHERE user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.mes_collaboratrices() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mes_collaboratrices() TO authenticated;

-- 1. L'employée voit uniquement ses rendez-vous
DROP POLICY IF EXISTS "employee_reads_own_appointments" ON public.appointments;
CREATE POLICY "employee_reads_own_appointments" ON public.appointments
  FOR SELECT USING (
    staff_member_id IN (SELECT public.mes_collaboratrices())
  );

-- 2. L'employée voit uniquement ses créneaux et ses congés
DROP POLICY IF EXISTS "employee_reads_own_slots" ON public.availability_slots;
CREATE POLICY "employee_reads_own_slots" ON public.availability_slots
  FOR SELECT USING (
    staff_member_id IN (SELECT public.mes_collaboratrices())
  );

DROP POLICY IF EXISTS "employee_reads_own_time_off" ON public.time_off;
CREATE POLICY "employee_reads_own_time_off" ON public.time_off
  FOR SELECT USING (
    staff_member_id IN (SELECT public.mes_collaboratrices())
  );

-- 3. Offre solo : la propriétaire a sa fiche collaboratrice (créée à l'ouverture du salon)
CREATE OR REPLACE FUNCTION public.creer_fiche_proprietaire(p_establishment UUID, p_owner UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_offre TEXT;
  v_name TEXT;
BEGIN
  SELECT offre, full_name INTO v_offre, v_name FROM public.profiles WHERE id = p_owner;
  IF v_offre = 'solo' AND NOT EXISTS (
    SELECT 1 FROM public.staff_members WHERE establishment_id = p_establishment AND user_id = p_owner
  ) THEN
    INSERT INTO public.staff_members (establishment_id, first_name, last_name, is_active, user_id)
    VALUES (p_establishment, COALESCE(NULLIF(split_part(COALESCE(v_name, ''), ' ', 1), ''), 'Moi'), '', true, p_owner);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Ne jamais bloquer la création du salon à cause de cette fiche
  NULL;
END $$;

CREATE OR REPLACE FUNCTION public.trg_creer_fiche_proprietaire()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.creer_fiche_proprietaire(NEW.id, NEW.owner_id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_fiche_proprietaire ON public.establishments;
CREATE TRIGGER trg_fiche_proprietaire
  AFTER INSERT ON public.establishments
  FOR EACH ROW EXECUTE FUNCTION public.trg_creer_fiche_proprietaire();

-- Salons déjà ouverts en offre solo : on crée la fiche une fois
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id, owner_id FROM public.establishments WHERE owner_id IS NOT NULL LOOP
    PERFORM public.creer_fiche_proprietaire(r.id, r.owner_id);
  END LOOP;
END $$;
