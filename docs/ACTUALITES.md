# Page « Actualités » (catastrophes naturelles)

Adresse : `/<langue>/news/`. Articles : `/<langue>/news/event/#<identifiant>`.

## Données (mises à jour toutes les 15 minutes, `data-live.yml`)

| Flux | Fichier | Source |
|---|---|---|
| Alertes catastrophes (séismes, cyclones, inondations, volcans, sécheresses, feux) | `public/data/news/30d.json` (`pipeline/fetch_news.py`) | GDACS, CC BY 4.0 |
| Séismes au Maroc (M ≥ 2,5 dans la une) | `public/data/live/7d.geojson` | EMSC, USGS |
| Grands séismes dans le monde (M ≥ 6) | `public/data/world/30d.geojson` | USGS |

Images : cartes de localisation dessinées par le site (terres Natural Earth 1:110m, `public/data/sig/world-land.json`,
domaine public ; Maroc complet, `public/data/sig/morocco.geojson`). Aucune photo n'est reprise d'un autre site.

## Articles (mise en page magazine)

Chaque événement de « À la une » a un article écrit automatiquement (`src/lib/news-article.ts`) : titre, chapeau,
chiffres clés, au moins deux images, sections courtes (« Ce qui s'est passé », « Comprendre », « Impact estimé »),
encadré « À retenir », sources numérotées. Aucun chiffre ni fait ajouté : tout vient des données (GDACS, EMSC,
USGS), des pages de méthode citées en bas d'article (GDACS sécheresse, USGS magnitude) ou d'un calcul du site.

Vraies images satellite (NASA Worldview / GIBS, satellite VIIRS) : téléchargées à chaque mise à jour des données par
`pipeline/news_sat.py` (appelé par `fetch_news.py`, donc toutes les 15 minutes dans `data-live.yml` et à chaque
construction Cloudflare) dans `public/data/news/sat/`, puis servies par le site lui-même (jamais versionnées, voir
`.gitignore`). La page n'appelle jamais la NASA.
- NOAA-20, puis Suomi NPP si l'image manque ; une image presque vide (moins de 30 Ko, zone sans données) est écartée ;
- jour de l'image : dernier jour de l'événement selon GDACS, au plus tard la veille moins 6 h ;
- cadre centré sur la position GDACS, taille selon le type (et la surface pour une sécheresse) ;
- sécheresse : couleurs naturelles + fausses couleurs M11-I2-I1 (végétation vert vif, sols nus rosés), contours des
  pays touchés par-dessus ; feu : points chauds VIIRS 375 m + fausses couleurs (zones brûlées en rouge) ;
  inondation : couleurs naturelles + fausses couleurs (eau au sol bleu foncé) ; cyclone : couleurs naturelles ;
  volcan : points chauds ; séisme : aucune ;
- seules les images téléchargées sont listées (champ `sat` de chaque événement) ; si l'une ne se charge pas, la figure
  disparaît sans texte ; dans « À la une », la carte de localisation du site prend sa place ;
- licence : données des missions NASA libres (CC0 sauf mention contraire), la NASA est citée comme source
  (https://www.earthdata.nasa.gov/learn/use-data/data-use-policy). Les nuages peuvent cacher le sol un jour donné.
- noms des couches GIBS à vérifier au premier passage en ligne (journal « [news] N images satellite » dans Actions).

Images faites par le site à partir des données :
- séisme : carte de localisation, puis position sur l'échelle des magnitudes du site ;
- sécheresse : surface comparée à celle du Maroc (calculée sur `sig/morocco.geojson`) et durée de l'épisode ;
  carte des pays touchés (`public/data/sig/world-countries.json`) si l'image satellite manque de position ;
- cyclone, inondation, feu, éruption : carte des pays touchés, puis durée de l'épisode.

## Ajouter un texte de la rédaction (facultatif)

1. Ouvrir l'article de l'événement et copier l'identifiant après `#` (ex. `g-EQ-1583419`).
2. Créer `src/content/news-notes/fr/g-EQ-1583419.md` (et `ar/`, `en/` si besoin) :

```markdown
---
eventId: g-EQ-1583419
lang: fr
date: 2026-12-24
author: SismoAtlas
title: Titre facultatif qui remplace le titre automatique
---
Votre texte. Une image dont vous avez les droits peut être ajoutée dans public/images/ et insérée ainsi :
![Description de l'image](/images/mon-image.jpg) *Crédit : nom de l'auteur*
```

Le texte apparaît en tête de l'article après la reconstruction du site. Le texte automatique reste en dessous.

## Partage des articles

Sous chaque article, des boutons de partage (WhatsApp, Facebook, LinkedIn, X, Telegram, « Copier le lien ») sont de
simples liens (`src/lib/share.ts`) : aucun script de ces réseaux n'est chargé. L'adresse partagée est
`/<langue>/news/event/?e=<identifiant>` (et non `#<identifiant>`, que le serveur ne reçoit pas). La fonction Cloudflare
`functions/[lang]/news/event/index.js` y écrit le titre, la description et l'image de l'événement
(`src/lib/news-og.ts`) : première image satellite NASA si elle existe, sinon la carte faite par `pipeline/news_og.py`.
Si l'événement n'est plus dans les données, la page garde son aperçu générique.

