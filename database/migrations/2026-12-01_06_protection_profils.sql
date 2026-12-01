-- =====================================================================
-- PROTECTION DES PROFILS : rôle et abonnement
-- À exécuter dans Supabase > SQL Editor (tout le fichier d'un coup).
-- Peut être relancé sans risque. Ne modifie aucun compte existant.
--
-- Avant : un compte pouvait se donner le rôle admin ou prolonger son abonnement.
-- Après, pour un compte ordinaire :
--   - le rôle admin est refusé ;
--   - client -> professional est permis (inscription d'un salon), jamais l'inverse ;
--   - un nouveau compte pro reçoit 30 jours d'essai, calculés par la base ;
--   - l'abonnement ne peut plus être changé, sauf pour passer en « expiré »
--     quand sa date est vraiment dépassée.
-- Les admins, le serveur (clé service) et le SQL Editor gardent tous les droits.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.profile_is_admin(p_user UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  -- Ne répond que pour le compte connecté : on ne peut pas chercher qui est admin
  SELECT p_user = auth.uid() AND EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND user_type = 'admin');
$$;

-- SECURITY INVOKER (par défaut) : current_user reste le rôle qui écrit
CREATE OR REPLACE FUNCTION public.protect_profile_rights()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_keep JSONB;
  v_end  TIMESTAMPTZ := now() + INTERVAL '30 days';
BEGIN
  -- Serveur (clé service)
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;
  -- SQL Editor et tableau de bord Supabase
  IF session_user IN ('postgres', 'supabase_admin') AND current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  -- Admin connecté
  IF auth.uid() IS NOT NULL AND public.profile_is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- À partir d'ici : compte ordinaire, ou création automatique à l'inscription
  IF NEW.user_type::TEXT = 'admin' THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: le rôle admin ne peut pas être choisi.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.subscription_notes := NULL;
    IF NEW.user_type::TEXT = 'professional' THEN
      NEW.subscription_status  := 'trial';
      NEW.trial_ends_at        := v_end;
      NEW.subscription_ends_at := v_end;
    ELSE
      NEW.subscription_status  := 'pending';
      NEW.trial_ends_at        := NULL;
      NEW.subscription_ends_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: identifiant non modifiable.' USING ERRCODE = '42501';
  END IF;
  IF OLD.user_type::TEXT = 'professional' AND NEW.user_type::TEXT IS DISTINCT FROM 'professional' THEN
    RAISE EXCEPTION 'KALENDO_INTERDIT: un compte professionnel ne peut pas changer de type.' USING ERRCODE = '42501';
  END IF;

  -- Première inscription d'un salon : essai de 30 jours, une seule fois
  IF OLD.user_type::TEXT = 'client' AND NEW.user_type::TEXT = 'professional'
     AND OLD.trial_ends_at IS NULL AND OLD.subscription_ends_at IS NULL
     AND COALESCE(OLD.subscription_status, 'pending') NOT IN ('suspended', 'expired') THEN
    NEW.subscription_status  := 'trial';
    NEW.trial_ends_at        := v_end;
    NEW.subscription_ends_at := v_end;
    NEW.subscription_notes   := OLD.subscription_notes;
    RETURN NEW;
  END IF;

  -- Cliente devenant pro sans droit à un essai : pas d'accès ouvert sans date de fin
  IF OLD.user_type::TEXT = 'client' AND NEW.user_type::TEXT = 'professional'
     AND OLD.subscription_ends_at IS NULL AND OLD.subscription_status IN ('trial', 'active') THEN
    NEW.subscription_status  := 'pending';
    NEW.trial_ends_at        := OLD.trial_ends_at;
    NEW.subscription_ends_at := NULL;
    NEW.subscription_notes   := OLD.subscription_notes;
    RETURN NEW;
  END IF;

  -- Passage en « expiré » permis seulement si la date est dépassée
  IF NEW.subscription_status = 'expired'
     AND OLD.subscription_status IN ('trial', 'active')
     AND OLD.subscription_ends_at < now() THEN
    v_keep := jsonb_build_object('subscription_status', 'expired');
  ELSE
    v_keep := jsonb_build_object('subscription_status', OLD.subscription_status);
  END IF;

  NEW.subscription_status  := v_keep ->> 'subscription_status';
  NEW.trial_ends_at        := OLD.trial_ends_at;
  NEW.subscription_ends_at := OLD.subscription_ends_at;
  NEW.subscription_notes   := OLD.subscription_notes;
  RETURN NEW;
END;
$$;

-- « zz » : passe après les autres déclencheurs (ordre alphabétique)
DROP TRIGGER IF EXISTS zz_protect_profile_rights ON public.profiles;
CREATE TRIGGER zz_protect_profile_rights
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_rights();


-- ---------------------------------------------------------------------
-- VÉRIFICATION 1 : la liste des admins. Tu dois reconnaître chaque compte.
-- ---------------------------------------------------------------------
SELECT email, full_name, created_at FROM public.profiles WHERE user_type = 'admin' ORDER BY created_at;
