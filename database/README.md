# Base de données Kalendo (Supabase)

## `migrations/` — à exécuter, dans l'ordre
Chaque fichier se lance une fois dans **Supabase → SQL Editor** et peut être relancé sans risque.

| Fichier | Rôle |
|---|---|
| `2026-11-27_01_promotions.sql` | Prix promo et date de fin sur les prestations |
| `2026-11-27_02_audit_et_cgu.sql` | Journal d'audit + date d'acceptation des CGU |
| `2026-11-29_03_salons_preinscrits.sql` | Salons préinscrits et revendication |
| `2026-11-29_04_liste_noire.sql` | Liste noire des clientes par salon (blocage des réservations en ligne) |

Toute nouvelle modification de la base = un nouveau fichier `AAAA-MM-JJ_NN_description.sql` ici.

## `outils/` — vérifications et petites opérations
- `verifier_telephones_rappels.sql` : quelles clientes ont un téléphone pour les rappels WhatsApp (lecture seule).
- `retirer_equipe_demo.sql` : retirer l'équipe de démo (Jean Dupont…) d'un salon.

## `archive/` — anciens scripts, ne plus utiliser
Historique du projet, conservé pour référence. Ils ne correspondent plus forcément à la base actuelle.

### `archive/DANGER/`
Scripts qui **effacent des données** (RESET, cleanup…). **Ne jamais les lancer sur la base en ligne.**

`archive/LOGIN_CREDENTIALS.md` liste d'anciens comptes de démonstration : vérifier qu'ils n'existent pas dans la base en ligne, ou les supprimer.

## Schéma
Voir `schema_diagram.md`.
