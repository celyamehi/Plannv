-- =====================================================================
-- Employée désactivée = plus d'accès (rendez-vous, caisse), sans supprimer son compte.
-- Réactivée = accès rétabli automatiquement. À exécuter une fois dans Supabase > SQL Editor.
-- =====================================================================

-- 1. Les fiches désactivées ne donnent plus accès à l'espace de l'employée
CREATE OR REPLACE FUNCTION public.mes_collaboratrices()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.staff_members WHERE user_id = auth.uid() AND is_active
$$;

-- 2. Ni la caisse ni l'encaissement pour une fiche désactivée
CREATE OR REPLACE FUNCTION public.peut_encaisser(p_appointment UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_appointment IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.appointments a
      JOIN public.establishments e ON e.id = a.establishment_id
      WHERE a.id = p_appointment AND e.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      JOIN public.staff_members s ON s.id = a.staff_member_id
      WHERE a.id = p_appointment AND s.user_id = auth.uid() AND s.peut_encaisser AND s.is_active
    )
  );
$$;

-- 3. Une employée désactivée n'est pas une pro qui doit créer son salon : on le détecte
CREATE OR REPLACE FUNCTION public.suis_collaboratrice()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.staff_members WHERE user_id = auth.uid())
$$;
REVOKE ALL ON FUNCTION public.suis_collaboratrice() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.suis_collaboratrice() TO authenticated;
