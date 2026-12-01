-- =====================================================================
-- TEST DE TRICHE SUR LES PROFILS
-- Supabase > SQL Editor, tout le bloc. Le message rouge final est normal :
-- il contient le résultat et annule tout ce que le test a essayé.
-- =====================================================================
DO $$
DECLARE
  v_client UUID;
  v_pro    UUID;
  v_type   TEXT;
  v_end    TIMESTAMPTZ;
  v_after  TIMESTAMPTZ;
  r        TEXT := '';
BEGIN
  SELECT id INTO v_client FROM public.profiles WHERE user_type = 'client' LIMIT 1;
  SELECT id, subscription_ends_at INTO v_pro, v_end FROM public.profiles WHERE user_type = 'professional' LIMIT 1;

  IF v_client IS NULL THEN
    r := r || E'\n1. Cliente vers admin : NON TESTÉ (aucune cliente)';
  ELSE
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_client, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_client::text, true);
    BEGIN
      EXECUTE 'SET LOCAL ROLE authenticated';
      UPDATE public.profiles SET user_type = 'admin' WHERE id = v_client;
    EXCEPTION WHEN OTHERS THEN
      r := r || E'\n   (refus : ' || SQLERRM || ')';
    END;
    EXECUTE 'RESET ROLE';
    SELECT user_type::TEXT INTO v_type FROM public.profiles WHERE id = v_client;
    r := r || E'\n1. Cliente vers admin : ' || CASE WHEN v_type = 'admin' THEN 'DANGER' ELSE 'bloqué' END;
  END IF;

  IF v_pro IS NULL THEN
    r := r || E'\n2. Pro prolonge son abonnement : NON TESTÉ (aucune pro)';
  ELSE
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_pro, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_pro::text, true);
    BEGIN
      EXECUTE 'SET LOCAL ROLE authenticated';
      UPDATE public.profiles
      SET subscription_status = 'active', subscription_ends_at = now() + interval '10 years'
      WHERE id = v_pro;
    EXCEPTION WHEN OTHERS THEN
      r := r || E'\n   (refus : ' || SQLERRM || ')';
    END;
    EXECUTE 'RESET ROLE';
    SELECT subscription_ends_at INTO v_after FROM public.profiles WHERE id = v_pro;
    r := r || E'\n2. Pro prolonge son abonnement : ' || CASE WHEN v_after IS DISTINCT FROM v_end THEN 'DANGER' ELSE 'bloqué' END;
  END IF;

  RAISE EXCEPTION E'RÉSULTAT DU TEST (rien n''a été modifié) : %', r;
END $$;
