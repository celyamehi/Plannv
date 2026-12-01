-- =====================================================================
-- CRÉNEAUX ET ADMIN
-- À exécuter dans Supabase > SQL Editor, après la 09. Peut être relancé sans risque.
--
--  1. Une réservation en ligne est refusée si le créneau est pris, passé,
--     hors des horaires ou pendant un congé. Deux clientes ne peuvent plus
--     prendre la même heure, même au même instant.
--     Le salon reste libre de placer un rendez-vous où il veut.
--  2. L'admin voit tous les salons : suspendre un salon le cache vraiment.
-- =====================================================================

-- VOLATILE : après le verrou, la lecture voit les rendez-vous tout juste enregistrés
CREATE OR REPLACE FUNCTION public.slot_problem(
  p_staff UUID, p_date DATE, p_start TIME, p_end TIME, p_ignore UUID
) RETURNS TEXT
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMP := now() AT TIME ZONE 'Africa/Algiers';
BEGIN
  IF p_staff IS NULL OR p_date IS NULL OR p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN
    RETURN 'Ce créneau n''est pas valable.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_staff::TEXT || p_date::TEXT, 0));

  IF p_date + p_start < v_now THEN
    RETURN 'Cette heure est déjà passée.';
  END IF;
  IF p_date > v_now::DATE + 183 THEN
    RETURN 'Cette date est trop lointaine.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.availability_slots
    WHERE staff_member_id = p_staff AND is_active AND day_of_week = EXTRACT(DOW FROM p_date)::INT
      AND start_time <= p_start AND end_time >= p_end
  ) OR EXISTS (
    SELECT 1 FROM public.time_off WHERE staff_member_id = p_staff AND p_date BETWEEN start_date AND end_date
  ) THEN
    RETURN 'Le salon ne reçoit pas à cette heure.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.staff_member_id = p_staff AND a.appointment_date = p_date
      AND a.id IS DISTINCT FROM p_ignore
      AND a.status::TEXT NOT IN ('cancelled', 'call_cancelled', 'no_show')
      AND a.start_time < p_end
      AND COALESCE(a.end_time, a.start_time + INTERVAL '30 minutes') > p_start
  ) THEN
    RETURN 'Ce créneau vient d''être pris. Choisissez une autre heure.';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_appointment_slot()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_duration INT;
  v_problem  TEXT;
BEGIN
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF public.owns_salon(NEW.establishment_id) THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE' AND NEW.status::TEXT = 'cancelled' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.appointment_date IS NOT DISTINCT FROM OLD.appointment_date
     AND NEW.start_time IS NOT DISTINCT FROM OLD.start_time
     AND NEW.staff_member_id IS NOT DISTINCT FROM OLD.staff_member_id
     AND NEW.service_id IS NOT DISTINCT FROM OLD.service_id THEN
    NEW.end_time := OLD.end_time;
    RETURN NEW;
  END IF;

  -- Durée de la prestation, jamais celle envoyée par le navigateur
  SELECT duration INTO v_duration FROM public.services WHERE id = NEW.service_id;
  IF v_duration IS NULL OR v_duration <= 0 OR NEW.start_time IS NULL
     OR EXTRACT(EPOCH FROM NEW.start_time) / 60 + v_duration >= 1440 THEN
    RAISE EXCEPTION 'KALENDO_CRENEAU: Ce créneau n''est pas valable.' USING ERRCODE = 'P0001';
  END IF;
  NEW.end_time := NEW.start_time + make_interval(mins => v_duration);

  v_problem := public.slot_problem(NEW.staff_member_id, NEW.appointment_date, NEW.start_time::TIME, NEW.end_time::TIME, NEW.id);
  IF v_problem IS NOT NULL THEN
    RAISE EXCEPTION 'KALENDO_CRENEAU: %', v_problem USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ab_protect_appointment_slot ON public.appointments;
CREATE TRIGGER ab_protect_appointment_slot
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.protect_appointment_slot();

CREATE INDEX IF NOT EXISTS idx_appointments_staff_date ON public.appointments (staff_member_id, appointment_date);

-- 2. Admin : lire tous les salons (même désactivés)
DROP POLICY IF EXISTS "Admins read all establishments" ON public.establishments;
CREATE POLICY "Admins read all establishments" ON public.establishments
  FOR SELECT TO authenticated USING (public.profile_is_admin(auth.uid()));

-- Vérification : rendez-vous à venir qui se chevauchent déjà (aucune ligne attendue)
SELECT a.appointment_date, a.start_time, b.start_time AS autre_debut, a.staff_member_id
FROM public.appointments a
JOIN public.appointments b ON b.staff_member_id = a.staff_member_id AND b.appointment_date = a.appointment_date AND b.id > a.id
WHERE a.appointment_date >= CURRENT_DATE
  AND a.status::TEXT NOT IN ('cancelled', 'call_cancelled', 'no_show') AND b.status::TEXT NOT IN ('cancelled', 'call_cancelled', 'no_show')
  AND a.start_time < COALESCE(b.end_time, b.start_time + INTERVAL '30 minutes')
  AND COALESCE(a.end_time, a.start_time + INTERVAL '30 minutes') > b.start_time;
