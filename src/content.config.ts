import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * Organisation des fichiers : src/content/<collection>/<langue>/<slug>.mdx
 * Le même slug (nom de fichier) est utilisé dans les trois langues ;
 * `translationKey` relie les traductions entre elles.
 */

const reference = z.object({
  /** Référence complète, ex. « Peláez J. A. et al. (2007). A Catalog of… SRL 78(6), 614–621. » */
  citation: z.string(),
  /** DOI sans préfixe, ex. 10.1785/gssrl.78.6.614 */
  doi: z.string().optional(),
  url: z.url().optional(),
});

/** Métadonnées d'article — section 5.5 du cahier des charges. */
const articleSchema = z.object({
  title: z.string(),
  description: z.string(),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  author: z.string().default('SismoAtlas'),
  lang: z.enum(['fr', 'ar', 'en']),
  translationKey: z.string(),
  category: z.string(),
  tags: z.array(z.string()).default([]),
  references: z.array(reference).default([]),
  license: z.literal('CC BY 4.0').default('CC BY 4.0'),
  draft: z.boolean().default(false),
  /**
   * Identifiants des séismes traités (facultatif, en plus de la section 5.5) : « usgs:us7000kufc »,
   * « emsc:20230908_0000250 ». Permet de relier un séisme de la carte à son rapport ou à sa fiche.
   */
  eventIds: z.array(z.string()).default([]),
  /**
   * Aléa traité (facultatif). Positionnement du site : les séismes et les tsunamis d'abord.
   * Un article sur un autre aléa (crue, tempête, avalanche…) reste dans « Actualités »
   * mais n'est pas mis en avant sur la page d'accueil. Sans valeur : considéré comme sismique.
   */
  hazard: z.enum(['earthquake', 'tsunami', 'volcano', 'flood', 'storm', 'avalanche', 'landslide', 'drought', 'wildfire', 'other']).optional(),
  /**
   * Mise en avant dans « À la une » de la page Actualités (facultatif), en tête du carrousel jusqu'à `until`.
   * `place` : lieu affiché sous le titre ; `lat` / `lon` : point de la carte de localisation (image de la une).
   */
  une: z
    .object({
      until: z.coerce.date(),
      place: z.string().optional(),
      lat: z.number().optional(),
      lon: z.number().optional(),
    })
    .optional(),
});

const articleCollection = (dir: string) =>
  defineCollection({
    loader: glob({ pattern: '**/*.{md,mdx}', base: `./src/content/${dir}` }),
    schema: articleSchema,
  });

/** Pages institutionnelles (à propos, mentions légales…) : schéma allégé. */
const pageSchema = z.object({
  title: z.string(),
  description: z.string(),
  lang: z.enum(['fr', 'ar', 'en']),
  translationKey: z.string(),
  updated: z.coerce.date().optional(),
  draft: z.boolean().default(false),
});

/**
 * Texte de la rédaction pour un événement de la page Actualités (facultatif) :
 * src/content/news-notes/<langue>/<identifiant>.md, où l'identifiant est celui de l'événement dans l'adresse
 * de son article (…/news/event/#g-EQ-1583419 → g-EQ-1583419.md). Le texte s'affiche en tête de l'article.
 */
const newsNoteSchema = z.object({
  eventId: z.string(),
  lang: z.enum(['fr', 'ar', 'en']),
  title: z.string().optional(),
  author: z.string().default('SismoAtlas'),
  date: z.coerce.date(),
  draft: z.boolean().default(false),
});

export const collections = {
  /** Analyses, actualités. */
  articles: articleCollection('articles'),
  /** Fiches « séismes majeurs » (section 5.4). */
  earthquakes: articleCollection('earthquakes'),
  /** « Comprendre » : vulgarisation. */
  understand: articleCollection('understand'),
  /** « Vrai ou faux ? » : rumeurs. */
  factchecks: articleCollection('factchecks'),
  /** Rapports générés par le robot puis validés (section 5.3). */
  reports: articleCollection('reports'),
  /** Guide de sécurité avant / pendant / après. */
  guide: articleCollection('guide'),
  /** Textes de la rédaction ajoutés aux articles de la page Actualités. */
  newsNotes: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/news-notes' }),
    schema: newsNoteSchema,
  }),
  /** Pages institutionnelles. */
  pages: defineCollection({
    loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/pages' }),
    schema: pageSchema,
  }),
};
