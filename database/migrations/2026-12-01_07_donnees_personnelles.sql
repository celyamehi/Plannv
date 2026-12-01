-- =====================================================================
-- DONNÉES PERSONNELLES : emails et téléphones
-- À exécuter MAINTENANT dans Supabase > SQL Editor (après la migration 06).
-- Peut être relancé sans risque. Compatible avec le site déjà en ligne
-- (seul effet visible : les avis affichent « Anonyme » jusqu'à la mise en ligne).
--
--  1. Correction de la 06 : une cliente au statut « active » qui devient pro
--     reçoit 30 jours, jamais un accès sans date de fin.
--  2. Lecture des profils : chacun le sien, un salon ses clientes, l'admin tout.
--  3. Un rendez-vous ne peut pas être rattaché au compte de quelqu'un d'autre.
--  4. Les avis affichent « Amel B. », sans ouvrir les profils.
--  5. Visiteurs : des rendez-vous, seulement les heures (ni nom, ni téléphone).
--  6. Journal d'audit et notifications : fonctions fermées au public.
-- =====================================================================

-- 1. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.profile_is_admin(p_user UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  -- Ne répond que pour le compte connecté : on ne peut pas chercher qui est admin
  SELECT p_user = auth.uid() AND EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND user_type = 'admin');
$$;

-- SECURITY INVOKER (par défaut) : current_user reste le rôle qui écrit
CREATE OR REPLACE FUNCTION public.protect_profile_rights()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_keep JSONB;
  v_end  TIMESTAMPTZ := now() + INTERVAL '30 days';
BEGIN
  -- Serveur (clé service)
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;
  -- SQL Editor et tableau de bord Supabase
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  -- Admin connecté
  IF auth.uid() IS NOT NULL AND public.profile_is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- À partir d'ici : compte ordinaire, ou création automatique à l'inscription
  IF NEW.user_type::TEXT = 'admin' THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: le rôle admin ne peut pas être choisi.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.subscription_notes := NULL;
    IF NEW.user_type::TEXT = 'professional' THEN
      NEW.subscription_status  := 'trial';
      NEW.trial_ends_at        := v_end;
      NEW.subscription_ends_at := v_end;
    ELSE
      NEW.subscription_status  := 'pending';
      NEW.trial_ends_at        := NULL;
      NEW.subscription_ends_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: identifiant non modifiable.' USING ERRCODE = '42501';
  END IF;
  IF OLD.user_type::TEXT = 'professional' AND NEW.user_type::TEXT IS DISTINCT FROM 'professional' THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: un compte professionnel ne peut pas changer de type.' USING ERRCODE = '42501';
  END IF;

  -- Première inscription d'un salon : essai de 30 jours, une seule fois
  IF OLD.user_type::TEXT = 'client' AND NEW.user_type::TEXT = 'professional'
     AND OLD.trial_ends_at IS NULL AND OLD.subscription_ends_at IS NULL
     AND COALESCE(OLD.subscription_status, 'pending') NOT IN ('suspended', 'expired') THEN
    NEW.subscription_status  := 'trial';
    NEW.trial_ends_at        := v_end;
    NEW.subscription_ends_at := v_end;
    NEW.subscription_notes   := OLD.subscription_notes;
    RETURN NEW;
  END IF;

  -- Cliente devenant pro sans droit à un essai : pas d'accès ouvert sans date de fin
  IF OLD.user_type::TEXT = 'client' AND NEW.user_type::TEXT = 'professional'
     AND OLD.subscription_ends_at IS NULL AND OLD.subscription_status IN ('trial', 'active') THEN
    NEW.subscription_status  := 'pending';
    NEW.trial_ends_at        := OLD.trial_ends_at;
    NEW.subscription_ends_at := NULL;
    NEW.subscription_notes   := OLD.subscription_notes;
    RETURN NEW;
  END IF;

  -- Passage en « expiré » permis seulement si la date est dépassée
  IF NEW.subscription_status = 'expired'
     AND OLD.subscription_status IN ('trial', 'active')
     AND OLD.subscription_ends_at < now() THEN
    v_keep := jsonb_build_object('subscription_status', 'expired');
  ELSE
    v_keep := jsonb_build_object('subscription_status', OLD.subscription_status);
  END IF;

  NEW.subscription_status  := v_keep ->> 'subscription_status';
  NEW.trial_ends_at        := OLD.trial_ends_at;
  NEW.subscription_ends_at := OLD.subscription_ends_at;
  NEW.subscription_notes   := OLD.subscription_notes;
  RETURN NEW;
END;
$$;


-- 2. ------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_appointments_client_id ON public.appointments (client_id);

CREATE OR REPLACE FUNCTION public.can_read_profile(p_profile UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    p_profile = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'admin')
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      JOIN public.establishments e ON e.id = a.establishment_id
      WHERE a.client_id = p_profile AND e.owner_id = auth.uid()
    )
  );
$$;

DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND cmd = 'SELECT' LOOP
    EXECUTE format('DROP POLICY %I ON public.profiles', p.policyname);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND cmd = 'ALL') THEN
    RAISE EXCEPTION 'Une règle « ALL » existe sur profiles : envoyez la liste des règles avant de continuer.';
  END IF;
END $$;
CREATE POLICY "Read own, own clients, or admin" ON public.profiles
  FOR SELECT TO authenticated USING (public.can_read_profile(id));
-- Visiteurs : aucune règle ne leur est ouverte, donc aucune ligne. Ne pas retirer leur droit SELECT :
-- des règles d'autres tables (salons…) consultent profiles et échoueraient pour eux.

-- 3. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_appointment_client()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND public.profile_is_admin(auth.uid()) THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' AND NEW.client_id IS NOT NULL AND NEW.client_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: rendez-vous au nom d''un autre compte.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.client_id IS DISTINCT FROM OLD.client_id THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: la cliente du rendez-vous ne peut pas être changée.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS zz_protect_appointment_client ON public.appointments;
CREATE TRIGGER zz_protect_appointment_client
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.protect_appointment_client();

-- 4. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_authors(p_establishment UUID)
RETURNS TABLE (client_id UUID, display_name TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT DISTINCT r.client_id,
    split_part(btrim(p.full_name), ' ', 1)
      || CASE WHEN btrim(p.full_name) LIKE '% %'
              THEN ' ' || upper(left(split_part(btrim(p.full_name), ' ', 2), 1)) || '.' ELSE '' END
  FROM public.reviews r JOIN public.profiles p ON p.id = r.client_id
  WHERE r.establishment_id = p_establishment AND btrim(COALESCE(p.full_name, '')) <> '' AND p.full_name NOT LIKE '%@%';
$$;
REVOKE ALL ON FUNCTION public.review_authors(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_authors(UUID) TO anon, authenticated;

-- 5. ------------------------------------------------------------------
-- L'ancien calendrier en ligne a besoin des heures : on ne laisse que ces colonnes.
REVOKE ALL ON public.appointments FROM anon;
GRANT SELECT (id, establishment_id, staff_member_id, service_id, appointment_date, start_time, end_time, status)
  ON public.appointments TO anon;

-- 6. ------------------------------------------------------------------
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.purge_old_audit_logs(integer)', 'public.create_notification(uuid, text, text, text, uuid, text)'] LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    END IF;
  END LOOP;
END $$;

-- Vérification : une seule ligne SELECT attendue
SELECT policyname, cmd, qual FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' ORDER BY cmd;
