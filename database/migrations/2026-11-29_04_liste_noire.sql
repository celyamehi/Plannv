-- =====================================================================
-- LISTE NOIRE DES CLIENTES (par salon)
-- À exécuter UNE fois dans Supabase > SQL Editor. Peut être relancé sans risque.
--
-- - Chaque salon peut bloquer une cliente (compte et/ou numéro de téléphone),
--   par exemple après plusieurs absences sans prévenir.
-- - Une cliente bloquée ne peut plus réserver EN LIGNE dans ce salon
--   (le salon peut toujours lui créer un rendez-vous lui-même).
-- - La cliente ne voit jamais la liste.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.client_blacklist (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id UUID NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  client_id        UUID,                 -- compte Kalendo de la cliente (si elle en a un)
  phone            TEXT,                 -- numéro au format +213…
  client_name      TEXT,
  reason           TEXT,
  created_by       UUID,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (client_id IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_blacklist_est_client ON public.client_blacklist (establishment_id, client_id);
CREATE INDEX IF NOT EXISTS idx_blacklist_est_phone  ON public.client_blacklist (establishment_id, phone);

ALTER TABLE public.client_blacklist ENABLE ROW LEVEL SECURITY;

-- Seule la gérante du salon (et l'admin) voit et gère la liste de son salon
DROP POLICY IF EXISTS "Owner manages salon blacklist" ON public.client_blacklist;
CREATE POLICY "Owner manages salon blacklist" ON public.client_blacklist
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.establishments e WHERE e.id = client_blacklist.establishment_id AND e.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.establishments e WHERE e.id = client_blacklist.establishment_id AND e.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'admin')
  );

-- Blocage à la réservation : seulement pour les réservations faites par une cliente connectée
-- (les rendez-vous créés par le salon lui-même ne sont jamais bloqués)
CREATE OR REPLACE FUNCTION public.block_blacklisted_booking()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_owner UUID;
  v_phone TEXT;
BEGIN
  SELECT owner_id INTO v_owner FROM public.establishments WHERE id = NEW.establishment_id;
  IF auth.uid() IS NULL OR auth.uid() = v_owner THEN
    RETURN NEW;
  END IF;

  v_phone := NULLIF(NEW.guest_phone, '');
  IF v_phone IS NULL AND NEW.client_id IS NOT NULL THEN
    SELECT phone INTO v_phone FROM public.profiles WHERE id = NEW.client_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.client_blacklist b
    WHERE b.establishment_id = NEW.establishment_id
      AND ((NEW.client_id IS NOT NULL AND b.client_id = NEW.client_id)
        OR (v_phone IS NOT NULL AND b.phone = v_phone))
  ) THEN
    RAISE EXCEPTION 'KALENDO_BLOCKED: Ce salon n''accepte pas de réservation en ligne pour ce compte. Contactez-le directement.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS appointments_block_blacklisted ON public.appointments;
CREATE TRIGGER appointments_block_blacklisted
  BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.block_blacklisted_booking();

-- Journal d'audit (si la migration 02 a été exécutée)
DO $$ BEGIN
  IF to_regprocedure('public.audit_row_change()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS audit_client_blacklist ON public.client_blacklist;
    CREATE TRIGGER audit_client_blacklist AFTER INSERT OR UPDATE OR DELETE ON public.client_blacklist
      FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();
  END IF;
END $$;

-- Vérification
SELECT COUNT(*) AS clientes_bloquees FROM public.client_blacklist;
