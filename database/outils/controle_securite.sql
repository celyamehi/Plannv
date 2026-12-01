-- CONTRÔLE DE SÉCURITÉ (lecture seule) : une seule ligne de résultat, à copier telle quelle.
SELECT jsonb_pretty(jsonb_build_object(
  'tables', (SELECT jsonb_agg(jsonb_build_object('table', c.relname, 'rls', c.relrowsecurity) ORDER BY c.relname)
             FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'),
  'vues', (SELECT jsonb_agg(jsonb_build_object('vue', c.relname, 'options', c.reloptions,
             'anon', has_table_privilege('anon', c.oid, 'SELECT')))
           FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('v', 'm')),
  'regles', (SELECT jsonb_agg(jsonb_build_object('t', schemaname || '.' || tablename, 'nom', policyname, 'cmd', cmd,
               'type', permissive, 'roles', roles, 'using', qual, 'check', with_check) ORDER BY schemaname, tablename, cmd)
             FROM pg_policies WHERE schemaname IN ('public', 'storage')),
  'fonctions_definer', (SELECT jsonb_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || ' anon=' || has_function_privilege('anon', p.oid, 'EXECUTE'))
                        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef),
  'buckets', (SELECT jsonb_agg(jsonb_build_object('nom', id, 'public', public, 'taille_max', file_size_limit, 'types', allowed_mime_types)) FROM storage.buckets),
  'colonnes', (SELECT jsonb_object_agg(table_name, cols) FROM (
      SELECT table_name, string_agg(column_name || ':' || udt_name, ', ' ORDER BY ordinal_position) AS cols
      FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name IN ('appointments', 'establishments', 'transactions', 'reviews', 'services', 'staff_members', 'availability_slots', 'time_off', 'favorites', 'subscriptions', 'admin_logs', 'client_blacklist')
      GROUP BY table_name) x)
)) AS controle;
