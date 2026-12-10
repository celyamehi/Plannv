-- =====================================================================
-- FORMULE ÉQUIPE (plus de 3 employées, jusqu'à 10 comptes : gérante + 9 employées)
-- À exécuter UNE fois dans Supabase > SQL Editor, après la migration 2026-12-09_15.
-- =====================================================================

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_offre_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_offre_check CHECK (offre IN ('solo', 'gerante', 'equipe'));
