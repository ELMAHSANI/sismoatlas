// Annonce les pages du site aux moteurs compatibles IndexNow (Bing, Yandex, Seznam, Naver…), pour une
// indexation en quelques heures au lieu de plusieurs semaines. Google n'utilise pas IndexNow : pour lui,
// le plan du site (Search Console) reste la voie normale.
//
// Lit le plan du site EN LIGNE (pages publiées seulement, brouillons exclus) et envoie toutes ses adresses.
// Lancé par .github/workflows/indexnow.yml après chaque déploiement de contenu ; à la main :
//   node scripts/indexnow.mjs            (envoi)
//   node scripts/indexnow.mjs --dry-run  (liste des adresses, sans envoi)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE_URL = (process.env.SITE_URL || 'https://sismoatlas.pages.dev').replace(/\/+$/, '');
const DRY_RUN = process.argv.includes('--dry-run');

const config = readFileSync(fileURLToPath(new URL('../src/site.config.ts', import.meta.url)), 'utf8');
const KEY = config.match(/indexNowKey:\s*'([0-9a-f]{8,128})'/)?.[1];
if (!KEY) throw new Error('indexNowKey introuvable dans src/site.config.ts');

async function text(url) {
  const r = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  return r.text();
}
const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);

// 1. La clé doit être en ligne, sinon les moteurs refusent (déploiement pas encore terminé ?)
const keyLocation = `${SITE_URL}/${KEY}.txt`;
const online = (await text(keyLocation)).trim();
if (online !== KEY) throw new Error(`${keyLocation} ne contient pas la clé attendue`);

// 2. Adresses du plan du site (index → plans)
const urls = new Set();
for (const map of locs(await text(`${SITE_URL}/sitemap-index.xml`))) for (const u of locs(await text(map))) urls.add(u);
const urlList = [...urls].filter((u) => u.startsWith(`${SITE_URL}/`));
if (!urlList.length) throw new Error('Plan du site vide');
console.log(`${urlList.length} adresses dans le plan du site.`);
if (DRY_RUN) {
  console.log(urlList.join('\n'));
  process.exit(0);
}

// 3. Envoi (un point d'entrée suffit : les moteurs participants se partagent les annonces)
const r = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE_URL).host, key: KEY, keyLocation, urlList }),
});
// 200 = reçu ; 202 = reçu, clé en cours de vérification ; 4xx = refus (clé, hôte ou adresses)
console.log(`IndexNow : HTTP ${r.status} ${r.statusText}`);
if (r.status >= 400) {
  console.error(await r.text());
  process.exit(1);
}
