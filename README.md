## TODO :
-peut-être qu'on pourrait fixer le haut de la page (jusqu'aux filtres d'épisodes) pour pouvoir y accéder même quand on descend de la page (par exemple pour cliquer sur écart suivant/précédent). Cependant, il faudrait réduire la section ciblée quand on descend, par exemple en ne mettant plsu que le titre uniquement, et ça se "redéplie" si on remonte en haut de page
-on pourrait imaginer un navigateur slider à droite contenant les saisons pour pouvoir naviguer rapidement
-quand on clique sur écart suivant/précédent, on pourrait avoir une flèche à droite de l'encart pour aller à l'écart suivant/précédent
-dans le header : 2007·Terminée·92 épisodes·★ 8.1·Drame·Sources : TMDB + TVDB -> rajouter X épisodes sur Y séries, et rating (Z notes)
-retirer le bouton S0. Par défaut, charger les épisodes de S0 mais replier la saison S0 par défaut
-pourquoi est-ce que Type d'écart : Tous (1) mais Final (1) et Titre (6) ?
-mad men : sur omdb/imdb ce sont des titres anglais, donc pourquoi le compare-t-il au titre français (le mariage de figaro) au lieu de comparer au titre anglais (marriage of figaro) ?


# Series Episode Browser

Explorateur et comparateur d'épisodes de séries TV permettant d'afficher côte à côte les données **TMDB**, **TVDB** et **IMDb (via OMDb)**, d'aligner les épisodes par numérotation, nom ou date, d'identifier les épisodes finaux (mi-saison, saison, série) et de gérer manuellement les IDs externes lorsque la fiche TMDB est incomplète.

## Fonctionnalités principales

- Recherche de séries avec autocomplétion (tolérante aux accents et caractères spéciaux, filtrage local et cache) et ouverture directe via un lien ou identifiant TMDB (`tv/<id>`).
- Repli automatique sur la recherche de films TMDB (liens externes uniquement) lorsqu'aucune série ne correspond.
- Comparaison de 1 à 3 sources simultanées (**TMDB**, **TVDB**, **IMDb / OMDb**) avec choix de l'ordre TVDB (`default`, `official`, `dvd`, `absolute`), filtre **Écarts** déclinable par type (**Absent**, **Numéro**, **Date**, **Final**, **Titre**), aides visuelles (écarts en jours `+7 j` / `-2 j`, soulignement des mots divergents) et bouton **S0** optionnel pour afficher la **Saison 0 (Spéciaux)** sur TMDB et TVDB.
- Recherche d'épisodes tolérante aux accents, apostrophes typographiques, ligatures (`œ`/`æ`) et tirets, avec surlignage fidèle au texte original et bouton **Résumés** pour déplier/replier tous les synopsis en un clic.
- Liens partageables et historique de navigation complets (`?tv=<id>&sources=...&sync=...&order=...&season=...&s0=1&diffs=1&diff=...&q=...`).
- Synchronisation par **numérotation**, **nom** (seuil `40`–`95 %`, bonus jusqu'à `100 %` par pas de `5 %`, passe de rattrapage `2×` et détail du score d'appairage affiché sur les épisodes) ou **date**, avec **appairage / détachement manuel** persistant par série (**Associer**, **Associer ici**, **Détacher**, **Réactiver auto**, **Réinitialiser les appairages**).
- Langue principale et langue secondaire configurables par code BCP-47.
- Modification / ajout manuel des identifiants **TVDB** et **IMDb** par série (mémorisés dans `localStorage`), avec champ de recherche éditable, suggestion automatique via les API **TVDB** et **OMDb / IMDb** et application en 1 clic.
- Détection des finales de mi-saison, de saison et de série.
- Gestion automatique des erreurs HTTP `429` (`Retry-After` avec nouvelles tentatives) sur **TMDB**, **TVDB** et **OMDb**, avec messages d'erreur détaillés.
- Export / import de sauvegarde **JSON** (préférences, séries/genres épinglés, historique, IDs manuels et appairages manuels, sans jamais inclure les clés API), export **CSV** et copie **Markdown** (**MD**) de la vue courante.
- Raccourcis clavier (`/` ou `Ctrl/Cmd+K` pour rechercher, `Alt+↓`/`Alt+↑` ou `J`/`K` pour naviguer d'un écart à l'autre, `Échap` pour annuler un appairage en cours ou fermer **Paramètres** / **IDs externes**).
- Historique local des recherches et séries récentes, épinglage des séries et des genres.

## Prérequis et installation

```bash
npm install
npm run dev
```

Scripts disponibles :

| Commande | Description |
| --- | --- |
| `npm run dev` | Lance le serveur de développement (`tsx server.ts`) sur le port `3000`. |
| `npm run build` | Compile l'application front-end avec Vite dans `dist/`. |
| `npm run lint` | Vérifie le typage TypeScript (`tsc --noEmit`). |
| `npx tsx --test src/utils/*.test.ts src/services/*.test.ts server/*.test.ts` | Exécute les tests unitaires. |

## Variables d'environnement

Copiez `.env.example` vers `.env` en local, ou configurez ces variables dans les paramètres de votre hébergeur (ex. Vercel).

### Clés API côté serveur (optionnelles)

Si ces variables ne sont pas renseignées côté serveur, chaque utilisateur peut saisir ses propres clés dans le panneau **Paramètres** (stockées uniquement dans son navigateur).

| Variable | Description |
| --- | --- |
| `TMDB_API_KEY` | Clé API TMDB (v3) utilisée par la route proxy `/api/tmdb` (repli automatique si l'utilisateur n'a pas saisi sa propre clé). |
| `TVDB_API_KEY` | Clé API TheTVDB v4 utilisée par les routes proxy `/api/episodes/tvdb` et `/api/search/tvdb`. |
| `TVDB_PIN` | Code PIN d'abonné TheTVDB (si requis par votre clé). |
| `OMDB_API_KEY` | Clé API OMDb utilisée pour récupérer les épisodes IMDb via `/api/episodes/imdb` et rechercher via `/api/search/imdb`. |

> Ces clés restent strictement côté serveur (ne jamais les préfixer par `VITE_`). Sur un hébergement purement statique (sans exécution de `server.ts` ni des fonctions `api/`), les utilisateurs doivent saisir leurs clés dans **Paramètres**.

### Valeurs par défaut côté client (`VITE_DEFAULT_*`)

Ces variables définissent les réglages initiaux de l'application (embarqués au build par Vite). Tant qu'un utilisateur n'a pas modifié un réglage dans l'interface, la valeur de la variable d'environnement est utilisée ; dès qu'il le modifie, son choix est sauvegardé dans `localStorage` et devient prioritaire.

| Variable | Défaut | Format / valeurs acceptées |
| --- | --- | --- |
| `VITE_DEFAULT_PRIMARY_LANGUAGE` | `fr-FR` | Code langue BCP-47 (ex. `fr-FR`, `en-US`, `es-ES`). |
| `VITE_DEFAULT_SECONDARY_LANGUAGE` | *(vide)* | Code langue BCP-47 (ex. `en-US`). Laisser vide pour désactiver. Ignorée si même langue de base que la langue principale. |
| `VITE_DEFAULT_SOURCES` | `tmdb` | Liste séparée par des virgules parmi `tmdb`, `tvdb`, `imdb` (ex. `tmdb,tvdb`). |
| `VITE_DEFAULT_SYNC_MODE` | `numbering` | `numbering`, `name` ou `date`. |
| `VITE_DEFAULT_SEASONS_COLLAPSED` | `false` | `true` / `false` (accepte aussi `1` / `0`, `yes` / `no`, `oui` / `non`). |
| `VITE_DEFAULT_NAME_SYNC_THRESHOLD` | `72` | Pourcentage (`40` à `95`) ou ratio (`0.40` à `0.95`). |
| `VITE_DEFAULT_NAME_SYNC_DATE_BONUS` | `20` | Pourcentage (`0` à `100`) ou ratio (`0` à `1.00`). |
| `VITE_DEFAULT_NAME_SYNC_NUMBER_BONUS` | `15` | Pourcentage (`0` à `100`) ou ratio (`0` à `1.00`). |

Le bouton **Réinitialiser** des seuils et bonus de synchronisation par nom dans **Paramètres** revient également aux valeurs définies par ces variables d'environnement.

## Déploiement sur Vercel

- Le projet inclut les fonctions serverless `api/` (`/api/sources/status`, `/api/tmdb`, `/api/episodes/tvdb`, `/api/episodes/imdb`, `/api/search/tvdb`, `/api/search/imdb`) et le fichier `vercel.json` (redirection SPA excluant `/api/*`).
- Commande d'installation : `npm install`
- Commande de build : `npm run build`
- Pensez à redéployer après toute modification d'une variable `VITE_DEFAULT_*`, car Vite les injecte au moment du build.
