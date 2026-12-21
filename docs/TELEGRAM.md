# Canal Telegram automatique

Chaque nouveau séisme est annoncé sur un canal Telegram public, en français et en arabe, avec le lien vers
la carte du site. C'est fait par `pipeline/notify_telegram.py`, lancé toutes les 15 minutes par
`.github/workflows/data-live.yml`. Gratuit, sans IA.

| Zone | Seuil | Réglage (variable d'environnement) |
|---|---|---|
| Maroc : épicentre à ≤ 150 km d'une localité marocaine (filtre de `fetch_live.py`) | M ≥ 4.0 | `TELEGRAM_MIN_MAG_LOCAL` |
| Monde | M ≥ 6.5 | `TELEGRAM_MIN_MAG_WORLD` |

Seuls les séismes des 6 dernières heures sont annoncés. La mémoire des séismes déjà annoncés est publiée
avec les données sur GitHub Pages (`telegram/posted.json`), sans commit. Si elle est illisible, le script
mémorise les séismes du moment sans rien envoyer : jamais de rafale de messages.

## Mise en route (une fois, par toi)

1. Dans Telegram, ouvrir **@BotFather** → `/newbot` → nom « SismoAtlas », identifiant par ex. `SismoAtlasBot`.
   BotFather donne un **jeton** (token) : il est secret, ne le colle nulle part ailleurs qu'à l'étape 4.
2. Créer un **canal public** (ex. `@SismoAtlas`), puis l'ajouter comme **administrateur** du canal
   avec le droit « Publier des messages ».
3. L'identifiant du canal est simplement `@NomDuCanal` (ex. `@SismoAtlas`).
4. GitHub → dépôt → *Settings › Secrets and variables › Actions* → *New repository secret* :
   - `TELEGRAM_BOT_TOKEN` = le jeton de l'étape 1
   - `TELEGRAM_CHAT_ID` = `@NomDuCanal`
5. *Actions › Données en direct › Run workflow*. Le premier passage mémorise les séismes du moment sans
   rien envoyer ; les annonces commencent au séisme suivant.

Sans ces deux secrets, l'étape ne fait rien (le reste des données est publié normalement).

## Tester sans rien envoyer

```bash
cd pipeline
python notify_telegram.py --dry-run          # messages des séismes récents au-dessus du seuil
TELEGRAM_MIN_MAG_LOCAL=2.5 python notify_telegram.py --dry-run
```
