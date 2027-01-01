# Rapport — catalogue « Sismicité depuis 2006 »

*Généré le 01/01/2027 à 11:37 UTC par `pipeline/fetch_recent_catalogue.py`.*

Période : 01/01/2006 → 01/01/2027. Zone : 20–38 °N, 18 °W–1 °E.

## Volumes

- EMSC : 49610 séismes ; USGS : 1322
- Doublons EMSC/USGS fusionnés (≤ 20 s et ≤ 50 km, EMSC prioritaire) : 1220
- **Total : 49712** séismes → `data/catalogue/recent_2006.csv`
- dont îles Canaries : 13662 (signalés dans `remarques`, à écarter des statistiques « Maroc »)

**Par année (EMSC)** : 2006 : 628, 2007 : 2652, 2008 : 2664, 2009 : 2390, 2010 : 2421, 2011 : 2571, 2012 : 384, 2013 : 337, 2014 : 233, 2015 : 322, 2016 : 518, 2017 : 300, 2018 : 278, 2019 : 383, 2020 : 1081, 2021 : 14682, 2022 : 5939, 2023 : 3326, 2024 : 2705, 2025 : 2485, 2026 : 3310, 2027 : 1

## Qualité

- Sans magnitude : 15 ; sans profondeur : 0
- Types de magnitude : ml 46622, mb 1623, md 784, m 628, mw 20, ? 16, mblg 14, ms 4, mwr 1
- Agences d'origine (EMSC) : MDD 21519, EMSC 17114, IGN 8745, INMG 1542, CNRST 551, IPMA 53, CNRM 37, ALG 37, NEIC 11, GFZ 1
- Classes de profondeur : shallow 49100, intermediate 609, deep 3

## À savoir

- Catalogue **complet** (répliques comprises), contrairement au catalogue de référence 1045–2005 (déclusterisé).
- Magnitudes de types différents (ml, mb, mbLg, Mw…) : elles ne sont pas converties en Mw ici.
- Le nombre annuel de séismes varie fortement selon les années (voir ci-dessus) : il dépend des réseaux et de la façon dont l'EMSC agrège les petits séismes des agences, pas seulement de l'activité réelle. Pour une série homogène (statistiques, V2), compléter avec le catalogue de l'IGN espagnol et filtrer au-dessus d'une magnitude de complétude.
- Codes d'agence EMSC : MDD = IGN Madrid ; INMG / IPMA = Portugal ; CNRST = Maroc ; CRAAG / ALG = Algérie.
