-- =====================================================================
-- RÈGLES DES AUTRES TABLES : rendez-vous, caisse, avis, salons, équipe, photos
-- À exécuter MAINTENANT, après 05, 06 et 07. Compatible avec le site en ligne.
-- Peut être relancé sans risque.
--
-- Ces règles sont « RESTRICTIVE » : elles s'ajoutent à celles qui existent
-- et ne donnent jamais un droit de plus (sauf photos : règles remplacées).
-- =====================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'call_status') THEN
    RAISE EXCEPTION 'Exécutez d''abord la migration 05.';
  END IF;
  IF to_regprocedure('public.can_read_profile(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Exécutez d''abord les migrations 06 et 07.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.owns_salon(p_salon UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.establishments WHERE id = p_salon AND owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'admin'));
$$;

CREATE OR REPLACE FUNCTION public.owns_staff(p_staff UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.staff_members s WHERE s.id = p_staff AND public.owns_salon(s.establishment_id));
$$;

CREATE OR REPLACE FUNCTION public.can_review(p_appointment UUID, p_salon UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.appointments
    WHERE id = p_appointment AND establishment_id = p_salon AND client_id = auth.uid() AND status::TEXT IN ('completed', 'paid'));
$$;

CREATE OR REPLACE FUNCTION public.appointment_in_salon(p_appointment UUID, p_salon UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_appointment IS NULL OR EXISTS (SELECT 1 FROM public.appointments WHERE id = p_appointment AND establishment_id = p_salon);
$$;

-- Pose une règle restrictive (la remplace si elle existe), seulement si la table existe
CREATE OR REPLACE FUNCTION public.kalendo_restrict(p_table TEXT, p_cmd TEXT, p_using TEXT, p_check TEXT)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE v_name TEXT := 'kalendo_' || lower(p_cmd);
BEGIN
  IF to_regclass('public.' || p_table) IS NULL THEN RETURN; END IF;
  EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_name, p_table);
  EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO anon, authenticated', v_name, p_table, p_cmd)
    || COALESCE(' USING (' || p_using || ')', '') || COALESCE(' WITH CHECK (' || p_check || ')', '');
END;
$$;

DO $$
DECLARE
  t TEXT;
  mine TEXT := '(client_id = auth.uid() OR public.owns_salon(establishment_id))';
  salon TEXT := 'public.owns_salon(establishment_id)';
  staff TEXT := 'public.owns_staff(staff_member_id)';
  boss TEXT := 'public.profile_is_admin(auth.uid())';
BEGIN
  -- Rendez-vous : écriture
  PERFORM public.kalendo_restrict('appointments', 'INSERT', NULL, mine);
  PERFORM public.kalendo_restrict('appointments', 'UPDATE', mine, mine);
  PERFORM public.kalendo_restrict('appointments', 'DELETE', salon, NULL);
  -- Caisse : le salon et l'admin
  PERFORM public.kalendo_restrict('transactions', 'SELECT', mine, NULL);
  PERFORM public.kalendo_restrict('transactions', 'INSERT', NULL, salon || ' AND public.appointment_in_salon(appointment_id, establishment_id)');
  PERFORM public.kalendo_restrict('transactions', 'UPDATE', salon, salon || ' AND public.appointment_in_salon(appointment_id, establishment_id)');
  PERFORM public.kalendo_restrict('transactions', 'DELETE', salon, NULL);
  -- Avis : seulement après un rendez-vous terminé ; le salon ne peut pas les effacer
  PERFORM public.kalendo_restrict('reviews', 'INSERT', NULL, 'client_id = auth.uid() AND public.can_review(appointment_id, establishment_id)');
  PERFORM public.kalendo_restrict('reviews', 'UPDATE', '(client_id = auth.uid() OR ' || boss || ')', '(' || boss || ' OR (client_id = auth.uid() AND public.can_review(appointment_id, establishment_id)))');
  PERFORM public.kalendo_restrict('reviews', 'DELETE', '(client_id = auth.uid() OR ' || boss || ')', NULL);
  -- Salon, prestations, équipe, liste noire
  PERFORM public.kalendo_restrict('establishments', 'INSERT', NULL, '(owner_id = auth.uid() OR ' || boss || ')');
  PERFORM public.kalendo_restrict('establishments', 'UPDATE', '(owner_id = auth.uid() OR ' || boss || ')', '(owner_id = auth.uid() OR ' || boss || ')');
  PERFORM public.kalendo_restrict('establishments', 'DELETE', '(owner_id = auth.uid() OR ' || boss || ')', NULL);
  FOREACH t IN ARRAY ARRAY['services', 'staff_members', 'client_blacklist'] LOOP
    PERFORM public.kalendo_restrict(t, 'INSERT', NULL, salon);
    PERFORM public.kalendo_restrict(t, 'UPDATE', salon, salon);
    PERFORM public.kalendo_restrict(t, 'DELETE', salon, NULL);
  END LOOP;
  PERFORM public.kalendo_restrict('client_blacklist', 'SELECT', salon, NULL);
  FOREACH t IN ARRAY ARRAY['availability_slots', 'time_off'] LOOP
    PERFORM public.kalendo_restrict(t, 'INSERT', NULL, staff);
    PERFORM public.kalendo_restrict(t, 'UPDATE', staff, staff);
    PERFORM public.kalendo_restrict(t, 'DELETE', staff, NULL);
  END LOOP;
  -- Favoris : personnels
  PERFORM public.kalendo_restrict('favorites', 'SELECT', '(client_id = auth.uid() OR ' || boss || ')', NULL);
  PERFORM public.kalendo_restrict('favorites', 'INSERT', NULL, 'client_id = auth.uid()');
  PERFORM public.kalendo_restrict('favorites', 'DELETE', '(client_id = auth.uid() OR ' || boss || ')', NULL);
  -- Abonnements et journal admin
  PERFORM public.kalendo_restrict('subscriptions', 'SELECT', '(user_id = auth.uid() OR ' || boss || ')', NULL);
  PERFORM public.kalendo_restrict('admin_logs', 'SELECT', boss, NULL);
  FOREACH t IN ARRAY ARRAY['subscriptions', 'admin_logs'] LOOP
    PERFORM public.kalendo_restrict(t, 'INSERT', NULL, boss);
    PERFORM public.kalendo_restrict(t, 'UPDATE', boss, boss);
    PERFORM public.kalendo_restrict(t, 'DELETE', boss, NULL);
  END LOOP;
  -- Vue de statistiques : chiffre d'affaires lisible par tous si elle existe
  IF to_regclass('public.admin_stats') IS NOT NULL THEN
    REVOKE ALL ON public.admin_stats FROM anon, authenticated;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.kalendo_restrict(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- Une cliente ne choisit ni le prix, ni l'état de son rendez-vous
CREATE OR REPLACE FUNCTION public.protect_appointment_fields()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE s RECORD;
BEGIN
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.establishment_id IS DISTINCT FROM OLD.establishment_id THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: un rendez-vous ne change pas de salon.' USING ERRCODE = '42501';
  END IF;
  IF public.owns_salon(NEW.establishment_id) THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' OR NEW.service_id IS DISTINCT FROM OLD.service_id THEN
    SELECT price, promo_price, promo_ends_at INTO s FROM public.services
    WHERE id = NEW.service_id AND establishment_id = NEW.establishment_id AND is_active;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: prestation absente de ce salon.' USING ERRCODE = '42501';
    END IF;
    NEW.total_price := CASE
      WHEN s.promo_price IS NOT NULL AND s.promo_price < s.price
       AND (s.promo_ends_at IS NULL OR s.promo_ends_at >= (now() AT TIME ZONE 'Africa/Algiers')::DATE)
      THEN s.promo_price ELSE s.price END;
  ELSE
    NEW.total_price := OLD.total_price;
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.staff_member_id IS DISTINCT FROM OLD.staff_member_id) AND NOT EXISTS (
    SELECT 1 FROM public.staff_members WHERE id = NEW.staff_member_id AND establishment_id = NEW.establishment_id AND is_active
  ) THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: collaborateur absent de ce salon.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status::TEXT NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: état du rendez-vous refusé.' USING ERRCODE = '42501';
    END IF;
    NEW.call_status := NULL;
  ELSE
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NOT (NEW.status::TEXT = 'cancelled' AND OLD.status::TEXT IN ('pending', 'confirmed')) THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: état du rendez-vous refusé.' USING ERRCODE = '42501';
    END IF;
    IF OLD.status::TEXT NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: ce rendez-vous n''est plus modifiable.' USING ERRCODE = '42501';
    END IF;
    NEW.call_status := OLD.call_status; -- remis à zéro par la migration 05 si la date change
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS aa_protect_appointment_fields ON public.appointments;
CREATE TRIGGER aa_protect_appointment_fields
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.protect_appointment_fields();

-- Une gérante ne change ni le propriétaire, ni la note, ni la réactivation d'un salon suspendu
CREATE OR REPLACE FUNCTION public.protect_salon_fields()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE v_status TEXT;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF; -- calcul de la note après un avis
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND public.profile_is_admin(auth.uid()) THEN RETURN NEW; END IF;

  SELECT subscription_status INTO v_status FROM public.profiles WHERE id = auth.uid();
  IF TG_OP = 'INSERT' THEN
    NEW.average_rating := 0;
    NEW.total_reviews  := 0;
  ELSE
    NEW.owner_id       := OLD.owner_id;
    NEW.is_claimed     := OLD.is_claimed;
    NEW.claimed_at     := OLD.claimed_at;
    NEW.source         := OLD.source;
    NEW.average_rating := OLD.average_rating;
    NEW.total_reviews  := OLD.total_reviews;
    IF v_status IN ('suspended', 'expired') AND NEW.is_active AND NOT COALESCE(OLD.is_active, false) THEN
      NEW.is_active := OLD.is_active;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS zz_protect_salon_fields ON public.establishments;
CREATE TRIGGER zz_protect_salon_fields
  BEFORE INSERT OR UPDATE ON public.establishments
  FOR EACH ROW EXECUTE FUNCTION public.protect_salon_fields();

-- Coordonnées de l'équipe : réservées au salon (utilisé par le nouveau site)
CREATE OR REPLACE FUNCTION public.staff_contacts(p_establishment UUID)
RETURNS TABLE (id UUID, email TEXT, phone TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT s.id, s.email, s.phone FROM public.staff_members s
  WHERE s.establishment_id = p_establishment AND public.owns_salon(p_establishment);
$$;
REVOKE ALL ON FUNCTION public.staff_contacts(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_contacts(UUID) TO authenticated;

-- Photos : le premier dossier du fichier est l'identifiant du salon
CREATE OR REPLACE FUNCTION public.owns_photo(p_path TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_folder TEXT := split_part(p_path, '/', 1);
BEGIN
  IF v_folder !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
    RETURN public.profile_is_admin(auth.uid());
  END IF;
  RETURN public.owns_salon(v_folder::UUID);
END;
$$;
DROP POLICY IF EXISTS "Allow public uploads to establishments fallback" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated uploads to establishments" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated updates to establishments" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated deletes to establishments" ON storage.objects;
DROP POLICY IF EXISTS "Salon uploads own photos" ON storage.objects;
DROP POLICY IF EXISTS "Salon updates own photos" ON storage.objects;
DROP POLICY IF EXISTS "Salon deletes own photos" ON storage.objects;
CREATE POLICY "Salon uploads own photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'establishments' AND public.owns_photo(name));
CREATE POLICY "Salon updates own photos" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'establishments' AND public.owns_photo(name))
  WITH CHECK (bucket_id = 'establishments' AND public.owns_photo(name));
CREATE POLICY "Salon deletes own photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'establishments' AND public.owns_photo(name));
-- SVG refusé : ce format peut contenir du code
UPDATE storage.buckets SET allowed_mime_types = array_remove(allowed_mime_types, 'image/svg+xml')
WHERE id = 'establishments' AND 'image/svg+xml' = ANY (allowed_mime_types);

-- Vérification : toutes les lignes doivent afficher securite_active = true
SELECT c.relname AS table_name, c.relrowsecurity AS securite_active
FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
ORDER BY c.relrowsecurity, c.relname;
