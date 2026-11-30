-- =====================================================================
-- JOURNAL D'AUDIT + ACCEPTATION DES CGU
-- À exécuter UNE fois dans Supabase > SQL Editor (tout le fichier d'un coup).
-- Peut être relancé sans risque (IF NOT EXISTS / CREATE OR REPLACE).
--
-- Ce que ça fait :
--  1. Table audit_logs : chaque création / modification / suppression sur les
--     tables importantes est enregistrée automatiquement (qui, quoi, quand,
--     avant / après). Les lignes ne peuvent être ni modifiées ni supprimées
--     depuis l'application.
--  2. Lecture : les admins voient tout ; une pro voit le journal de SON salon.
--  3. CGU : colonnes terms_accepted_at / terms_version sur profiles, remplies
--     automatiquement à partir de l'inscription.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABLE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id         UUID,                 -- utilisateur connecté (NULL = système / script)
  actor_role       TEXT,                 -- client / professional / admin / system
  action           TEXT NOT NULL,        -- INSERT / UPDATE / DELETE
  table_name       TEXT NOT NULL,
  record_id        TEXT,
  establishment_id UUID,                 -- pour filtrer par salon
  changed_fields   TEXT[],               -- colonnes modifiées (UPDATE)
  old_data         JSONB,
  new_data         JSONB
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_occurred_at   ON public.audit_logs (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_record        ON public.audit_logs (table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor         ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_establishment ON public.audit_logs (establishment_id, occurred_at DESC);


-- ---------------------------------------------------------------------
-- 2. FONCTION DE TRIGGER (générique)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_row_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER            -- écrit dans audit_logs même si l'utilisateur n'y a pas accès
SET search_path = public
AS $$
DECLARE
  v_old     JSONB := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END;
  v_new     JSONB := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END;
  v_row     JSONB := COALESCE(v_new, v_old);
  v_changed TEXT[];
  v_actor   UUID  := auth.uid();
  v_role    TEXT;
  v_est     UUID;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    SELECT array_agg(key ORDER BY key) INTO v_changed
    FROM jsonb_each(v_new) AS n(key, value)
    WHERE n.value IS DISTINCT FROM v_old -> n.key
      AND n.key NOT IN ('updated_at');
    -- Rien de réellement modifié : on n'encombre pas le journal
    IF v_changed IS NULL THEN
      RETURN NEW;
    END IF;
  END IF;

  IF v_actor IS NULL THEN
    v_role := 'system';
  ELSE
    SELECT user_type INTO v_role FROM public.profiles WHERE id = v_actor;
  END IF;

  -- Salon concerné
  IF TG_TABLE_NAME = 'establishments' THEN
    v_est := (v_row ->> 'id')::UUID;
  ELSIF v_row ? 'establishment_id' THEN
    v_est := NULLIF(v_row ->> 'establishment_id', '')::UUID;
  END IF;

  -- On ne garde jamais de secrets éventuels dans le journal
  v_old := v_old - 'password' - 'password_hash' - 'token';
  v_new := v_new - 'password' - 'password_hash' - 'token';

  INSERT INTO public.audit_logs
    (actor_id, actor_role, action, table_name, record_id, establishment_id, changed_fields, old_data, new_data)
  VALUES
    (v_actor, v_role, TG_OP, TG_TABLE_NAME, v_row ->> 'id', v_est, v_changed, v_old, v_new);

  RETURN COALESCE(NEW, OLD);
END;
$$;


-- ---------------------------------------------------------------------
-- 3. BRANCHER LE TRIGGER SUR LES TABLES (seulement celles qui existent)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'appointments', 'establishments', 'services', 'staff_members',
    'transactions', 'reviews', 'profiles', 'subscriptions'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS audit_%I ON public.%I', t, t);
      EXECUTE format(
        'CREATE TRIGGER audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I
           FOR EACH ROW EXECUTE FUNCTION public.audit_row_change()', t, t);
      RAISE NOTICE 'Audit activé sur %', t;
    END IF;
  END LOOP;
END $$;


-- ---------------------------------------------------------------------
-- 4. SÉCURITÉ : lecture seule, et seulement pour les bonnes personnes
-- ---------------------------------------------------------------------
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Personne ne peut écrire, modifier ou supprimer depuis l'application
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.audit_is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'admin');
$$;

DROP POLICY IF EXISTS "Admins read all audit logs" ON public.audit_logs;
CREATE POLICY "Admins read all audit logs" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.audit_is_admin());

DROP POLICY IF EXISTS "Owners read their salon audit logs" ON public.audit_logs;
CREATE POLICY "Owners read their salon audit logs" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    establishment_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.establishments e WHERE e.id = audit_logs.establishment_id AND e.owner_id = auth.uid())
  );


-- ---------------------------------------------------------------------
-- 5. ACCEPTATION DES CGU
-- ---------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version     TEXT;

-- À la création du profil, recopier l'acceptation enregistrée à l'inscription
CREATE OR REPLACE FUNCTION public.profiles_copy_terms_acceptance()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
AS $$
DECLARE
  meta JSONB;
BEGIN
  IF NEW.terms_accepted_at IS NULL THEN
    SELECT raw_user_meta_data INTO meta FROM auth.users WHERE id = NEW.id;
    IF meta ? 'terms_accepted_at' THEN
      NEW.terms_accepted_at := (meta ->> 'terms_accepted_at')::TIMESTAMPTZ;
      NEW.terms_version     := meta ->> 'terms_version';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_copy_terms ON public.profiles;
CREATE TRIGGER profiles_copy_terms
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_copy_terms_acceptance();

-- Comptes existants : reprendre l'acceptation si elle existe déjà dans l'inscription
UPDATE public.profiles p
SET terms_accepted_at = (u.raw_user_meta_data ->> 'terms_accepted_at')::TIMESTAMPTZ,
    terms_version     = u.raw_user_meta_data ->> 'terms_version'
FROM auth.users u
WHERE u.id = p.id
  AND p.terms_accepted_at IS NULL
  AND u.raw_user_meta_data ? 'terms_accepted_at';


-- ---------------------------------------------------------------------
-- 6. CONSERVATION (optionnel) : effacer les entrées de plus de 12 mois
--    À lancer à la main, ou à programmer avec pg_cron.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_old_audit_logs(months INT DEFAULT 12)
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  n INTEGER;
BEGIN
  DELETE FROM public.audit_logs WHERE occurred_at < now() - make_interval(months => months);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.purge_old_audit_logs(INT) FROM anon, authenticated;


-- =====================================================================
-- REQUÊTES UTILES (lecture seule)
-- =====================================================================

-- Les 50 dernières actions sur la plateforme
-- SELECT occurred_at, actor_role, action, table_name, record_id, changed_fields
-- FROM audit_logs ORDER BY occurred_at DESC LIMIT 50;

-- Historique complet d'un rendez-vous
-- SELECT occurred_at, actor_role, action, changed_fields, old_data->>'status' AS avant, new_data->>'status' AS apres
-- FROM audit_logs WHERE table_name = 'appointments' AND record_id = 'ID-DU-RDV' ORDER BY occurred_at;

-- Qui a supprimé quoi ces 30 derniers jours
-- SELECT occurred_at, actor_id, actor_role, table_name, old_data
-- FROM audit_logs WHERE action = 'DELETE' AND occurred_at > now() - interval '30 days' ORDER BY occurred_at DESC;

-- Comptes ayant accepté les CGU (et lesquelles)
-- SELECT email, user_type, terms_accepted_at, terms_version FROM profiles ORDER BY terms_accepted_at DESC NULLS LAST;

-- Connexions / inscriptions : Supabase les journalise déjà
-- SELECT created_at, payload->>'action' AS action, payload->>'actor_username' AS email
-- FROM auth.audit_log_entries ORDER BY created_at DESC LIMIT 50;
