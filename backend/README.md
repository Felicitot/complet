# Rivotra — Backend

API Node.js / Express : sert les cartes de guidance (PNG), les archives, les
ZIP, les vignettes satellites, le planificateur de tâches et les réglages.
Voir le [README principal](../README.md) pour la vue d'ensemble, la
configuration et l'intégration de vos fichiers réels.

```bash
npm install
cp .env.example .env     # définir ADMIN_PASSWORD (compte « admin » créé au 1er démarrage)
npm start                # http://localhost:4000
npm test                 # 27 tests
```
Node.js 22 LTS recommandé (20.9 minimum).

## API publique (`/api`)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/health` | Version, uptime, état du planificateur |
| GET | `/guidance/categories` | Registre : catégories, runs, modèles, seuils |
| GET | `/guidance/status` | Statut par catégorie + epoch |
| GET | `/guidance/schedule` | Prochaine actualisation automatique |
| GET | `/guidance/sources` | Mode (simulé / fichiers) par catégorie |
| GET | `/guidance/events?limit=` | Notifications récentes |
| GET | `/guidance/archives/dates` | Dates consultables (archive) |
| GET | `/guidance/:categorie/image?date&run&model&type&item&day` | PNG (`X-Image-Source: simulated \| file`) |
| GET | `/guidance/:categorie/zip?date&run&model&type` | ZIP des échéances J+1..J+5 |
| GET | `/guidance/satellites` · `/satellites/image/:key` | Galerie satellite |
| POST | `/guidance/refresh` | Actualisation immédiate (1 / 10 s) — prévisionniste ou admin |

Les routes `/guidance/*` exigent une session (cookie `rivotra_session` ou
`Authorization: Bearer <jeton>`), sauf si `PUBLIC_ACCESS=1`.

## Authentification et compte personnel

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/auth/config` | Public : comptes configurés, accès public, inscription ouverte |
| POST | `/auth/login` `{username, password}` | Session : `{ user, token, expiresAt }` + cookie HttpOnly (`{password}` seul = compte admin initial) |
| POST | `/auth/logout` | Efface le cookie |
| POST | `/auth/register` `{username, fullName, email?, password}` | Demande de compte (statut « en attente ») |
| GET / PATCH | `/auth/me` | Profil de l'utilisateur connecté (nom, e-mail) |
| POST | `/auth/me/password` `{currentPassword, newPassword}` | Change le mot de passe, renvoie une nouvelle session |

Codes : 401 non connecté ou session révoquée · 403 droits insuffisants, compte
en attente/désactivé ou `code: "PASSWORD_CHANGE_REQUIRED"` · 423 compte
verrouillé · 429 trop de tentatives.

Paramètres : `date` = `AAAA-MM-JJ` (aujourd'hui par défaut, dans la fenêtre d'archive) ;
`run` = `Run00|06|12|18` ; `day` = 1..5. Toute valeur hors registre → **400** ;
catégorie inconnue → **404** ; fichier réel absent → **404**.

## API administrateur (rôle « admin »)

| Méthode | Route | Rôle |
|---|---|---|
| GET / POST | `/admin/users` | Lister / créer un compte `{username, fullName, email, role, password}` |
| PATCH | `/admin/users/:id` | `{role, status, fullName, email, unlock}` (valider, désactiver, déverrouiller…) |
| POST | `/admin/users/:id/reset-password` `{password}` | Mot de passe provisoire (à changer à la connexion) |
| DELETE | `/admin/users/:id` | Supprimer un compte |
| GET | `/admin/audit?limit=` | Journal d'activité des comptes |
| GET / PUT | `/admin/settings` | Lire / modifier les réglages |
| GET | `/admin/settings/test?category&template` | Résoudre un modèle de chemin et vérifier le fichier |
| GET | `/admin/scripts` | Scripts disponibles dans `SCRIPTS_DIR` |
| GET / POST | `/admin/tasks` | Lister / créer une tâche personnalisée |
| PATCH / DELETE | `/admin/tasks/:id` | Modifier (activation, intervalle…) / supprimer |
| POST | `/admin/tasks/:id/run` | Lancer maintenant (202) |
| GET | `/admin/tasks/:id/runs` · `/admin/runs` | Historique et journaux |

## Structure

```
src/
  app.js, index.js          application Express, démarrage + planificateur
  config.js                 DATA_DIR, SCRIPTS_DIR
  data/                     catégories, palettes, étendue, contour de Madagascar
  routes/                   guidance.js, auth.js, users.js, admin.js
  services/
    guidanceGenerator.js    validation, dates, rendu simulé OU lecture des fichiers réels
    chartRenderer.js        carte SVG → PNG (sharp)
    settings.js             réglages persistants + validation des chemins
    tasks.js                tâches intégrées / scripts, historique, planificateur
    users.js                comptes (scrypt, rôles, statuts, verrouillage)
    auth.js                 sessions signées, cookie, middlewares de rôles
    audit.js                journal d'activité des comptes
    events.js, guidanceStore.js, jsonStore.js, satelliteRenderer.js, fieldSynth.js
  utils/                    HttpError, limiteur de débit
scripts/                    scripts exécutables depuis l'interface (exemples)
test/                       tests node:test (api, admin, accounts)
```

## Où brancher vos données

Pas de code à modifier : utilisez la page **Paramètres** (modèle de chemin). Si
vous voulez aller plus loin (autre source que des fichiers), le point d'entrée
unique est `getChartImage()` dans `src/services/guidanceGenerator.js`.
