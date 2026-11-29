-- =====================================================================
-- VÉRIFICATION : rappels WhatsApp (téléphone des clientes côté pro)
-- À coller dans Supabase > SQL Editor.
-- PARTIES 1 à 4 = lecture seule, aucun risque.
-- PARTIE 5 = optionnelle (sécurité), commentée par défaut.
-- =====================================================================


-- 1. Règles d'accès (RLS) actuellement actives sur la table profiles
--    Si vous voyez "Enable read access for all authenticated users" avec qual = true,
--    le pro peut lire le téléphone des clientes => le bouton WhatsApp fonctionne.
SELECT policyname, cmd, roles, qual
FROM pg_policies
WHERE tablename = 'profiles'
ORDER BY cmd, policyname;


-- 2. Les deux comptes de test : existent-ils, quel type, ont-ils un téléphone ?
SELECT id, email, full_name, phone, user_type
FROM profiles
WHERE email IN ('marya123@gmail.com', 'marya@gmail.com');


-- 3. Rendez-vous à venir de l'établissement du compte pro de test,
--    avec le numéro qui sera utilisé pour WhatsApp (invité OU profil client).
SELECT
  a.appointment_date,
  a.start_time,
  a.status,
  COALESCE(a.guest_name, p.full_name, 'Client')  AS cliente,
  COALESCE(a.guest_phone, p.phone)                AS telephone_whatsapp,
  CASE
    WHEN COALESCE(a.guest_phone, p.phone) IS NULL OR COALESCE(a.guest_phone, p.phone) = ''
      THEN '❌ pas de numéro : bouton WhatsApp caché'
    ELSE '✅ bouton WhatsApp affiché'
  END AS resultat
FROM appointments a
JOIN establishments e ON e.id = a.establishment_id
JOIN profiles owner   ON owner.id = e.owner_id
LEFT JOIN profiles p  ON p.id = a.client_id
WHERE owner.email = 'marya123@gmail.com'
  AND a.appointment_date >= CURRENT_DATE
ORDER BY a.appointment_date, a.start_time;


-- 4. Combien de clientes inscrites n'ont PAS de téléphone (elles ne pourront pas recevoir de rappel)
SELECT
  COUNT(*) FILTER (WHERE phone IS NULL OR phone = '') AS clientes_sans_telephone,
  COUNT(*)                                            AS clientes_total
FROM profiles
WHERE user_type = 'client';


-- =====================================================================
-- 5. OPTIONNEL — SÉCURITÉ (à lire avant d'exécuter)
-- Aujourd'hui, la règle "Enable read access for all authenticated users"
-- permet à N'IMPORTE QUEL compte connecté de lire l'email et le téléphone
-- de TOUS les utilisateurs. La version ci-dessous limite la lecture à :
--   - son propre profil,
--   - les admins,
--   - le pro, pour les clientes qui ont réservé dans son établissement,
--   - la cliente, pour le propriétaire du salon où elle a réservé.
-- Testez ensuite toutes les pages (connexion, réservation, agenda, admin)
-- avant de la garder. Pour l'activer : retirez les /* et */.
-- =====================================================================
/*
CREATE OR REPLACE FUNCTION public.can_read_profile(target_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER          -- évite la récursion RLS
SET search_path = public
AS $$
  SELECT
    target_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND user_type = 'admin')
    OR EXISTS (
      SELECT 1 FROM appointments a
      JOIN establishments e ON e.id = a.establishment_id
      WHERE a.client_id = target_id AND e.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM appointments a
      JOIN establishments e ON e.id = a.establishment_id
      WHERE a.client_id = auth.uid() AND e.owner_id = target_id
    );
$$;

DROP POLICY IF EXISTS "Enable read access for all authenticated users" ON profiles;
CREATE POLICY "Read own, admin, or linked by appointment" ON profiles
  FOR SELECT
  TO authenticated
  USING (public.can_read_profile(id));
*/
