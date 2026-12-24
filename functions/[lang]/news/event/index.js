/**
 * Aperçu des partages d'un article d'actualité (Cloudflare Pages Function, gratuite).
 *
 * Adresse partagée : /<langue>/news/event/?e=<identifiant>. La page elle-même est statique et se remplit dans le
 * navigateur ; les réseaux (Facebook, WhatsApp, LinkedIn, X, Telegram) ne lisent que le HTML. Cette fonction écrit
 * donc dans la page le titre, la description et l'image de l'événement (balises Open Graph et Twitter), à partir des
 * mêmes données en direct que la page (src/lib/news-og.ts). Sans « ?e= », ou si l'événement n'est plus dans les
 * données, la page est servie telle quelle.
 *
 * Variable Cloudflare utilisée : PUBLIC_LIVE_DATA_URL (hébergement des données en direct, GitHub Pages) ;
 * à défaut, la copie des données incluse dans le site.
 */
import fr from '../../../../src/i18n/fr.json';
import ar from '../../../../src/i18n/ar.json';
import en from '../../../../src/i18n/en.json';
import { newsOg, OG_ID } from '../../../../src/lib/news-og';

const DICTS = { fr, ar, en };

export async function onRequestGet({ request, env, params, next }) {
  const url = new URL(request.url);
  const id = url.searchParams.get('e') ?? '';
  const lang = params.lang;
  if (!OG_ID.test(id) || !DICTS[lang]) return next();
  // Page statique sans validation conditionnelle : son contenu change selon « ?e= »
  const plain = new Request(request);
  plain.headers.delete('If-None-Match');
  plain.headers.delete('If-Modified-Since');
  const res = await next(plain);
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return res;

  const remote = String(env.PUBLIC_LIVE_DATA_URL ?? '').replace(/\/+$/, '');
  const getJson = async (path) => {
    try {
      const r = remote
        ? await fetch(`${remote}/${path}`, { cf: { cacheTtl: 120, cacheEverything: true } })
        : await env.ASSETS.fetch(new URL(`/data/${path}`, url));
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  // Images : seulement sur l'hébergement à jour (les images satellite et les cartes d'aperçu n'existent que là)
  const fileUrl = (path) => (remote ? `${remote}/${path}` : null);

  let og = null;
  try {
    og = await newsOg(id, lang, { ...fr, ...DICTS[lang] }, getJson, fileUrl);
  } catch {
    og = null;
  }
  if (!og) return res;

  const shared = new URL(`/${lang}/news/event/?e=${encodeURIComponent(id)}`, url.origin).href;
  const content = (value) => ({ element: (el) => el.setAttribute('content', value) });
  let rw = new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(`${og.title} · SismoAtlas`) })
    .on('meta[name="description"]', content(og.description))
    .on('link[rel="canonical"]', { element: (el) => el.setAttribute('href', shared) })
    .on('meta[property="og:title"]', content(og.title))
    .on('meta[property="og:description"]', content(og.description))
    .on('meta[property="og:url"]', content(shared))
    .on('meta[property="og:type"]', content('article'))
    .on('meta[name="twitter:title"]', content(og.title))
    .on('meta[name="twitter:description"]', content(og.description));
  if (og.image) {
    rw = rw
      .on('meta[property="og:image"]', content(og.image))
      .on('meta[name="twitter:image"]', content(og.image))
      .on('meta[property="og:image:alt"]', content(og.imageAlt ?? og.title))
      .on('meta[property="og:image:width"]', og.imageSize ? content(String(og.imageSize[0])) : { element: (el) => el.remove() })
      .on('meta[property="og:image:height"]', og.imageSize ? content(String(og.imageSize[1])) : { element: (el) => el.remove() });
  }
  const out = rw.transform(res);
  const headers = new Headers(out.headers);
  headers.set('Cache-Control', 'public, max-age=300');
  headers.delete('ETag');
  return new Response(out.body, { status: out.status, headers });
}
