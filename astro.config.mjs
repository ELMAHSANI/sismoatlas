// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { draftPaths, emptySectionPaths } from './scripts/draft-paths.mjs';
import { sitemapLastmod } from './scripts/sitemap-lastmod.mjs';
import { SITE } from './src/site.config.ts';

// Adresse publique du site : variable SITE_URL (Cloudflare Pages), sinon le domaine sismoatlas.com.
// L'ancienne adresse sismoatlas.pages.dev redirige vers ce domaine (Bulk Redirects Cloudflare, 301).
const SITE_URL = process.env.SITE_URL || 'https://sismoatlas.com';

// Brouillons masqués : jamais dans le sitemap. Ceux des rubriques affichées malgré tout (guide, pages légales)
// sont publics et indexables, donc présents.
const DRAFTS = draftPaths(fileURLToPath(new URL('./src/content/', import.meta.url)), [...SITE.draftsShownIn]);
// Rubriques encore vides (noindex) : hors du sitemap elles aussi.
const EMPTY_SECTIONS = emptySectionPaths(fileURLToPath(new URL('./src/content/', import.meta.url)), [...SITE.draftsShownIn]);
// <lastmod> : date réelle de dernière modification de chaque page (frontmatter, sinon git)
const lastmodOf = sitemapLastmod(fileURLToPath(new URL('.', import.meta.url)), { hiddenDrafts: DRAFTS });

/** Copie le plan du site sous l'adresse classique /sitemap.xml (celle donnée à Search Console et robots.txt). */
/** @type {import('astro').AstroIntegration} */
const sitemapXml = {
  name: 'sitemap-xml',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const out = fileURLToPath(dir);
      const chunks = fs.readdirSync(out).filter((f) => /^sitemap-\d+\.xml$/.test(f));
      // Un seul fichier : la liste des URL elle-même ; sinon l'index (Google accepte les deux)
      const src = chunks.length === 1 ? chunks[0] : 'sitemap-index.xml';
      fs.copyFileSync(`${out}/${src}`, `${out}/sitemap.xml`);
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'always',
  integrations: [
    // Tableaux des contenus : enveloppés par src/components/ScrollTable.astro (défilement sur mobile)
    mdx(),
    sitemap({
      // La racine « / » ne fait que rediriger vers une langue ; la page 404 n'a pas à être indexée.
      filter: (page) => {
        const p = new URL(page).pathname;
        // /news/event/ : page d'article remplie dans le navigateur (adresse #événement), pas à indexer seule
        return p !== '/' && !p.includes('/404') && !p.includes('/news/event/') && !DRAFTS.has(p) && !EMPTY_SECTIONS.has(p);
      },
      // Mêmes codes hreflang que dans les pages (fr / ar / en)
      i18n: {
        defaultLocale: 'fr',
        locales: { fr: 'fr', ar: 'ar', en: 'en' },
      },
      serialize: (item) => {
        const lastmod = lastmodOf(new URL(item.url).pathname);
        if (lastmod) item.lastmod = lastmod.toISOString();
        // x-default : la version française (le tableau links est partagé entre les traductions : une seule fois)
        const links = item.links;
        const fr = links?.find((l) => l.lang === 'fr');
        if (links && fr && !links.some((l) => l.lang === 'x-default')) links.push({ lang: 'x-default', url: fr.url });
        return item;
      },
    }),
    sitemapXml,
  ],
  i18n: {
    locales: ['fr', 'ar', 'en'],
    defaultLocale: 'fr',
    routing: {
      prefixDefaultLocale: true,
      // La racine « / » est gérée par src/pages/index.astro (choix de langue).
      redirectToDefaultLocale: false,
    },
  },
});
