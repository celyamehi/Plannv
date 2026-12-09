-- =====================================================================
-- NOTIFICATIONS (cloche dans l'application) — table user_notifications (distincte de l'ancienne table notifications)
-- À exécuter UNE fois dans Supabase > SQL Editor. Peut être relancé sans risque.
--
-- - Le salon reçoit une notification à chaque nouvelle réservation en ligne.
-- - La cliente reçoit un rappel dans son compte la veille de son rendez-vous.
-- Les lignes sont créées par le serveur (clé service) ; chacun ne lit et ne
-- marque comme lues que les siennes.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('new_booking', 'reminder')),
  title          TEXT NOT NULL,
  body           TEXT,
  link           TEXT,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE CASCADE,
  read_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- un seul rappel / une seule notif par rendez-vous et par destinataire (évite les doublons)
  UNIQUE (user_id, kind, appointment_id)
);

CREATE INDEX IF NOT EXISTS idx_user_notifications ON public.user_notifications (user_id, created_at DESC);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_notifications_select_own" ON public.user_notifications;
CREATE POLICY "user_notifications_select_own" ON public.user_notifications
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_notifications_update_own" ON public.user_notifications;
CREATE POLICY "user_notifications_update_own" ON public.user_notifications
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
