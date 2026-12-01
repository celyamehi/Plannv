-- =====================================================================
-- ABONNEMENTS ET HISTORIQUE
-- À exécuter dans Supabase > SQL Editor, après la 10. Peut être relancé sans risque.
--
--  1. Abonnement expiré, suspendu ou jamais activé : la fiche du salon reste
--     visible, mais aucune nouvelle réservation en ligne n'est acceptée.
--     Les rendez-vous déjà pris restent : la cliente peut les déplacer ou annuler.
--  2. Une cliente masque un rendez-vous annulé de SA liste ; le salon en garde la trace.
--  3. Caisse : paiement par carte et pourboire.
-- =====================================================================

-- 1. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.salon_bookable(p_salon UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.establishments e
    JOIN public.profiles p ON p.id = e.owner_id
    WHERE e.id = p_salon AND e.is_active AND e.is_claimed
      AND (
        p.user_type = 'admin'
        OR (p.subscription_status IN ('trial', 'active')
            AND (p.subscription_ends_at IS NULL OR p.subscription_ends_at > now()))
      )
  );
$$;
REVOKE ALL ON FUNCTION public.salon_bookable(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.salon_bookable(UUID) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.protect_salon_open()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF public.owns_salon(NEW.establishment_id) THEN RETURN NEW; END IF;
  IF NOT public.salon_bookable(NEW.establishment_id) THEN
    RAISE EXCEPTION 'KALENDO_CRENEAU: Ce salon ne prend pas de réservation en ligne pour le moment. Contactez-le directement.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS a0_protect_salon_open ON public.appointments;
CREATE TRIGGER a0_protect_salon_open
  BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.protect_salon_open();

-- 2. ------------------------------------------------------------------
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS client_hidden_at TIMESTAMPTZ;

-- 3. ------------------------------------------------------------------
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS tip_amount NUMERIC(10, 2);
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_tip_amount_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_tip_amount_check CHECK (tip_amount IS NULL OR tip_amount >= 0);

-- Moyens de paiement acceptés (espèces, carte, et les anciens)
DO $$
DECLARE v_name TEXT;
BEGIN
  FOR v_name IN
    SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'payment_method'
    WHERE c.conrelid = 'public.transactions'::REGCLASS AND c.contype = 'c' AND c.conkey = ARRAY[a.attnum]
  LOOP
    EXECUTE format('ALTER TABLE public.transactions DROP CONSTRAINT %I', v_name);
  END LOOP;
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_payment_method_check
    CHECK (payment_method IN ('cash', 'card', 'mobile', 'check', 'transfer', 'online')) NOT VALID;
END $$;

-- Vérification : les salons qui ne prennent plus de réservation en ligne, et pourquoi
SELECT e.name AS salon, p.subscription_status AS statut, p.subscription_ends_at::DATE AS fin, e.is_active AS visible
FROM public.establishments e
LEFT JOIN public.profiles p ON p.id = e.owner_id
WHERE NOT public.salon_bookable(e.id)
ORDER BY e.name;
