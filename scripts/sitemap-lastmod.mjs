// Date de dernière modification réelle de chaque page, pour <lastmod> du sitemap (astro.config.mjs).
// - contenu (article, rapport, fiche, guide, page légale) : `updated` du frontmatter, sinon `date` ;
// - page de rubrique : contenu le plus récent de la rubrique (dans la langue) ;
// - accueil : contenu le plus récent de la langue ;
// - autre page (carte…) : date du dernier commit git de son fichier source (rien si git est indisponible).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/** Collection → chemin de la rubrique (voir scripts/draft-paths.mjs et src/i18n/config.ts ROUTES). */
const SECTION = {
  earthquakes: 'major-earthquakes',
  understand: 'understand',
  factchecks: 'fact-check',
  articles: 'articles',
  reports: 'reports',
  guide: 'safety-guide',
  pages: '',
};

function frontmatterDate(front, key) {
  const m = front.match(new RegExp(`^${key}:\\s*['"]?([0-9]{4}-[0-9]{2}-[0-9]{2}[^'"\\s]*)['"]?\\s*$`, 'm'));
  if (!m) return null;
  const d = new Date(m[1]);
  return Number.isNaN(d.getTime()) ? null : d;
}

function gitDate(root, file) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out ? new Date(out) : null;
  } catch {
    return null;
  }
}

const later = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/**
 * @param {string} root dossier du projet
 * @param {{ hiddenDrafts: Set<string> }} opts chemins des brouillons masqués (non publiés)
 * @returns {(pathname: string) => Date | undefined}
 */
export function sitemapLastmod(root, { hiddenDrafts }) {
  const contentDir = path.join(root, 'src', 'content');
  const byPath = new Map();
  const latestBySection = new Map(); // "fr/articles" → Date
  const latestByLang = new Map();

  for (const [collection, section] of Object.entries(SECTION)) {
    const base = path.join(contentDir, collection);
    if (!fs.existsSync(base)) continue;
    for (const lang of fs.readdirSync(base)) {
      const dir = path.join(base, lang);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!/\.mdx?$/.test(file)) continue;
        const slug = file.replace(/\.mdx?$/, '');
        const p =
          collection === 'pages' ? `/${lang}/${slug}/` : collection === 'guide' ? `/${lang}/${section}/` : `/${lang}/${section}/${slug}/`;
        if (hiddenDrafts.has(p)) continue;
        const text = fs.readFileSync(path.join(dir, file), 'utf8');
        const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
        const d = frontmatterDate(front, 'updated') ?? frontmatterDate(front, 'date') ?? gitDate(root, path.join(dir, file));
        if (!d) continue;
        byPath.set(p, d);
        if (section && collection !== 'guide') latestBySection.set(`${lang}/${section}`, later(latestBySection.get(`${lang}/${section}`), d));
        if (collection !== 'pages') latestByLang.set(lang, later(latestByLang.get(lang), d));
      }
    }
  }

  return (pathname) => {
    if (byPath.has(pathname)) return byPath.get(pathname);
    const parts = pathname.split('/').filter(Boolean); // ["fr"], ["fr", "articles"]…
    if (parts.length === 1) return latestByLang.get(parts[0]);
    if (parts.length === 2) {
      const fromContent = latestBySection.get(`${parts[0]}/${parts[1]}`);
      if (fromContent) return fromContent;
      return gitDate(root, path.join('src', 'pages', '[lang]', parts[1], 'index.astro')) ?? undefined;
    }
    return undefined;
  };
}
