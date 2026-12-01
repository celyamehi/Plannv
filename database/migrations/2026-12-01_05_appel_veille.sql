-- =====================================================================
-- APPEL DE CONFIRMATION DE LA VEILLE
-- À exécuter UNE fois dans Supabase > SQL Editor, AVANT de mettre en ligne
-- la nouvelle version du site. Peut être relancé sans risque.
--
-- Deux confirmations différentes :
--  1. status = 'confirmed'  : le rendez-vous est pris (dès la réservation).
--  2. call_status           : résultat de l'appel de la veille
--     vide = en attente d'appel, 'confirmed', 'no_answer' ou 'cancelled'.
-- =====================================================================

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS call_status TEXT;

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_call_status_check;
ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_call_status_check
  CHECK (call_status IS NULL OR call_status IN ('confirmed', 'no_answer', 'cancelled'));

-- Rendez-vous déplacé : il faudra rappeler la cliente
CREATE OR REPLACE FUNCTION public.reset_call_status()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF NEW.appointment_date IS DISTINCT FROM OLD.appointment_date
     OR NEW.start_time IS DISTINCT FROM OLD.start_time THEN
    NEW.call_status := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS appointments_reset_call_status ON public.appointments;
CREATE TRIGGER appointments_reset_call_status
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.reset_call_status();

-- Statuts acceptés : ajouter notamment l'acompte (partial_paid) si la base ne l'accepte pas encore.
-- Fonctionne que la colonne soit un texte (avec contrainte) ou un type énuméré.
DO $$
DECLARE
  v_kind CHAR;
  v_type REGTYPE;
  v_name TEXT;
  v_value TEXT;
BEGIN
  SELECT t.typtype, a.atttypid::REGTYPE INTO v_kind, v_type
  FROM pg_attribute a JOIN pg_type t ON t.oid = a.atttypid
  WHERE a.attrelid = 'public.appointments'::REGCLASS AND a.attname = 'status';

  IF v_kind = 'e' THEN
    FOREACH v_value IN ARRAY ARRAY['paid', 'partial_paid', 'no_show'] LOOP
      EXECUTE format('ALTER TYPE %s ADD VALUE IF NOT EXISTS %L', v_type, v_value);
    END LOOP;
  ELSE
    -- Contraintes portant uniquement sur la colonne status
    FOR v_name IN
      SELECT c.conname FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'status'
      WHERE c.conrelid = 'public.appointments'::REGCLASS AND c.contype = 'c' AND c.conkey = ARRAY[a.attnum]
    LOOP
      EXECUTE format('ALTER TABLE public.appointments DROP CONSTRAINT %I', v_name);
    END LOOP;
    -- NOT VALID : les anciennes lignes ne sont pas contrôlées
    ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check
      CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed', 'no_show', 'paid', 'partial_paid',
                        'calling', 'call_confirmed', 'call_no_response', 'call_cancelled')) NOT VALID;
  END IF;
END $$;

-- Vérification
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'appointments' AND column_name = 'call_status';
