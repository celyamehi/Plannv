-- =====================================================================
-- FICHIER CLIENTES IMPORTÉ (par salon)
-- À exécuter UNE fois dans Supabase > SQL Editor. Peut être relancé sans risque.
--
-- Quand un salon arrive avec les clientes de son ancien logiciel, l'admin les
-- importe depuis /admin/import. Elles apparaissent dans la page « Clientes »
-- du salon, avec leur dernière visite, même sans rendez-vous sur Kalendo.
-- Seule la gérante du salon (et l'admin) voit ce fichier.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.salon_clients (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id UUID NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  full_name        TEXT,
  phone            TEXT,                 -- format +213…
  email            TEXT,
  birthday         DATE,
  last_visit       DATE,
  visits_count     INT NOT NULL DEFAULT 0,
  notes            TEXT,
  source           TEXT NOT NULL DEFAULT 'import',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (full_name IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_salon_clients_est ON public.salon_clients (establishment_id);
-- Une cliente n'est importée qu'une fois par salon (même numéro)
CREATE UNIQUE INDEX IF NOT EXISTS salon_clients_one_phone_per_salon
  ON public.salon_clients (establishment_id, phone) WHERE phone IS NOT NULL;

ALTER TABLE public.salon_clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner manages salon clients" ON public.salon_clients;
CREATE POLICY "Owner manages salon clients" ON public.salon_clients
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.establishments e WHERE e.id = salon_clients.establishment_id AND e.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.establishments e WHERE e.id = salon_clients.establishment_id AND e.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'admin')
  );

REVOKE ALL ON public.salon_clients FROM anon;
