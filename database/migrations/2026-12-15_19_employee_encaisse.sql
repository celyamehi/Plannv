-- =====================================================================
-- L'employée peut traiter ses rendez-vous : confirmer, absent, annuler, terminer
-- et encaisser SEULEMENT si la gérante l'y autorise (staff_members.peut_encaisser).
-- À exécuter une fois dans Supabase > SQL Editor.
-- =====================================================================

-- 1. Autorisation d'encaisser, décidée par la gérante pour chaque employée
ALTER TABLE public.staff_members ADD COLUMN IF NOT EXISTS peut_encaisser BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. La règle : la gérante du salon, ou l'employée de ce rendez-vous si elle a l'autorisation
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
      WHERE a.id = p_appointment AND s.user_id = auth.uid() AND s.peut_encaisser
    )
  );
$$;

-- 3. Caisse : l'employée autorisée lit et enregistre les paiements de ses rendez-vous
DROP POLICY IF EXISTS employee_reads_transactions ON public.transactions;
CREATE POLICY employee_reads_transactions ON public.transactions
  FOR SELECT TO authenticated
  USING (public.peut_encaisser(appointment_id));

DROP POLICY IF EXISTS employee_writes_transactions ON public.transactions;
CREATE POLICY employee_writes_transactions ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (public.peut_encaisser(appointment_id));

DROP POLICY IF EXISTS employee_updates_transactions ON public.transactions;
CREATE POLICY employee_updates_transactions ON public.transactions
  FOR UPDATE TO authenticated
  USING (public.peut_encaisser(appointment_id))
  WITH CHECK (public.peut_encaisser(appointment_id));

-- 4. Rendez-vous : l'employée change le statut de ses rendez-vous (sans encaisser sans autorisation)
CREATE OR REPLACE FUNCTION public.protect_appointment_fields()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE s RECORD;
  v_staff BOOLEAN;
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

  v_staff := NEW.staff_member_id IN (SELECT public.mes_collaboratrices());

  IF TG_OP = 'INSERT' THEN
    IF NEW.status::TEXT NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: état du rendez-vous refusé.' USING ERRCODE = '42501';
    END IF;
    NEW.call_status := NULL;
  ELSIF v_staff THEN
    -- Employée : mêmes actions que la gérante, sauf encaisser sans autorisation
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NEW.status::TEXT IN ('completed', 'paid', 'partial_paid') AND NOT public.peut_encaisser(NEW.id) THEN
        RAISE EXCEPTION 'KALENDO_INTERDIT: encaissement non autorisé par la gérante.' USING ERRCODE = '42501';
      END IF;
      IF NOT (
        OLD.status::TEXT IN ('pending', 'confirmed', 'completed', 'partial_paid')
        AND NEW.status::TEXT IN ('cancelled', 'no_show', 'completed', 'paid', 'partial_paid')
      ) THEN
        RAISE EXCEPTION 'KALENDO_INTERDIT: état du rendez-vous refusé.' USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSE
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NOT (NEW.status::TEXT = 'cancelled' AND OLD.status::TEXT IN ('pending', 'confirmed')) THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: état du rendez-vous refusé.' USING ERRCODE = '42501';
    END IF;
    IF OLD.status::TEXT NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'KALENDO_INTERDIT: ce rendez-vous n''est plus modifiable.' USING ERRCODE = '42501';
    END IF;
    NEW.call_status := OLD.call_status;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Les règles restrictives de la caisse (migration 08) laissent passer l'employée autorisée
SELECT public.kalendo_restrict('transactions', 'SELECT', '(client_id = auth.uid() OR public.owns_salon(establishment_id)) OR public.peut_encaisser(appointment_id)', NULL);
SELECT public.kalendo_restrict('transactions', 'INSERT', NULL,
  '(public.owns_salon(establishment_id) AND public.appointment_in_salon(appointment_id, establishment_id)) OR public.peut_encaisser(appointment_id)');
SELECT public.kalendo_restrict('transactions', 'UPDATE',
  '(public.owns_salon(establishment_id) AND public.appointment_in_salon(appointment_id, establishment_id)) OR public.peut_encaisser(appointment_id)',
  '(public.owns_salon(establishment_id) AND public.appointment_in_salon(appointment_id, establishment_id)) OR public.peut_encaisser(appointment_id)');

-- 6. Les notifications déclenchées par un changement de rendez-vous s'exécutent avec les droits du propriétaire
--    (sinon l'employée ne peut pas annuler ni marquer absent : create_notification n'est pas accessible)
ALTER FUNCTION public.notify_appointment_cancellation() SECURITY DEFINER SET search_path = public;
ALTER FUNCTION public.notify_waiting_list_on_cancellation() SECURITY DEFINER SET search_path = public;
ALTER FUNCTION public.notify_new_appointment() SECURITY DEFINER SET search_path = public;
