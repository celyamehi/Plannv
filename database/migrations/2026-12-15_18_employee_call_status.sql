-- =====================================================================
-- L'employée peut confirmer / annuler l'appel de ses propres rendez-vous
-- Le trigger protect_appointment_fields remettait call_status à sa valeur
-- d'origine pour toute personne qui n'est pas la gérante : l'employée
-- cliquait sur « Confirmer » sans que rien ne soit enregistré.
-- Seule change la gestion de call_status (le reste est identique à la migration 08).
-- =====================================================================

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
    -- Employée de ce rendez-vous : elle peut noter le résultat de l'appel
    IF NEW.staff_member_id NOT IN (SELECT public.mes_collaboratrices()) THEN
      NEW.call_status := OLD.call_status; -- remis à zéro par la migration 05 si la date change
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
