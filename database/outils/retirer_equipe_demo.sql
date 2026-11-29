-- =====================================================================
-- SUPPRIMER L'ÉQUIPE PAR DÉFAUT (Jean Dupont, Marie Martin, Pierre Durand)
-- Créée automatiquement par l'ancienne page Caisse.
-- À coller dans Supabase > SQL Editor, ÉTAPE PAR ÉTAPE.
-- =====================================================================


-- ÉTAPE 1 — VOIR (lecture seule) : quels collaborateurs vont être touchés pour Sultana
SELECT
  e.name  AS salon,
  s.id,
  s.first_name,
  s.last_name,
  s.email,
  (SELECT COUNT(*) FROM appointments a WHERE a.staff_member_id = s.id) AS nb_rdv
FROM staff_members s
JOIN establishments e ON e.id = s.establishment_id
WHERE e.name ILIKE '%sultana%'
  AND s.email IN ('jean.dupont@example.com', 'marie.martin@example.com', 'pierre.durand@example.com');


-- ÉTAPE 2 — SUPPRIMER (Sultana uniquement)
-- - Les collaborateurs de démo SANS rendez-vous sont supprimés.
-- - Ceux qui ont déjà des rendez-vous sont seulement DÉSACTIVÉS
--   (pour ne pas effacer l'historique ni casser la caisse).
BEGIN;

DELETE FROM staff_members s
USING establishments e
WHERE e.id = s.establishment_id
  AND e.name ILIKE '%sultana%'
  AND s.email IN ('jean.dupont@example.com', 'marie.martin@example.com', 'pierre.durand@example.com')
  AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.staff_member_id = s.id);

UPDATE staff_members s
SET is_active = false
FROM establishments e
WHERE e.id = s.establishment_id
  AND e.name ILIKE '%sultana%'
  AND s.email IN ('jean.dupont@example.com', 'marie.martin@example.com', 'pierre.durand@example.com');

COMMIT;


-- ÉTAPE 3 — VÉRIFIER : l'équipe restante de Sultana
SELECT e.name AS salon, s.first_name, s.last_name, s.email, s.is_active
FROM staff_members s
JOIN establishments e ON e.id = s.establishment_id
WHERE e.name ILIKE '%sultana%'
ORDER BY s.is_active DESC, s.first_name;


-- =====================================================================
-- OPTIONNEL — TOUS LES SALONS : combien en ont aussi ?
-- (lecture seule ; pour nettoyer partout, refaire l'étape 2 sans la ligne
--  "AND e.name ILIKE '%sultana%'")
-- =====================================================================
SELECT e.name AS salon, COUNT(*) AS collaborateurs_demo
FROM staff_members s
JOIN establishments e ON e.id = s.establishment_id
WHERE s.email IN ('jean.dupont@example.com', 'marie.martin@example.com', 'pierre.durand@example.com')
GROUP BY e.name
ORDER BY e.name;
