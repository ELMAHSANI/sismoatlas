// Adresses des contenus marqués `draft: true` (src/content/<collection>/<langue>/<slug>.mdx).
// Utilisé par astro.config.mjs pour retirer les brouillons du sitemap : tant qu'ils sont affichés
// (site.config.ts : showDrafts), ils portent aussi <meta name="robots" content="noindex">.
import fs from 'node:fs';
import path from 'node:path';

/** Collection → chemin de la rubrique (voir src/i18n/config.ts ROUTES et src/lib/sections.ts). */
const ROUTE = {
  earthquakes: (slug) => `major-earthquakes/${slug}`,
  understand: (slug) => `understand/${slug}`,
  factchecks: (slug) => `fact-check/${slug}`,
  articles: (slug) => `articles/${slug}`,
  reports: (slug) => `reports/${slug}`,
  guide: () => 'safety-guide',
  pages: (slug) => slug,
};

/** @param {string[]} [shownIn] collections dont les brouillons sont publiés malgré tout (site.config.ts : draftsShownIn) */
export function draftPaths(contentDir, shownIn = []) {
  const out = new Set();
  for (const [collection, route] of Object.entries(ROUTE)) {
    if (shownIn.includes(collection)) continue;
    const base = path.join(contentDir, collection);
    if (!fs.existsSync(base)) continue;
    for (const lang of fs.readdirSync(base)) {
      const dir = path.join(base, lang);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!/\.mdx?$/.test(file)) continue;
        const text = fs.readFileSync(path.join(dir, file), 'utf8');
        const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
        if (/^draft:\s*true\s*$/m.test(front)) out.add(`/${lang}/${route(file.replace(/\.mdx?$/, ''))}/`);
      }
    }
  }
  return out;
}

/**
 * Pages de rubrique encore vides (aucun contenu publié dans la langue) : /fr/fact-check/ tant que toutes
 * les fiches « Vrai ou faux ? » sont en brouillon. Elles portent noindex (CollectionIndex.astro) et sont
 * donc retirées du sitemap, comme les brouillons.
 * @param {string[]} [shownIn] collections dont les brouillons sont publiés malgré tout
 */
export function emptySectionPaths(contentDir, shownIn = []) {
  const out = new Set();
  for (const [collection, route] of Object.entries(ROUTE)) {
    if (collection === 'guide' || collection === 'pages' || shownIn.includes(collection)) continue;
    const base = path.join(contentDir, collection);
    const section = route('x').replace(/\/x$/, '');
    const langs = fs.existsSync(base) ? fs.readdirSync(base).filter((l) => fs.statSync(path.join(base, l)).isDirectory()) : [];
    for (const lang of ['fr', 'ar', 'en']) {
      const dir = path.join(base, lang);
      const published = langs.includes(lang)
        ? fs.readdirSync(dir).filter((f) => /\.mdx?$/.test(f)).some((f) => {
            const front = fs.readFileSync(path.join(dir, f), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
            return !/^draft:\s*true\s*$/m.test(front);
          })
        : false;
      if (!published) out.add(`/${lang}/${section}/`);
    }
  }
  return out;
}
